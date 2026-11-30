// ABOUTME: Reading stats computed from the reader's books and statuses, for the stats page.
// ABOUTME: Reading stats count each book once, even on several NPR lists; list progress counts each list entry.

import type { CatalogItem, ReadFormat, StatusRecord } from '../types/catalog.ts'

/** One list entry of a book with the reader's status; a book on several lists appears once per list. */
export type StatsBook = Pick<CatalogItem, 'bookId' | 'year' | 'tags'> & { status: StatusRecord | null }

export interface ReadingTotals {
  read: number
  wantToRead: number
  onHold: number
  dismissed: number
}

export interface YearCount {
  year: number
  count: number
}

export interface ListYearProgress extends ReadingTotals {
  year: number
  total: number
}

export interface TagCount {
  tag: string
  count: number
}

export type FormatCounts = Record<ReadFormat | 'notSet', number>

export interface RatingSummary {
  /** Rated books by whole star, 5 down to 0; 3.75 stars counts as 3. */
  byStars: { stars: number; count: number }[]
  rated: number
  /** Mean rating in stars, or null when nothing is rated. */
  averageStars: number | null
}

/** Each book once, with the tags from all of its list entries. */
function uniqueBooks(books: StatsBook[]): { status: StatusRecord | null; tags: Set<string> }[] {
  const byId = new Map<string, { status: StatusRecord | null; tags: Set<string> }>()
  for (const book of books) {
    const seen = byId.get(book.bookId)
    if (seen) for (const tag of book.tags) seen.tags.add(tag)
    else byId.set(book.bookId, { status: book.status, tags: new Set(book.tags) })
  }
  return [...byId.values()]
}

function readStatuses(books: StatsBook[]): StatusRecord[] {
  return uniqueBooks(books)
    .map((book) => book.status)
    .filter((status): status is StatusRecord => status?.status === 'read')
}

function emptyTotals(): ReadingTotals {
  return { read: 0, wantToRead: 0, onHold: 0, dismissed: 0 }
}

function addStatus(totals: ReadingTotals, status: StatusRecord | null): void {
  if (status?.status === 'read') totals.read += 1
  else if (status?.status === 'want_to_read') totals.wantToRead += 1
  else if (status?.status === 'on_hold') totals.onHold += 1
  else if (status?.status === 'dismissed') totals.dismissed += 1
}

export function readingTotals(books: StatsBook[]): ReadingTotals {
  const totals = emptyTotals()
  for (const book of uniqueBooks(books)) addStatus(totals, book.status)
  return totals
}

/** Read books per year read, newest first; `undated` counts read books with no date read. */
export function readsByYear(books: StatsBook[]): { years: YearCount[]; undated: number } {
  const counts = new Map<number, number>()
  let undated = 0
  for (const { dateRead } of readStatuses(books)) {
    if (dateRead === null) {
      undated += 1
      continue
    }
    const year = Number(dateRead.slice(0, 4))
    counts.set(year, (counts.get(year) ?? 0) + 1)
  }
  const years = [...counts].map(([year, count]) => ({ year, count })).sort((a, b) => b.year - a.year)
  return { years, undated }
}

/** Read books per month of the given year, January first. */
export function readsByMonth(books: StatsBook[], year: number): number[] {
  const months = Array.from({ length: 12 }, () => 0)
  for (const { dateRead } of readStatuses(books)) {
    if (dateRead !== null && Number(dateRead.slice(0, 4)) === year) months[Number(dateRead.slice(5, 7)) - 1] += 1
  }
  return months
}

/** Each NPR list year's entries by the reader's status, newest year first. */
export function listProgress(books: StatsBook[]): ListYearProgress[] {
  const byYear = new Map<number, ListYearProgress>()
  for (const book of books) {
    let progress = byYear.get(book.year)
    if (!progress) {
      progress = { year: book.year, total: 0, ...emptyTotals() }
      byYear.set(book.year, progress)
    }
    progress.total += 1
    addStatus(progress, book.status)
  }
  return [...byYear.values()].sort((a, b) => b.year - a.year)
}

/** Read books per tag, most-read first, then alphabetically. */
export function readsByTag(books: StatsBook[]): TagCount[] {
  const counts = new Map<string, number>()
  for (const book of uniqueBooks(books)) {
    if (book.status?.status !== 'read') continue
    for (const tag of book.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  }
  return [...counts]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
}

export function readFormats(books: StatsBook[]): FormatCounts {
  const counts: FormatCounts = { print: 0, ebook: 0, audiobook: 0, notSet: 0 }
  for (const { readFormat } of readStatuses(books)) counts[readFormat ?? 'notSet'] += 1
  return counts
}

export function ratingSummary(books: StatsBook[]): RatingSummary {
  const quarters = readStatuses(books)
    .map((status) => status.ratingQuarters)
    .filter((rating): rating is number => rating !== null)
  const byStars = [5, 4, 3, 2, 1, 0].map((stars) => ({
    stars,
    count: quarters.filter((q) => Math.floor(q / 4) === stars).length,
  }))
  const averageStars = quarters.length === 0 ? null : quarters.reduce((sum, q) => sum + q, 0) / quarters.length / 4
  return { byStars, rated: quarters.length, averageStars }
}
