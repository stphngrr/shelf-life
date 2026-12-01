# Book length from Open Library

Backlog item "Book length from other sources" from the design spec §10.

## Design

- **Storage:** `books.page_count int` (null = unknown), `page_count_source`
  (`open_library_edition` or `open_library_median`), `page_count_checked_at`.
- **Job:** `scripts/fill-page-counts.ts`, run by a weekly `lengths.yml`
  (Tuesdays, after Monday's import) and on demand; connects with
  `SUPABASE_DB_URL` like the import.
  1. Books with an ISBN, no page count, and not checked in the last 30 days
     (so new books are retried as Open Library adds them), up to a per-run cap.
  2. Batches of 40 ISBNs (13, else 10) to `/api/books?jscmd=data`; a book's
     own edition `number_of_pages` wins.
  3. Still missing: `/search.json?isbn=…&fields=number_of_pages_median`, the
     median across the work's editions.
  4. Counts under 10 or over 5,000 are treated as unknown. Never matched by
     title (title search returned the wrong books in the investigation).
  5. Each book's result (or its miss) is saved as it goes, with
     `page_count_checked_at`, so a run that stops part way keeps its progress.
- **Politeness:** about one request a second, a `User-Agent` naming the app and
  its repository (no email), 30 s timeouts, retries with backoff on network
  errors and 5xx; the run fails loudly if Open Library stays unreachable.
- **App:** `CatalogItem.pageCount`. List rows and the detail panel show
  "N pages". A Length filter row — Short (under 250) · Medium (250–399) ·
  Long (400+) · Unknown — combines with OR like years, none = all, saved in the
  URL as `length=`.
- **Tests:** the Open Library client and the job run against a local server
  replaying real recorded responses (`tests/fixtures/open-library/`), as the
  NPR import tests do; one manual run against the real Open Library locally
  before production.

## Steps (TDD)

1. Migration + schema test; regenerate types.
2. Open Library client (`scripts/openLibrary/`): batch lookup, median lookup,
   sanity bounds, retries. Integration tests against the replay server.
3. Job: selection (missing, ISBN, 30-day recheck, cap), saving results and
   misses. Integration tests; CLI test; local run against Open Library.
4. App: `pageCount` in the catalog, length filter (filters + URL), display.
   Unit + integration tests; E2E.
5. `lengths.yml`; production migration (Stephanie's OK) before merge; run the
   workflow; spec update.
