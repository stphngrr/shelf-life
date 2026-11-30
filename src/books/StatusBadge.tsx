// ABOUTME: Colored pill showing a book's status, and its rating when the book is read and rated.
// ABOUTME: Renders nothing for an unmarked book.

import { statusBadgeText } from '../lib/statusLabels.ts'
import type { BookStatus, StatusRecord } from '../types/catalog.ts'

const PILL_COLORS: Record<BookStatus, string> = {
  want_to_read: 'bg-blue-50 text-blue-800',
  on_hold: 'bg-purple-50 text-purple-800',
  read: 'bg-green-50 text-green-800',
  dismissed: 'bg-gray-100 text-gray-700',
}

export function StatusBadge({ status }: { status: StatusRecord | null }) {
  if (!status) return null
  return (
    <p
      data-testid="status-badge"
      className={`self-start rounded-full px-2 py-0.5 text-xs font-medium ${PILL_COLORS[status.status]}`}
    >
      {statusBadgeText(status)}
    </p>
  )
}
