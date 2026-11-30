// ABOUTME: Integration tests for the reading stats page, against the local Supabase stack.
// ABOUTME: Reads each chart's table twin, which carries the same numbers as the bars, as a screen reader would.
// @vitest-environment jsdom

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StatsPage } from '../../src/stats/StatsPage.tsx'
import { fixtureEntries, runImport } from './catalogFixtures.ts'
import { createAppWrapper } from './queryWrapper.tsx'
import { createTestUser, resetDatabase, sql } from './supabase.ts'

async function setStatus(userId: string, sourceKey: string, status: string, details: Record<string, unknown> = {}) {
  await sql(
    `insert into public.book_statuses (user_id, book_id, status, date_read, rating_quarters, read_format)
     select $1, book_id, $3::public.book_status, $4::date, $5, $6::public.read_format
       from public.list_entries where source_key = $2`,
    [userId, sourceKey, status, details.dateRead ?? null, details.ratingQuarters ?? null, details.readFormat ?? null],
  )
}

/** A chart's table twin as rows of cell text, header row first. */
function tableRows(name: string): string[][] {
  return within(screen.getByRole('table', { name }))
    .getAllByRole('row')
    .map((row) => [...row.querySelectorAll('th, td')].map((cell) => cell.textContent ?? ''))
}

function tileValue(label: string): string | null {
  return screen.getByText(label, { selector: 'dt' }).nextElementSibling?.textContent ?? null
}

describe('stats page', () => {
  beforeEach(async () => {
    window.history.replaceState(null, '', '/?view=stats')
    await resetDatabase()
    await runImport(fixtureEntries)
  })

  async function renderStats(prepare: (userId: string) => Promise<void> = async () => {}) {
    const { user, client } = await createTestUser()
    await prepare(user.id)
    render(<StatsPage userId={user.id} />, createAppWrapper(client))
    await screen.findByRole('heading', { name: 'Reading over time' })
    return userEvent.setup()
  }

  const markSomeBooks = async (userId: string) => {
    await setStatus(userId, '2025:31', 'read', { dateRead: '2025-06-14', ratingQuarters: 15, readFormat: 'audiobook' })
    await setStatus(userId, '2025:387', 'read', { dateRead: '2025-06-02', ratingQuarters: 20, readFormat: 'print' })
    await setStatus(userId, '2025:1', 'read', { dateRead: '2024-02-01' })
    await setStatus(userId, '2024:8', 'read', { ratingQuarters: 8, readFormat: 'ebook' })
    await setStatus(userId, '2025:22', 'want_to_read')
    await setStatus(userId, '2025:262', 'on_hold')
    await setStatus(userId, '2022:1', 'dismissed')
  }

  it('totals the reader’s books by status, with their average rating', async () => {
    await renderStats(markSomeBooks)

    expect(tileValue('Read')).toBe('4')
    expect(tileValue('Want to read')).toBe('1')
    expect(tileValue('On hold')).toBe('1')
    expect(tileValue('Average rating')).toBe('3.6 ★')
  })

  it('counts books read per year, noting those with no date', async () => {
    await renderStats(markSomeBooks)

    expect(tableRows('Books read per year')).toEqual([
      ['Year', 'Books read'],
      ['2025', '2'],
      ['2024', '1'],
    ])
    expect(screen.getByText('1 read book has no date read.')).toBeInTheDocument()
  })

  it('shows the latest year by month, and another year when its bar is chosen', async () => {
    const user = await renderStats(markSomeBooks)

    expect(tableRows('Books read in 2025, by month')[6]).toEqual(['Jun', '2'])

    await user.click(screen.getByRole('button', { name: 'Show 2024 by month' }))

    const months = tableRows('Books read in 2024, by month')
    expect(months[2]).toEqual(['Feb', '1'])
    expect(months.slice(1).reduce((sum, [, count]) => sum + Number(count), 0)).toBe(1)
  })

  it('shows progress through each NPR list year', async () => {
    await renderStats(markSomeBooks)

    const rows = tableRows('Progress through each NPR list')
    expect(rows[0]).toEqual(['List', 'Read', 'On hold', 'Want to read', 'Dismissed', 'Books'])
    expect(rows[1]).toEqual(['2025', '3', '1', '1', '0', '9'])
    expect(rows).toContainEqual(['2022', '0', '0', '0', '1', '4'])
  })

  it('counts read books per tag, most-read first, then alphabetically', async () => {
    await renderStats(markSomeBooks)

    expect(tableRows('Books read per tag').slice(1, 6)).toEqual([
      ['staff picks', '3'],
      ['book club ideas', '2'],
      ['fiction', '2'],
      ['rather long', '2'],
      ['tales from around the world', '2'],
    ])
  })

  it('counts read books by format and by rating', async () => {
    await renderStats(markSomeBooks)

    expect(tableRows('Books read by format').slice(1)).toEqual([
      ['Print', '1'],
      ['Ebook', '1'],
      ['Audiobook', '1'],
      ['Not set', '1'],
    ])
    expect(tableRows('Rated books by stars').slice(1)).toEqual([
      ['5 ★', '1'],
      ['4 ★', '0'],
      ['3 ★', '1'],
      ['2 ★', '1'],
      ['1 ★', '0'],
      ['0 ★', '0'],
    ])
  })

  it('says what to do instead of drawing empty charts when nothing is read yet', async () => {
    await renderStats()

    expect(tileValue('Read')).toBe('0')
    expect(tileValue('Average rating')).toBe('—')
    expect(screen.getByText('Nothing read yet. Mark books as read to see your reading here.')).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Books read per year' })).toBeNull()
    expect(screen.getByRole('table', { name: 'Progress through each NPR list' })).toBeInTheDocument()
  })
})
