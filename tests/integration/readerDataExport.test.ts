// ABOUTME: Integration tests for exporting every reading status and note with enough book detail to restore them.
// ABOUTME: Runs the real export query against the local database with fixture books and test users.

import type { User } from '@supabase/supabase-js'
import pg from 'pg'
import { exportReaderData } from '../../scripts/export/exportReaderData.ts'
import { fixtureEntries, NPR_LIST, runImport } from './catalogFixtures.ts'
import { createTestUser, resetDatabase, sql } from './supabase.ts'

async function bookId(sourceKey: string): Promise<string> {
  const rows = await sql<{ book_id: string }>('select book_id from public.list_entries where source_key = $1', [
    sourceKey,
  ])
  return rows[0].book_id
}

async function runExport(now: Date) {
  const client = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL })
  await client.connect()
  try {
    return await exportReaderData(client, now)
  } finally {
    await client.end()
  }
}

describe('exportReaderData', () => {
  const NOW = new Date('2026-11-30T10:00:00Z')
  let reader: User
  let otherReader: User

  beforeEach(async () => {
    await resetDatabase()
    await runImport(fixtureEntries)
    ;[{ user: reader }, { user: otherReader }] = [await createTestUser(), await createTestUser()]
  })

  it('exports nothing but the timestamp when no one has marked or noted a book', async () => {
    expect(await runExport(NOW)).toEqual({ exportedAt: '2026-11-30T10:00:00.000Z', statuses: [], notes: [] })
  })

  it('exports each note with the book, including notes on books with no status', async () => {
    const baldwin = await bookId('2025:31')
    const maps = await bookId('2025:1')
    await sql(
      `insert into public.book_notes (user_id, book_id, note, updated_at)
       values ($1, $2, 'Mom recommended this.', '2026-11-03T07:15:00Z'),
              ($3, $4, 'For the kids.', '2026-11-04T07:15:00Z')`,
      [reader.id, baldwin, otherReader.id, maps],
    )

    const { statuses, notes } = await runExport(NOW)

    expect(statuses).toEqual([])
    const baldwinNote = {
      userEmail: reader.email,
      title: 'Baldwin: A Love Story',
      author: 'Nicholas Boggs',
      isbn13: '9780374178710',
      isbn10: '0374178712',
      listEntries: [{ list: NPR_LIST, sourceKey: '2025:31', year: 2025 }],
      note: 'Mom recommended this.',
      updatedAt: '2026-11-03T07:15:00.000Z',
    }
    const mapsNote = {
      userEmail: otherReader.email,
      title: 'A Book of Maps for You',
      author: 'Lourdes Heuer, illustrated by Maxwell Eaton III',
      isbn13: '9780823455706',
      isbn10: '082345570X',
      listEntries: [{ list: NPR_LIST, sourceKey: '2025:1', year: 2025 }],
      note: 'For the kids.',
      updatedAt: '2026-11-04T07:15:00.000Z',
    }
    expect(notes).toEqual(reader.email! < otherReader.email! ? [baldwinNote, mapsNote] : [mapsNote, baldwinNote])
  })

  it('exports each status with the book, its list entries, and the read details', async () => {
    const baldwin = await bookId('2025:31')
    const maps = await bookId('2025:1')
    await sql(
      `insert into public.book_statuses (user_id, book_id, status, date_read, rating_quarters, read_format, updated_at)
       values ($1, $2, 'read', '2025-06-14', 15, 'audiobook', '2026-11-01T08:30:00Z'),
              ($1, $3, 'want_to_read', null, null, null, '2026-11-02T09:00:00Z')`,
      [reader.id, baldwin, maps],
    )

    const { statuses } = await runExport(NOW)

    expect(statuses).toEqual([
      {
        userEmail: reader.email,
        title: 'A Book of Maps for You',
        author: 'Lourdes Heuer, illustrated by Maxwell Eaton III',
        isbn13: '9780823455706',
        isbn10: '082345570X',
        listEntries: [{ list: NPR_LIST, sourceKey: '2025:1', year: 2025 }],
        status: 'want_to_read',
        dateRead: null,
        ratingQuarters: null,
        readFormat: null,
        updatedAt: '2026-11-02T09:00:00.000Z',
      },
      {
        userEmail: reader.email,
        title: 'Baldwin: A Love Story',
        author: 'Nicholas Boggs',
        isbn13: '9780374178710',
        isbn10: '0374178712',
        listEntries: [{ list: NPR_LIST, sourceKey: '2025:31', year: 2025 }],
        status: 'read',
        dateRead: '2025-06-14',
        ratingQuarters: 15,
        readFormat: 'audiobook',
        updatedAt: '2026-11-01T08:30:00.000Z',
      },
    ])
  })

  it('lists every entry of a book that appears more than once, oldest first', async () => {
    const baldwin = await bookId('2025:31')
    await sql(
      `insert into public.list_entries (list_id, book_id, source_key, year)
       select list_id, book_id, '2026:7', 2026 from public.list_entries where source_key = '2025:31'`,
    )
    await sql("insert into public.book_statuses (user_id, book_id, status) values ($1, $2, 'dismissed')", [
      reader.id,
      baldwin,
    ])

    const { statuses } = await runExport(NOW)

    expect(statuses.map((s) => s.listEntries)).toEqual([
      [
        { list: NPR_LIST, sourceKey: '2025:31', year: 2025 },
        { list: NPR_LIST, sourceKey: '2026:7', year: 2026 },
      ],
    ])
  })

  it('orders statuses by reader email, then title', async () => {
    const baldwin = await bookId('2025:31')
    const maps = await bookId('2025:1')
    for (const user of [reader, otherReader]) {
      await sql(
        `insert into public.book_statuses (user_id, book_id, status)
         values ($1, $2, 'want_to_read'), ($1, $3, 'want_to_read')`,
        [user.id, baldwin, maps],
      )
    }

    const { statuses } = await runExport(NOW)

    const [first, second] = [reader.email!, otherReader.email!].sort()
    expect(statuses.map((s) => [s.userEmail, s.title])).toEqual([
      [first, 'A Book of Maps for You'],
      [first, 'Baldwin: A Love Story'],
      [second, 'A Book of Maps for You'],
      [second, 'Baldwin: A Love Story'],
    ])
  })
})
