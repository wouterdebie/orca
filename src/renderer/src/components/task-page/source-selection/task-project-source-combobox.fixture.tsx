import { useState } from 'react'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import {
  getTaskProjectPickerGroups,
  withTaskSubmoduleGroups
} from '../../../../../shared/work-items/task-repo-selection'
import { taskSubmoduleRepoId } from '../../../../../shared/work-items/task-submodule-source'
import type { Repo } from '../../../../../shared/repository/repo-types'
import TaskProjectSourceCombobox from './task-project-source-combobox'

// Synthetic data only: invented projects and paths.
const repos: Repo[] = [
  {
    id: 'fixture-app',
    path: '/fixture/sample-app',
    displayName: 'sample-app',
    badgeColor: '#2563eb',
    addedAt: 0
  },
  {
    id: 'fixture-infra',
    path: '/fixture/sample-infra',
    displayName: 'sample-infra',
    badgeColor: '#16a34a',
    addedAt: 0
  }
]

// An unrelated project beside the workspace, so no submodule's repo also appears as a project.
const docsProject: Repo = {
  id: 'fixture-docs',
  path: '/fixture/sample-docs',
  displayName: 'sample-docs',
  badgeColor: '#ea580c',
  addedAt: 0
}

// A workspace project whose real repos are submodules, as Tasks lists them.
const workspace: Repo = {
  id: 'fixture-workspace',
  path: '/fixture/sample-workspace',
  displayName: 'sample-workspace',
  badgeColor: '#9333ea',
  addedAt: 0
}
const submodules: Repo[] = ['app', 'infra'].map((name) => ({
  id: taskSubmoduleRepoId(workspace.id, name),
  path: `${workspace.path}/${name}`,
  displayName: `sample-org/sample-${name}`,
  badgeColor: workspace.badgeColor,
  addedAt: 0,
  upstream: { owner: 'sample-org', repo: `sample-${name}` }
}))

function Picker({
  allOfGitHub,
  withSubmodules = false
}: {
  allOfGitHub: boolean
  withSubmodules?: boolean
}): React.JSX.Element {
  const projects = withSubmodules ? [workspace, docsProject] : repos
  const [selected, setSelected] = useState<ReadonlySet<string>>(
    new Set(withSubmodules ? [workspace.id, submodules[0].id] : projects.map((repo) => repo.id))
  )
  const [scopeSelected, setScopeSelected] = useState(allOfGitHub)
  return (
    <div
      className={
        withSubmodules
          ? 'h-[340px] bg-background p-3 text-foreground'
          : 'h-[260px] bg-background p-3 text-foreground'
      }
    >
      <div className="w-[220px]">
        <TaskProjectSourceCombobox
          groups={withTaskSubmoduleGroups(
            getTaskProjectPickerGroups(projects, selected),
            withSubmodules ? submodules : []
          )}
          selected={selected}
          onChange={(next) => {
            setScopeSelected(false)
            setSelected(next)
          }}
          onSelectAll={() => {
            setScopeSelected(false)
            setSelected(new Set(projects.map((repo) => repo.id)))
          }}
          scopeOption={{
            label: 'All of GitHub',
            detail: 'Your pull requests and review requests in any repository',
            selected: scopeSelected,
            onSelect: () => setScopeSelected(true)
          }}
          triggerClassName="h-7"
        />
      </div>
    </div>
  )
}

async function openPicker(frame: HTMLElement): Promise<void> {
  frame.querySelector<HTMLButtonElement>('button[role="combobox"]')?.click()
  await new Promise((resolve) => setTimeout(resolve, 80))
}

export const allOfGitHubSelected = defineFixture({
  width: 420,
  render: () => <Picker allOfGitHub />,
  interact: openPicker
})

export const projectsSelected = defineFixture({
  width: 420,
  render: () => <Picker allOfGitHub={false} />,
  interact: openPicker
})

export const projectWithSubmodules = defineFixture({
  width: 420,
  render: () => <Picker allOfGitHub={false} withSubmodules />,
  interact: openPicker
})
