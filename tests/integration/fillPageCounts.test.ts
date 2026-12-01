// ABOUTME: Integration tests for filling in books' page counts from Open Library.
// ABOUTME: Runs against the local database and a local server replaying real recorded Open Library responses.

import pg from 'pg'
import { createOpenLibraryClient } from '../../scripts/openLibrary/client.ts'
import { fillPageCounts } from '../../scripts/openLibrary/fillPageCounts.ts'
import { RECORDED_ISBNS, startOpenLibraryServer, type OpenLibraryServer } from './openLibraryServer.ts'
import { resetDatabase, sql } from './supabase.ts'

const NOW = new Date('2026-12-01T12:00:00Z')

async function insertBook(title: string, fields: Record<string, unknown> = {}) {
  const columns = ['title', 'author', ...Object.keys(fields)]
  const values = [title, 'An Author', ...Object.values(fields)]
  await sql(
    `insert into public.books (${columns.join(', ')}) values (${values.map((_, i) => `$${i + 1}`).join(', ')})`,
    values,
  )
}

async function pageCounts() {
  return sql<{ title: string; page_count: number | null; page_count_source: string | null; checked: string | null }>(
    `select title, page_count, page_count_source, page_count_checked_at::text as checked
       from public.books order by title`,
  )
}

describe('fillPageCounts', () => {
  let openLibrary: OpenLibraryServer

  beforeAll(async () => {
    openLibrary = await startOpenLibraryServer()
  })

  afterAll(async () => {
    await openLibrary.close()
  })

  beforeEach(async () => {
    openLibrary.reset()
    await resetDatabase()
  })

  async function run(options: { limit?: number; batchSize?: number } = {}) {
    const db = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL })
    await db.connect()
    try {
      const client = createOpenLibraryClient({ baseUrl: openLibrary.url, requestGapMs: 0, retryDelayMs: 1 })
      return await fillPageCounts(db, client, { now: NOW, limit: options.limit ?? 100, batchSize: options.batchSize ?? 40 })
    } finally {
      await db.end()
    }
  }

  it('fills page counts from the edition, then the work’s median, and records the books it could not find', async () => {
    await insertBook('Baldwin', { isbn13: RECORDED_ISBNS.edition688 })
    await insertBook('Book of Maps', { isbn10: '082345570X', isbn13: RECORDED_ISBNS.edition40 })
    await insertBook('Wide Wide Sea', { isbn13: RECORDED_ISBNS.median400 })
    await insertBook('Vulture', { isbn13: RECORDED_ISBNS.unknown })

    const summary = await run()

    expect(summary).toEqual({ checked: 4, fromEdition: 2, fromMedian: 1, stillUnknown: 1 })
    const checked = '2026-12-01 12:00:00+00'
    expect(await pageCounts()).toEqual([
      { title: 'Baldwin', page_count: 688, page_count_source: 'open_library_edition', checked },
      { title: 'Book of Maps', page_count: 40, page_count_source: 'open_library_edition', checked },
      { title: 'Vulture', page_count: null, page_count_source: null, checked },
      { title: 'Wide Wide Sea', page_count: 400, page_count_source: 'open_library_median', checked },
    ])
  })

  it('looks up the ISBN-10 when a book has no ISBN-13', async () => {
    await insertBook('Only ISBN-10', { isbn10: '0374178712' })

    await run()

    const batch = new URL(openLibrary.requests[0].url!, 'http://localhost')
    expect(batch.searchParams.get('bibkeys')).toBe('ISBN:0374178712')
  })

  it('skips books with no ISBN, books already counted, and books checked in the last 30 days', async () => {
    await insertBook('No ISBN')
    await insertBook('Counted', { isbn13: RECORDED_ISBNS.edition688, page_count: 100, page_count_source: 'open_library_edition' })
    await insertBook('Checked last week', { isbn13: RECORDED_ISBNS.unknown, page_count_checked_at: '2026-11-26T00:00:00Z' })
    await insertBook('Checked in October', { isbn13: RECORDED_ISBNS.median400, page_count_checked_at: '2026-10-22T00:00:00Z' })

    const summary = await run()

    expect(summary).toEqual({ checked: 1, fromEdition: 0, fromMedian: 1, stillUnknown: 0 })
    expect((await pageCounts()).map((row) => [row.title, row.page_count, row.checked])).toEqual([
      ['Checked in October', 400, '2026-12-01 12:00:00+00'],
      ['Checked last week', null, '2026-11-26 00:00:00+00'],
      ['Counted', 100, null],
      ['No ISBN', null, null],
    ])
  })

  it('checks at most the given number of books, never-checked books first', async () => {
    await insertBook('Checked in October', { isbn13: RECORDED_ISBNS.median400, page_count_checked_at: '2026-10-22T00:00:00Z' })
    await insertBook('Never checked', { isbn13: RECORDED_ISBNS.edition688 })

    const summary = await run({ limit: 1 })

    expect(summary.checked).toBe(1)
    expect((await pageCounts()).find((row) => row.title === 'Never checked')?.page_count).toBe(688)
  })

  it('saves a batch’s edition counts even when a later median lookup fails, then reports the failure', async () => {
    await insertBook('A Baldwin', { isbn13: RECORDED_ISBNS.edition688 })
    await insertBook('B Book of Maps', { isbn13: RECORDED_ISBNS.edition40 })
    await insertBook('C Wide Wide Sea', { isbn13: RECORDED_ISBNS.median400 })
    // The batch lookup succeeds; every request after it (the median lookup for the third book) fails.
    const failing = Array.from({ length: 10 }, () => ({ status: 503, body: '{}' }))
    openLibrary.scripted.push({ status: 200, body: '{"ISBN:9780374178710":{"number_of_pages":688},"ISBN:9780823455706":{"number_of_pages":40}}' }, ...failing)

    await expect(run()).rejects.toThrow('Open Library request failed after 3 attempts: HTTP 503')

    expect((await pageCounts()).map((row) => [row.title, row.page_count])).toEqual([
      ['A Baldwin', 688],
      ['B Book of Maps', 40],
      ['C Wide Wide Sea', null],
    ])
  })
})
