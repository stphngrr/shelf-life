// ABOUTME: Integration tests for the signed-in browse page and the app around it.
// ABOUTME: Renders the real app against the local Supabase stack with the NPR fixture imported.
// @vitest-environment jsdom

import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import App from '../../src/App.tsx'
import { BrowsePage } from '../../src/books/BrowsePage.tsx'
import { statusesQueryKey } from '../../src/books/useBooks.ts'
import { createAppSupabaseClient, type AppSupabaseClient } from '../../src/data/supabaseClient.ts'
import { fixtureEntries, runImport, syntheticEntries } from './catalogFixtures.ts'
import { createAppWrapper } from './queryWrapper.tsx'
import { createTestUser, resetDatabase, secretClient, sql } from './supabase.ts'

function appClient(url = process.env.VITE_SUPABASE_URL!) {
  return createAppSupabaseClient(url, process.env.VITE_SUPABASE_PUBLISHABLE_KEY!, {
    storageKey: `app-test-${crypto.randomUUID()}`,
  })
}

/** Signs the app client in as a new reader, the way a magic link would. */
async function signedInAppClient(): Promise<{ client: AppSupabaseClient; userId: string }> {
  const { user } = await createTestUser()
  const client = appClient()
  const { data } = await secretClient().auth.admin.generateLink({ type: 'magiclink', email: user.email! })
  const { error } = await client.auth.verifyOtp({ token_hash: data.properties!.hashed_token, type: 'magiclink' })
  if (error) throw error
  return { client, userId: user.id }
}

describe('browse page', () => {
  beforeEach(async () => {
    window.history.replaceState(null, '', '/')
    await resetDatabase()
    await runImport(fixtureEntries)
  })

  it('shows every year in the catalog and the number of matching books', async () => {
    const { client, userId } = await signedInAppClient()
    const { wrapper: Wrapper } = createAppWrapper(client)

    render(<BrowsePage userId={userId} />, { wrapper: Wrapper })

    expect(await screen.findByRole('status')).toHaveTextContent('26 books')
    const years = within(screen.getByRole('group', { name: 'Years' })).getAllByRole('button')
    expect(years.map((b) => b.textContent)).toEqual([
      '2025', '2024', '2023', '2022', '2021', '2020', '2019', '2018', '2013',
    ])
  })

  it('narrows the books by year and records the filter in the URL', async () => {
    const { client, userId } = await signedInAppClient()
    const { wrapper: Wrapper } = createAppWrapper(client)
    render(<BrowsePage userId={userId} />, { wrapper: Wrapper })
    await screen.findByText('26 books')

    await userEvent.setup().click(within(screen.getByRole('group', { name: 'Years' })).getByRole('button', { name: '2024' }))

    expect(screen.getByRole('status')).toHaveTextContent('4 books')
    expect(window.location.hash).toBe('#years=2024')
  })

  it('starts from filters already in the URL', async () => {
    window.history.replaceState(null, '', '/#years=2013')
    const { client, userId } = await signedInAppClient()
    const { wrapper: Wrapper } = createAppWrapper(client)

    render(<BrowsePage userId={userId} />, { wrapper: Wrapper })

    expect(await screen.findByRole('status')).toHaveTextContent('1 book')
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

    it('explains how to restore the project', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { wrapper: Wrapper } = createAppWrapper(appClient(pausedUrl))

      render(<BrowsePage userId="some-user" />, { wrapper: Wrapper })

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'The Supabase project is paused. Restore it from the Supabase dashboard, then try again.',
      )
    })
  })
})

