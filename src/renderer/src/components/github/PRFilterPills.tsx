import React from 'react'
import { X } from 'lucide-react'
import type { PRFilterChange } from '@/components/github/PRFilterSections'
import { useTranslate } from '@/i18n/use-translate'

export type FilterPill = {
  key: string
  label: string
  value: string | null
  reset: PRFilterChange
}

function ActivePill({
  label,
  value,
  onClear
}: {
  label: string
  value: string
  onClear: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <span className="inline-flex h-6 items-center gap-1 rounded-full border border-border/60 bg-muted/50 pl-2 pr-1 text-[11px] text-foreground">
      <span className="text-muted-foreground">{label}:</span>
      <span className="max-w-[160px] truncate font-medium">{value}</span>
      <button
        type="button"
        aria-label={t(
          'auto.components.github.PRFilterDropdowns.8a2ffbf9b3',
          'Remove {{value0}} filter',
          { value0: label }
        )}
        onClick={onClear}
        className="rounded-full p-0.5 text-muted-foreground transition hover:bg-muted hover:text-foreground"
      >
        <X className="size-3" />
      </button>
    </span>
  )
}

export function PRFilterPills({
  pills,
  onChange
}: {
  pills: readonly FilterPill[]
  onChange: (change: PRFilterChange) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex flex-wrap gap-1.5">
      {pills.map(({ key, label, value, reset }) => (
        <ActivePill
          key={key}
          label={label}
          value={value ?? t('auto.components.github.PRFilterDropdowns.anyState', 'Any')}
          onClear={() => onChange(reset)}
        />
      ))}
    </div>
  )
}
