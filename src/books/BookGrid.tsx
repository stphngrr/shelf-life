// ABOUTME: Cover grid of books, each with its title, author, status, and quick-mark buttons.
// ABOUTME: Presentational: reports status changes and requests to open a book to its parent.

import type { BookStatus } from '../types/catalog.ts'
import { BookCover } from './BookCover.tsx'
import { NoteMarker } from './NoteMarker.tsx'
import { QuickMarkButtons } from './QuickMarkButtons.tsx'
import { StatusBadge } from './StatusBadge.tsx'
import { STATUS_COVER_CLASSES, STATUS_COVER_FRAME_CLASSES, STATUS_TEXT_CLASSES } from './statusStyles.ts'
import type { BrowseBook } from './useBooks.ts'

/** Props shared by every way of showing a set of books. */
export interface BookViewProps {
  books: BrowseBook[]
  onToggleStatus: (book: BrowseBook, status: BookStatus) => void
  onOpen: (book: BrowseBook) => void
}

export function BookGrid({ books, onToggleStatus, onOpen }: BookViewProps) {
  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
      {books.map((book) => (
        <li key={book.entryId}>
          <article aria-label={book.title} data-status={book.status?.status} className="group flex h-full flex-col gap-2">
            <button type="button" onClick={() => onOpen(book)} className="flex flex-col gap-2 text-left">
              <span className={`block rounded ${STATUS_COVER_FRAME_CLASSES}`}>
                <BookCover url={book.coverUrl} className={`block aspect-[2/3] w-full rounded ${STATUS_COVER_CLASSES}`} />
              </span>
              <span className={`line-clamp-2 text-sm font-semibold ${STATUS_TEXT_CLASSES}`}>{book.title}</span>
            </button>
            <p className={`line-clamp-1 text-xs text-gray-600 ${STATUS_TEXT_CLASSES}`}>{book.author}</p>
            <div className="flex items-center gap-2">
              <StatusBadge status={book.status} />
              <NoteMarker note={book.note} />
            </div>
            <div className="mt-auto">
              <QuickMarkButtons current={book.status?.status ?? null} onToggle={(status) => onToggleStatus(book, status)} />
            </div>
          </article>
        </li>
      ))}
    </ul>
  )
}
