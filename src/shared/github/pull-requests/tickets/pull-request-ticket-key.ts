export type PullRequestTicketSource = { branchName?: string | null; title: string }

/** Returns the ticket key a pull request names, or null. */
export type PullRequestTicketKeyMatcher = (pr: PullRequestTicketSource) => string | null

const TICKET_PREFIX_SHAPE = /^[A-Z0-9][A-Z0-9_]*$/

/**
 * Matches `PREFIX-123` for the given prefixes only (e.g. connected Linear team keys), in the
 * branch name first and then the title, case-insensitively and never inside a longer word,
 * number or version (`eng-1.2.3`).
 */
export function createPullRequestTicketKeyMatcher(
  ticketPrefixes: Iterable<string>
): PullRequestTicketKeyMatcher {
  const prefixes = [...new Set([...ticketPrefixes].map((prefix) => prefix.trim().toUpperCase()))]
    .filter((prefix) => TICKET_PREFIX_SHAPE.test(prefix))
    .sort((a, b) => b.length - a.length)
  if (prefixes.length === 0) {
    return () => null
  }
  const pattern = new RegExp(
    `(?<![A-Za-z0-9])(${prefixes.join('|')})-([1-9]\\d{0,8})(?![A-Za-z0-9]|\\.\\d)`,
    'i'
  )
  return ({ branchName, title }) => {
    for (const text of [branchName, title]) {
      const match = text ? pattern.exec(text) : null
      if (match) {
        return `${match[1].toUpperCase()}-${match[2]}`
      }
    }
    return null
  }
}
