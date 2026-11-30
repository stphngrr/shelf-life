// ABOUTME: Which page the signed-in reader is on, books or stats, kept in the URL's query string as ?view=stats.
// ABOUTME: The filters stay in the hash, so switching pages keeps them; back and forward move between pages.

import { useCallback, useSyncExternalStore } from 'react'
import { announceLocationChange, subscribeToLocation } from './locationEvents.ts'

export type AppPage = 'books' | 'stats'

function currentPage(): AppPage {
  return new URLSearchParams(window.location.search).get('view') === 'stats' ? 'stats' : 'books'
}

export function useCurrentPage(): [AppPage, (page: AppPage) => void] {
  const page = useSyncExternalStore(subscribeToLocation, currentPage)

  const showPage = useCallback((next: AppPage) => {
    if (next === currentPage()) return
    const params = new URLSearchParams(window.location.search)
    if (next === 'stats') params.set('view', 'stats')
    else params.delete('view')
    const search = params.toString()
    const { pathname, hash } = window.location
    window.history.pushState(null, '', `${pathname}${search ? `?${search}` : ''}${hash}`)
    announceLocationChange()
  }, [])

  return [page, showPage]
}
