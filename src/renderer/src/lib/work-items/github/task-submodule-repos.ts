import { useEffect, useMemo, useSyncExternalStore } from 'react'
import {
  getRepoExecutionHostId,
  parseExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import type { Repo } from '../../../../../shared/repository/repo-types'
import {
  isTaskSubmoduleRepoId,
  taskSubmoduleRepoId,
  type TaskSubmoduleSource
} from '../../../../../shared/work-items/task-submodule-source'
import { translate } from '@/i18n/i18n'
import { getWorkItemRepo, type WorkItemRepoRef } from '../work-item-repo-row'
import { GITHUB_TASK_SUBMODULE_SOURCES_RUNTIME_CAPABILITY } from '../../../../../shared/work-items/task-source-runtime-capabilities'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { runtimeEnvironmentSupportsCapability } from '@/runtime/rpc/compatibility/runtime-capability-proof'

// Submodules rarely change; reopening Tasks within a minute reuses the listing.
const LISTING_FRESH_MS = 60_000

type Listing = { sources: readonly TaskSubmoduleSource[]; listedAt: number }

// Replaced, never mutated: hooks read it as a snapshot.
let listings: ReadonlyMap<string, Listing> = new Map()
const inflight = new Set<string>()
const listeners = new Set<() => void>()
const derivedRepos = new WeakMap<Repo, Map<string, Repo>>()

function listingKey(repo: Repo): string {
  return JSON.stringify([getRepoExecutionHostId(repo), repo.id, repo.path])
}

function publish(key: string, listing: Listing): void {
  listings = new Map(listings).set(key, listing)
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

async function readTaskSubmoduleSources(repo: Repo): Promise<TaskSubmoduleSource[]> {
  const host = parseExecutionHostId(getRepoExecutionHostId(repo))
  if (host?.kind === 'runtime') {
    // Older servers neither list submodules nor serve their repo ids.
    if (
      !(await runtimeEnvironmentSupportsCapability(
        host.environmentId,
        GITHUB_TASK_SUBMODULE_SOURCES_RUNTIME_CAPABILITY
      ))
    ) {
      return []
    }
    return callRuntimeRpc<TaskSubmoduleSource[]>(
      { kind: 'environment', environmentId: host.environmentId },
      'github.listTaskSubmoduleSources',
      { repo: repo.id },
      { timeoutMs: 30_000 }
    )
  }
  // A direct SSH target has no Orca server to read its checkouts.
  if (host?.kind !== 'local') {
    return []
  }
  return window.api.gh.listTaskSubmoduleSources({ repoPath: repo.path, repoId: repo.id })
}

function listTaskSubmodules(repo: Repo): void {
  const key = listingKey(repo)
  const listing = listings.get(key)
  if (inflight.has(key) || (listing && Date.now() - listing.listedAt < LISTING_FRESH_MS)) {
    return
  }
  inflight.add(key)
  void readTaskSubmoduleSources(repo)
    .catch(() => [])
    .then((sources) => {
      const previous = listings.get(key)
      const unchanged = previous && JSON.stringify(previous.sources) === JSON.stringify(sources)
      publish(key, { sources: unchanged ? previous.sources : sources, listedAt: Date.now() })
    })
    .finally(() => inflight.delete(key))
}

/** A Tasks-only repo row for a submodule: the parent's host and account, the submodule's checkout and GitHub repo. */
function taskSubmoduleRepo(parent: Repo, source: TaskSubmoduleSource): Repo {
  const sourceKey = JSON.stringify(source)
  let byParent = derivedRepos.get(parent)
  const cached = byParent?.get(sourceKey)
  if (cached) {
    return cached
  }
  const repo: Repo = {
    id: taskSubmoduleRepoId(parent.id, source.path),
    path: source.checkoutPath,
    displayName: `${source.repository.owner}/${source.repository.repo}`,
    badgeColor: parent.badgeColor,
    addedAt: parent.addedAt,
    kind: 'git',
    connectionId: parent.connectionId,
    executionHostId: parent.executionHostId,
    ...(parent.ghAccount ? { ghAccount: parent.ghAccount } : {}),
    ...(parent.projectHostSetupMethod
      ? { projectHostSetupMethod: parent.projectHostSetupMethod }
      : {}),
    upstream: source.repository,
    gitRemoteIdentity: null
  }
  if (!byParent) {
    byParent = new Map()
    derivedRepos.set(parent, byParent)
  }
  byParent.set(sourceKey, repo)
  return repo
}

export type TaskSubmoduleRepos = {
  repos: readonly Repo[]
  /** Projects whose submodules are not listed yet; their saved submodule picks are kept until then. */
  isListingPending: (parentRepoId: string) => boolean
}

/** Lists each project's GitHub submodules once per minute and returns them as Tasks source rows. */
export function useTaskSubmoduleRepos(
  parents: readonly Repo[],
  enabled: boolean
): TaskSubmoduleRepos {
  const snapshot = useSyncExternalStore(subscribe, () => listings)
  useEffect(() => {
    if (!enabled) {
      return
    }
    for (const parent of parents) {
      listTaskSubmodules(parent)
    }
  }, [enabled, parents])
  return useMemo(() => {
    const repos: Repo[] = []
    const pending = new Set<string>()
    for (const parent of parents) {
      const listing = snapshot.get(listingKey(parent))
      if (!listing) {
        pending.add(parent.id)
        continue
      }
      for (const source of listing.sources) {
        repos.push(taskSubmoduleRepo(parent, source))
      }
    }
    return { repos, isListingPending: (parentRepoId) => pending.has(parentRepoId) }
  }, [parents, snapshot])
}

/** The repo row behind a Tasks item, a submodule source's included. */
export function getTaskSourceRepo(
  repos: readonly Repo[],
  submoduleRepos: readonly Repo[],
  item: WorkItemRepoRef
): Repo | undefined {
  return getWorkItemRepo(isTaskSubmoduleRepoId(item.repoId) ? submoduleRepos : repos, item)
}

export function taskSubmoduleWorkspaceUnavailableReason(): string {
  return translate(
    'auto.components.TaskPage.submoduleWorkspaceUnavailable',
    'Workspaces can’t start from a submodule yet. Add it as a project to start one.'
  )
}

/** Why Start is off for an item, when it comes from a submodule source. */
export function taskSourceStartUnavailableReason(repoId: string | null | undefined) {
  return isTaskSubmoduleRepoId(repoId) ? taskSubmoduleWorkspaceUnavailableReason() : undefined
}
