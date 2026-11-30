import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { ConfirmationDialogProvider } from '../../../dismiss/confirmation/confirmation-dialog'
import { RailPage, RailPageScroll } from '@/components/rail-page/RailPage'
import { RailPageToolbar } from '@/components/rail-page/RailPageToolbar'
import type { GitHubWorkItem } from '../../../../../../shared/github/work-items/work-item-types'
import type { ProviderCheckSummary } from '../../../../../../shared/github/pull-requests/pull-request-types'
import { parseTaskQuery } from '../../../../../../shared/work-items/task-query'
import { GITHUB_PR_TASK_GRID_CLASS } from '../../task-page-source-context'
import type { LinearIssue } from '../../../../../../shared/linear/issue-types'
import type { LinearTeam } from '../../../../../../shared/linear/workspace-types'
import { useAppStore } from '@/store'
import { linearIssueCacheKey, linearTeamsCacheKey } from '@/store/slices/linear/linear-cache'
import { TaskPageGitHubRows } from './Rows'
import { TaskPageGitHubGroupByMenu } from './GroupByMenu'
import {
  useTaskPageGitHubPRGrouping,
  useTaskPageGitHubPRListView
} from './use-task-page-github-pr-grouping'
import { useTaskPageGitHubPRTickets } from './use-task-page-github-pr-tickets'
import { saveGitHubPRListView, type GitHubPRListView } from './github-pr-list-view-storage'
import type { TaskPageGitHubRowsModel } from './task-page-github-rows-model'

// Synthetic data only: invented repo, people and titles.
const VIEWER = 'sample-viewer'
const OPEN_QUERY = parseTaskQuery('is:pr is:open')

const checks = (state: ProviderCheckSummary['state'], total = 6): ProviderCheckSummary => ({
  state,
  total,
  passed: state === 'success' ? total : total - 2,
  failed: state === 'failure' ? 2 : 0,
  pending: state === 'pending' ? 2 : 0,
  neutral: 0
})
const person = (login: string) => ({ login, name: null, avatarUrl: 'data:,' })

let nextNumber = 140
function pr(fields: Partial<GitHubWorkItem> & Pick<GitHubWorkItem, 'title'>): GitHubWorkItem {
  nextNumber -= 1
  return {
    id: `pr:${nextNumber}`,
    type: 'pr',
    number: nextNumber,
    state: 'open',
    url: `https://github.com/sample-org/sample-repo/pull/${nextNumber}`,
    labels: [],
    updatedAt: new Date(Date.now() - (140 - nextNumber) * 2_400_000).toISOString(),
    author: VIEWER,
    authorAvatarUrl: 'data:,',
    mergeable: 'MERGEABLE',
    reviewRequests: [],
    additions: 40 + nextNumber,
    deletions: 12,
    changedFiles: 3,
    repoId: 'fixture-repo',
    ...fields
  }
}

const SAMPLE_PRS: GitHubWorkItem[] = [
  pr({
    title: 'Add retry budget to the sync worker',
    reviewDecision: 'APPROVED',
    checksSummary: checks('success')
  }),
  pr({
    title: 'Show sync errors inline on the settings page',
    author: 'sample-teammate',
    reviewRequests: [person(VIEWER)],
    checksSummary: checks('success')
  }),
  pr({
    title: 'Cache avatar lookups per session',
    reviewDecision: 'CHANGES_REQUESTED',
    reviewRequests: [person('sample-reviewer')],
    checksSummary: checks('success')
  }),
  pr({
    title: 'Draft: rework the import wizard',
    state: 'draft',
    checksSummary: checks('success')
  }),
  pr({
    title: 'Move theme tokens into one file',
    reviewDecision: 'REVIEW_REQUIRED',
    reviewRequests: [person('sample-reviewer')],
    checksSummary: checks('success')
  }),
  pr({
    title: 'Fix keyboard focus in the command palette',
    author: 'sample-contributor',
    reviewRequests: [person(VIEWER)],
    checksSummary: checks('failure')
  }),
  pr({
    title: 'Rename the export menu items',
    mergeable: 'CONFLICTING',
    checksSummary: checks('success')
  }),
  pr({
    title: 'Bump the docs site generator',
    author: 'sample-teammate',
    checksSummary: checks('success')
  }),
  pr({ title: 'Split the large settings form', checksSummary: checks('pending') }),
  pr({
    title: 'Trim unused locale strings',
    reviewDecision: 'APPROVED',
    checksSummary: checks('success', 3)
  })
]

