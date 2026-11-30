import { expect, it } from 'vitest'
import {
  createPullRequestTicketKeyMatcher,
  type PullRequestTicketSource
} from './pull-request-ticket-key'

it('finds only connected ticket keys, branch name first, as whole words', () => {
  const match = createPullRequestTicketKeyMatcher(['ENG', 'ops', 'EN'])
  const cases: [PullRequestTicketSource, string | null][] = [
    // Linear's suggested branch names.
    [{ branchName: 'someone/eng-123-short-title', title: 'Short title' }, 'ENG-123'],
    [{ branchName: 'eng-7', title: 'Fix' }, 'ENG-7'],
    [{ branchName: 'feature/OPS-42_retry', title: 'Retry' }, 'OPS-42'],
    // The branch wins over the title.
    [{ branchName: 'someone/eng-1-a', title: 'OPS-2: b' }, 'ENG-1'],
    // Titles, when the branch names no key.
    [{ branchName: 'main-fix', title: 'ENG-123: Fix sync' }, 'ENG-123'],
    [{ branchName: null, title: '[en-45] Fix sync' }, 'EN-45'],
    [{ title: 'Fix sync (ops-9).' }, 'OPS-9'],
    // Prefixes that aren't connected never count.
    [{ branchName: 'fix/http-200', title: 'Handle HTTP-200 and UTF-8' }, null],
    // Not inside longer words, numbers or versions.
    [{ branchName: 'xeng-12', title: 'eng-12a' }, null],
    [{ branchName: 'bump/eng-1.2.3', title: 'ENG-0 placeholder' }, null],
    [{ branchName: 'eng-1234', title: '' }, 'ENG-1234']
  ]
  for (const [pr, expected] of cases) {
    expect([pr, match(pr)]).toEqual([pr, expected])
  }
  expect(createPullRequestTicketKeyMatcher([])({ title: 'ENG-1' })).toBeNull()
})
