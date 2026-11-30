// ABOUTME: Small marker shown on a book's card or row when the reader has written a note on it.
// ABOUTME: Announced to screen readers as "Has a note".

export function NoteMarker({ note }: { note: string | null }) {
  if (note === null) return null
  return (
    <span role="img" aria-label="Has a note" title="Has a note" className="text-sm leading-none">
      📝
    </span>
  )
}
