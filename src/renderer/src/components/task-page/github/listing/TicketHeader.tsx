import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import {
  getLinearStateMarkerStyle,
  getLinearStatePillStyle
} from '@/components/task-page/linear/issues/linear-state-pill-style'
import { TaskPageGitHubGroupHeader } from './GroupHeader'
import { GITHUB_PR_NO_TICKET_GROUP } from './github-pr-list-view-storage'
import type { GitHubPRTicket } from './use-task-page-github-pr-tickets'

export function TaskPageGitHubTicketHeader({
  ticketKey,
  ticket,
  count,
  collapsed,
  gridClass,
  onToggle,
  onOpen
}: {
  /** Null heads the PRs that name no ticket. */
  ticketKey: string | null
  ticket: GitHubPRTicket | undefined
  count: number
  collapsed: boolean
  gridClass: string
  onToggle: (ticketKey: string | null) => void
  onOpen: (ticket: GitHubPRTicket, event: React.MouseEvent) => void
}): React.JSX.Element {
  const t = useTranslate()
  const issue = ticket?.issue ?? null
  const keyClass = 'shrink-0 font-mono text-xs text-muted-foreground'
  return (
    <TaskPageGitHubGroupHeader
      groupId={ticketKey ?? GITHUB_PR_NO_TICKET_GROUP}
      count={count}
      collapsed={collapsed}
      gridClass={gridClass}
      onToggle={() => onToggle(ticketKey)}
    >
      {ticketKey === null ? (
        <span className="text-[13px] font-medium text-foreground">
          {t('auto.components.TaskPage.prNoTicket', 'No ticket')}
        </span>
      ) : (
        <>
          {ticket && (ticket.issue || ticket.url) ? (
            <button
              type="button"
              aria-label={t('auto.components.TaskPage.prOpenTicket', 'Open {{key}}', {
                key: ticketKey
              })}
              onClick={(event) => {
                event.stopPropagation()
                onOpen(ticket, event)
              }}
              className={cn(
                keyClass,
                'cursor-pointer rounded-sm underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50'
              )}
            >
              {ticketKey}
            </button>
          ) : (
            <span className={keyClass}>{ticketKey}</span>
          )}
          {issue ? (
            <>
              <span className="min-w-0 truncate text-[13px] font-medium text-foreground">
                {issue.title}
              </span>
              <span
                className="inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 text-2xs font-medium"
                style={getLinearStatePillStyle(issue.state.color)}
              >
                <span
                  aria-hidden="true"
                  className="size-1.5 shrink-0 rounded-full"
                  style={getLinearStateMarkerStyle(issue.state.color)}
                />
                {issue.state.name}
              </span>
            </>
          ) : null}
        </>
      )}
    </TaskPageGitHubGroupHeader>
  )
}
