// ABOUTME: Reads and writes the signed-in reader's private notes on books.
// ABOUTME: Clearing a note deletes it; Row Level Security limits every query to the reader's own notes.

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../types/database.ts'
import { fetchAllPages } from './fetchAllPages.ts'
import { unwrapResponse } from './response.ts'

type Client = SupabaseClient<Database>

/** The reader's notes keyed by book id; books with no entry have no note. */
export async function fetchNotes(client: Client): Promise<Map<string, string>> {
  const rows = await fetchAllPages((from, to) =>
    client.from('book_notes').select('book_id, note').order('book_id').range(from, to),
  )
  return new Map(rows.map((row) => [row.book_id, row.note]))
}

/** Saves the note exactly as written, or deletes it when it is blank. */
export async function saveNote(client: Client, userId: string, bookId: string, note: string): Promise<void> {
  if (note.trim() === '') {
    unwrapResponse(await client.from('book_notes').delete().eq('user_id', userId).eq('book_id', bookId))
    return
  }
  unwrapResponse(await client.from('book_notes').upsert({ user_id: userId, book_id: bookId, note }))
}
