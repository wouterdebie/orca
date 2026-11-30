import { useCallback, useEffect, useMemo, useState } from 'react'
import type { GitHubWorkItem } from '../../../../../../shared/github/work-items/work-item-types'
import type { GitHubTaskKind } from '../../../../../../shared/work-items/task-github-search'
import type { ParsedTaskQuery } from '../../../../../../shared/work-items/task-query'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import {
  GITHUB_PR_LANES,
  resolveGitHubPRLane,
  type GitHubPRLane
} from '../../../../../../shared/github/pull-requests/lanes/pull-request-lane'
import type { PullRequestTicketKeyMatcher } from '../../../../../../shared/github/pull-requests/tickets/pull-request-ticket-key'
import { getWorkItemRepo } from '@/lib/work-items/work-item-repo-row'
import { getTaskPageRepoSourceContext } from '@/lib/work-items/task-repo-source-context'
import { shouldSkipLocalViewerQualifiers } from '../mutations/useTaskPageGitHubWorkItemMutation'
import { isOnlyMeAuthor } from './task-page-pr-chips'
import {
  GITHUB_PR_NO_TICKET_GROUP,
  loadGitHubPRListView,
  saveGitHubPRListView,
  type GitHubPRGroupBy,
  type GitHubPRListView
} from './github-pr-list-view-storage'

export type TaskPageGitHubListRow =
  | { type: 'lane'; lane: GitHubPRLane; count: number; collapsed: boolean }
  /** `ticketKey` null is the group of PRs that name no ticket. */
  | { type: 'ticket'; ticketKey: string | null; count: number; collapsed: boolean }
  | { type: 'item'; item: GitHubWorkItem }

export type TaskPageGitHubGroupHeadingRow = Exclude<TaskPageGitHubListRow, { type: 'item' }>

export type GitHubPRLaneAssignment = { item: GitHubWorkItem; lane: GitHubPRLane }

// The author's lanes depend on checks; the others are settled by who the viewer is.
const CHECK_DEPENDENT_LANES: ReadonlySet<GitHubPRLane> = new Set([
  'needs_attention',
  'ready_to_merge',
  'waiting'
])

/** Items per group, groups in order of their first item; items keep the list's order. */
function groupItems<K>(entries: Iterable<readonly [K, GitHubWorkItem]>): Map<K, GitHubWorkItem[]> {
  const groups = new Map<K, GitHubWorkItem[]>()
  for (const [group, item] of entries) {
    const items = groups.get(group)
    if (items) {
      items.push(item)
    } else {
      groups.set(group, [item])
    }
  }
  return groups
}

/** Each group's header, followed by its rows unless the group is collapsed. */
function buildTaskPageGitHubGroupRows(
  groups: readonly { header: TaskPageGitHubGroupHeadingRow; items: readonly GitHubWorkItem[] }[]
): TaskPageGitHubListRow[] {
  return groups.flatMap(({ header, items }): TaskPageGitHubListRow[] => [
    header,
    ...(header.collapsed ? [] : items.map((item) => ({ type: 'item' as const, item })))
  ])
}

/** Lane headers in lane order; empty lanes are left out. */
export function buildTaskPageGitHubLaneRows(
  assignments: readonly GitHubPRLaneAssignment[],
  collapsedLanes: ReadonlySet<GitHubPRLane>
): TaskPageGitHubListRow[] {
  const byLane = groupItems(assignments.map(({ item, lane }) => [lane, item] as const))
  return buildTaskPageGitHubGroupRows(
    GITHUB_PR_LANES.flatMap((lane) => {
      const items = byLane.get(lane)
      return items
        ? [
            {
              header: {
                type: 'lane',
                lane,
                count: items.length,
                collapsed: collapsedLanes.has(lane)
              },
              items
            }
          ]
        : []
    })
  )
}

/** One group per ticket, in the order of each ticket's first PR, then the PRs with no ticket. */
function buildTaskPageGitHubTicketRows(
  items: readonly GitHubWorkItem[],
  ticketKeyOf: PullRequestTicketKeyMatcher,
  collapsedTickets: ReadonlySet<string>
): TaskPageGitHubListRow[] {
  const byTicket = groupItems(items.map((item) => [ticketKeyOf(item), item] as const))
  const order = [...byTicket.keys()].sort((a, b) => Number(a === null) - Number(b === null))
  return buildTaskPageGitHubGroupRows(
    order.map((ticketKey) => {
      const ticketItems = byTicket.get(ticketKey) ?? []
      return {
        header: {
          type: 'ticket',
          ticketKey,
          count: ticketItems.length,
          collapsed: collapsedTickets.has(ticketKey ?? GITHUB_PR_NO_TICKET_GROUP)
        },
        items: ticketItems
      }
    })
  )
}