// Branches (and one title) naming tickets of two sample Linear teams; titles stay those of the lane fixtures.
const TICKET_FIELDS: Record<string, Partial<GitHubWorkItem>> = {
  'Add retry budget to the sync worker': { branchName: 'sample-viewer/eng-142-sync-retry-budget' },
  'Show sync errors inline on the settings page': {
    branchName: 'sample-teammate/eng-142-inline-sync-errors'
  },
  'Cache avatar lookups per session': { branchName: 'sample-viewer/eng-138-avatar-cache' },
  'Draft: rework the import wizard': { branchName: 'sample-viewer/eng-151-import-wizard' },
  'Move theme tokens into one file': { branchName: 'sample-viewer/des-27-theme-tokens' },
  'Fix keyboard focus in the command palette': { branchName: 'fix/palette-focus' },
  'Rename the export menu items': {
    branchName: 'sample-viewer/export-menu',
    title: '[DES-27] Rename the export menu items'
  },
  'Bump the docs site generator': { branchName: 'dependabot/npm_and_yarn/docs-gen-2.4.1' },
  'Split the large settings form': { branchName: 'sample-viewer/eng-138-settings-form' },
  'Trim unused locale strings': { branchName: 'chore/trim-locales' }
}
const SAMPLE_TICKET_PRS = SAMPLE_PRS.map((item) => ({ ...item, ...TICKET_FIELDS[item.title] }))

const WORKSPACE_ID = 'sample-workspace'
const SAMPLE_TEAMS: LinearTeam[] = [
  {
    id: 'team-eng',
    workspaceId: WORKSPACE_ID,
    name: 'Engineering',
    key: 'ENG',
    url: 'https://linear.app/sample-org/team/ENG/all'
  },
  {
    id: 'team-des',
    workspaceId: WORKSPACE_ID,
    name: 'Design',
    key: 'DES',
    url: 'https://linear.app/sample-org/team/DES/all'
  }
]
const ticket = (
  identifier: string,
  title: string,
  state: LinearIssue['state'],
  team: LinearTeam
): LinearIssue => ({
  id: `issue-${identifier}`,
  workspaceId: WORKSPACE_ID,
  identifier,
  title,
  url: `https://linear.app/sample-org/issue/${identifier}`,
  state,
  team: { id: team.id, name: team.name, key: team.key },
  labels: [],
  labelIds: [],
  priority: 0,
  updatedAt: new Date().toISOString()
})
const [ENG, DES] = SAMPLE_TEAMS
// ENG-151 is left unread: its header shows the key alone, as before a ticket loads.
const SAMPLE_TICKETS = [
  ticket(
    'ENG-142',
    'Make background sync resilient to flaky networks and slow proxies',
    { name: 'In Progress', type: 'started', color: '#f2c94c' },
    ENG
  ),
  ticket(
    'ENG-138',
    'Speed up the settings page',
    { name: 'In Review', type: 'started', color: '#0f783c' },
    ENG
  ),
  ticket(
    'DES-27',
    'Unify theme tokens across menus',
    { name: 'Todo', type: 'unstarted', color: '#95a2b3' },
    DES
  )
]
// The real ticket hook reads these through the Linear store, as it would after a fetch.
const LINEAR_STORE = {
  linearTeamCache: { [linearTeamsCacheKey('all')]: { data: SAMPLE_TEAMS, fetchedAt: Date.now() } },
  linearIssueCache: Object.fromEntries(
    SAMPLE_TICKETS.map((issue) => [
      linearIssueCacheKey(WORKSPACE_ID, issue.identifier),
      { data: issue, fetchedAt: Date.now() }
    ])
  )
}

const ROW_MODEL: Omit<
  TaskPageGitHubRowsModel,
  'githubListRows' | 'toggleGitHubPRLane' | 'toggleGitHubPRTicket' | 'githubPRTickets'
> = {
  repos: [],
  allWorktrees: [],
  selectedRepos: [],
  openGitHubDetailPage: () => {},
  githubWorkItemMutation: {
    run: async () => 'confirmed',
    isIntentPending: () => false,
    softHiddenItemKeys: new Set()
  },
  showGitHubTaskSkeletons: false,
  showPRManagementColumns: true,
  githubTaskGridClass: GITHUB_PR_TASK_GRID_CLASS,
  ensurePRChecksLoaded: () => {},
  handleUseWorkItem: () => {},
  handleOpenOrUseGitHubWorkItem: () => {},
  openLinearDetailPage: () => {}
}

// GitHub requested a team the viewer is on, not the viewer; the list read marks it.
const TEAM_REQUESTED_PR = pr({
  title: 'Add audit log export to the admin API',
  author: 'sample-contributor',
  reviewDecision: 'REVIEW_REQUIRED',
  reviewTeamRequests: ['sample-org/api-reviewers'],
  viewerTeamReviewRequested: true,
  checksSummary: checks('success')
})

const TICKET_UNAVAILABLE = { ticket: 'Connect Linear in Settings to group by ticket.' }

