// ABOUTME: Filter controls for browsing: search, status, year, length, and tag chips (include or exclude), count, clear.
// ABOUTME: Controlled by its parent, which keeps the filters in the URL.

import type { ReactNode } from 'react'
import {
  DEFAULT_FILTERS,
  STATUS_FILTERS,
  cycleTag,
  isStatusIncluded,
  LENGTH_FILTERS,
  toggleStatusFilter,
  type Filters,
  type LengthFilter,
  type TagMatch,
} from '../lib/filters.ts'
import { STATUS_LABELS } from '../lib/statusLabels.ts'
import { filtersToHash } from '../lib/urlState.ts'
import type { FilterUpdateOptions } from './useFilters.ts'

interface FilterBarProps {
  filters: Filters
  years: number[]
  tags: string[]
  resultCount: number
  onChange: (next: Filters, options?: FilterUpdateOptions) => void
  /** Extra controls shown beside the result count, such as the view toggle. */
  actions?: ReactNode
}

const LENGTH_LABELS: Record<LengthFilter, string> = {
  short: 'Short (under 250)',
  medium: 'Medium (250–399)',
  long: 'Long (400+)',
  unknown: 'Unknown length',
}

function toggled<T>(values: T[], value: T): T[] {
  return values.includes(value) ? values.filter((v) => v !== value) : [...values, value]
}

function ToggleChip({
  label,
  pressed,
  disabled = false,
  onClick,
}: {
  label: string
  pressed: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={`rounded-full border px-3 py-1 text-sm whitespace-nowrap disabled:cursor-not-allowed ${
        pressed ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 bg-white text-gray-800 hover:border-gray-500'
      }`}
    >
      {label}
    </button>
  )
}

type TagState = 'off' | 'included' | 'excluded'

function tagState(filters: Filters, tag: string): TagState {
  if (filters.tags.includes(tag)) return 'included'
  return filters.excludedTags.includes(tag) ? 'excluded' : 'off'
}

/** A tag chip that each tap moves along off → included → excluded → off. */
function TagChip({ tag, state, onClick }: { tag: string; state: TagState; onClick: () => void }) {
  if (state !== 'excluded') return <ToggleChip label={tag} pressed={state === 'included'} onClick={onClick} />
  return (
    <button
      type="button"
      aria-pressed={false}
      aria-label={`${tag}, excluded`}
      onClick={onClick}
      className="rounded-full border border-red-700 bg-white px-3 py-1 text-sm whitespace-nowrap text-red-800"
    >
      <span aria-hidden="true">✕ </span>
      <span className="line-through">{tag}</span>
    </button>
  )
}

function ChipGroup({ name, className = '', children }: { name: string; className?: string; children: ReactNode }) {
  return (
    // On phones each group is one row that scrolls sideways, so the books stay near the top.
    <div
      role="group"
      aria-label={name}
      className={`-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0 md:pb-0 ${className}`}
    >
      {children}
    </div>
  )
}

const TAG_MATCHES: { match: TagMatch; label: string; name: string }[] = [
  { match: 'all', label: 'All', name: 'Match all tags' },
  { match: 'any', label: 'Any', name: 'Match any tag' },
]

function TagMatchToggle({ match, onChange }: { match: TagMatch; onChange: (match: TagMatch) => void }) {
  return (
    <div className="flex items-center gap-2 text-sm text-gray-700">
      <span aria-hidden="true">Match:</span>
      <div role="group" aria-label="Tag match" className="inline-flex overflow-hidden rounded-md border border-gray-300">
        {TAG_MATCHES.map((option) => (
          <button
            key={option.match}
            type="button"
            aria-label={option.name}
            aria-pressed={match === option.match}
            onClick={() => onChange(option.match)}
            className={`px-3 py-1 ${match === option.match ? 'bg-gray-900 text-white' : 'bg-white text-gray-700'}`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function describeCount(count: number): string {
  if (count === 0) return 'No books match'
  return count === 1 ? '1 book' : `${count} books`
}

export function FilterBar({ filters, years, tags, resultCount, onChange, actions }: FilterBarProps) {
  const isDefault = filtersToHash(filters) === filtersToHash(DEFAULT_FILTERS)
  const searching = filters.search.trim() !== ''
  const includedStatusCount = STATUS_FILTERS.filter((s) => isStatusIncluded(filters.statuses, s)).length
  const chosenTags = [...new Set([...filters.tags, ...filters.excludedTags])]

  return (
    <section aria-label="Filters" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <input
          type="search"
          aria-label="Search titles, authors, and notes"
          placeholder="Search titles, authors, and notes"
          value={filters.search}
          onChange={(event) => onChange({ ...filters, search: event.target.value }, { replace: true })}
          className="w-full rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
        />
        {searching && filters.years.length > 0 && <p className="text-sm text-gray-600">Searching all years</p>}
      </div>

      <ChipGroup name="Status">
        {STATUS_FILTERS.map((status) => {
          const pressed = isStatusIncluded(filters.statuses, status)
          return (
            <ToggleChip
              key={status}
              label={STATUS_LABELS[status]}
              pressed={pressed}
              disabled={pressed && includedStatusCount === 1}
              onClick={() => onChange({ ...filters, statuses: toggleStatusFilter(filters.statuses, status) })}
            />
          )
        })}
      </ChipGroup>

      <ChipGroup name="Years">
        {years.map((year) => (
          <ToggleChip
            key={year}
            label={String(year)}
            pressed={filters.years.includes(year)}
            onClick={() => onChange({ ...filters, years: toggled(filters.years, year) })}
          />
        ))}
      </ChipGroup>

      <ChipGroup name="Length">
        {LENGTH_FILTERS.map((length) => (
          <ToggleChip
            key={length}
            label={LENGTH_LABELS[length]}
            pressed={filters.lengths.includes(length)}
            onClick={() => onChange({ ...filters, lengths: toggled(filters.lengths, length) })}
          />
        ))}
      </ChipGroup>

      {/* With fewer than two tags chosen, matching all or any of them is the same. */}
      {new Set(filters.tags).size >= 2 && (
        <TagMatchToggle match={filters.tagMatch} onChange={(tagMatch) => onChange({ ...filters, tagMatch })} />
      )}
      {/* On phones the full tag row scrolls sideways, so chosen tags are repeated here where they stay visible. */}
      {chosenTags.length > 0 && (
        <ChipGroup name="Chosen tags" className="md:hidden">
          {chosenTags.map((tag) => (
            <TagChip key={tag} tag={tag} state={tagState(filters, tag)} onClick={() => onChange(cycleTag(filters, tag))} />
          ))}
        </ChipGroup>
      )}
      <ChipGroup name="Tags">
        {tags.map((tag) => (
          <TagChip key={tag} tag={tag} state={tagState(filters, tag)} onClick={() => onChange(cycleTag(filters, tag))} />
        ))}
      </ChipGroup>

      <div className="flex items-center justify-between gap-4">
        <p role="status" className="text-sm font-medium text-gray-700">
          {describeCount(resultCount)}
        </p>
        <span className="ml-auto">{actions}</span>
        <button
          type="button"
          disabled={isDefault}
          onClick={() => onChange(DEFAULT_FILTERS)}
          className="text-sm text-gray-700 underline disabled:text-gray-400 disabled:no-underline"
        >
          Clear filters
        </button>
      </div>
    </section>
  )
}
