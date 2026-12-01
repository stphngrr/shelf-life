// ABOUTME: Fills in books' page counts from Open Library: each book's own edition first, else its work's median.
// ABOUTME: Saves each book as it goes, and rechecks books Open Library didn't know at most every 30 days.

import type pg from 'pg'
import type { OpenLibraryClient } from './client.ts'

/** How long before a book Open Library didn't know is looked up again; new books appear there over time. */
const RECHECK_AFTER_DAYS = 30

export interface FillOptions {
  now: Date
  /** The most books to look up in one run. */
  limit: number
  /** ISBNs per Open Library batch request. */
  batchSize: number
}

export interface FillSummary {
  checked: number
  fromEdition: number
  fromMedian: number
  stillUnknown: number
}

interface BookToCheck {
  id: string
  isbn: string
}

const BOOKS_TO_CHECK = `
  select id, coalesce(nullif(isbn13, ''), nullif(isbn10, '')) as isbn
    from public.books
   where page_count is null
     and coalesce(nullif(isbn13, ''), nullif(isbn10, '')) is not null
     and (page_count_checked_at is null or page_count_checked_at < $1::timestamptz - make_interval(days => $2))
   order by page_count_checked_at nulls first, id
   limit $3`

export async function fillPageCounts(
  db: pg.ClientBase,
  openLibrary: OpenLibraryClient,
  { now, limit, batchSize }: FillOptions,
): Promise<FillSummary> {
  const { rows: books } = await db.query<BookToCheck>(BOOKS_TO_CHECK, [now, RECHECK_AFTER_DAYS, limit])
  const summary: FillSummary = { checked: 0, fromEdition: 0, fromMedian: 0, stillUnknown: 0 }

  async function save(book: BookToCheck, pageCount: number | null, source: string | null) {
    await db.query(
      `update public.books set page_count = $2, page_count_source = $3, page_count_checked_at = $4 where id = $1`,
      [book.id, pageCount, source, now],
    )
    summary.checked += 1
  }

  for (let start = 0; start < books.length; start += batchSize) {
    const batch = books.slice(start, start + batchSize)
    const editionCounts = await openLibrary.editionPageCounts(batch.map((book) => book.isbn))
    // Save the batch's edition counts before the slower median lookups, so a failure there loses none of them.
    const missing: BookToCheck[] = []
    for (const book of batch) {
      const editionCount = editionCounts.get(book.isbn)
      if (editionCount === undefined) {
        missing.push(book)
        continue
      }
      await save(book, editionCount, 'open_library_edition')
      summary.fromEdition += 1
    }
    for (const book of missing) {
      const median = await openLibrary.medianPageCount(book.isbn)
      if (median !== null) {
        await save(book, median, 'open_library_median')
        summary.fromMedian += 1
      } else {
        await save(book, null, null)
        summary.stillUnknown += 1
      }
    }
  }
  return summary
}
