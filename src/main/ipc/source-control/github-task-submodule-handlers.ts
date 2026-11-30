import { ipcMain } from 'electron'
import type { IpcHandleRegistrar } from '../lazy-ipc-handle-group'
import type { Store } from '../../persistence/loading-store/store'
import type { TaskSubmoduleSourcesArgs } from '../../../shared/work-items/task-submodule-source'
import { listTaskSubmoduleSources } from '../../github/work-items/task-submodule-sources'
import {
  assertRegisteredGitHubRepo,
  getGitHubLocalGitOptionArgs,
  readGitHubRepoUnlessWslStopped
} from './github-repo-routing'

export function registerGitHubTaskSubmoduleHandlers(
  store: Store,
  ipc: IpcHandleRegistrar = ipcMain
): void {
  ipc.handle('gh:listTaskSubmoduleSources', (_event, args: TaskSubmoduleSourcesArgs) => {
    const repo = assertRegisteredGitHubRepo(args, store)
    // Listing runs for every project when Tasks opens: a background read (E9).
    return readGitHubRepoUnlessWslStopped(store, repo, () =>
      listTaskSubmoduleSources(repo, getGitHubLocalGitOptionArgs(store, repo)[0])
    )
  })
}
