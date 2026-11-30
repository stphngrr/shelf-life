# On-hold status and read format

Backlog items "Library hold status + read format" and "On-hold styling" from
the design spec §10.

## Design

- **On hold** is a fourth status (`on_hold`), between Want to read and Read;
  a book still has exactly one status. Typical flow: Want to read → On hold →
  Read. No extra hold details (library, date placed) for now.
- **Read format** is optional and only for read books: Print, Ebook, or
  Audiobook (`read_format` enum: `print`, `ebook`, `audiobook`), or not set.
  Like date read and rating, it is cleared, after confirmation, when a book
  stops being read; a quick "Read" leaves it unset.
- **Database:** `alter type book_status add value 'on_hold' after
  'want_to_read'`; new enum `read_format`; nullable `book_statuses.read_format`;
  the `read_details_only_when_read` constraint also covers `read_format`. The
  table grants and RLS policies already cover new columns.
- **Quick marks:** four buttons on every card and row and in the detail panel:
  Want · Hold · Read · Dismiss.
- **Detail panel:** when read, a "Format" select (Not set · Print · Ebook ·
  Audiobook) beside Date read and Rating.
- **Status filter:** an "On hold" chip between Want to read and Read, included
  by default. Existing links are unaffected: the default status set is never
  written to the URL, and explicit status lists keep their meaning.
- **Styling:** On hold gets a purple pill, and its cover fades toward purple
  inside a purple border (as read books do with green).
- **Export:** each status gains `readFormat`.

## Steps (TDD)

1. Migration + schema tests (`bookStatusesSchema`): `on_hold` saves; a format
   saves only on read books; unknown formats are rejected. Regenerate types.
2. Domain: `BOOK_STATUSES`, `StatusRecord.readFormat`, labels, status filters
   and defaults, `toggleStatus` (format counts as a read detail),
   `updateReadDetails` (format). Unit tests.
3. Data layer: read and write `read_format`. Integration tests.
4. UI: Hold button, Format select, On hold filter chip, purple pill and border.
   Integration tests; E2E for placing a hold and recording a format.
5. Export: `readFormat`. Integration test.
6. Push the migration to production (needs Stephanie's OK), spec update,
   shelf-life-data README note on the new field.
