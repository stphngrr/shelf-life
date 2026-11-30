# shelf-life — Design Spec

Date: 2026-11-19
Status: Approved (design walkthrough with Stephanie)

## 1. Overview

shelf-life is a private, single-user web app for tracking books from NPR's
Books We Love lists (https://apps.npr.org/best-books/). Each book can be
marked **Want to read**, **On hold** (a library hold), **Read** (optional date
read, optional 0–5 rating in quarter steps, optional format), or
**Dismissed**, or left unmarked. Data persists in a hosted
database and is accessible from any browser.

## 2. Architecture

1. **Frontend** — static SPA: React + Vite + TypeScript + Vitest. Hosted on
   GitHub Pages from the public repo `stphngrr/shelf-life`. Talks directly to
   Supabase via `@supabase/supabase-js`. No app server.
2. **Supabase (free tier)** — Postgres for catalog and statuses; Supabase Auth
   with email magic link; Row Level Security so nothing is readable without
   login. Signups disabled.
3. **Import script** — Node/TS CLI (`npm run import:npr`) that fetches NPR's
   `shelf.json`, normalizes, and upserts into catalog tables. Never touches
   statuses.
4. **GitHub Actions** — deploy to Pages; daily keep-alive (with heartbeat
   commit when needed); weekly NPR import; weekly export of reading data to the
   private repo `stphngrr/shelf-life-data`.
5. **Local dev** — OrbStack + Supabase CLI (`supabase start`). Schema changes
   are versioned migrations. Integration tests run against real local Supabase.

**Paused-backend safety net:** if Supabase is unreachable/paused, the frontend
shows a clear "backend paused — restore it in the Supabase dashboard" message.

### Supabase free tier facts (verified 2026-11-19)

- 500 MB DB, 50K MAU, 5 GB egress, 2 active projects; Pro is $25/mo.
- Free projects pause after 1 week of low activity; restorable from the
  dashboard for 90 days, after which only backup-download recovery is
  documented. Hence keep-alive + independent JSON export.

## 3. Data source (NPR)

- `https://apps.npr.org/best-books/shelf.json` — all books 2013–2025, 4,371
  records, ~2 MB, served gzipped. Per-year `{year}.json` / `{year}-detail.json`
  also exist. 2026 expected late November 2026.
- Record fields: `id`, `year`, `edition` (inconsistent casing, e.g. `Fall` /
  `fall`, and odd values like `fall (summer rewrite)`, `book ahead`), `title`,
  `author`, `reviewers[]`, `text` (HTML blurb), `tags[]`, `isbn`, `isbn10`,
  `isbn13`, `cover`, `goodreads`, `bookshop`, `itunes`, `image`, `links[]`.
- Natural key: `year` + `id` (ids repeat across years).
- 32 tags. No title+author duplicates across years; two duplicate ISBN-13s are
  NPR data errors; 4 records lack an ISBN.
- Covers: `https://apps.npr.org/best-books/assets/synced/covers/{year}/{cover}.jpg`
  (hotlinked).
- Source code: https://github.com/nprapps/book-concierge (`tasks/shelve.js`
  builds these files).

## 4. Data model

**`lists`** — `id`, `slug` (`npr-books-we-love`), `name`, `source_url`.

**`books`** — the work: `id` (uuid), `title`, `author`, `isbn10`, `isbn13`,
`cover_url`. For NPR, one book per entry. Cross-list matching is future work.

**`list_entries`** — a book's appearance on a list: `id` (uuid), `list_id`,
`book_id`, `source_key` (NPR: `"{year}:{id}"`, unique per list), `year`,
`edition` (lowercased), `tags text[]`, `blurb_html`, `reviewers text[]`,
`external_links jsonb`, `removed_from_source_at` (nullable), `imported_at`,
`updated_at`.

**`book_statuses`** — `user_id`, `book_id` (composite PK), `status` enum
(`want_to_read`, `on_hold`, `read`, `dismissed`), `date_read date` null,
`rating_quarters smallint` null with `CHECK (rating_quarters BETWEEN 0 AND 20)`,
`read_format` enum (`print`, `ebook`, `audiobook`) null, `updated_at`.
`CHECK`: `date_read`, `rating_quarters`, and `read_format` must be null unless
`status = 'read'`. No row = unmarked. (See
`2026-11-30-hold-status-and-read-format.md`.)

**`book_notes`** — `user_id`, `book_id` (composite PK), `note text` (not
blank, at most 10,000 characters), `updated_at`. A note belongs to the book,
not its status, so any book can have one and it survives unmarking; clearing
it deletes the row. Same RLS and grants as `book_statuses`. (See
`2026-11-30-book-notes.md`.)

