// ABOUTME: Compact list of books, one row each, for scanning and marking many books quickly.
// ABOUTME: Presentational: reports status changes and requests to open a book to its parent.

import type { BookViewProps } from './BookGrid.tsx'
import { BookCover } from './BookCover.tsx'
import { NoteMarker } from './NoteMarker.tsx'
import { QuickMarkButtons } from './QuickMarkButtons.tsx'
import { StatusBadge } from './StatusBadge.tsx'
import { STATUS_COVER_CLASSES, STATUS_COVER_FRAME_CLASSES, STATUS_TEXT_CLASSES } from './statusStyles.ts'

export function BookList({ books, onToggleStatus, onOpen }: BookViewProps) {
  return (
    <ul className="divide-y divide-gray-200">
      {books.map((book) => (
        <li key={book.entryId}>
          <article
            aria-label={book.title}
            data-status={book.status?.status}
            className="group flex flex-wrap items-center gap-3 py-3 sm:flex-nowrap"
          >
            <span className={`shrink-0 rounded ${STATUS_COVER_FRAME_CLASSES}`}>
              <BookCover url={book.coverUrl} className={`block h-16 w-11 rounded ${STATUS_COVER_CLASSES}`} />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <button
                type="button"
                onClick={() => onOpen(book)}
                className={`line-clamp-2 text-left text-sm font-semibold hover:underline ${STATUS_TEXT_CLASSES}`}
              >
                {book.title}
              </button>
              <p className={`truncate text-xs text-gray-600 ${STATUS_TEXT_CLASSES}`}>{book.author}</p>
              <p className="flex gap-2 text-xs text-gray-500">
                <span>{book.year}</span>
                {book.pageCount !== null && <span className="shrink-0">{book.pageCount} pages</span>}
                <span className="truncate">{book.tags.join(' · ')}</span>
              </p>
              <div className="flex items-center gap-2">
                <StatusBadge status={book.status} />
                <NoteMarker note={book.note} />
              </div>
            </div>
            {/* Below the title on phones, beside it on wider screens. */}
            <div className="w-full sm:w-64 sm:shrink-0">
              <QuickMarkButtons current={book.status?.status ?? null} onToggle={(status) => onToggleStatus(book, status)} />
            </div>
          </article>
        </li>
      ))}
    </ul>
  )
}
