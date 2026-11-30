import { getRepoExecutionHostId } from '../execution-host/execution-host'
import type { GitHubRepositoryIdentity } from '../github/repositories/repository-identity'
import type { Repo } from '../repository/repo-types'

/** An initialized submodule of a project whose origin is on GitHub, offered as an extra Tasks source. */
export type TaskSubmoduleSource = {
  /** The `.gitmodules` path, relative to the project root. */
  path: string
  /** The submodule checkout on the project's host; its GitHub calls run there. */
  checkoutPath: string
  repository: GitHubRepositoryIdentity
}

export type TaskSubmoduleSourcesArgs = {
  repoPath: string
  repoId?: string | null
}

/** Bounds Git probes for repos that vendor many dependencies as submodules. */
export const MAX_TASK_SUBMODULE_SOURCES = 50

const TASK_SUBMODULE_REPO_ID_PREFIX = 'submodule:'

export type TaskSubmoduleRepoRef = { parentRepoId: string; submodulePath: string }

/** A submodule's own repo id: item ids are per-number, so sharing the parent's id would merge rows. */
export function taskSubmoduleRepoId(parentRepoId: string, submodulePath: string): string {
  return `${TASK_SUBMODULE_REPO_ID_PREFIX}${parentRepoId}:${submodulePath}`
}

export function parseTaskSubmoduleRepoId(
  repoId: string | null | undefined
): TaskSubmoduleRepoRef | null {
  if (!repoId?.startsWith(TASK_SUBMODULE_REPO_ID_PREFIX)) {
    return null
  }
  const rest = repoId.slice(TASK_SUBMODULE_REPO_ID_PREFIX.length)
  // Repo ids are UUIDs, so the first colon ends the parent id; the path may hold colons.
  const separator = rest.indexOf(':')
  if (separator <= 0 || separator === rest.length - 1) {
    return null
  }
  return { parentRepoId: rest.slice(0, separator), submodulePath: rest.slice(separator + 1) }
}

export function isTaskSubmoduleRepoId(repoId: string | null | undefined): boolean {
  return parseTaskSubmoduleRepoId(repoId) !== null
}

/** The project a submodule source belongs to, whose runtime, WSL distro and GitHub account it uses. */
export function findTaskSubmoduleParentRepo<
  T extends Pick<Repo, 'id' | 'connectionId' | 'executionHostId'>
>(repos: readonly T[], repo: Pick<Repo, 'id' | 'connectionId' | 'executionHostId'>): T | undefined {
  const ref = parseTaskSubmoduleRepoId(repo.id)
  const hostId = getRepoExecutionHostId(repo)
  return ref
    ? repos.find((row) => row.id === ref.parentRepoId && getRepoExecutionHostId(row) === hostId)
    : undefined
}