**Status transitions:** exactly one state per book. Leaving Read clears date,
rating, and format (UI confirms first). Unmarking deletes the row.

**Rating:** 0–5 stars in 0.25 steps, stored as quarters 0–20 (15 = 3.75★).
NULL = not rated; 0 = explicit zero stars.

**RLS:**
- `lists`, `books`, `list_entries`: `SELECT` for `authenticated` only. Writes
  only by the import script over a direct Postgres connection.
- `book_statuses`: all operations only where `user_id = auth.uid()`.

## 5. Frontend UI

- **Login:** email → magic link; session persists. Uses Supabase's PKCE flow, so
  the link returns a one-time `?code=` query parameter instead of tokens in the
  URL hash (which holds the filters). The link must be opened in the browser
  that requested it. Unknown emails are told no account exists; a paused
  project (HTTP 540) gets restore instructions.
- **Filter bar:** Years (multi-select, OR; none selected = all years, which
  is the default), Tags (each tap cycles a chip off → included → excluded;
  included tags combine with AND by default, with a "Match: All · Any" switch
  shown once two or more are included; a book with any excluded tag never
  matches; on phones, chosen tags repeat in their own row — see
  `2026-11-30-tag-match-toggle.md` and `2026-11-30-not-tags.md`), Status
  (multi-select; default all but dismissed), search over titles, authors, and
  the reader's notes, result count, clear filters.
- **Search spans all years** regardless of the year selection; tag and
  status filters still apply to search results.
- **URL state:** filters encoded in the hash, e.g.
  `#years=2024,2025&tags=fiction&status=unmarked`.
- **Views:** Grid (covers + title/author, status badge) and List (thumbnail,
  title, author, year, tags, status). Toggle remembered per device
  (localStorage, wrapped in try/catch).
- **Status styling** on cards and rows (see `2026-11-30-status-styling.md`):
  on-hold covers fade toward purple inside a purple border; read covers fade
  toward green inside a green border; dismissed covers go black-and-white and fade
  further, with grey title and author; status badges are colored pills (blue
  want to read, purple on hold, green read, grey dismissed). Quick-mark
  buttons are never faded.
- **Quick-mark buttons** on every card/row: Want · Hold · Read · Dismiss. Tap
  to set; tap the active one to unmark. Quick "Read" sets no date, rating, or
  format.
- **Optimistic updates** with rollback + visible error on failure.
- **Detail panel** (side panel desktop, full screen mobile): cover, title,
  author, year, edition, tags, reviewers, blurb, links (Goodreads, Bookshop,
  NPR), status controls; when Read: date picker, 0–5 rating select in 0.25
  steps with star rendering, and a format select (Not set · Print · Ebook ·
  Audiobook). Note shown if removed from NPR's list.
  Opening it adds a browser history entry (same URL), so back — including a
  phone's back gesture — closes it and keeps the filters. A Notes box under
  the status controls autosaves 0.8 s after typing stops and when the panel
  closes; a failed save keeps the text and explains why.
- **Note marker:** books with a note show 📝 ("Has a note") on their card and
  row.
- **Stats page** (`?view=stats`, from a Books · Stats switch in the header;
  see `2026-11-30-stats.md`): totals, books read per year and per month,
  progress through each NPR list year, read books by tag, format, and rating.
  Computed in the browser from the loaded books; plain HTML bars, each with a
  visually hidden table of the same numbers.
- **Loading:** list fields (no blurbs) loaded once per session; filtering is
  client-side. Blurbs fetched on demand in the detail panel. Matching books
  are shown 480 at a time ("Show 480 more"): the largest size that kept
  quick marks under 100 ms on a production build with a Pixel 7 viewport
  and 4x CPU throttling (960 reached ~140 ms in the list view).
- **Responsive:** must work well on a phone.

## 6. Import, scheduled jobs, export

**`npm run import:npr`:**
1. Fetch `shelf.json` (7.1 MB uncompressed, ~2 MB gzipped); on fetch failure,
   schema mismatch, duplicate `year:id`, or an empty feed, abort with a clear
   error and write nothing.
2. Normalize:
   - title, author, reviewers: decode HTML entities (NPR stores e.g.
     `Minh L&ecirc;`), trim.
   - edition: trimmed, lowercased; empty or missing → null.
   - tags: trimmed, lowercased, straight apostrophes → `’` (as NPR does),
     empties dropped, de-duplicated.
   - ISBNs from `isbn10`/`isbn13`; empty or missing → null (warning). NPR
     derives a bogus ISBN-10 for 979-prefixed ISBN-13s, which have none → null.
   - `cover_url` from year + `cover` (`cover` is not always the ISBN).
   - `blurb_html`: NPR's HTML as-is; sanitized at render time.
   - `external_links` (camelCase JSON), using NPR's own URL formats incl. its
     affiliate codes: `listPage` (the book's page on NPR's site,
     `…/best-books/#year=Y&book=ID`), `goodreads`, `bookshop`, `appleBooks`,
     `worldcat` (from ISBN), and `stories` (`source`, trimmed `text`, `url`;
     links without a url are dropped with a warning). External ids that are
     `''` or missing are omitted.
