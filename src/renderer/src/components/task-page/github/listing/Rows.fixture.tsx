import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { ConfirmationDialogProvider } from '../../../dismiss/confirmation/confirmation-dialog'
import { GITHUB_PR_TASK_GRID_CLASS, GITHUB_TASK_GRID_CLASS } from '../../task-page-source-context'
import type { TaskPageComposerActionsModel } from '../../use-task-page-composer-actions'
import type { GitHubWorkItem } from '../../../../../../shared/github/work-items/work-item-types'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import { taskSubmoduleRepoId } from '../../../../../../shared/work-items/task-submodule-source'
import { TaskPageGitHubRows } from './Rows'

// Synthetic data only: an invented workspace project whose real repos are submodules.
const workspace: Repo = {
  id: 'fixture-workspace',
  path: '/fixture/sample-workspace',
  displayName: 'sample-workspace',
  badgeColor: '#9333ea',
  addedAt: 0
}
const [app, infra] = ['app', 'infra'].map((name): Repo => ({
  id: taskSubmoduleRepoId(workspace.id, name),
  path: `${workspace.path}/${name}`,
  displayName: `sample-org/sample-${name}`,
  badgeColor: workspace.badgeColor,
  addedAt: 0,
  upstream: { owner: 'sample-org', repo: `sample-${name}` }
}))

const hoursAgo = (hours: number): string => new Date(Date.now() - hours * 3_600_000).toISOString()

function workItem(
  repo: Repo,
  type: GitHubWorkItem['type'],
  number: number,
  title: string,
  extra: Partial<GitHubWorkItem> = {}
): GitHubWorkItem {
  const slug = repo.upstream ? `${repo.upstream.owner}/${repo.upstream.repo}` : 'sample-org/sample'
  return {
    id: `${type}:${number}`,
    type,
    number,
    title,
    state: 'open',
    url: `https://github.com/${slug}/${type === 'pr' ? 'pull' : 'issues'}/${number}`,
    labels: [],
    updatedAt: hoursAgo(number % 9),
    createdAt: hoursAgo(number % 9),
    author: 'sample-teammate',
    authorAvatarUrl: 'data:,',
    ...(type === 'pr' && repo.upstream ? { prRepo: repo.upstream } : {}),
    repoId: repo.id,
    repoHostId: 'local',
    ...extra
  }
}

const pullRequests = [
  workItem(app, 'pr', 412, 'Retry webhook deliveries with backoff', {
    checksSummary: { state: 'success', total: 4, passed: 4, failed: 0, pending: 0, neutral: 0 }
  }),
  workItem(infra, 'pr', 87, 'Move staging buckets to the new region', { labels: ['infra'] }),
  workItem(workspace, 'pr', 12, 'Bump the app and infra submodules')
]

const issues = [
  workItem(app, 'issue', 405, 'Webhook retries give up after one attempt'),
  workItem(infra, 'issue', 81, 'Staging bucket names collide across regions'),
  workItem(workspace, 'issue', 9, 'Document how to update the submodules')
]

function List({ kind }: { kind: 'prs' | 'issues' }): React.JSX.Element {
  const prs = kind === 'prs'
  const fields = {
    repos: [workspace],
    submoduleRepos: [app, infra],
    selectedRepos: [workspace, app, infra],
    allWorktrees: [],
    showPRManagementColumns: prs,
    githubTaskGridClass: prs ? GITHUB_PR_TASK_GRID_CLASS : GITHUB_TASK_GRID_CLASS,
    openGitHubDetailPage: () => {},
    githubWorkItemMutation: {
      run: () => Promise.resolve('confirmed'),
      isIntentPending: () => false,
      softHiddenItemKeys: new Set<string>()
    },
    handleUseWorkItem: () => {},
    handleOpenOrUseGitHubWorkItem: () => {}
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the rows read only these fields; the handlers are never fired in a static fixture.
  const model = fields as unknown as TaskPageComposerActionsModel
  return (
    <ConfirmationDialogProvider>
      <div className="bg-background text-foreground">
        <TaskPageGitHubRows
          model={model}
          items={prs ? pullRequests : issues}
          hidden={false}
          loadChecks={() => {}}
        />
      </div>
    </ConfirmationDialogProvider>
  )
}

export const submodulePullRequests = defineFixture({
  width: 1180,
  render: () => <List kind="prs" />
})

export const submoduleIssues = defineFixture({
  width: 1180,
  render: () => <List kind="issues" />
})
