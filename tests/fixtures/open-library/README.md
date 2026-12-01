# Open Library responses

Real responses recorded from openlibrary.org on 2026-11-30, replayed by the
page-count job's tests.

- `books-batch.json` — `/api/books?bibkeys=ISBN:9780374178710,ISBN:9780823455706,ISBN:9798889660958&format=json&jscmd=data`.
  Baldwin (9780374178710) has 688 pages; A Book of Maps for You (9780823455706)
  has 40; Vulture (9798889660958, a new book) is missing from the response.
- `search-median.json` — `/search.json?isbn=9780385544764&fields=number_of_pages_median&limit=1`.
  The Wide Wide Sea: its edition record has no page count, but the median
  across the work's editions is 400.
- `search-none.json` — `/search.json?isbn=9781250895486&fields=number_of_pages_median&limit=1`:
  no match.
