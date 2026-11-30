export type SearchQueryToken = {
  value: string
  raw: string
}

export function tokenizeSearchQueryWithRaw(rawQuery: string): SearchQueryToken[] {
  const tokens: SearchQueryToken[] = []
  let value = ''
  let raw = ''
  let quote: '"' | "'" | null = null

  const flush = (): void => {
    if (value || raw) {
      tokens.push({ value, raw })
      value = ''
      raw = ''
    }
  }

  for (let i = 0; i < rawQuery.length; i += 1) {
    const char = rawQuery[i]
    if (/\s/.test(char) && quote === null) {
      flush()
      continue
    }
    raw += char
    // Why: an apostrophe inside a word (won't-fix, don't) is text, not an opening quote.
    const opensQuote =
      char === '"' || (char === "'" && !/[\p{L}\p{N}]/u.test(rawQuery[i - 1] ?? ''))
    if (opensQuote && quote === null) {
      quote = char
      continue
    }
    if (char === quote) {
      quote = null
      continue
    }
    value += char
  }
  flush()
  return tokens
}

const GROUP_OPENER = /^\((author|review-requested):([^\s()"']+)$/i
const GROUP_CLOSER = /^(author|review-requested):([^\s()"']+)\)$/i

export function authorOrReviewRequestedGroup(login: string): string {
  return `(author:${login} OR review-requested:${login})`
}

/** The login of an `(author:X OR review-requested:X)` group starting at `index`, in either order. */
export function readAuthorOrReviewRequestedGroup(
  tokens: readonly SearchQueryToken[],
  index: number
): string | null {
  const opener = GROUP_OPENER.exec(tokens[index]?.raw ?? '')
  const closer = GROUP_CLOSER.exec(tokens[index + 2]?.raw ?? '')
  if (!opener || !closer || tokens[index + 1]?.raw !== 'OR') {
    return null
  }
  const sameLogin = opener[2].toLowerCase() === closer[2].toLowerCase()
  return sameLogin && opener[1].toLowerCase() !== closer[1].toLowerCase() ? opener[2] : null
}
