// ABOUTME: Tests for the reading stats computed from the reader's books and statuses.
// ABOUTME: Reading stats count each book once; list progress counts each list entry.

import type { BookStatus, ReadFormat, StatusRecord } from '../types/catalog.ts'
import {
  listProgress,
  ratingSummary,
  readFormats,
  readingTotals,
  readsByMonth,
  readsByTag,
  readsByYear,
  type StatsBook,
} from './stats.ts'

let nextId = 0

function status(value: BookStatus, details: Partial<StatusRecord> = {}): StatusRecord {
  return { status: value, dateRead: null, ratingQuarters: null, readFormat: null, ...details }
}

/** One list entry; pass the same bookId to put a book on several lists. */
function entry(overrides: Partial<StatsBook> = {}): StatsBook {
  nextId += 1
  return { bookId: `book-${nextId}`, year: 2025, tags: [], status: null, ...overrides }
}

function read(dateRead: string | null, details: Partial<StatusRecord> = {}): StatusRecord {
  return status('read', { dateRead, ...details })
}

describe('readingTotals', () => {
  it('counts each status once per book, even for a book on two lists', () => {
    const books = [
      entry({ bookId: 'twice', year: 2024, status: read(null) }),
      entry({ bookId: 'twice', year: 2025, status: read(null) }),
      entry({ status: status('want_to_read') }),
      entry({ status: status('want_to_read') }),
      entry({ status: status('on_hold') }),
      entry({ status: status('dismissed') }),
      entry(),
    ]

    expect(readingTotals(books)).toEqual({ read: 1, wantToRead: 2, onHold: 1, dismissed: 1 })
  })
})

describe('readsByYear', () => {
  it('counts read books by the year they were read, newest first, and counts the undated', () => {
    const books = [
      entry({ status: read('2024-03-01') }),
      entry({ status: read('2025-01-09') }),
      entry({ status: read('2025-12-31') }),
      entry({ status: read(null) }),
      entry({ status: status('want_to_read') }),
    ]

    expect(readsByYear(books)).toEqual({
      years: [
        { year: 2025, count: 2 },
        { year: 2024, count: 1 },
      ],
      undated: 1,
    })
  })

  it('counts a read book on two lists once', () => {
    const books = [
      entry({ bookId: 'twice', year: 2024, status: read('2025-05-05') }),
      entry({ bookId: 'twice', year: 2025, status: read('2025-05-05') }),
    ]

    expect(readsByYear(books).years).toEqual([{ year: 2025, count: 1 }])
  })

  it('leaves out years with no reads in between', () => {
    const books = [entry({ status: read('2020-01-01') }), entry({ status: read('2023-01-01') })]

    expect(readsByYear(books).years.map((y) => y.year)).toEqual([2023, 2020])
  })
})

describe('readsByMonth', () => {
  it('counts the year’s read books in each month, January first', () => {
    const books = [
      entry({ status: read('2025-01-09') }),
      entry({ status: read('2025-01-20') }),
      entry({ status: read('2025-12-31') }),
      entry({ status: read('2024-01-15') }),
      entry({ status: read(null) }),
    ]

    expect(readsByMonth(books, 2025)).toEqual([2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1])
  })
})

describe('listProgress', () => {
  it('counts each list year’s entries by status, newest year first', () => {
    const books = [
      entry({ year: 2025, status: read(null) }),
      entry({ year: 2025, status: status('on_hold') }),
      entry({ year: 2025, status: status('want_to_read') }),
      entry({ year: 2025, status: status('dismissed') }),
      entry({ year: 2025 }),
      entry({ year: 2024 }),
    ]

    expect(listProgress(books)).toEqual([
      { year: 2025, total: 5, read: 1, onHold: 1, wantToRead: 1, dismissed: 1 },
      { year: 2024, total: 1, read: 0, onHold: 0, wantToRead: 0, dismissed: 0 },
    ])
  })

  it('counts a book on two lists toward both', () => {
    const books = [
      entry({ bookId: 'twice', year: 2024, status: read(null) }),
      entry({ bookId: 'twice', year: 2025, status: read(null) }),
    ]

    expect(listProgress(books).map((y) => [y.year, y.read])).toEqual([
      [2025, 1],
      [2024, 1],
    ])
  })
})

describe('readsByTag', () => {
  it('counts read books per tag, most-read first, then alphabetically', () => {
    const books = [
      entry({ tags: ['fiction', 'staff picks'], status: read(null) }),
      entry({ tags: ['fiction'], status: read(null) }),
      entry({ tags: ['poetry'], status: read(null) }),
      entry({ tags: ['fiction', 'poetry'], status: status('want_to_read') }),
    ]

    expect(readsByTag(books)).toEqual([
      { tag: 'fiction', count: 2 },
      { tag: 'poetry', count: 1 },
      { tag: 'staff picks', count: 1 },
    ])
  })

  it('counts a book on two lists once per tag, using the tags from both lists', () => {
    const books = [
      entry({ bookId: 'twice', year: 2024, tags: ['fiction'], status: read(null) }),
      entry({ bookId: 'twice', year: 2025, tags: ['fiction', 'book club ideas'], status: read(null) }),
    ]

    expect(readsByTag(books)).toEqual([
      { tag: 'book club ideas', count: 1 },
      { tag: 'fiction', count: 1 },
    ])
  })
})

describe('readFormats', () => {
  it('counts read books by format, including those with none set', () => {
    const format = (readFormat: ReadFormat | null) => read(null, { readFormat })
    const books = [
      entry({ status: format('print') }),
      entry({ status: format('audiobook') }),
      entry({ status: format('audiobook') }),
      entry({ status: format(null) }),
      entry({ status: status('want_to_read') }),
    ]

    expect(readFormats(books)).toEqual({ print: 1, ebook: 0, audiobook: 2, notSet: 1 })
  })
})

describe('ratingSummary', () => {
  it('counts rated books by whole star, 5 down to 0, and averages the ratings', () => {
    const rated = (ratingQuarters: number | null) => read(null, { ratingQuarters })
    const books = [
      entry({ status: rated(20) }),
      entry({ status: rated(15) }),
      entry({ status: rated(13) }),
      entry({ status: rated(0) }),
      entry({ status: rated(null) }),
    ]

    expect(ratingSummary(books)).toEqual({
      byStars: [
        { stars: 5, count: 1 },
        { stars: 4, count: 0 },
        { stars: 3, count: 2 },
        { stars: 2, count: 0 },
        { stars: 1, count: 0 },
        { stars: 0, count: 1 },
      ],
      rated: 4,
      averageStars: 3,
    })
  })

  it('has no average when nothing is rated', () => {
    expect(ratingSummary([entry({ status: read(null) })])).toMatchObject({ rated: 0, averageStars: null })
  })
})
