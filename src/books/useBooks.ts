// ABOUTME: Loads the catalog and the reader's statuses and notes, and pairs each book with them.
// ABOUTME: Cached by TanStack Query; statuses and notes are keyed by reader so accounts never mix.

import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo } from 'react'
import { fetchCatalog } from '../data/catalog.ts'
import { fetchNotes } from '../data/notes.ts'
import { fetchStatuses } from '../data/statuses.ts'
import { useSupabase } from '../data/supabaseContext.ts'
import { describeRequestError } from '../lib/backendMessages.ts'
import type { CatalogItem, StatusRecord } from '../types/catalog.ts'

export type BrowseBook = CatalogItem & { status: StatusRecord | null; note: string | null }

export type BooksState =
  | { state: 'loading'; books: [] }
  | { state: 'failed'; books: []; message: string }
  | { state: 'ready'; books: BrowseBook[] }

export const catalogQueryKey = ['catalog'] as const

export function statusesQueryKey(userId: string) {
  return ['statuses', userId] as const
}

export function notesQueryKey(userId: string) {
  return ['notes', userId] as const
}

export function useBooks(userId: string): BooksState {
  const client = useSupabase()
  const catalog = useQuery({
    queryKey: catalogQueryKey,
    queryFn: () => fetchCatalog(client),
    // The catalog changes about once a year; reload it only when the page loads.
    staleTime: Infinity,
  })
  const statuses = useQuery({ queryKey: statusesQueryKey(userId), queryFn: () => fetchStatuses(client) })
  const notes = useQuery({ queryKey: notesQueryKey(userId), queryFn: () => fetchNotes(client) })

  const error = catalog.error ?? statuses.error ?? notes.error
  useEffect(() => {
    if (error) console.error('Could not load books', error)
  }, [error])

  const books = useMemo(
    () =>
      catalog.data?.map((item) => ({
        ...item,
        status: statuses.data?.get(item.bookId) ?? null,
        note: notes.data?.get(item.bookId) ?? null,
      })) ?? [],
    [catalog.data, statuses.data, notes.data],
  )

  if (error) return { state: 'failed', books: [], message: describeRequestError(error, 'load your books') }
  if (!catalog.data || !statuses.data || !notes.data) return { state: 'loading', books: [] }
  return { state: 'ready', books }
}
