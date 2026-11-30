import { useEffect, useMemo, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '@/store'
import '@/store/slices/linear/linear-issue-read'
import {
  consumeLinearIssueRead,
  type LinearIssueRead
} from '@/store/slices/linear/linear-issue-read-lifecycle'
import {
  getLinearTaskSourceScope,
  scopedLinearCacheKey
} from '@/store/slices/linear/linear-slice-scope'
import { linearIssueCacheKey } from '@/store/slices/linear/linear-cache'
import type { LinearSlice } from '@/store/slices/linear/linear-slice-contract'
import type { GitHubWorkItem } from '../../../../../../shared/github/work-items/work-item-types'
import type { LinearIssue } from '../../../../../../shared/linear/issue-types'
import type { LinearTeam } from '../../../../../../shared/linear/workspace-types'
import type { TaskSourceContext } from '../../../../../../shared/work-items/task-source-context'
import {
  buildLinearIssueUrl,
  getLinearOrganizationUrlKeyFromIssueUrl
} from '../../../../../../shared/linear/links'
import { PrioritySemaphore } from '../../../../../../shared/concurrency/priority-semaphore'
import {
  createPullRequestTicketKeyMatcher,
  type PullRequestTicketKeyMatcher
} from '../../../../../../shared/github/pull-requests/tickets/pull-request-ticket-key'

/** A ticket group's header data: the issue once read, and where to open it before that. */
export type GitHubPRTicket = { issue: LinearIssue | null; url: string | null }

// Titles and states change slowly; one read per ticket per window keeps Linear's hourly budget for the views being read.
const TICKET_REREAD_MS = 5 * 60_000
// Leave most of main's shared Linear request slots to the views the user is reading.
const ticketReads = new PrioritySemaphore(2)
const lastTicketReadAt = new Map<string, number>()

function ticketTeamKey(ticketKey: string): string {
  return ticketKey.slice(0, ticketKey.lastIndexOf('-'))
}

async function readTicketIntoCache(read: () => LinearIssueRead<LinearIssue | null>): Promise<void> {
  const release = await ticketReads.acquire(0)
  try {
    await consumeLinearIssueRead(read())
  } finally {
    release()
  }
}

function forgetOldTicketReads(now: number): void {
  for (const [cacheKey, readAt] of lastTicketReadAt) {
    if (now - readAt >= TICKET_REREAD_MS) {
      lastTicketReadAt.delete(cacheKey)
    }
  }
}

/** Ticket keys of the connected Linear teams in the listed PRs, and each ticket's title and state, read once per key through the Linear store. */
export function useTaskPageGitHubPRTickets(args: {
  enabled: boolean
  items: readonly GitHubWorkItem[]
  sourceContext: TaskSourceContext | null
  getCachedLinearTeams: LinearSlice['getCachedLinearTeams']
  listLinearTeams: LinearSlice['listLinearTeams']
  fetchLinearIssue: LinearSlice['fetchLinearIssue']
}): {
  githubPRTicketKeyOf: PullRequestTicketKeyMatcher | null
  githubPRTickets: ReadonlyMap<string, GitHubPRTicket>
} {
  const { enabled, items, sourceContext, getCachedLinearTeams, listLinearTeams, fetchLinearIssue } =
    args
  const [teams, setTeams] = useState<readonly LinearTeam[] | null>(null)
  useEffect(() => {
    if (!enabled) {
      return
    }
    let cancelled = false
    // Every connected workspace: a PR may name a ticket outside the workspace Tasks shows.
    setTeams(getCachedLinearTeams('all', { sourceContext }))
    void listLinearTeams('all', { sourceContext })
      .then((next) => {
        if (!cancelled) {
          setTeams(next)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [enabled, getCachedLinearTeams, listLinearTeams, sourceContext])

  const teamsByKey = useMemo(
    () => new Map((enabled ? (teams ?? []) : []).map((team) => [team.key.toUpperCase(), team])),
    [enabled, teams]
  )
  const githubPRTicketKeyOf = useMemo(
    () => (enabled && teams ? createPullRequestTicketKeyMatcher(teamsByKey.keys()) : null),
    [enabled, teams, teamsByKey]
  )
  const ticketKeys = useMemo(() => {
    if (!githubPRTicketKeyOf) {
      return []
    }
    const keys = new Set<string>()
    for (const item of items) {
      const key = githubPRTicketKeyOf(item)
      if (key) {
        keys.add(key)
      }
    }
    return [...keys]
  }, [githubPRTicketKeyOf, items])

  // The same entries fetchLinearIssue writes for this source; a null source reads the unprefixed default cache.
  const ticketCacheKeys = useMemo(() => {
    const scope = sourceContext ? getLinearTaskSourceScope(sourceContext) : null
    return ticketKeys.map((key) => {
      const cacheKey = linearIssueCacheKey(teamsByKey.get(ticketTeamKey(key))?.workspaceId, key)
      return scope ? scopedLinearCacheKey(scope, cacheKey) : cacheKey
    })
  }, [sourceContext, teamsByKey, ticketKeys])
  const cachedIssues = useAppStore(
    useShallow((s) => ticketCacheKeys.map((cacheKey) => s.linearIssueCache[cacheKey]?.data ?? null))
  )

  // Runs on every list refresh, but only keys without a fresh entry or a recent read go out.
  useEffect(() => {
    const now = Date.now()
    forgetOldTicketReads(now)
    const cache = useAppStore.getState().linearIssueCache
    ticketKeys.forEach((key, index) => {
      const cacheKey = ticketCacheKeys[index]
      const cached = cache[cacheKey]
      if ((cached && now - cached.fetchedAt < TICKET_REREAD_MS) || lastTicketReadAt.has(cacheKey)) {
        return
      }
      lastTicketReadAt.set(cacheKey, now)
      const workspaceId = teamsByKey.get(ticketTeamKey(key))?.workspaceId ?? null
      // Not aborted on unmount: a finished read fills the store cache the next visit shows.
      void readTicketIntoCache(() => fetchLinearIssue(key, workspaceId, { sourceContext })).catch(
        () => {}
      )
    })
  }, [fetchLinearIssue, sourceContext, teamsByKey, ticketCacheKeys, ticketKeys])

  const githubPRTickets = useMemo(
    () =>
      new Map(
        ticketKeys.map((key, index): [string, GitHubPRTicket] => {
          const issue = cachedIssues[index] ?? null
          const team = teamsByKey.get(ticketTeamKey(key))
          return [
            key,
            {
              issue,
              url:
                issue?.url ??
                buildLinearIssueUrl({
                  identifier: key,
                  organizationUrlKey: getLinearOrganizationUrlKeyFromIssueUrl(team?.url)
                })
            }
          ]
        })
      ),
    [cachedIssues, teamsByKey, ticketKeys]
  )
  return { githubPRTicketKeyOf, githubPRTickets }
}
