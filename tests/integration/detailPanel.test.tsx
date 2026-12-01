// ABOUTME: Integration tests for opening a book's detail panel and editing its status and read details.
// ABOUTME: Renders the browse page against the local Supabase stack with the NPR fixture imported.
// @vitest-environment jsdom

import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { BrowsePage } from '../../src/books/BrowsePage.tsx'
import { DetailPanel } from '../../src/books/DetailPanel.tsx'
import type { BrowseBook } from '../../src/books/useBooks.ts'
import { createAppSupabaseClient, type AppSupabaseClient } from '../../src/data/supabaseClient.ts'
import { fixtureEntries, runImport } from './catalogFixtures.ts'
import { createAppWrapper } from './queryWrapper.tsx'
import { createTestUser, resetDatabase, secretClient, sql } from './supabase.ts'

function appClient(url = process.env.VITE_SUPABASE_URL!) {
  return createAppSupabaseClient(url, process.env.VITE_SUPABASE_PUBLISHABLE_KEY!, {
    storageKey: `app-test-${crypto.randomUUID()}`,
  })
}

async function signedInAppClient(): Promise<{ client: AppSupabaseClient; userId: string }> {
  const { user } = await createTestUser()
  const client = appClient()
  const { data } = await secretClient().auth.admin.generateLink({ type: 'magiclink', email: user.email! })
  const { error } = await client.auth.verifyOtp({ token_hash: data.properties!.hashed_token, type: 'magiclink' })
  if (error) throw error
  return { client, userId: user.id }
}

async function storedStatus(title: string) {
  const rows = await sql(
    `select s.status, s.date_read::text as date_read, s.rating_quarters, s.read_format from public.book_statuses s
     join public.books b on b.id = s.book_id where b.title = $1`,
    [title],
  )
  return rows[0] ?? null
}

async function storedNote(title: string): Promise<string | null> {
  const rows = await sql<{ note: string }>(
    `select n.note from public.book_notes n join public.books b on b.id = n.book_id where b.title = $1`,
    [title],
  )
  return rows[0]?.note ?? null
}

