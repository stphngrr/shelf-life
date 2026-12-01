// ABOUTME: Integration tests for the Open Library client used to find books' page counts.
// ABOUTME: A local HTTP server replays real recorded Open Library responses, as the NPR import tests do with NPR's feed.

import { readFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { createOpenLibraryClient, OPEN_LIBRARY_USER_AGENT } from '../../scripts/openLibrary/client.ts'

const recorded = (name: string) => readFileSync(new URL(`../fixtures/open-library/${name}`, import.meta.url), 'utf8')

const BALDWIN = '9780374178710'
const BOOK_OF_MAPS = '9780823455706'
const VULTURE = '9798889660958'
const WIDE_WIDE_SEA = '9780385544764'

describe('Open Library client', () => {
  let server: Server
  let baseUrl: string
  let requests: IncomingMessage[]
  /** Answers for the next requests, in order, before falling back to the recorded responses. */
  let scripted: { status: number; body: string }[]

  beforeAll(async () => {
    server = createServer((request, response) => {
      requests.push(request)
      const next = scripted.shift()
      if (next) return response.writeHead(next.status, { 'content-type': 'application/json' }).end(next.body)
      const url = new URL(request.url!, 'http://localhost')
      const json = (body: string) => response.writeHead(200, { 'content-type': 'application/json' }).end(body)
      if (url.pathname === '/api/books') return json(recorded('books-batch.json'))
      if (url.pathname === '/search.json' && url.searchParams.get('isbn') === WIDE_WIDE_SEA) {
        return json(recorded('search-median.json'))
      }
      if (url.pathname === '/search.json') return json(recorded('search-none.json'))
      response.writeHead(404).end()
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve))
  })

  beforeEach(() => {
    requests = []
    scripted = []
  })

  function client(overrides: Partial<Parameters<typeof createOpenLibraryClient>[0]> = {}) {
    return createOpenLibraryClient({ baseUrl, requestGapMs: 0, retryDelayMs: 1, ...overrides })
  }

  it('looks up a batch of ISBNs in one request, returning the editions’ page counts', async () => {
    const counts = await client().editionPageCounts([BALDWIN, BOOK_OF_MAPS, VULTURE])

    expect(counts).toEqual(
      new Map([
        [BALDWIN, 688],
        [BOOK_OF_MAPS, 40],
      ]),
    )
    expect(requests).toHaveLength(1)
    const url = new URL(requests[0].url!, 'http://localhost')
    expect(url.pathname).toBe('/api/books')
    expect(url.searchParams.get('bibkeys')).toBe(`ISBN:${BALDWIN},ISBN:${BOOK_OF_MAPS},ISBN:${VULTURE}`)
    expect(url.searchParams.get('jscmd')).toBe('data')
    expect(requests[0].headers['user-agent']).toBe(OPEN_LIBRARY_USER_AGENT)
  })

  it('finds the median page count across a work’s editions, or none', async () => {
    expect(await client().medianPageCount(WIDE_WIDE_SEA)).toBe(400)
    expect(await client().medianPageCount(VULTURE)).toBeNull()
  })

  it.each([
    ['too few pages', 3],
    ['too many pages', 9000],
    ['a page count that is not a whole number', '320 p.'],
  ])('ignores %s', async (_label, pages) => {
    scripted.push({ status: 200, body: JSON.stringify({ [`ISBN:${BALDWIN}`]: { number_of_pages: pages } }) })
    scripted.push({ status: 200, body: JSON.stringify({ docs: [{ number_of_pages_median: pages }] }) })

    expect(await client().editionPageCounts([BALDWIN])).toEqual(new Map())
    expect(await client().medianPageCount(BALDWIN)).toBeNull()
  })

  it('retries after server errors, then succeeds', async () => {
    scripted.push({ status: 503, body: '{}' }, { status: 502, body: '{}' })

    expect(await client().medianPageCount(WIDE_WIDE_SEA)).toBe(400)
    expect(requests).toHaveLength(3)
  })

  it('gives up after repeated server errors, saying why', async () => {
    scripted.push(...Array.from({ length: 4 }, () => ({ status: 503, body: '{}' })))

    await expect(client().medianPageCount(WIDE_WIDE_SEA)).rejects.toThrow(
      'Open Library request failed after 3 attempts: HTTP 503',
    )
  })

  it('reports when Open Library cannot be reached', async () => {
    const closed = createServer()
    await new Promise<void>((resolve) => closed.listen(0, '127.0.0.1', resolve))
    const closedUrl = `http://127.0.0.1:${(closed.address() as AddressInfo).port}`
    await new Promise((resolve) => closed.close(resolve))

    await expect(client({ baseUrl: closedUrl }).medianPageCount(WIDE_WIDE_SEA)).rejects.toThrow(
      'Open Library request failed after 3 attempts: fetch failed (ECONNREFUSED)',
    )
  })

  it('waits between requests so Open Library is not hammered', async () => {
    const paced = client({ requestGapMs: 150 })
    const started = Date.now()

    await paced.medianPageCount(WIDE_WIDE_SEA)
    await paced.medianPageCount(VULTURE)
    await paced.medianPageCount(BALDWIN)

    expect(Date.now() - started).toBeGreaterThanOrEqual(300)
  })
})
