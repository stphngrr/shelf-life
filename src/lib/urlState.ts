// ABOUTME: Stores the browse filters in the URL hash so views can be bookmarked and navigated back to.
// ABOUTME: Lists are "|"-separated because NPR tag names contain commas and ampersands.

import {
  DEFAULT_FILTERS,
  LENGTH_FILTERS,
  STATUS_FILTERS,
  type Filters,
  type LengthFilter,
  type StatusFilter,
  type TagMatch,
} from './filters.ts'

const LIST_SEPARATOR = '|'

function joinList(values: (string | number)[]): string {
  return values.join(LIST_SEPARATOR)
}

function splitList(value: string): string[] {
  return value.split(LIST_SEPARATOR).filter((item) => item !== '')
}

function canonicalStatuses(statuses: StatusFilter[]): StatusFilter[] {
  return STATUS_FILTERS.filter((status) => statuses.includes(status))
}

function isDefaultStatuses(statuses: StatusFilter[]): boolean {
  return joinList(canonicalStatuses(statuses)) === joinList(DEFAULT_FILTERS.statuses)
}

/** Matching any tag only differs from matching all of them when two or more tags are selected. */
function canonicalTagMatch(tagMatch: TagMatch, tags: string[]): TagMatch {
  return tagMatch === 'any' && new Set(tags).size >= 2 ? 'any' : DEFAULT_FILTERS.tagMatch
}

/** The hash for these filters, including the leading "#", or "" for the default filters. */
export function filtersToHash(filters: Filters): string {
  const params = new URLSearchParams()
  if (filters.years.length > 0) {
    params.set('years', joinList([...new Set(filters.years)].sort((a, b) => a - b)))
  }
  if (filters.tags.length > 0) {
    params.set('tags', joinList([...new Set(filters.tags)].sort()))
  }
  if (canonicalTagMatch(filters.tagMatch, filters.tags) === 'any') {
    params.set('tagMatch', 'any')
  }
  if (filters.excludedTags.length > 0) {
    params.set('notTags', joinList([...new Set(filters.excludedTags)].sort()))
  }
  if (filters.lengths.length > 0) {
    params.set('length', joinList(LENGTH_FILTERS.filter((length) => filters.lengths.includes(length))))
  }
  if (!isDefaultStatuses(filters.statuses)) {
    params.set('status', joinList(canonicalStatuses(filters.statuses)))
  }
  if (filters.search.trim() !== '') {
    params.set('q', filters.search)
  }
  const query = params.toString()
  return query ? `#${query}` : ''
}

/** Reads filters from a URL hash, falling back to defaults and ignoring anything malformed. */
export function filtersFromHash(hash: string): Filters {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  const years = params.get('years')
  const tags = params.get('tags')
  const status = params.get('status')
  const tagList = tags === null ? DEFAULT_FILTERS.tags : splitList(tags)
  const notTags = params.get('notTags')
  // A tag is never both included and excluded; if a hand-edited link says so, include wins.
  const excludedTags =
    notTags === null ? DEFAULT_FILTERS.excludedTags : splitList(notTags).filter((tag) => !tagList.includes(tag))

  return {
    years: years === null ? DEFAULT_FILTERS.years : splitList(years).filter((y) => /^\d+$/.test(y)).map(Number),
    tags: tagList,
    tagMatch: canonicalTagMatch(params.get('tagMatch') === 'any' ? 'any' : 'all', tagList),
    excludedTags,
    lengths:
      params.get('length') === null
        ? DEFAULT_FILTERS.lengths
        : LENGTH_FILTERS.filter((length) => splitList(params.get('length')!).includes(length as LengthFilter)),
    statuses:
      status === null
        ? DEFAULT_FILTERS.statuses
        : canonicalStatuses(splitList(status).filter((s): s is StatusFilter => STATUS_FILTERS.includes(s as StatusFilter))),
    search: params.get('q') ?? DEFAULT_FILTERS.search,
  }
}
