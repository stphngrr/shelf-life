# Tag match toggle (All / Any)

Backlog item "OR/AND filters" from the design spec §10.

## Design

- Only tags get the toggle. A book has exactly one year and one status, so
  "match all" years or statuses would always be empty; those stay OR.
- `Filters` gains `tagMatch: 'all' | 'any'`, default `'all'` (the current
  behavior: a book must have every chosen tag). With `'any'`, a book needs at
  least one chosen tag. No chosen tags still matches every book.
- URL hash: `tagMatch=any` is written only when it changes the result, i.e.
  `'any'` with two or more tags. Otherwise it is omitted, keeping hashes
  canonical and existing bookmarks unchanged. Unknown values read as `'all'`.
  Dropping below two tags therefore resets the match to All.
- UI: next to the Tags label, a "Match: All · Any" pair of toggle buttons
  (accessible names "Match all tags" / "Match any tag", `aria-pressed`),
  shown only when two or more tags are chosen. Changing it adds a history
  entry like other filter changes. "Clear filters" resets it.

## Steps (TDD)

1. `src/lib/filters.ts`: `TagMatch` type, `tagMatch` in `Filters` and
   `DEFAULT_FILTERS`; `matchesFilters` honors it. Unit tests: all vs any with
   overlapping and disjoint tags, empty tags, combined with years/status/search.
2. `src/lib/urlState.ts`: write/read `tagMatch`. Unit tests: round trip; omitted
   for `'all'` and for fewer than two tags; malformed value ignored.
3. `src/books/FilterBar.tsx`: the toggle. Integration tests (real app, local
   Supabase): hidden with fewer than two tags; appears with two; switching to
   Any widens the results and updates the URL; back restores All; Clear filters
   resets it.
4. Spec: describe the toggle in §5 and remove it from the §10 backlog.
