import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import type { Repo } from '../../../../../shared/repository/repo-types'
import { parseTaskSubmoduleRepoId } from '../../../../../shared/work-items/task-submodule-source'

/** A project's submodule sources, nested under its row; each is picked on its own. */
export function TaskProjectSourceSubmoduleRows({
  projectName,
  submodules,
  selected,
  highlightedValue,
  onHover,
  onToggle
}: {
  projectName: string
  submodules: readonly Repo[]
  selected: ReadonlySet<string>
  highlightedValue: string
  onHover: (value: string) => void
  onToggle: (submodule: Repo) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div
      role="group"
      aria-label={t(
        'auto.components.task.project.source.combobox.submodulesOf',
        'Submodules of {{project}}',
        {
          project: projectName
        }
      )}
    >
      {submodules.map((submodule) => {
        const checked = selected.has(submodule.id)
        const path = parseTaskSubmoduleRepoId(submodule.id)?.submodulePath ?? submodule.path
        return (
          // A label, not a button: the checkbox inside is the control, and buttons cannot nest.
          <label
            key={submodule.id}
            onMouseDown={(event) => event.preventDefault()}
            onMouseEnter={() => onHover(submodule.id)}
            className={cn(
              'flex w-full cursor-pointer items-center gap-2 py-1.5 pr-3 pl-8 text-left text-xs transition-colors hover:bg-accent hover:text-accent-foreground',
              highlightedValue === submodule.id && 'bg-accent text-accent-foreground'
            )}
          >
            <Checkbox size="sm" checked={checked} onCheckedChange={() => onToggle(submodule)} />
            <div className="min-w-0 flex-1">
              <span className="block truncate text-xs">{path}</span>
              <p className="mt-0.5 truncate text-3xs text-muted-foreground">
                {submodule.displayName}
              </p>
            </div>
          </label>
        )
      })}
    </div>
  )
}
