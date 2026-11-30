// ABOUTME: End-to-end tests of the reader's main journeys in a real browser against local Supabase.
// ABOUTME: Signs in by magic link, filters, marks books, records read details, and checks they persist.

import { expect, signIn, test } from './fixtures.ts'

test('signs in with a magic link and shows the catalog', async ({ page }) => {
  await signIn(page)

  await expect(page.getByRole('heading', { level: 1, name: 'shelf-life' })).toBeVisible()
  await expect(page).not.toHaveURL(/code=/)
})

test('keeps a year filter in the URL across a reload', async ({ page }) => {
  await signIn(page)

  await page.getByRole('group', { name: 'Years' }).getByRole('button', { name: '2024' }).click()
  await expect(page.getByRole('status')).toHaveText('4 books')
  await expect(page).toHaveURL(/#years=2024$/)
  await page.reload()

  await expect(page.getByRole('status')).toHaveText('4 books')
  await expect(page.getByRole('group', { name: 'Years' }).getByRole('button', { name: '2024' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test('goes back to the previous filters with the back button', async ({ page }) => {
  await signIn(page)
  await page.getByRole('group', { name: 'Years' }).getByRole('button', { name: '2024' }).click()
  await expect(page.getByRole('status')).toHaveText('4 books')

  await page.goBack()

  await expect(page.getByRole('status')).toHaveText('26 books')
})

test('saves a quick mark across a reload', async ({ page }) => {
  await signIn(page)
  const baldwin = page.getByRole('article', { name: 'Baldwin: A Love Story' })

  await baldwin.getByRole('button', { name: 'Want' }).click()
  await expect(baldwin.getByTestId('status-badge')).toHaveText('Want to read')
  await page.reload()

  await expect(page.getByRole('article', { name: 'Baldwin: A Love Story' }).getByTestId('status-badge')).toHaveText(
    'Want to read',
  )
})

test('records a book as read with a date and a rating', async ({ page }) => {
  await signIn(page)
  await page.getByRole('article', { name: 'Baldwin: A Love Story' }).getByRole('button', { name: 'Baldwin: A Love Story' }).click()
  const panel = page.getByRole('dialog', { name: 'Baldwin: A Love Story' })
  await expect(panel.getByTestId('blurb')).toContainText('The book is massive at 720 pages')

  await panel.getByRole('button', { name: 'Read' }).click()
  await panel.getByLabel('Date read').fill('2025-06-14')
  await panel.getByLabel('Rating').selectOption({ label: '3.75 ★' })
  await expect(panel.getByLabel('Rating')).toHaveValue('15')
  await page.reload()

  const baldwin = page.getByRole('article', { name: 'Baldwin: A Love Story' })
  await expect(baldwin.getByTestId('status-badge')).toHaveText('Read · ★ 3.75')
  await baldwin.getByRole('button', { name: 'Baldwin: A Love Story' }).click()
  const reopened = page.getByRole('dialog', { name: 'Baldwin: A Love Story' })
  await expect(reopened.getByLabel('Date read')).toHaveValue('2025-06-14')
  await expect(reopened.getByLabel('Rating')).toHaveValue('15')
})

test('closes a book’s details with the back button, keeping the filters', async ({ page }) => {
  await signIn(page)
  await page.getByRole('group', { name: 'Years' }).getByRole('button', { name: '2025' }).click()
  await expect(page).toHaveURL(/#years=2025$/)
  const yearCount = await page.getByRole('status').textContent()
  await page.getByRole('article', { name: 'Baldwin: A Love Story' }).getByRole('button', { name: 'Baldwin: A Love Story' }).click()
  await expect(page.getByRole('dialog', { name: 'Baldwin: A Love Story' })).toBeVisible()

  await page.goBack()

  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page).toHaveURL(/#years=2025$/)
  await expect(page.getByRole('status')).toHaveText(yearCount!)
})

test('excludes a tag, showing chosen tags in their own row on phones only', async ({ page }, testInfo) => {
  await signIn(page)
  const tags = page.getByRole('group', { name: 'Tags', exact: true })

  await tags.getByRole('button', { name: 'kids’ books', exact: true }).click()
  await tags.getByRole('button', { name: 'kids’ books', exact: true }).click()

  await expect(page.getByRole('status')).toHaveText('22 books')
  await expect(tags.getByRole('button', { name: 'kids’ books, excluded', exact: true })).toBeVisible()
  const chosen = page.getByRole('group', { name: 'Chosen tags', exact: true })
  if (testInfo.project.name === 'phone') {
    await expect(chosen.getByRole('button', { name: 'kids’ books, excluded' })).toBeVisible()
  } else {
    await expect(chosen).toBeHidden()
  }
})

test('places a hold and records the format a book was read in, across a reload', async ({ page }) => {
  await signIn(page)
  await page.getByRole('article', { name: 'Vulture' }).getByRole('button', { name: 'Hold' }).click()
  await page.getByRole('article', { name: 'Baldwin: A Love Story' }).getByRole('button', { name: 'Baldwin: A Love Story' }).click()
  const panel = page.getByRole('dialog', { name: 'Baldwin: A Love Story' })
  await panel.getByRole('button', { name: 'Read' }).click()
  await panel.getByLabel('Format').selectOption({ label: 'Ebook' })
  await expect(panel.getByLabel('Format')).toHaveValue('ebook')

  await page.reload()

  await expect(page.getByRole('article', { name: 'Vulture' }).getByTestId('status-badge')).toHaveText('On hold')
  // The status styles are CSS, so check what the browser actually applies to the on-hold cover.
  const vultureCover = page.getByRole('article', { name: 'Vulture' }).locator('img, [data-testid="cover-placeholder"]')
  await expect(vultureCover).toHaveCSS('opacity', '0.5')
  await page.getByRole('article', { name: 'Baldwin: A Love Story' }).getByRole('button', { name: 'Baldwin: A Love Story' }).click()
  await expect(page.getByRole('dialog', { name: 'Baldwin: A Love Story' }).getByLabel('Format')).toHaveValue('ebook')
})

test('keeps every quick-mark button inside its card', async ({ page }) => {
  await signIn(page)

  for (const view of ['Grid', 'List']) {
    await page.getByRole('group', { name: 'View' }).getByRole('button', { name: view }).click()
    const card = page.getByRole('article').first()
    const cardBox = (await card.boundingBox())!
    for (const label of ['Want', 'Hold', 'Read', 'Dismiss']) {
      const box = (await card.getByRole('button', { name: label, exact: true }).boundingBox())!
      expect(box.x, `${view}: ${label} starts inside the card`).toBeGreaterThanOrEqual(cardBox.x)
      expect(box.x + box.width, `${view}: ${label} ends inside the card`).toBeLessThanOrEqual(cardBox.x + cardBox.width + 0.5)
    }
  }
})

test('keeps a note across a reload, marks the book, and finds it by the note', async ({ page }) => {
  await signIn(page)
  await page.getByRole('article', { name: 'Baldwin: A Love Story' }).getByRole('button', { name: 'Baldwin: A Love Story' }).click()
  const panel = page.getByRole('dialog', { name: 'Baldwin: A Love Story' })
  await panel.getByLabel('Notes').fill('Mom recommended this one.')
  await expect(panel.getByTestId('note-save-state')).toHaveText('Saved')

  await page.reload()

  await expect(page.getByRole('article', { name: 'Baldwin: A Love Story' }).getByRole('img', { name: 'Has a note' })).toBeVisible()
  await page.getByRole('searchbox', { name: 'Search titles, authors, and notes' }).fill('mom recommended')
  await expect(page.getByRole('status')).toHaveText('1 book')
  await expect(page.getByRole('article', { name: 'Baldwin: A Love Story' })).toBeVisible()
})

test('opens the stats from the header, and goes back to the books with the filters kept', async ({ page }) => {
  await signIn(page)
  await page.getByRole('article', { name: 'Baldwin: A Love Story' }).getByRole('button', { name: 'Read' }).click()
  await expect(page.getByRole('article', { name: 'Baldwin: A Love Story' }).getByTestId('status-badge')).toHaveText('Read')
  await page.getByRole('group', { name: 'Years' }).getByRole('button', { name: '2025' }).click()
  const yearCount = await page.getByRole('status').textContent()

  await page.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: 'Stats' }).click()

  await expect(page.getByRole('heading', { name: 'Reading over time' })).toBeVisible()
  await expect(page.getByText('Read', { exact: true }).locator('xpath=following-sibling::dd')).toHaveText('1')
  await expect(page).toHaveURL(/\?view=stats#years=2025$/)

  await page.goBack()

  await expect(page.getByRole('status')).toHaveText(yearCount!)
  await expect(page.getByRole('heading', { name: 'Reading over time' })).toHaveCount(0)
})

test('hides dismissed books until the Dismissed filter is on', async ({ page }) => {
  await signIn(page)

  await page.getByRole('article', { name: 'Baldwin: A Love Story' }).getByRole('button', { name: 'Dismiss' }).click()
  await expect(page.getByRole('article', { name: 'Baldwin: A Love Story' })).toHaveCount(0)
  await expect(page.getByRole('status')).toHaveText('25 books')
  await page.reload()
  await expect(page.getByRole('status')).toHaveText('25 books')

  await page.getByRole('group', { name: 'Status' }).getByRole('button', { name: 'Dismissed' }).click()

  await expect(page.getByRole('article', { name: 'Baldwin: A Love Story' }).getByTestId('status-badge')).toHaveText(
    'Dismissed',
  )
})

test('finds a book by searching for its author without accents', async ({ page }) => {
  await signIn(page)

  await page.getByRole('searchbox', { name: 'Search titles, authors, and notes' }).fill('canas')

  await expect(page.getByRole('status')).toHaveText('1 book')
  await expect(page.getByRole('article', { name: 'The Hacienda' })).toBeVisible()
})

test('stays signed out after signing out and reloading', async ({ page }) => {
  await signIn(page)

  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('button', { name: 'Email me a sign-in link' })).toBeVisible()
  await page.reload()

  await expect(page.getByRole('button', { name: 'Email me a sign-in link' })).toBeVisible()
})