describe('browsing and marking books', () => {
  let client: AppSupabaseClient
  let userId: string

  beforeEach(async () => {
    window.history.replaceState(null, '', '/')
    localStorage.clear()
    await resetDatabase()
  })

  async function renderPage() {
    ;({ client, userId } = await signedInAppClient())
    const { wrapper: Wrapper } = createAppWrapper(client)
    render(<BrowsePage userId={userId} />, { wrapper: Wrapper })
    await screen.findByRole('status')
    return userEvent.setup()
  }

  function card(title: string) {
    return within(screen.getByRole('article', { name: title }))
  }

  async function storedStatus(title: string) {
    const rows = await sql(
      `select s.status, s.date_read::text as date_read, s.rating_quarters from public.book_statuses s
       join public.books b on b.id = s.book_id where b.title = $1`,
      [title],
    )
    return rows[0] ?? null
  }

  it('shows books newest year first, then by title', async () => {
    await runImport(fixtureEntries)
    await renderPage()

    const titles = screen.getAllByRole('article').map((a) => a.getAttribute('aria-label'))
    expect(titles.slice(0, 2)).toEqual(['A Book of Maps for You', 'An Oral History of Atlantis: Stories'])
    expect(titles.at(-1)).toBe('A Constellation Of Vital Phenomena: A Novel')
  })

  // These pages hold hundreds of cards, where role queries (which compute every element's accessible
  // name) take seconds each in jsdom, so they count cards and find the paging button directly.
  function shownBookCount(): number {
    return document.querySelectorAll('article').length
  }

  it('shows 480 books at a time', async () => {
    await runImport(syntheticEntries(970))
    const user = await renderPage()

    expect(shownBookCount()).toBe(480)
    await user.click(screen.getByText('Show 480 more', { selector: 'button' }))
    expect(shownBookCount()).toBe(960)
    await user.click(screen.getByText('Show 10 more', { selector: 'button' }))

    expect(shownBookCount()).toBe(970)
    expect(screen.queryByText(/^Show \d+ more$/, { selector: 'button' })).toBeNull()
  })

  it('starts again from the first 480 when the filters change', async () => {
    await runImport(syntheticEntries(490))
    const user = await renderPage()
    await user.click(screen.getByText('Show 10 more', { selector: 'button' }))

    await user.click(within(screen.getByRole('group', { name: 'Status' })).getByRole('button', { name: 'Dismissed' }))

    expect(shownBookCount()).toBe(480)
  })

  describe('matching all or any of the chosen tags', () => {
    beforeEach(async () => {
      await runImport(fixtureEntries)
    })

    async function chooseTags(user: ReturnType<typeof userEvent.setup>, ...tags: string[]) {
      const group = within(screen.getByRole('group', { name: 'Tags' }))
      for (const tag of tags) await user.click(group.getByRole('button', { name: tag }))
    }

    it('offers the choice only once two tags are chosen', async () => {
      const user = await renderPage()
      await chooseTags(user, 'fiction')
      expect(screen.queryByRole('group', { name: 'Tag match' })).toBeNull()

      await chooseTags(user, 'nonfiction')

      const match = within(screen.getByRole('group', { name: 'Tag match' }))
      expect(match.getByRole('button', { name: 'Match all tags' })).toHaveAttribute('aria-pressed', 'true')
      expect(match.getByRole('button', { name: 'Match any tag' })).toHaveAttribute('aria-pressed', 'false')
    })

    it('widens the results to books with any chosen tag, and keeps that in the URL', async () => {
      const user = await renderPage()
      await chooseTags(user, 'fiction', 'nonfiction')
      expect(screen.getByRole('status')).toHaveTextContent('No books match')

      await user.click(screen.getByRole('button', { name: 'Match any tag' }))

      expect(screen.getByRole('status')).toHaveTextContent('21 books')
      expect(screen.getByRole('button', { name: 'Match any tag' })).toHaveAttribute('aria-pressed', 'true')
      expect(window.location.hash).toBe('#tags=fiction%7Cnonfiction&tagMatch=any')
    })

    it('goes back to matching all tags with the back button', async () => {
      const user = await renderPage()
      await chooseTags(user, 'fiction', 'nonfiction')
      await user.click(screen.getByRole('button', { name: 'Match any tag' }))

      window.history.back()

      await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('No books match'))
      expect(screen.getByRole('button', { name: 'Match all tags' })).toHaveAttribute('aria-pressed', 'true')
    })

    it('resets to matching all tags when the filters are cleared', async () => {
      const user = await renderPage()
      await chooseTags(user, 'fiction', 'nonfiction')
      await user.click(screen.getByRole('button', { name: 'Match any tag' }))

      await user.click(screen.getByRole('button', { name: 'Clear filters' }))
      await chooseTags(user, 'fiction', 'nonfiction')

      expect(screen.getByRole('button', { name: 'Match all tags' })).toHaveAttribute('aria-pressed', 'true')
      expect(screen.getByRole('status')).toHaveTextContent('No books match')
    })
  })

  describe('excluding tags', () => {
    const KIDS = 'kids’ books'

    beforeEach(async () => {
      await runImport(fixtureEntries)
    })

    function tagRow() {
      return within(screen.getByRole('group', { name: 'Tags' }))
    }

    /** Each chip's tag, whatever its state. */
    function tagRowOrder() {
      return tagRow()
        .getAllByRole('button')
        .map((button) => (button.getAttribute('aria-label') ?? button.textContent).replace(/, excluded$/, ''))
    }

    function chosenTagNames() {
      return within(screen.getByRole('group', { name: 'Chosen tags' }))
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-label') ?? button.textContent)
    }

    it('cycles a tag through included, excluded, and off', async () => {
      const user = await renderPage()

      await user.click(tagRow().getByRole('button', { name: KIDS }))
      expect(tagRow().getByRole('button', { name: KIDS })).toHaveAttribute('aria-pressed', 'true')
      expect(screen.getByRole('status')).toHaveTextContent('4 books')

      await user.click(tagRow().getByRole('button', { name: KIDS }))
      expect(tagRow().getByRole('button', { name: `${KIDS}, excluded` })).toHaveAttribute('aria-pressed', 'false')
      expect(screen.getByRole('status')).toHaveTextContent('22 books')
      expect(window.location.hash).toBe('#notTags=kids%E2%80%99+books')

      await user.click(tagRow().getByRole('button', { name: `${KIDS}, excluded` }))
      expect(tagRow().getByRole('button', { name: KIDS })).toHaveAttribute('aria-pressed', 'false')
      expect(screen.getByRole('status')).toHaveTextContent('26 books')
      expect(window.location.hash).toBe('')
    })

    it('excludes a tag while matching any of the included ones', async () => {
      const user = await renderPage()
      await user.click(tagRow().getByRole('button', { name: 'fiction' }))
      await user.click(tagRow().getByRole('button', { name: 'nonfiction' }))
      await user.click(screen.getByRole('button', { name: 'Match any tag' }))
      expect(screen.getByRole('status')).toHaveTextContent('21 books')

      await user.click(tagRow().getByRole('button', { name: KIDS }))
      await user.click(tagRow().getByRole('button', { name: KIDS }))

      expect(screen.getByRole('status')).toHaveTextContent('20 books')
    })

    it('lists the chosen tags in their own row, included first, without reordering the full row', async () => {
      const user = await renderPage()
      const fullRowOrder = tagRowOrder()
      expect(screen.queryByRole('group', { name: 'Chosen tags' })).toBeNull()

      await user.click(tagRow().getByRole('button', { name: KIDS }))
      await user.click(tagRow().getByRole('button', { name: KIDS }))
      await user.click(tagRow().getByRole('button', { name: 'nonfiction' }))

      expect(chosenTagNames()).toEqual(['nonfiction', `${KIDS}, excluded`])
      expect(tagRowOrder()).toEqual(fullRowOrder)
    })

    it('cycles a tag from the chosen row too', async () => {
      const user = await renderPage()
      await user.click(tagRow().getByRole('button', { name: 'nonfiction' }))

      await user.click(within(screen.getByRole('group', { name: 'Chosen tags' })).getByRole('button', { name: 'nonfiction' }))

      expect(chosenTagNames()).toEqual(['nonfiction, excluded'])
      expect(tagRow().getByRole('button', { name: 'nonfiction, excluded' })).toBeInTheDocument()
    })

    it('clears excluded tags with the other filters', async () => {
      const user = await renderPage()
      await user.click(tagRow().getByRole('button', { name: KIDS }))
      await user.click(tagRow().getByRole('button', { name: KIDS }))
      expect(screen.getByRole('status')).toHaveTextContent('22 books')

      await user.click(screen.getByRole('button', { name: 'Clear filters' }))

      expect(screen.getByRole('status')).toHaveTextContent('26 books')
      expect(screen.queryByRole('group', { name: 'Chosen tags' })).toBeNull()
    })
  })

  describe('styling books by status', () => {
    beforeEach(async () => {
      await runImport(fixtureEntries)
      window.history.replaceState(null, '', '/#status=unmarked%7Cwant_to_read%7Con_hold%7Cread%7Cdismissed')
    })

    function presentedStatus(title: string) {
      return screen.getByRole('article', { name: title }).getAttribute('data-status')
    }

    it.each(['Grid', 'List'])('marks each card with its status in the %s view, following quick marks', async (view) => {
      const user = await renderPage()
      await user.click(within(screen.getByRole('group', { name: 'View' })).getByRole('button', { name: view }))
      expect(presentedStatus('Baldwin: A Love Story')).toBeNull()

      await user.click(card('Baldwin: A Love Story').getByRole('button', { name: 'Want' }))
      await user.click(card('A Book of Maps for You').getByRole('button', { name: 'Read' }))
      await user.click(card('Vulture').getByRole('button', { name: 'Dismiss' }))
      await user.click(card('An Oral History of Atlantis: Stories').getByRole('button', { name: 'Hold' }))

      expect(presentedStatus('Baldwin: A Love Story')).toBe('want_to_read')
      expect(presentedStatus('A Book of Maps for You')).toBe('read')
      expect(presentedStatus('Vulture')).toBe('dismissed')
      expect(presentedStatus('An Oral History of Atlantis: Stories')).toBe('on_hold')
      expect(presentedStatus('A Short Walk Through a Wide World')).toBeNull()

      await user.click(card('Vulture').getByRole('button', { name: 'Dismiss' }))
      expect(presentedStatus('Vulture')).toBeNull()
    })
  })

  it('narrows the books by length, recording it in the URL', async () => {
    await runImport(fixtureEntries)
    await sql(
      `update public.books set page_count = case title when 'Baldwin: A Love Story' then 688 else 40 end
        where title in ('Baldwin: A Love Story', 'A Book of Maps for You')`,
    )
    const user = await renderPage()
    const lengths = within(screen.getByRole('group', { name: 'Length' }))

    await user.click(lengths.getByRole('button', { name: 'Long (400+)' }))
    expect(screen.getByRole('status')).toHaveTextContent('1 book')
    expect(screen.getByRole('article', { name: 'Baldwin: A Love Story' })).toBeInTheDocument()
    expect(window.location.hash).toBe('#length=long')

    await user.click(lengths.getByRole('button', { name: 'Unknown length' }))
    expect(screen.getByRole('status')).toHaveTextContent('25 books')
    expect(screen.queryByRole('article', { name: 'A Book of Maps for You' })).toBeNull()
  })

  it('switches to the list view and remembers it on this device', async () => {
    await runImport(fixtureEntries)
    const user = await renderPage()
    expect(card('Baldwin: A Love Story').queryByText('2025')).toBeNull()

    await user.click(within(screen.getByRole('group', { name: 'View' })).getByRole('button', { name: 'List' }))

    expect(card('Baldwin: A Love Story').getByText('2025')).toBeInTheDocument()
    cleanup()
    const { wrapper: Wrapper } = createAppWrapper(client)
    render(<BrowsePage userId={userId} />, { wrapper: Wrapper })
    await screen.findByRole('status')
    expect(within(screen.getByRole('group', { name: 'View' })).getByRole('button', { name: 'List' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(card('Baldwin: A Love Story').getByText('2025')).toBeInTheDocument()
  })

  it('marks a book read with one tap and saves it', async () => {
    await runImport(fixtureEntries)
    const user = await renderPage()

    await user.click(card('Baldwin: A Love Story').getByRole('button', { name: 'Read' }))

    expect(card('Baldwin: A Love Story').getByTestId('status-badge')).toHaveTextContent('Read')
    await waitFor(async () =>
      expect(await storedStatus('Baldwin: A Love Story')).toEqual({ status: 'read', date_read: null, rating_quarters: null }),
    )
  })

  it('hides a dismissed book from the default view', async () => {
    await runImport(fixtureEntries)
    const user = await renderPage()

    await user.click(card('Baldwin: A Love Story').getByRole('button', { name: 'Dismiss' }))

    expect(screen.queryByRole('article', { name: 'Baldwin: A Love Story' })).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent('25 books')
    await waitFor(async () => expect((await storedStatus('Baldwin: A Love Story'))?.status).toBe('dismissed'))
  })

  describe('leaving Read on a book with a date or rating', () => {
    async function renderWithRatedBook() {
      await runImport(fixtureEntries)
      ;({ client, userId } = await signedInAppClient())
      await sql(
        `insert into public.book_statuses (user_id, book_id, status, date_read, rating_quarters)
         select $1, b.id, 'read', '2025-06-14', 15 from public.books b where b.title = 'Baldwin: A Love Story'`,
        [userId],
      )
      const { wrapper: Wrapper } = createAppWrapper(client)
      render(<BrowsePage userId={userId} />, { wrapper: Wrapper })
      await screen.findByRole('status')
      return userEvent.setup()
    }

    it('keeps the date and rating when the reader declines', async () => {
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
      const user = await renderWithRatedBook()

      await user.click(card('Baldwin: A Love Story').getByRole('button', { name: 'Want' }))

      expect(confirm).toHaveBeenCalledWith(
        'Change the status of "Baldwin: A Love Story"? Its date read and rating will be cleared.',
      )
      expect(card('Baldwin: A Love Story').getByTestId('status-badge')).toHaveTextContent('Read · ★ 3.75')
      expect(await storedStatus('Baldwin: A Love Story')).toEqual({
        status: 'read',
        date_read: '2025-06-14',
        rating_quarters: 15,
      })
    })

    it('clears them when the reader confirms', async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(true)
      const user = await renderWithRatedBook()

      await user.click(card('Baldwin: A Love Story').getByRole('button', { name: 'Want' }))

      await waitFor(async () =>
        expect(await storedStatus('Baldwin: A Love Story')).toEqual({
          status: 'want_to_read',
          date_read: null,
          rating_quarters: null,
        }),
      )
    })
  })

  it('explains a failed save and lets the reader dismiss the message', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    await runImport(fixtureEntries)
    const user = await renderPage()
    // With the account gone, the database rejects the status's reference to it.
    await secretClient().auth.admin.deleteUser(userId)

    await user.click(card('Baldwin: A Love Story').getByRole('button', { name: 'Read' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/^Could not save your change: /)
    expect(card('Baldwin: A Love Story').queryByTestId('status-badge')).toBeNull()
    expect(consoleError).toHaveBeenCalledWith('Could not save status', expect.anything())

    await user.click(screen.getByRole('button', { name: 'Dismiss message' }))
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('signing out', () => {
  beforeEach(async () => {
    window.history.replaceState(null, '', '/')
    await resetDatabase()
    await runImport(fixtureEntries)
  })

  it('forgets the reader’s loaded statuses', async () => {
    const { client, userId } = await signedInAppClient()
    const { wrapper: Wrapper, queryClient } = createAppWrapper(client)
    render(<App />, { wrapper: Wrapper })
    await screen.findByText('26 books')
    expect(queryClient.getQueryData(statusesQueryKey(userId))).toBeDefined()

    await userEvent.setup().click(screen.getByRole('button', { name: 'Sign out' }))

    await screen.findByRole('button', { name: 'Email me a sign-in link' })
    await waitFor(() => expect(queryClient.getQueryData(statusesQueryKey(userId))).toBeUndefined())
  })
})
