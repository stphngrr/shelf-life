// ABOUTME: Integration tests for the book_notes table: one private note per reader and book.
// ABOUTME: Verifies note rules, keys, cascades, and that readers reach only their own notes through the API.

import { createTestUser, publishableClient, resetDatabase, secretClient, sql } from './supabase.ts'

async function insertBook() {
  const { data, error } = await secretClient().from('books').insert({ title: 'A Book', author: 'An Author' }).select().single()
  if (error) throw error
  return data.id as string
}

async function countNotes(): Promise<number> {
  const rows = await sql<{ count: string }>('select count(*) from public.book_notes')
  return Number(rows[0].count)
}

describe('book_notes', () => {
  let bookId: string

  beforeEach(async () => {
    await resetDatabase()
    bookId = await insertBook()
  })

  it('stores a reader’s note on a book they have not marked', async () => {
    const { user, client } = await createTestUser()

    const { data, error } = await client
      .from('book_notes')
      .insert({ user_id: user.id, book_id: bookId, note: 'Mom recommended this.' })
      .select()
      .single()

    expect(error).toBeNull()
    expect(data).toMatchObject({ note: 'Mom recommended this.' })
    expect(data!.updated_at).toEqual(expect.any(String))
  })

  it('replaces the note on upsert, keeping one per reader and book', async () => {
    const { user, client } = await createTestUser()
    await client.from('book_notes').insert({ user_id: user.id, book_id: bookId, note: 'First' }).throwOnError()

    await client.from('book_notes').upsert({ user_id: user.id, book_id: bookId, note: 'Second' }).throwOnError()

    expect(await sql('select note from public.book_notes')).toEqual([{ note: 'Second' }])
  })

  it.each([
    ['an empty note', ''],
    ['a blank note', '  \n\t '],
    ['a note over 10,000 characters', 'x'.repeat(10_001)],
  ])('rejects %s', async (_label, note) => {
    const { user, client } = await createTestUser()

    const { error } = await client.from('book_notes').insert({ user_id: user.id, book_id: bookId, note })

    expect(error?.code).toBe('23514')
  })

  it('accepts a note of exactly 10,000 characters', async () => {
    const { user, client } = await createTestUser()

    const { error } = await client.from('book_notes').insert({ user_id: user.id, book_id: bookId, note: 'x'.repeat(10_000) })

    expect(error).toBeNull()
  })

  it('deletes a reader’s notes when the reader is deleted', async () => {
    const { user, client } = await createTestUser()
    await client.from('book_notes').insert({ user_id: user.id, book_id: bookId, note: 'Gone soon' }).throwOnError()

    await secretClient().auth.admin.deleteUser(user.id)

    expect(await countNotes()).toBe(0)
  })

  it('lets readers see, change, and delete only their own notes', async () => {
    const alice = await createTestUser()
    const bob = await createTestUser()
    await bob.client.from('book_notes').insert({ user_id: bob.user.id, book_id: bookId, note: 'Bob’s' }).throwOnError()

    const seen = await alice.client.from('book_notes').select()
    await alice.client.from('book_notes').update({ note: 'Changed' }).eq('user_id', bob.user.id)
    await alice.client.from('book_notes').delete().eq('user_id', bob.user.id)
    const { error: insertError } = await alice.client
      .from('book_notes')
      .insert({ user_id: bob.user.id, book_id: bookId, note: 'Forged' })

    expect(seen.data).toEqual([])
    expect(insertError?.code).toBe('42501')
    expect(await sql('select note from public.book_notes')).toEqual([{ note: 'Bob’s' }])
  })

  it('refuses anonymous visitors', async () => {
    const { data, error } = await publishableClient().from('book_notes').select()

    expect(error?.code).toBe('42501')
    expect(data).toBeNull()
  })
})
