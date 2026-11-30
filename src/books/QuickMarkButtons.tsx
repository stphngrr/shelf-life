// ABOUTME: One-tap buttons to mark a book want to read, on hold, read, or dismissed.
// ABOUTME: The active status's button is shown pressed; pressing it again unmarks the book. Two by two when narrow.

import type { BookStatus } from '../types/catalog.ts'

const QUICK_MARKS: { status: BookStatus; label: string }[] = [
  { status: 'want_to_read', label: 'Want' },
  { status: 'on_hold', label: 'Hold' },
  { status: 'read', label: 'Read' },
  { status: 'dismissed', label: 'Dismiss' },
]

export function QuickMarkButtons({
  current,
  onToggle,
}: {
  current: BookStatus | null
  onToggle: (status: BookStatus) => void
}) {
  return (
    // Four across when there's room for them, otherwise two by two, as on a phone's two-column grid.
    <div className="@container">
      <div className="grid grid-cols-2 gap-1 @[16rem]:grid-cols-4">
        {QUICK_MARKS.map(({ status, label }) => {
          const pressed = current === status
          return (
            <button
              key={status}
              type="button"
              aria-pressed={pressed}
              onClick={() => onToggle(status)}
              className={`flex-1 rounded border px-2 py-1 text-xs font-medium ${
                pressed ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 text-gray-700 hover:border-gray-500'
              }`}
            >
              {label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
