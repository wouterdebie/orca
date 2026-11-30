import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/class-names'

/** A folding group heading across the PR table: chevron, label, count. */
export function TaskPageGitHubGroupHeader({
  groupId,
  count,
  collapsed,
  gridClass,
  onToggle,
  children
}: {
  groupId: string
  count: number
  collapsed: boolean
  gridClass: string
  onToggle: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    // Why: clickable div not a <button>: ticket headings nest a link button, and button-in-button is invalid HTML.
    <div
      role="button"
      tabIndex={0}
      aria-expanded={!collapsed}
      data-github-pr-group={groupId}
      onClick={onToggle}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault()
          onToggle()
        }
      }}
      className={cn(
        // Share the rows' grid width so the band spans a horizontally scrolled table.
        'grid h-9 w-full cursor-pointer items-center bg-muted/35 rail-page-row-gutter text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50',
        gridClass
      )}
    >
      {/* Pinned to the visible width so long labels truncate instead of scrolling away. */}
      <span className="sticky left-(--rail-page-gutter) col-span-full flex w-max max-w-[calc(100cqi_-_2*var(--rail-page-gutter))] min-w-0 items-center gap-2">
        <ChevronDown
          aria-hidden="true"
          className={cn(
            'size-3 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',
            collapsed && '-rotate-90'
          )}
        />
        {children}
        <span className="shrink-0 text-2xs tabular-nums text-muted-foreground">{count}</span>
      </span>
    </div>
  )
}
