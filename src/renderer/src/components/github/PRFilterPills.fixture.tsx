import { defineFixture } from '../../component-fixtures/component-fixture'
import { getPRFilterPills } from './PRFilterDropdowns'
import { PRFilterPills } from './PRFilterPills'
import { parseTaskQuery } from '../../../../shared/work-items/task-query'
import { translate } from '@/i18n/i18n'

function Pills({ query }: { query: string }): React.JSX.Element {
  const pills = getPRFilterPills(parseTaskQuery(query), parseTaskQuery('is:pr is:open'), translate)
  return (
    <div className="bg-background p-3 text-foreground">
      <PRFilterPills pills={pills} onChange={() => {}} />
    </div>
  )
}

export const mineAndReviewing = defineFixture({
  width: 420,
  render: () => <Pills query="is:pr is:open (author:@me OR review-requested:@me) label:bug" />
})
