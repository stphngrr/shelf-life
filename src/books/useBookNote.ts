// ABOUTME: Autosaves the reader's note on a book a moment after typing stops, and right away when editing ends.
// ABOUTME: Saves run one at a time, in order; a failed save keeps the typed text and explains why.

import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'
import { saveNote } from '../data/notes.ts'
import { useSupabase } from '../data/supabaseContext.ts'
import { describeRequestError } from '../lib/backendMessages.ts'
import { notesQueryKey } from './useBooks.ts'

/** How long after the last keystroke a note saves itself. */
export const NOTE_AUTOSAVE_DELAY_MS = 800

export type NoteSaveState =
  | { state: 'idle' }
  | { state: 'saving' }
  | { state: 'saved' }
  | { state: 'failed'; message: string }

export function useBookNote(userId: string, bookId: string, savedNote: string | null) {
  const client = useSupabase()
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState(savedNote ?? '')
  const [saveState, setSaveState] = useState<NoteSaveState>({ state: 'idle' })
  // Text typed but not yet sent, the autosave timer, the chain that keeps saves in order, and which save is newest.
  const unsaved = useRef<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const saves = useRef<Promise<void>>(Promise.resolve())
  const latestSave = useRef(0)

  const saveNow = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const text = unsaved.current
    if (text === null) return
    unsaved.current = null
    const thisSave = ++latestSave.current
    setSaveState({ state: 'saving' })
    saves.current = saves.current.then(async () => {
      try {
        await saveNote(client, userId, bookId, text)
        queryClient.setQueryData<Map<string, string>>(notesQueryKey(userId), (notes) => {
          const next = new Map(notes)
          if (text.trim() === '') next.delete(bookId)
          else next.set(bookId, text)
          return next
        })
        if (thisSave === latestSave.current && unsaved.current === null) setSaveState({ state: 'saved' })
      } catch (error) {
        console.error('Could not save note', error)
        setSaveState({ state: 'failed', message: describeRequestError(error, 'save your note') })
      }
    })
  }, [client, queryClient, userId, bookId])

  const changeDraft = useCallback(
    (text: string) => {
      setDraft(text)
      unsaved.current = text
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(saveNow, NOTE_AUTOSAVE_DELAY_MS)
    },
    [saveNow],
  )

  // Closing the editor saves whatever is still waiting for the autosave.
  useEffect(() => saveNow, [saveNow])

  return { draft, changeDraft, saveState }
}