function PRListFrame({
  items = SAMPLE_PRS,
  linearConnected = true
}: {
  items?: GitHubWorkItem[]
  linearConnected?: boolean
}): React.JSX.Element {
  const { githubPRListView, setGitHubPRGroupBy, toggleGitHubPRLane, toggleGitHubPRTicket } =
    useTaskPageGitHubPRListView()
  const getCachedLinearTeams = useAppStore((s) => s.getCachedLinearTeams)
  const listLinearTeams = useAppStore((s) => s.listLinearTeams)
  const fetchLinearIssue = useAppStore((s) => s.fetchLinearIssue)
  const groupBy =
    githubPRListView.groupBy === 'ticket' && !linearConnected ? 'none' : githubPRListView.groupBy
  const tickets = useTaskPageGitHubPRTickets({
    enabled: groupBy === 'ticket',
    items,
    sourceContext: null,
    getCachedLinearTeams,
    listLinearTeams,
    fetchLinearIssue
  })
  const grouping = useTaskPageGitHubPRGrouping({
    view: githubPRListView,
    items,
    kind: 'prs',
    query: OPEN_QUERY,
    viewerLogin: VIEWER,
    repos: [],
    ticketKeyOf: tickets.githubPRTicketKeyOf
  })
  return (
    <ConfirmationDialogProvider>
      <div className="flex h-[866px]">
        <RailPage>
          <RailPageToolbar
            end={
              <TaskPageGitHubGroupByMenu
                value={groupBy}
                onValueChange={setGitHubPRGroupBy}
                unavailableReasons={linearConnected ? undefined : TICKET_UNAVAILABLE}
              />
            }
          />
          <RailPageScroll containerGutter className="overflow-auto scrollbar-sleek">
            <TaskPageGitHubRows
              model={{
                ...ROW_MODEL,
                githubListRows: grouping.githubListRows,
                toggleGitHubPRLane,
                toggleGitHubPRTicket,
                githubPRTickets: tickets.githubPRTickets
              }}
            />
          </RailPageScroll>
        </RailPage>
      </div>
    </ConfirmationDialogProvider>
  )
}

const view = (fields: Partial<GitHubPRListView>): GitHubPRListView => ({
  groupBy: 'none',
  collapsedLanes: [],
  collapsedTickets: [],
  ...fields
})

async function openGroupByMenu(frame: HTMLElement): Promise<void> {
  frame.querySelector<HTMLButtonElement>('button[aria-label^="Group by"]')?.dispatchEvent(
    new PointerEvent('pointerdown', {
      bubbles: true,
      cancelable: true,
      button: 0,
      pointerType: 'mouse'
    })
  )
  await new Promise((resolve) => setTimeout(resolve, 120))
}

export const lanes = defineFixture({
  width: 1240,
  setup: () => saveGitHubPRListView(view({ groupBy: 'lane' })),
  render: () => <PRListFrame />
})

export const collapsedLanes = defineFixture({
  width: 1240,
  setup: () => saveGitHubPRListView(view({ groupBy: 'lane', collapsedLanes: ['draft', 'other'] })),
  render: () => <PRListFrame />
})

export const narrow = defineFixture({
  width: 620,
  setup: () => saveGitHubPRListView(view({ groupBy: 'lane', collapsedLanes: ['other'] })),
  render: () => <PRListFrame />
})

export const ungrouped = defineFixture({
  width: 1240,
  setup: () => saveGitHubPRListView(view({})),
  render: () => <PRListFrame />
})

export const teamReview = defineFixture({
  width: 1240,
  setup: () =>
    saveGitHubPRListView(
      view({ groupBy: 'lane', collapsedLanes: ['ready_to_merge', 'waiting', 'draft', 'other'] })
    ),
  render: () => <PRListFrame items={[TEAM_REQUESTED_PR, ...SAMPLE_PRS]} />
})

export const groupByMenu = defineFixture({
  width: 1240,
  setup: () => saveGitHubPRListView(view({ groupBy: 'lane', collapsedLanes: ['draft', 'other'] })),
  render: () => <PRListFrame />,
  interact: openGroupByMenu
})

export const tickets = defineFixture({
  width: 1240,
  store: LINEAR_STORE,
  setup: () => saveGitHubPRListView(view({ groupBy: 'ticket' })),
  render: () => <PRListFrame items={SAMPLE_TICKET_PRS} />
})

export const collapsedTickets = defineFixture({
  width: 1240,
  store: LINEAR_STORE,
  setup: () =>
    saveGitHubPRListView(view({ groupBy: 'ticket', collapsedTickets: ['DES-27', 'no-ticket'] })),
  render: () => <PRListFrame items={SAMPLE_TICKET_PRS} />
})

export const ticketsNarrow = defineFixture({
  width: 620,
  store: LINEAR_STORE,
  setup: () => saveGitHubPRListView(view({ groupBy: 'ticket', collapsedTickets: ['no-ticket'] })),
  render: () => <PRListFrame items={SAMPLE_TICKET_PRS} />
})

export const ticketGroupByMenu = defineFixture({
  width: 1240,
  store: LINEAR_STORE,
  setup: () => saveGitHubPRListView(view({ groupBy: 'ticket', collapsedTickets: ['no-ticket'] })),
  render: () => <PRListFrame items={SAMPLE_TICKET_PRS} />,
  interact: openGroupByMenu
})

export const ticketWithoutLinear = defineFixture({
  width: 1240,
  setup: () => saveGitHubPRListView(view({ groupBy: 'ticket' })),
  render: () => <PRListFrame items={SAMPLE_TICKET_PRS} linearConnected={false} />,
  interact: openGroupByMenu
})
