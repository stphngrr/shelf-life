// ABOUTME: Reads every reading status with enough book detail to restore it into a rebuilt catalog.
// ABOUTME: Books are identified by title, author, ISBNs, and their list entries' source keys, never by database id.

import type pg from 'pg'
import type { BookStatus, ReadFormat } from '../../src/types/catalog.ts'

export interface ExportedListEntry {
  list: string
  sourceKey: string
  year: number
}

export interface ExportedStatus {
  userEmail: string
  title: string
  author: string
  isbn13: string | null
  isbn10: string | null
  listEntries: ExportedListEntry[]
  status: BookStatus
  dateRead: string | null
  ratingQuarters: number | null
  readFormat: ReadFormat | null
  updatedAt: string
}

export interface StatusExport {
  exportedAt: string
  statuses: ExportedStatus[]
}

interface StatusRow {
  user_email: string
  title: string
  author: string
  isbn13: string | null
  isbn10: string | null
  list_entries: ExportedListEntry[]
  status: BookStatus
  date_read: string | null
  rating_quarters: number | null
  read_format: ReadFormat | null
  updated_at: Date
}

const STATUSES_QUERY = `
  select u.email as user_email, b.title, b.author, b.isbn13, b.isbn10,
         coalesce(
           (select json_agg(json_build_object('list', l.slug, 'sourceKey', e.source_key, 'year', e.year)
                            order by e.year, e.source_key)
              from public.list_entries e
              join public.lists l on l.id = e.list_id
             where e.book_id = b.id),
           '[]'::json
         ) as list_entries,
         s.status, s.date_read::text as date_read, s.rating_quarters, s.read_format, s.updated_at
    from public.book_statuses s
    join public.books b on b.id = s.book_id
    join auth.users u on u.id = s.user_id
   order by u.email, b.title, b.author, b.id`

export async function exportStatuses(db: pg.ClientBase, now: Date): Promise<StatusExport> {
  const { rows } = await db.query<StatusRow>(STATUSES_QUERY)
  return {
    exportedAt: now.toISOString(),
    statuses: rows.map((row) => ({
      userEmail: row.user_email,
      title: row.title,
      author: row.author,
      isbn13: row.isbn13,
      isbn10: row.isbn10,
      listEntries: row.list_entries,
      status: row.status,
      dateRead: row.date_read,
      ratingQuarters: row.rating_quarters,
      readFormat: row.read_format,
      updatedAt: row.updated_at.toISOString(),
    })),
  }
}
