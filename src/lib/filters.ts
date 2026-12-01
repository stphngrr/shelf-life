// ABOUTME: Decides which books match the browse filters: years, tags, status, and text search.
// ABOUTME: Years and lengths combine with OR, tags with AND or OR as chosen, excluded tags never; search respects all but years.

import type { BookStatus, CatalogItem, StatusRecord } from '../types/catalog.ts'

/** A status filter value: one of the stored statuses, or "unmarked" for books with no status. */
export type StatusFilter = BookStatus | 'unmarked'

export const STATUS_FILTERS: readonly StatusFilter[] = ['unmarked', 'want_to_read', 'on_hold', 'read', 'dismissed']

/** A book's length band by page count; unknown when Open Library has no count for it. */
export type LengthFilter = 'short' | 'medium' | 'long' | 'unknown'

export const LENGTH_FILTERS: readonly LengthFilter[] = ['short', 'medium', 'long', 'unknown']

/** Short is under 250 pages, medium 250–399, long 400 or more. */
export function bookLength(pageCount: number | null): LengthFilter {
  if (pageCount === null) return 'unknown'
  if (pageCount < 250) return 'short'
  return pageCount < 400 ? 'medium' : 'long'
}

/** Whether a book must have every selected tag, or any one of them. */
export type TagMatch = 'all' | 'any'

export interface Filters {
  /** Selected years; empty means all years. */
  years: number[]
  /** Selected tags; a book must have every one, or any one when `tagMatch` is "any". */
  tags: string[]
  tagMatch: TagMatch
  /** Excluded tags; a book with any of them never matches. A tag is never both included and excluded. */
  excludedTags: string[]
  /** Selected lengths; empty means every length. */
  lengths: LengthFilter[]
  /** Selected statuses; empty means all statuses. */
  statuses: StatusFilter[]
  search: string
}

export const DEFAULT_FILTERS: Filters = {
  years: [],
  tags: [],
  tagMatch: 'all',
  excludedTags: [],
  lengths: [],
  statuses: ['unmarked', 'want_to_read', 'on_hold', 'read'],
  search: '',
}

export type FilterableBook = Pick<CatalogItem, 'title' | 'author' | 'year' | 'tags' | 'pageCount'> & {
  /** The reader's status for the book, or null when unmarked. */
  status: Pick<StatusRecord, 'status'> | null
  /** The reader's note on the book, or null when there is none; search looks in it too. */
  note: string | null
}

/** Lowercases and strips accents so "Cañas" and "canas" compare equal. */
function foldForSearch(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

function searchWords(search: string): string[] {
  return foldForSearch(search).split(/\s+/).filter((word) => word)
}

export function matchesFilters(book: FilterableBook, filters: Filters): boolean {
  const words = searchWords(filters.search)

  if (words.length > 0) {
    const haystack = foldForSearch(`${book.title} ${book.author} ${book.note ?? ''}`)
    if (!words.every((word) => haystack.includes(word))) return false
  } else if (filters.years.length > 0 && !filters.years.includes(book.year)) {
    return false
  }

  if (!matchesTags(book.tags, filters)) return false
  if (filters.lengths.length > 0 && !filters.lengths.includes(bookLength(book.pageCount))) return false

  return isStatusIncluded(filters.statuses, book.status?.status ?? 'unmarked')
}

function matchesTags(bookTags: string[], { tags, tagMatch, excludedTags }: Filters): boolean {
  const hasTag = (tag: string) => bookTags.includes(tag)
  if (excludedTags.some(hasTag)) return false
  if (tags.length === 0) return true
  return tagMatch === 'any' ? tags.some(hasTag) : tags.every(hasTag)
}

/** Moves a tag one step along off → included → excluded → off. */
export function cycleTag(filters: Filters, tag: string): Filters {
  if (filters.tags.includes(tag)) {
    return { ...filters, tags: filters.tags.filter((t) => t !== tag), excludedTags: [...filters.excludedTags, tag] }
  }
  if (filters.excludedTags.includes(tag)) {
    return { ...filters, excludedTags: filters.excludedTags.filter((t) => t !== tag) }
  }
  return { ...filters, tags: [...filters.tags, tag] }
}

/** Whether books with this status are shown; an empty selection shows every status. */
export function isStatusIncluded(statuses: StatusFilter[], status: StatusFilter): boolean {
  return statuses.length === 0 || statuses.includes(status)
}

/**
 * Switches a status on or off in the selection, keeping the standard order. The last
 * selected status can't be switched off, since an empty selection would show nothing useful.
 */
export function toggleStatusFilter(statuses: StatusFilter[], status: StatusFilter): StatusFilter[] {
  const included = STATUS_FILTERS.filter((s) => isStatusIncluded(statuses, s))
  if (!included.includes(status)) return STATUS_FILTERS.filter((s) => included.includes(s) || s === status)
  return included.length === 1 ? included : included.filter((s) => s !== status)
}

export function filterBooks<T extends FilterableBook>(books: T[], filters: Filters): T[] {
  return books.filter((book) => matchesFilters(book, filters))
}
