// ABOUTME: The reader's private note on a book, edited in place and saved automatically.
// ABOUTME: Shows whether the note is saving, saved, or could not be saved.

import { useId } from 'react'
import type { BrowseBook } from './useBooks.ts'
import { useBookNote, type NoteSaveState } from './useBookNote.ts'

/** The most the database stores in one note. */
const NOTE_MAX_LENGTH = 10_000

function describeSaveState(saveState: NoteSaveState): string {
  switch (saveState.state) {
    case 'idle':
      return ''
    case 'saving':
      return 'Saving…'
    case 'saved':
      return 'Saved'
    case 'failed':
      return saveState.message
  }
}

export function NoteEditor({ userId, book }: { userId: string; book: BrowseBook }) {
  const { draft, changeDraft, saveState } = useBookNote(userId, book.bookId, book.note)
  const id = useId()

  return (
    <div className="flex flex-col gap-1 text-sm">
      <label htmlFor={id} className="font-medium text-gray-700">
        Notes
      </label>
      <textarea
        id={id}
        value={draft}
        rows={4}
        maxLength={NOTE_MAX_LENGTH}
        onChange={(event) => changeDraft(event.target.value)}
        className="rounded-md border border-gray-300 px-2 py-1 focus:border-gray-900 focus:outline-none"
      />
      <p
        data-testid="note-save-state"
        aria-live="polite"
        className={`min-h-5 text-xs ${saveState.state === 'failed' ? 'text-red-700' : 'text-gray-500'}`}
      >
        {describeSaveState(saveState)}
      </p>
    </div>
  )
}
