// ABOUTME: Integration tests for reading and writing the signed-in reader's book notes.
// ABOUTME: Runs against the local Supabase API with Row Level Security in force.

import type { SupabaseClient, User } from '@supabase/supabase-js'
import { fetchNotes, saveNote } from '../../src/data/notes.ts'
import type { Database } from '../../src/types/database.ts'
import { runImport, syntheticEntries } from './catalogFixtures.ts'
import { createTestUser, resetDatabase, sql } from './supabase.ts'

async function bookIds(): Promise<string[]> {
  const rows = await sql<{ id: string }>('select id from public.books order by id')
  return rows.map((row) => row.id)
}

describe('note data', () => {
  let user: User
  let client: SupabaseClient<Database>
  let bookId: string
  let otherBookId: string

  beforeEach(async () => {
    await resetDatabase()
    await runImport(syntheticEntries(2))
    ;[bookId, otherBookId] = await bookIds()
    ;({ user, client } = await createTestUser())
  })

  it('returns no notes for a reader who has written none', async () => {
    expect(await fetchNotes(client)).toEqual(new Map())
  })

  it('saves a note and reads it back by book, keeping its text exactly', async () => {
    await saveNote(client, user.id, bookId, '  Mom recommended.\nLibrary has it.  ')

    expect(await fetchNotes(client)).toEqual(new Map([[bookId, '  Mom recommended.\nLibrary has it.  ']]))
  })

  it('replaces an existing note', async () => {
    await saveNote(client, user.id, bookId, 'First')

    await saveNote(client, user.id, bookId, 'Second')

    expect(await fetchNotes(client)).toEqual(new Map([[bookId, 'Second']]))
  })

  it.each(['', '   \n '])('deletes the note when it is cleared to %j', async (cleared) => {
    await saveNote(client, user.id, bookId, 'Something')
    await saveNote(client, user.id, otherBookId, 'Kept')

    await saveNote(client, user.id, bookId, cleared)

    expect(await fetchNotes(client)).toEqual(new Map([[otherBookId, 'Kept']]))
  })

  it('treats clearing a book with no note as already done', async () => {
    await expect(saveNote(client, user.id, bookId, '')).resolves.toBeUndefined()
  })

  it('returns only the signed-in reader’s notes', async () => {
    const other = await createTestUser()
    await saveNote(other.client, other.user.id, bookId, 'Not yours')

    expect(await fetchNotes(client)).toEqual(new Map())
  })

  it('rejects a note the database does not allow, explaining why', async () => {
    await expect(saveNote(client, user.id, bookId, 'x'.repeat(10_001))).rejects.toMatchObject({
      message: expect.stringContaining('note_length'),
    })
  })

  it('returns more notes than fit in one API page', async () => {
    await resetDatabase()
    await runImport(syntheticEntries(1500))
    ;({ user, client } = await createTestUser())
    await sql("insert into public.book_notes (user_id, book_id, note) select $1, id, 'n' from public.books", [user.id])

    expect((await fetchNotes(client)).size).toBe(1500)
  })
})