function toggleEntry<T>(entries: readonly T[], entry: T): T[] {
  return entries.includes(entry)
    ? entries.filter((current) => current !== entry)
    : [...entries, entry]
}

/** The PR list's grouping and folded groups, kept per device. */
export function useTaskPageGitHubPRListView() {
  const [view, setView] = useState(loadGitHubPRListView)
  useEffect(() => saveGitHubPRListView(view), [view])
  const setGitHubPRGroupBy = useCallback((groupBy: GitHubPRGroupBy) => {
    setView((current) => ({ ...current, groupBy }))
  }, [])
  const toggleGitHubPRLane = useCallback((lane: GitHubPRLane) => {
    setView((current) => ({
      ...current,
      collapsedLanes: toggleEntry(current.collapsedLanes, lane)
    }))
  }, [])
  const toggleGitHubPRTicket = useCallback((ticketKey: string | null) => {
    setView((current) => ({
      ...current,
      collapsedTickets: toggleEntry(
        current.collapsedTickets,
        ticketKey ?? GITHUB_PR_NO_TICKET_GROUP
      )
    }))
  }, [])
  return {
    githubPRListView: view,
    setGitHubPRGroupBy,
    toggleGitHubPRLane,
    toggleGitHubPRTicket
  }
}

export function useTaskPageGitHubPRGrouping(args: {
  view: GitHubPRListView
  items: GitHubWorkItem[]
  kind: GitHubTaskKind
  query: ParsedTaskQuery
  viewerLogin: string | null
  repos: readonly Repo[]
  /** Null until ticket keys are known (Linear connected and its teams loaded). */
  ticketKeyOf: PullRequestTicketKeyMatcher | null
}) {
  const { view, items, kind, query, viewerLogin, repos, ticketKeyOf } = args
  const groupBy = kind === 'prs' ? view.groupBy : 'none'
  const laneAssignments = useMemo((): GitHubPRLaneAssignment[] | null => {
    if (groupBy !== 'lane') {
      return null
    }
    // GitHub resolves @me per host, so these queries prove the relation even where the local login does not apply.
    const authorsAreViewer = isOnlyMeAuthor(query)
    const reviewRequestedFromViewer = query.reviewRequested?.trim().toLowerCase() === '@me'
    return items.map((item) => {
      const repo = getWorkItemRepo(repos, item)
      const sourceContext = getTaskPageRepoSourceContext(repo, 'github')
      // A repo bound to its own GitHub account reads as that login, not the global `gh` one.
      const login = shouldSkipLocalViewerQualifiers(sourceContext)
        ? null
        : (repo?.ghAccount?.user ?? viewerLogin)
      return {
        item,
        lane: resolveGitHubPRLane(item, { login, authorsAreViewer, reviewRequestedFromViewer })
      }
    })
  }, [groupBy, items, query, repos, viewerLogin])
  const collapsedLanes = useMemo(() => new Set(view.collapsedLanes), [view.collapsedLanes])
  const collapsedTickets = useMemo(() => new Set(view.collapsedTickets), [view.collapsedTickets])
  const githubListRows = useMemo((): TaskPageGitHubListRow[] => {
    if (laneAssignments) {
      return buildTaskPageGitHubLaneRows(laneAssignments, collapsedLanes)
    }
    if (groupBy === 'ticket' && ticketKeyOf) {
      return buildTaskPageGitHubTicketRows(items, ticketKeyOf, collapsedTickets)
    }
    return items.map((item) => ({ type: 'item', item }))
  }, [collapsedLanes, collapsedTickets, groupBy, items, laneAssignments, ticketKeyOf])
  // The eager check budget goes to the author's PRs first, so their lanes settle even while collapsed.
  const githubPRCheckPriorityItems = useMemo(
    () =>
      laneAssignments
        ? [
            ...laneAssignments.filter(({ lane }) => CHECK_DEPENDENT_LANES.has(lane)),
            ...laneAssignments.filter(({ lane }) => !CHECK_DEPENDENT_LANES.has(lane))
          ].map(({ item }) => item)
        : items,
    [laneAssignments, items]
  )
  return { githubListRows, githubPRCheckPriorityItems }
}
