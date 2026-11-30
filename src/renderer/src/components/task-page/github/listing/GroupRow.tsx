import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { getGitHubPRLaneLabels } from '../../task-page-localized-options'
import { TaskPageGitHubGroupHeader } from './GroupHeader'
import { TaskPageGitHubTicketHeader } from './TicketHeader'
import type { TaskPageGitHubRowsModel } from './task-page-github-rows-model'
import type { TaskPageGitHubGroupHeadingRow } from './use-task-page-github-pr-grouping'

/** The heading of a lane or ticket group in the PR list. */
export function TaskPageGitHubGroupRow({
  row,
  model
}: {
  row: TaskPageGitHubGroupHeadingRow
  model: Pick<
    TaskPageGitHubRowsModel,
    | 'githubTaskGridClass'
    | 'toggleGitHubPRLane'
    | 'toggleGitHubPRTicket'
    | 'githubPRTickets'
    | 'openLinearDetailPage'
  >
}): React.JSX.Element {
  const { githubTaskGridClass, toggleGitHubPRLane, toggleGitHubPRTicket } = model
  if (row.type === 'lane') {
    return (
      <TaskPageGitHubGroupHeader
        groupId={row.lane}
        count={row.count}
        collapsed={row.collapsed}
        gridClass={githubTaskGridClass}
        onToggle={() => toggleGitHubPRLane(row.lane)}
      >
        <span className="text-[13px] font-medium text-foreground">
          {getGitHubPRLaneLabels()[row.lane]}
        </span>
      </TaskPageGitHubGroupHeader>
    )
  }
  return (
    <TaskPageGitHubTicketHeader
      ticketKey={row.ticketKey}
      ticket={row.ticketKey ? model.githubPRTickets.get(row.ticketKey) : undefined}
      count={row.count}
      collapsed={row.collapsed}
      gridClass={githubTaskGridClass}
      onToggle={toggleGitHubPRTicket}
      onOpen={(ticket, event) => {
        // Like the Linear list: in Orca once read, else on linear.app.
        if (ticket.issue) {
          model.openLinearDetailPage(ticket.issue)
        } else if (ticket.url) {
          openAppHttpLink(ticket.url, { event })
        }
      }}
    />
  )
}
