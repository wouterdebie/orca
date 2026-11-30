import { getRepoExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { TaskProjectPickerGroup } from '../../../../../shared/work-items/task-repo-selection'

export function selectedTaskProjectGroups(
  groups: readonly TaskProjectPickerGroup[],
  selected: ReadonlySet<string>
): TaskProjectPickerGroup[] {
  return groups.filter((group) => group.sources.some((source) => selected.has(source.id)))
}

export function isTaskProjectGroupSelected(
  group: TaskProjectPickerGroup,
  selected: ReadonlySet<string>
): boolean {
  return group.sources.some((source) => selected.has(source.id))
}

export function getSelectedTaskProjectSource(
  group: TaskProjectPickerGroup,
  selected: ReadonlySet<string>
): Repo {
  return group.sources.find((source) => selected.has(source.id)) ?? group.repo
}

export function hasMultipleTaskProjectHosts(groups: readonly TaskProjectPickerGroup[]): boolean {
  const hostIds = new Set<string>()
  for (const group of groups) {
    for (const source of group.sources) {
      hostIds.add(getRepoExecutionHostId(source))
      if (hostIds.size > 1) {
        return true
      }
    }
  }
  return false
}

export function hasMultipleTaskProjectHostsInGroup(group: TaskProjectPickerGroup): boolean {
  return hasMultipleTaskProjectHosts([group])
}

export function selectedTaskSubmodules(
  groups: readonly TaskProjectPickerGroup[],
  selected: ReadonlySet<string>
): Repo[] {
  return groups.flatMap((group) => group.submodules ?? []).filter((repo) => selected.has(repo.id))
}

function hasPicks(groups: readonly TaskProjectPickerGroup[], selected: ReadonlySet<string>) {
  return (
    selectedTaskProjectGroups(groups, selected).length > 0 ||
    selectedTaskSubmodules(groups, selected).length > 0
  )
}

/** Toggles a project; null when that would leave nothing picked. A chosen scope gives way to it. */
export function toggleTaskProjectSelection(
  groups: readonly TaskProjectPickerGroup[],
  selected: ReadonlySet<string>,
  group: TaskProjectPickerGroup,
  scopeSelected: boolean
): Set<string> | null {
  if (scopeSelected) {
    return new Set([group.repo.id])
  }
  const next = new Set(selected)
  if (!group.sources.some((source) => next.has(source.id))) {
    next.add(group.repo.id)
    return next
  }
  for (const source of group.sources) {
    next.delete(source.id)
  }
  return hasPicks(groups, next) ? next : null
}

/** Toggles one submodule source; null when that would leave nothing picked. */
export function toggleTaskSubmoduleSelection(
  groups: readonly TaskProjectPickerGroup[],
  selected: ReadonlySet<string>,
  submodule: Repo
): Set<string> | null {
  const next = new Set(selected)
  if (!next.delete(submodule.id)) {
    next.add(submodule.id)
    return next
  }
  return hasPicks(groups, next) ? next : null
}