3. Upsert in one Postgres transaction over a direct connection, keyed on
   `(list_id, source_key)`. New → create book + entry. Existing → update entry
   and the book's title/author/ISBNs/cover only if something changed.
4. Entries missing from the feed get `removed_from_source_at` set (cleared if
   they reappear). Never deleted.
5. Print summary: added / updated / unchanged / flagged-removed / data
   warnings (e.g. missing ISBN).
Idempotent.

**Workflows:**
- `deploy.yml` — push to `main`: typecheck, test, build, publish to Pages.
- `keep-alive.yml` — daily: calls a public `keep_alive()` RPC (returns
  `true`; the only thing `anon` may execute) through the API with the
  publishable key; fails loudly if unreachable. If the repo's last commit is >30 days old, commits
  `heartbeat.txt` so GitHub doesn't disable scheduled workflows (60-day rule).
- `import.yml` — weekly + manual `workflow_dispatch`: runs the NPR import.
- `export.yml` — weekly: dumps `book_statuses` and `book_notes` joined with
  title/author/ISBNs to a dated JSON file committed to private
  `stphngrr/shelf-life-data`.

**Secrets** (GitHub Actions only, never in code): the Postgres connection
string (`SUPABASE_DB_URL`, via Supabase's connection pooler in session mode,
because Actions runners lack IPv6 and the free-tier direct connection is
IPv6-only), and a write deploy key for `shelf-life-data`
(`SHELF_LIFE_DATA_DEPLOY_KEY`). The database
connection bypasses RLS. The frontend uses only the publishable key
(`sb_publishable_…`).

**Env vars** (see `.env.example`): `VITE_SUPABASE_URL`,
`VITE_SUPABASE_PUBLISHABLE_KEY` (frontend); `SUPABASE_DB_URL` (scripts and
integration tests); `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (integration tests).
None of the non-`VITE_` values can be bundled.

## 7. Testing

TDD for all features.
- **Unit (Vitest, co-located):** normalization, filter matching, URL state
  encode/decode, rating conversion, status transition rules.
- **Component (Vitest + React Testing Library):** filter bar, grid/list,
  quick-mark, detail panel, rating input.
- **Integration (real local Supabase, no mocks):** RLS (anon sees nothing,
  cross-user isolation), CHECK constraints, import against a real fixture
  slice of `shelf.json` (first run, idempotent re-run, removal flagging),
  status data layer. DB reset between suites.
- **E2E (Playwright, local Supabase + dev server):** login, filter, mark read
  with date + rating, reload, verify persisted.
- Test output must be pristine; intentional errors are captured and asserted.

## 8. Repo layout

```
shelf-life/
  src/              # React app
    lib/            # filters, ratings, URL state (pure)
    data/           # Supabase client + queries
    components/
  scripts/          # import-npr.ts, export.ts, keep-alive.ts
  supabase/
    migrations/
    seed.sql
  tests/
    integration/
    e2e/
    fixtures/
  .github/workflows/
  docs/plans/
```

## 9. Scope

**In v1:** everything above.

**Explicitly not in v1** (schema allows them later; no code now): other lists
and cross-list book matching; rereads; rating/date/reviewer filters; tag
AND/OR toggle; stats/history views; multi-user; notes/reviews; offline; import
or export with Goodreads/StoryGraph; custom tags/shelves.

## 10. Future features backlog

- **Book length from other sources** — NPR's feed has no length. Investigated
  2026-11-30 on an 80-book sample: Open Library (free, no key, CC0) had a page
  count for ~84% via ISBN (exact edition, else the median across the work's
  editions, which was within 10% of the edition's own count 12 of 15 times),
  but 0 of 7 brand-new 2026 books; title-only search returned wrong books, so
  match by ISBN only. Requests took 2–4 s and the site briefly timed out.
  Google Books likely covers new releases better but needs our own API key
  (keyless quota was exhausted) and a terms check; Hardcover (personal token)
  also has audiobook durations; ISBNdb is paid. Likely shape: `page_count` +
  source on `books`, filled by a separate weekly job with retries (not the
  import transaction), shown on cards/details with a length filter.
