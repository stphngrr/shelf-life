// ABOUTME: Tracks which book's detail panel is open, as an entry in the browser's history.
// ABOUTME: Opening adds an entry with the same URL, so the back button (or a phone's back gesture) closes the panel.

import { useCallback, useEffect, useState } from 'react'

/** The key in history.state that marks an entry as having a book's panel open. */
const OPEN_ENTRY_KEY = 'shelfLifeOpenEntry'

function entryInHistoryState(): string | null {
  const state: unknown = window.history.state
  if (state && typeof state === 'object' && OPEN_ENTRY_KEY in state) {
    return (state as Record<string, string>)[OPEN_ENTRY_KEY]
  }
  return null
}

export function useOpenEntry(): [string | null, (entryId: string) => void, () => void] {
  const [openEntryId, setOpenEntryId] = useState<string | null>(null)

  // Back and forward move between entries with and without an open panel.
  useEffect(() => {
    const followHistory = () => setOpenEntryId(entryInHistoryState())
    window.addEventListener('popstate', followHistory)
    return () => window.removeEventListener('popstate', followHistory)
  }, [])

  const open = useCallback((entryId: string) => {
    window.history.pushState({ ...window.history.state, [OPEN_ENTRY_KEY]: entryId }, '', window.location.href)
    setOpenEntryId(entryId)
  }, [])

  // Closes at once, then removes the panel's history entry so the next back goes where the user expects.
  const close = useCallback(() => {
    setOpenEntryId(null)
    if (entryInHistoryState() !== null) window.history.back()
  }, [])

  return [openEntryId, open, close]
}
