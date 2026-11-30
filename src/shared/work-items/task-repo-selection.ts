import { getRepoExecutionHostId, LOCAL_EXECUTION_HOST_ID } from '../execution-host/execution-host'
import {
  getProjectIdentityKey,
  hasProjectRemoteIdentity,
  isProjectRemoteIdentityPending
} from '../project/host-setup/project-host-setup-projection'
import { isGitRepoKind } from '../repository/repo-kind'
import type { Repo } from '../repository/repo-types'
import { isTaskSubmoduleRepoId, parseTaskSubmoduleRepoId } from './task-submodule-source'

/** The repo fields task-source selection reads; desktop and phone both pass their repo rows. */
export type TaskRepo = Pick<Repo, 'id'> &
  Partial<
    Pick<
      Repo,
      | 'kind'
      | 'upstream'
      | 'repoIcon'
      | 'gitRemoteIdentity'
      | 'connectionId'
      | 'executionHostId'
      | 'addedAt'
    >
  >

export type TaskProjectPickerGroup<T extends TaskRepo = Repo> = {
  projectKey: string
  repo: T
  sources: T[]
  /** Sources for the shown project's GitHub submodules, picked independently of it. */
  submodules?: T[]
}

// Keep unknown/offline identities eligible until probing proves no usable remote, so repos cannot vanish without explanation.
export function getTaskEligibleRepos<T extends TaskRepo>(repos: readonly T[]): T[] {
  return repos.filter(
    (repo) =>
      isGitRepoKind(repo) &&
      (hasProjectRemoteIdentity(repo) || isProjectRemoteIdentityPending(repo))
  )
}

export function getDefaultTaskRepoSelection(repos: readonly TaskRepo[]): Set<string> {
  const selectedByProject = new Map<string, TaskRepo>()
  for (const repo of repos) {
    const projectKey = getTaskRepoProjectKey(repo)
    const current = selectedByProject.get(projectKey)
    if (!current || compareDefaultTaskRepoCandidate(repo, current) < 0) {
      selectedByProject.set(projectKey, repo)
    }
  }
  return new Set([...selectedByProject.values()].map((repo) => repo.id))
}

export function getTaskProjectPickerGroups<T extends TaskRepo>(
  repos: readonly T[],
  preferredSelection: ReadonlySet<string> = new Set()
): TaskProjectPickerGroup<T>[] {
  const groupsByProject = new Map<string, TaskProjectPickerGroup<T>>()
  for (const repo of repos) {
    const projectKey = getTaskRepoProjectKey(repo)
    const current = groupsByProject.get(projectKey)
    if (!current) {
      groupsByProject.set(projectKey, { projectKey, repo, sources: [repo] })
      continue
    }
    current.sources.push(repo)
    if (compareTaskProjectPickerCandidate(repo, current.repo, preferredSelection) < 0) {
      current.repo = repo
    }
  }
  return [...groupsByProject.values()].map((group) => ({
    ...group,
    sources: [...group.sources].sort(compareDefaultTaskRepoCandidate)
  }))
}

export function normalizeTaskRepoSelection(
  repos: readonly TaskRepo[],
  selection: ReadonlySet<string>
): Set<string> {
  const selectedByProject = new Map<string, TaskRepo>()
  const selectedIds = new Set(selection)
  for (const repo of repos) {
    if (!selectedIds.has(repo.id)) {
      continue
    }
    const projectKey = getTaskRepoProjectKey(repo)
    const current = selectedByProject.get(projectKey)
    if (!current || compareDefaultTaskRepoCandidate(repo, current) < 0) {
      selectedByProject.set(projectKey, repo)
    }
  }
  if (selectedByProject.size === 0) {
    return getDefaultTaskRepoSelection(repos)
  }
  return new Set([...selectedByProject.values()].map((repo) => repo.id))
}

export function getTaskRepoProjectKey(repo: TaskRepo): string {
  return getProjectIdentityKey(repo)
}

function compareTaskProjectPickerCandidate(
  a: TaskRepo,
  b: TaskRepo,
  preferredSelection: ReadonlySet<string>
): number {
  const aPreferred = preferredSelection.has(a.id)
  const bPreferred = preferredSelection.has(b.id)
  if (aPreferred !== bPreferred) {
    return aPreferred ? -1 : 1
  }
  return compareDefaultTaskRepoCandidate(a, b)
}

function compareDefaultTaskRepoCandidate(a: TaskRepo, b: TaskRepo): number {
  // Prefer local checkout among host twins to avoid unexpected remote auth/network work on first load.
  const aLocal = getRepoExecutionHostId(a) === LOCAL_EXECUTION_HOST_ID
  const bLocal = getRepoExecutionHostId(b) === LOCAL_EXECUTION_HOST_ID
  if (aLocal !== bLocal) {
    return aLocal ? -1 : 1
  }
  return (a.addedAt ?? 0) - (b.addedAt ?? 0) || a.id.localeCompare(b.id)
}

/** Submodule sources other than those whose GitHub repo is also added as a project, which already lists it. */
export function getOfferedTaskSubmoduleRepos<T extends TaskRepo>(
  submodules: readonly T[],
  projects: readonly TaskRepo[]
): T[] {
  const projectKeys = new Set(projects.map(getTaskRepoProjectKey))
  return submodules.filter((submodule) => !projectKeys.has(getTaskRepoProjectKey(submodule)))
}

/** Lists each shown project's submodule sources under it. */
export function withTaskSubmoduleGroups<T extends TaskRepo>(
  groups: readonly TaskProjectPickerGroup<T>[],
  submodules: readonly T[]
): TaskProjectPickerGroup<T>[] {
  return groups.map((group) => {
    const hostId = getRepoExecutionHostId(group.repo)
    const own = submodules.filter(
      (submodule) =>
        parseTaskSubmoduleRepoId(submodule.id)?.parentRepoId === group.repo.id &&
        getRepoExecutionHostId(submodule) === hostId
    )
    return own.length > 0 ? { ...group, submodules: own } : group
  })
}

/** Normalizes picked projects as before; keeps picked submodules that are listed or whose project is not listed yet. */
export function normalizeTaskSourceSelection(
  projects: readonly TaskRepo[],
  submodules: readonly TaskRepo[],
  selection: ReadonlySet<string>,
  isListingPending: (parentRepoId: string) => boolean
): Set<string> {
  const projectIds = new Set(projects.map((repo) => repo.id))
  const listedIds = new Set(submodules.map((repo) => repo.id))
  const submoduleIds: string[] = []
  const projectSelection = new Set<string>()
  for (const id of selection) {
    const ref = parseTaskSubmoduleRepoId(id)
    if (!ref) {
      projectSelection.add(id)
    } else if (
      projectIds.has(ref.parentRepoId) &&
      (listedIds.has(id) || isListingPending(ref.parentRepoId))
    ) {
      submoduleIds.push(id)
    }
  }
  // Submodules alone are a valid pick; only an empty pick falls back to the default project.
  const keepsProject = projects.some((repo) => projectSelection.has(repo.id))
  const projectIdsKept =
    keepsProject || submoduleIds.length === 0
      ? normalizeTaskRepoSelection(projects, projectSelection)
      : []
  return new Set([...projectIdsKept, ...submoduleIds])
}

export function countSelectedTaskProjects(selection: ReadonlySet<string>): number {
  let count = 0
  for (const id of selection) {
    if (!isTaskSubmoduleRepoId(id)) {
      count += 1
    }
  }
  return count
}