describe('detail panel', () => {
  beforeEach(async () => {
    window.history.replaceState(null, '', '/')
    localStorage.clear()
    await resetDatabase()
    await runImport(fixtureEntries)
  })

  async function openBaldwin() {
    const { client, userId } = await signedInAppClient()
    const { wrapper: Wrapper } = createAppWrapper(client)
    render(<BrowsePage userId={userId} />, { wrapper: Wrapper })
    await screen.findByRole('status')
    const user = userEvent.setup()
    const card = within(screen.getByRole('article', { name: 'Baldwin: A Love Story' }))
    await user.click(card.getByRole('button', { name: 'Baldwin: A Love Story' }))
    const dialog = await screen.findByRole('dialog', { name: 'Baldwin: A Love Story' })
    return { user, dialog: within(dialog) }
  }

  it('opens a book’s details, loading its blurb and reviewers', async () => {
    const { dialog } = await openBaldwin()

    expect(await dialog.findByText('Recommended by Adriana Gallardo')).toBeInTheDocument()
    expect(dialog.getByTestId('blurb')).toHaveTextContent('The book is massive at 720 pages')
  })

  it('moves focus into the panel when it opens', async () => {
    const { dialog } = await openBaldwin()

    expect(dialog.getByRole('button', { name: 'Close' })).toHaveFocus()
  })

  it('keeps keyboard focus out of the page behind it while open', async () => {
    await openBaldwin()

    expect(screen.getByRole('article', { name: 'Baldwin: A Love Story', hidden: true }).closest('[inert]')).not.toBeNull()
    expect(screen.getByRole('dialog').closest('[inert]')).toBeNull()
  })

  it('returns focus to the book it was opened from when it closes', async () => {
    const { user } = await openBaldwin()

    await user.keyboard('{Escape}')

    const card = within(screen.getByRole('article', { name: 'Baldwin: A Love Story' }))
    expect(card.getByRole('button', { name: 'Baldwin: A Love Story' })).toHaveFocus()
    expect(screen.getByRole('article', { name: 'Baldwin: A Love Story' }).closest('[inert]')).toBeNull()
  })

  it('closes with the close button', async () => {
    const { user, dialog } = await openBaldwin()

    await user.click(dialog.getByRole('button', { name: 'Close' }))

    expect(screen.queryByRole('dialog')).toBeNull()
  })

  describe('notes', () => {
    function noteMarker(title: string) {
      return within(screen.getByRole('article', { name: title })).queryByRole('img', { name: 'Has a note' })
    }

    it('saves a note a moment after typing stops', async () => {
      const { user, dialog } = await openBaldwin()

      await user.type(await dialog.findByLabelText('Notes'), 'Mom recommended this.')

      await waitFor(async () => expect(await storedNote('Baldwin: A Love Story')).toBe('Mom recommended this.'))
      await waitFor(() => expect(dialog.getByTestId('note-save-state')).toHaveTextContent('Saved'))
    })

    it('saves a note right away when the panel closes', async () => {
      const { user, dialog } = await openBaldwin()
      await user.type(await dialog.findByLabelText('Notes'), 'Library has the audiobook.')

      await user.click(dialog.getByRole('button', { name: 'Close' }))

      // Well inside the pause before an autosave, so only closing could have saved it.
      await waitFor(async () => expect(await storedNote('Baldwin: A Love Story')).toBe('Library has the audiobook.'), {
        timeout: 500,
      })
      await waitFor(() => expect(noteMarker('Baldwin: A Love Story')).not.toBeNull())
    })

    it('shows the saved note when the book is opened again', async () => {
      const { user, dialog } = await openBaldwin()
      await user.type(await dialog.findByLabelText('Notes'), 'Reread the last chapter.')
      await user.click(dialog.getByRole('button', { name: 'Close' }))
      await waitFor(() => expect(noteMarker('Baldwin: A Love Story')).not.toBeNull())

      await user.click(
        within(screen.getByRole('article', { name: 'Baldwin: A Love Story' })).getByRole('button', {
          name: 'Baldwin: A Love Story',
        }),
      )

      expect(within(await screen.findByRole('dialog')).getByLabelText('Notes')).toHaveValue('Reread the last chapter.')
    })

    it('deletes the note when its text is cleared', async () => {
      const { user, dialog } = await openBaldwin()
      await user.type(await dialog.findByLabelText('Notes'), 'Temporary')
      await waitFor(async () => expect(await storedNote('Baldwin: A Love Story')).toBe('Temporary'))

      await user.clear(dialog.getByLabelText('Notes'))

      await waitFor(async () => expect(await storedNote('Baldwin: A Love Story')).toBeNull())
      await waitFor(() => expect(noteMarker('Baldwin: A Love Story')).toBeNull())
    })

    it('keeps the typed text and explains when a save fails, logging the error', async () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
      await sql(`create function public.reject_notes() returns trigger language plpgsql as
                 $$ begin raise exception 'notes are read-only in this test'; end $$`)
      await sql('create trigger reject_notes before insert or update on public.book_notes for each row execute function public.reject_notes()')
      try {
        const { user, dialog } = await openBaldwin()

        await user.type(await dialog.findByLabelText('Notes'), 'Will not save')

        await waitFor(() =>
          expect(dialog.getByTestId('note-save-state')).toHaveTextContent(
            'Could not save your note: notes are read-only in this test',
          ),
        )
        expect(dialog.getByLabelText('Notes')).toHaveValue('Will not save')
        expect(consoleError).toHaveBeenCalledWith(
          'Could not save note',
          expect.objectContaining({ message: 'notes are read-only in this test' }),
        )
      } finally {
        await sql('drop trigger reject_notes on public.book_notes')
        await sql('drop function public.reject_notes()')
      }
    })
  })

  describe('browser history', () => {
    async function chooseYear2025(user: ReturnType<typeof userEvent.setup>) {
      await user.click(within(screen.getByRole('group', { name: 'Years' })).getByRole('button', { name: '2025' }))
      await waitFor(() => expect(window.location.hash).toBe('#years=2025'))
    }

    async function openBaldwinFrom2025() {
      const { client, userId } = await signedInAppClient()
      const { wrapper: Wrapper } = createAppWrapper(client)
      render(<BrowsePage userId={userId} />, { wrapper: Wrapper })
      await screen.findByRole('status')
      const user = userEvent.setup()
      await chooseYear2025(user)
      const yearCount = screen.getByRole('status').textContent
      const card = within(screen.getByRole('article', { name: 'Baldwin: A Love Story' }))
      await user.click(card.getByRole('button', { name: 'Baldwin: A Love Story' }))
      const dialog = await screen.findByRole('dialog', { name: 'Baldwin: A Love Story' })
      return { user, dialog: within(dialog), yearCount }
    }

    it('closes the panel when the browser goes back, keeping the filters', async () => {
      const { yearCount } = await openBaldwinFrom2025()

      window.history.back()

      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(window.location.hash).toBe('#years=2025')
      expect(screen.getByRole('status')).toHaveTextContent(yearCount!)
    })

    it.each([
      ['the close button', (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Close' }))],
      ['the Escape key', (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}')],
    ])('leaves no history entry behind when closed with %s', async (_, close) => {
      const { user } = await openBaldwinFrom2025()
      await close(user)
      expect(screen.queryByRole('dialog')).toBeNull()
      await waitFor(() => expect(window.history.state?.shelfLifeOpenEntry).toBeUndefined())

      window.history.back()

      await waitFor(() => expect(window.location.hash).toBe(''))
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('reopens the panel when the browser goes forward again', async () => {
      await openBaldwinFrom2025()
      window.history.back()
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

      window.history.forward()

      expect(await screen.findByRole('dialog', { name: 'Baldwin: A Love Story' })).toBeInTheDocument()
    })
  })

  it('closes with the Escape key', async () => {
    const { user } = await openBaldwin()

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('records a book as read with a rating and a format', async () => {
    const { user, dialog } = await openBaldwin()
    await dialog.findByTestId('blurb')

    await user.click(dialog.getByRole('button', { name: 'Read' }))
    await user.selectOptions(await dialog.findByLabelText('Rating'), '4.25 ★')
    await user.selectOptions(dialog.getByLabelText('Format'), 'Audiobook')

    await waitFor(async () =>
      expect(await storedStatus('Baldwin: A Love Story')).toEqual({
        status: 'read',
        date_read: null,
        rating_quarters: 17,
        read_format: 'audiobook',
      }),
    )
    expect(within(screen.getByRole('article', { name: 'Baldwin: A Love Story' })).getByTestId('status-badge')).toHaveTextContent(
      'Read · ★ 4.25',
    )
  })

  it('stays open, showing the new status, when a book is dismissed from it', async () => {
    const { user, dialog } = await openBaldwin()
    await dialog.findByTestId('blurb')

    await user.click(dialog.getByRole('button', { name: 'Dismiss' }))

    expect(dialog.getByRole('button', { name: 'Dismiss' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('article', { name: 'Baldwin: A Love Story' })).toBeNull()
  })

  describe('with a paused backend', () => {
    let pausedServer: Server
    let pausedUrl: string

    beforeAll(async () => {
      pausedServer = createServer((_request, response) => {
        response.writeHead(540, { 'content-type': 'text/plain' }).end('Project paused')
      })
      await new Promise<void>((resolve) => pausedServer.listen(0, '127.0.0.1', resolve))
      pausedUrl = `http://127.0.0.1:${(pausedServer.address() as AddressInfo).port}`
    })

    afterAll(async () => {
      await new Promise((resolve) => pausedServer.close(resolve))
    })

    it('explains why the details could not load, and logs the error', async () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
      const book: BrowseBook = {
        entryId: crypto.randomUUID(),
        bookId: crypto.randomUUID(),
        title: 'A Book',
        author: 'An Author',
        year: 2025,
        edition: null,
        tags: [],
        coverUrl: null,
        removedFromSource: false,
        pageCount: null,
        status: null,
        note: null,
      }
      const { wrapper: Wrapper } = createAppWrapper(appClient(pausedUrl))

      render(<DetailPanel userId="some-user" book={book} onClose={() => {}} onToggleStatus={() => {}} onUpdateReadDetails={() => {}} />, {
        wrapper: Wrapper,
      })

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'The Supabase project is paused. Restore it from the Supabase dashboard, then try again.',
      )
      expect(consoleError).toHaveBeenCalledWith('Could not load book details', expect.objectContaining({ reason: 'paused' }))
    })
  })
})
