// ABOUTME: Looks up books' page counts on Open Library by ISBN: a book's own edition, or the median across its work.
// ABOUTME: Paces its requests, retries server errors and network failures, and ignores implausible counts.

import { describeFetchError } from '../describeFetchError.ts'

/** Names the app and where it lives, as Open Library asks of regular API users. */
export const OPEN_LIBRARY_USER_AGENT = 'shelf-life (https://github.com/stphngrr/shelf-life)'

/** Page counts outside this range are data-entry errors, not real books. */
const MIN_PAGES = 10
const MAX_PAGES = 5000
const ATTEMPTS = 3
const TIMEOUT_MS = 30_000

export interface OpenLibraryOptions {
  baseUrl?: string
  /** The least time between the start of one request and the next. */
  requestGapMs?: number
  /** Wait before a retry; multiplied by the attempt number. */
  retryDelayMs?: number
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function plausiblePageCount(value: unknown): number | null {
  return Number.isInteger(value) && (value as number) >= MIN_PAGES && (value as number) <= MAX_PAGES
    ? (value as number)
    : null
}

export function createOpenLibraryClient({
  baseUrl = 'https://openlibrary.org',
  requestGapMs = 1000,
  retryDelayMs = 5000,
}: OpenLibraryOptions = {}) {
  let lastRequestAt = -Infinity

  async function getJson(path: string, params: Record<string, string>): Promise<unknown> {
    const url = `${baseUrl}${path}?${new URLSearchParams(params)}`
    let problem = ''
    for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
      if (attempt > 1) await sleep(retryDelayMs * (attempt - 1))
      await sleep(Math.max(0, lastRequestAt + requestGapMs - Date.now()))
      lastRequestAt = Date.now()
      let response: Response
      try {
        response = await fetch(url, {
          headers: { 'user-agent': OPEN_LIBRARY_USER_AGENT },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        })
      } catch (error) {
        problem = describeFetchError(error)
        continue
      }
      if (response.ok) return response.json()
      problem = `HTTP ${response.status}`
      // Server trouble and rate limits pass; any other refusal won't change on a retry.
      if (response.status < 500 && response.status !== 429) break
    }
    throw new Error(`Open Library request failed after ${ATTEMPTS} attempts: ${problem}`)
  }

  return {
    /** Page counts of these ISBNs' own editions, for those Open Library knows; one request per call. */
    async editionPageCounts(isbns: string[]): Promise<Map<string, number>> {
      const body = (await getJson('/api/books', {
        bibkeys: isbns.map((isbn) => `ISBN:${isbn}`).join(','),
        format: 'json',
        jscmd: 'data',
      })) as Record<string, { number_of_pages?: unknown }>
      const counts = new Map<string, number>()
      for (const isbn of isbns) {
        const pages = plausiblePageCount(body[`ISBN:${isbn}`]?.number_of_pages)
        if (pages !== null) counts.set(isbn, pages)
      }
      return counts
    },

    /** The median page count across all editions of the work this ISBN belongs to, or null. */
    async medianPageCount(isbn: string): Promise<number | null> {
      const body = (await getJson('/search.json', {
        isbn,
        fields: 'number_of_pages_median',
        limit: '1',
      })) as { docs?: { number_of_pages_median?: unknown }[] }
      return plausiblePageCount(body.docs?.[0]?.number_of_pages_median)
    },
  }
}

export type OpenLibraryClient = ReturnType<typeof createOpenLibraryClient>
