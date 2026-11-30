// ABOUTME: Root component for the shelf-life app.
// ABOUTME: Shows the sign-in screen until the reader is signed in, then the books or the reading stats.

import { useQueryClient } from '@tanstack/react-query'
import { LoginScreen } from './auth/LoginScreen.tsx'
import { useSession } from './auth/useSession.ts'
import { BrowsePage } from './books/BrowsePage.tsx'
import { useSupabase } from './data/supabaseContext.ts'
import { StatsPage } from './stats/StatsPage.tsx'
import { useCurrentPage, type AppPage } from './useCurrentPage.ts'

const PAGES: { page: AppPage; label: string }[] = [
  { page: 'books', label: 'Books' },
  { page: 'stats', label: 'Stats' },
]

function App() {
  const [currentPage, showPage] = useCurrentPage()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const session = useSession()

  if (session.status === 'loading') {
    return <p className="p-4 text-gray-600">Loading…</p>
  }
  if (session.status === 'signedOut') {
    return <LoginScreen />
  }

  async function signOut() {
    const { error } = await client.auth.signOut()
    if (error) console.error('Sign out failed', error)
    // Drop everything loaded for this reader so the next one starts clean.
    queryClient.clear()
  }

  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
        <h1 className="text-xl font-semibold tracking-tight">shelf-life</h1>
        <nav aria-label="Pages" className="inline-flex overflow-hidden rounded-md border border-gray-300">
          {PAGES.map(({ page, label }) => (
            <button
              key={page}
              type="button"
              aria-current={currentPage === page ? 'page' : undefined}
              onClick={() => showPage(page)}
              className={`px-3 py-1 text-sm ${currentPage === page ? 'bg-gray-900 text-white' : 'bg-white text-gray-700'}`}
            >
              {label}
            </button>
          ))}
        </nav>
        <button type="button" onClick={signOut} className="text-sm text-gray-700 underline">
          Sign out
        </button>
      </header>
      <main className="p-4">
        {currentPage === 'stats' ? (
          <StatsPage userId={session.session.user.id} />
        ) : (
          <BrowsePage userId={session.session.user.id} />
        )}
      </main>
    </div>
  )
}

export default App
