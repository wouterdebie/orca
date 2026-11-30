import {
  GITHUB_PR_LANES,
  type GitHubPRLane
} from '../../../../../../shared/github/pull-requests/lanes/pull-request-lane'

export const GITHUB_PR_GROUP_BY_OPTIONS = ['none', 'lane', 'ticket'] as const
export type GitHubPRGroupBy = (typeof GITHUB_PR_GROUP_BY_OPTIONS)[number]

/** Fold id of the group for PRs that name no ticket; ticket keys always end in digits. */
export const GITHUB_PR_NO_TICKET_GROUP = 'no-ticket'
const TICKET_GROUP_SHAPE = /^[A-Z0-9][A-Z0-9_]*-\d+$/
// Ticket groups come and go, so keep only the most recent folds.
const MAX_COLLAPSED_TICKETS = 100

export type GitHubPRListView = {
  groupBy: GitHubPRGroupBy
  collapsedLanes: GitHubPRLane[]
  collapsedTickets: string[]
}

// Per-device layout like the Linear issue view; hosts never see it.
const STORAGE_KEY = 'orca.github.pr-list-view.v1'

export function isGitHubPRGroupBy(value: unknown): value is GitHubPRGroupBy {
  return GITHUB_PR_GROUP_BY_OPTIONS.some((option) => option === value)
}

function isTicketGroup(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    (value === GITHUB_PR_NO_TICKET_GROUP || TICKET_GROUP_SHAPE.test(value))
  )
}

function readGitHubPRListView(value: unknown): GitHubPRListView {
  if (typeof value !== 'object' || value === null) {
    return { groupBy: 'none', collapsedLanes: [], collapsedTickets: [] }
  }
  const groupBy = 'groupBy' in value && isGitHubPRGroupBy(value.groupBy) ? value.groupBy : 'none'
  const collapsed: unknown = 'collapsedLanes' in value ? value.collapsedLanes : undefined
  const tickets: unknown = 'collapsedTickets' in value ? value.collapsedTickets : undefined
  return {
    groupBy,
    collapsedLanes: Array.isArray(collapsed)
      ? GITHUB_PR_LANES.filter((lane) => collapsed.includes(lane))
      : [],
    collapsedTickets: Array.isArray(tickets)
      ? [...new Set(tickets.filter(isTicketGroup))].slice(-MAX_COLLAPSED_TICKETS)
      : []
  }
}

export function loadGitHubPRListView(): GitHubPRListView {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return readGitHubPRListView(raw ? JSON.parse(raw) : undefined)
  } catch {
    return readGitHubPRListView(undefined)
  }
}

export function saveGitHubPRListView(view: GitHubPRListView): void {
  try {
    // Drop all-default state so a later default change still reaches this device.
    if (
      view.groupBy === 'none' &&
      view.collapsedLanes.length === 0 &&
      view.collapsedTickets.length === 0
    ) {
      localStorage.removeItem(STORAGE_KEY)
      return
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(readGitHubPRListView(view)))
  } catch {
    // The live view stays usable when browser storage is unavailable or full.
  }
}
