import { runtimeEnvironmentSupportsCapability } from '@/runtime/rpc/compatibility/runtime-capability-proof'
import { GITHUB_AUTHOR_OR_REVIEW_QUERY_RUNTIME_CAPABILITY } from '../../../../../shared/work-items/task-source-runtime-capabilities'
import { parseTaskQuery } from '../../../../../shared/work-items/task-query'

const GITHUB_AUTHOR_OR_REVIEW_QUERY_UPDATE_REQUIRED_MESSAGE =
  'Mine & reviewing on this server requires a newer Orca server.'

/** An older server would read the OR group as a login and search for something else. */
export async function assertRuntimeReadsTaskQuery(
  environmentId: string,
  query: string | undefined
): Promise<void> {
  if (
    query &&
    parseTaskQuery(query).authorOrReviewRequested !== null &&
    !(await runtimeEnvironmentSupportsCapability(
      environmentId,
      GITHUB_AUTHOR_OR_REVIEW_QUERY_RUNTIME_CAPABILITY
    ))
  ) {
    throw new Error(GITHUB_AUTHOR_OR_REVIEW_QUERY_UPDATE_REQUIRED_MESSAGE)
  }
}
