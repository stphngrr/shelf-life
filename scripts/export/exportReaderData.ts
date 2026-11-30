// ABOUTME: Reads every reading status and note with enough book detail to restore them into a rebuilt catalog.
// ABOUTME: Books are identified by title, author, ISBNs, and their list entries' source keys, never by database id.

import type pg from 'pg'
import type { BookStatus, ReadFormat } from '../../src/types/catalog.ts'

export interface ExportedListEntry {
  list: string
  sourceKey: string
  year: number
}

/** Who a status or note belongs to, and which book it is about. */
export interface ExportedBookIdentity {
  userEmail: string
  title: string
  author: string
  isbn13: string | null
  isbn10: string | null
  listEntries: ExportedListEntry[]
}

export interface ExportedStatus extends ExportedBookIdentity {
  status: BookStatus
  dateRead: string | null
  ratingQuarters: number | null
  readFormat: ReadFormat | null
  updatedAt: string
}

export interface ExportedNote extends ExportedBookIdentity {
  note: string
  updatedAt: string
}

export interface ReaderDataExport {
  exportedAt: string
  statuses: ExportedStatus[]
  /** Separate from statuses, since a book can have a note without a status. */
  notes: ExportedNote[]
}

interface BookIdentityRow {
  user_email: string
  title: string
  author: string
  isbn13: string | null
  isbn10: string | null
  list_entries: ExportedListEntry[]
}

interface StatusRow extends BookIdentityRow {
  status: BookStatus
  date_read: string | null
  rating_quarters: number | null
  read_format: ReadFormat | null
  updated_at: Date
}

interface NoteRow extends BookIdentityRow {
  note: string
  updated_at: Date
}

/** Columns identifying the reader `u` and book `b` of a row. */
const BOOK_IDENTITY_COLUMNS = `
  u.email as user_email, b.title, b.author, b.isbn13, b.isbn10,
  coalesce(
    (select json_agg(json_build_object('list', l.slug, 'sourceKey', e.source_key, 'year', e.year)
                     order by e.year, e.source_key)
       from public.list_entries e
       join public.lists l on l.id = e.list_id
      where e.book_id = b.id),
    '[]'::json
  ) as list_entries`

const STATUSES_QUERY = `
  select ${BOOK_IDENTITY_COLUMNS},
         s.status, s.date_read::text as date_read, s.rating_quarters, s.read_format, s.updated_at
    from public.book_statuses s
    join public.books b on b.id = s.book_id
    join auth.users u on u.id = s.user_id
   order by u.email, b.title, b.author, b.id`

const NOTES_QUERY = `
  select ${BOOK_IDENTITY_COLUMNS}, n.note, n.updated_at
    from public.book_notes n
    join public.books b on b.id = n.book_id
    join auth.users u on u.id = n.user_id
   order by u.email, b.title, b.author, b.id`

function bookIdentity(row: BookIdentityRow): ExportedBookIdentity {
  return {
    userEmail: row.user_email,
    title: row.title,
    author: row.author,
    isbn13: row.isbn13,
    isbn10: row.isbn10,
    listEntries: row.list_entries,
  }
}

export async function exportReaderData(db: pg.ClientBase, now: Date): Promise<ReaderDataExport> {
  const statuses = await db.query<StatusRow>(STATUSES_QUERY)
  const notes = await db.query<NoteRow>(NOTES_QUERY)
  return {
    exportedAt: now.toISOString(),
    statuses: statuses.rows.map((row) => ({
      ...bookIdentity(row),
      status: row.status,
      dateRead: row.date_read,
      ratingQuarters: row.rating_quarters,
      readFormat: row.read_format,
      updatedAt: row.updated_at.toISOString(),
    })),
    notes: notes.rows.map((row) => ({ ...bookIdentity(row), note: row.note, updatedAt: row.updated_at.toISOString() })),
  }
}
