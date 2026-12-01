// ABOUTME: A local stand-in for openlibrary.org that replays real recorded responses for integration tests.
// ABOUTME: Tests can also queue scripted answers (errors, odd data) that are served before the recorded ones.

import { readFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

const recorded = (name: string) => readFileSync(new URL(`../fixtures/open-library/${name}`, import.meta.url), 'utf8')

/** ISBNs from the recorded responses, and what Open Library says about each. */
export const RECORDED_ISBNS = {
  /** Baldwin: its edition has 688 pages. */
  edition688: '9780374178710',
  /** A Book of Maps for You: its edition has 40 pages. */
  edition40: '9780823455706',
  /** The Wide Wide Sea: no edition count, but its work's median is 400. */
  median400: '9780385544764',
  /** Vulture: a new book Open Library doesn't know yet. */
  unknown: '9798889660958',
}

export interface OpenLibraryServer {
  url: string
  requests: IncomingMessage[]
  /** Answers served, in order, before the recorded ones. */
  scripted: { status: number; body: string }[]
  /** Forgets requests and scripted answers between tests. */
  reset(): void
  close(): Promise<void>
}

export async function startOpenLibraryServer(): Promise<OpenLibraryServer> {
  const state = { requests: [] as IncomingMessage[], scripted: [] as { status: number; body: string }[] }
  const server: Server = createServer((request, response) => {
    state.requests.push(request)
    const json = (status: number, body: string) =>
      response.writeHead(status, { 'content-type': 'application/json' }).end(body)
    const next = state.scripted.shift()
    if (next) return json(next.status, next.body)
    const url = new URL(request.url!, 'http://localhost')
    if (url.pathname === '/api/books') return json(200, recorded('books-batch.json'))
    if (url.pathname === '/search.json' && url.searchParams.get('isbn') === RECORDED_ISBNS.median400) {
      return json(200, recorded('search-median.json'))
    }
    if (url.pathname === '/search.json') return json(200, recorded('search-none.json'))
    response.writeHead(404).end()
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    get requests() {
      return state.requests
    },
    get scripted() {
      return state.scripted
    },
    reset() {
      state.requests = []
      state.scripted = []
    },
    close: () => new Promise((resolve) => server.close(() => resolve())),
  }
}
