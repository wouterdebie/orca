import { getRepoExecutionHostId } from '../../../shared/execution-host/execution-host'
import { mapWithConcurrency } from '../../../shared/concurrency/map-with-concurrency'
import type { Repo } from '../../../shared/repository/repo-types'
import {
  isTaskSubmoduleRepoId,
  MAX_TASK_SUBMODULE_SOURCES,
  taskSubmoduleRepoId,
  type TaskSubmoduleRepoRef,
  type TaskSubmoduleSource
} from '../../../shared/work-items/task-submodule-source'
import { gitExecFileAsync } from '../../git/command-runner/git-exec-file'
import { gitOptionalLocksDisabledEnv } from '../../git/command-runner/git-environment/git-process-env'
import {
  gitOptionsForWorktree,
  type GitRuntimeOptions
} from '../../git/command-runner/git-runtime-options'
import {
  listSubmodulePaths,
  resolveSubmoduleWorktreePath
} from '../../git/source-control/submodules/submodule-paths'
import { readGitlinkOidFromIndex } from '../../git/source-control/submodules/submodule-gitlink-oid'
import { getOriginGitHubApiRepository } from '../repositories/github-api-repository-remote-probe'
import type { LocalGitExecOptions } from '../repositories/github-repository-identity'

const SUBMODULE_PROBE_CONCURRENCY = 4
const MAX_LISTED_PROJECTS = 256

// Main serves only checkouts it listed itself, never a path a caller names.
const listedCheckouts = new Map<string, Map<string, string>>()

function listedProjectKey(parent: Repo): string {
  return JSON.stringify([getRepoExecutionHostId(parent), parent.id, parent.path])
}

function rememberListedCheckouts(parent: Repo, sources: readonly TaskSubmoduleSource[]): void {
  const key = listedProjectKey(parent)
  listedCheckouts.delete(key)
  listedCheckouts.set(key, new Map(sources.map((source) => [source.path, source.checkoutPath])))
  while (listedCheckouts.size > MAX_LISTED_PROJECTS) {
    const oldest = listedCheckouts.keys().next().value
    if (oldest === undefined) {
      break
    }
    listedCheckouts.delete(oldest)
  }
}

function gitRuntimeOptions(localGitOptions: LocalGitExecOptions): GitRuntimeOptions {
  return localGitOptions.wslDistro ? { wslDistro: localGitOptions.wslDistro } : {}
}

// An uninitialized submodule is an empty folder that Git resolves to the parent, so its prefix is not empty.
async function isInitializedCheckout(
  checkoutPath: string,
  options: GitRuntimeOptions
): Promise<boolean> {
  try {
    const { stdout } = await gitExecFileAsync(
      ['rev-parse', '--is-inside-work-tree', '--show-prefix'],
      { ...gitOptionsForWorktree(checkoutPath, options), env: gitOptionalLocksDisabledEnv() }
    )
    const [insideWorkTree, prefix = ''] = stdout.split(/\r?\n/)
    return insideWorkTree?.trim() === 'true' && prefix.trim() === ''
  } catch {
    return false
  }
}

async function readTaskSubmoduleSource(
  parentPath: string,
  submodulePath: string,
  localGitOptions: LocalGitExecOptions
): Promise<TaskSubmoduleSource | null> {
  let checkoutPath: string
  try {
    checkoutPath = resolveSubmoduleWorktreePath(parentPath, submodulePath)
  } catch {
    return null
  }
  const options = gitRuntimeOptions(localGitOptions)
  // Only gitlinks: a .gitmodules entry can name any folder of the parent.
  if (!(await readGitlinkOidFromIndex(parentPath, submodulePath, options))) {
    return null
  }
  if (!(await isInitializedCheckout(checkoutPath, options))) {
    return null
  }
  const repository = await getOriginGitHubApiRepository(checkoutPath, null, localGitOptions).catch(
    () => null
  )
  return repository ? { path: submodulePath, checkoutPath, repository } : null
}

/** A project's initialized, GitHub-backed submodules one level deep, remembered as servable checkouts. */
export async function listTaskSubmoduleSources(
  parent: Repo,
  localGitOptions: LocalGitExecOptions = {}
): Promise<TaskSubmoduleSource[]> {
  if (isTaskSubmoduleRepoId(parent.id)) {
    return []
  }
  const paths = await listSubmodulePaths(parent.path, gitRuntimeOptions(localGitOptions))
  const sources = await mapWithConcurrency(
    paths.slice(0, MAX_TASK_SUBMODULE_SOURCES),
    SUBMODULE_PROBE_CONCURRENCY,
    (submodulePath) => readTaskSubmoduleSource(parent.path, submodulePath, localGitOptions)
  )
  const listed = sources.filter((source): source is TaskSubmoduleSource => source !== null)
  rememberListedCheckouts(parent, listed)
  return listed
}

function taskSubmoduleRepo(parent: Repo, submodulePath: string, checkoutPath: string): Repo {
  return {
    ...parent,
    id: taskSubmoduleRepoId(parent.id, submodulePath),
    path: checkoutPath,
    displayName: submodulePath,
    // The parent's remotes and issue source say nothing about the submodule's.
    upstream: undefined,
    issueSourcePreference: undefined,
    gitRemoteIdentity: undefined
  }
}

/** A submodule repo for each registered parent row whose listing included it. */
export function listedTaskSubmoduleRepos(
  repos: readonly Repo[],
  ref: TaskSubmoduleRepoRef
): Repo[] {
  return repos.flatMap((row) => {
    if (row.id !== ref.parentRepoId) {
      return []
    }
    const checkoutPath = listedCheckouts.get(listedProjectKey(row))?.get(ref.submodulePath)
    return checkoutPath ? [taskSubmoduleRepo(row, ref.submodulePath, checkoutPath)] : []
  })
}

/** Resolve on a host that may have restarted since the client listed: list the parent once more. */
export async function resolveTaskSubmoduleRepo(
  parent: Repo,
  submodulePath: string,
  localGitOptions: LocalGitExecOptions
): Promise<Repo> {
  const ref = { parentRepoId: parent.id, submodulePath }
  const listed = listedTaskSubmoduleRepos([parent], ref)[0]
  if (listed) {
    return listed
  }
  await listTaskSubmoduleSources(parent, localGitOptions)
  const relisted = listedTaskSubmoduleRepos([parent], ref)[0]
  if (!relisted) {
    throw new Error('repo_not_found')
  }
  return relisted
}
