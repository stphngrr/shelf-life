# Per-book notes

Backlog item "Per-book notes" from the design spec §10.

## Design

- **Storage:** `book_notes` (`user_id` → `auth.users` on delete cascade,
  `book_id` → `books`, `note text`, `updated_at`; PK `(user_id, book_id)`).
  A note belongs to the book, not its status: any book can have one, and it
  survives status changes and unmarking. `CHECK`: not blank, at most 10,000
  characters. Clearing the text deletes the row. RLS and grants match
  `book_statuses`: the signed-in reader reads and writes only their own rows;
  `anon` gets nothing.
- **Loading:** all of the reader's notes load once with their statuses
  (query key `['notes', userId]`), since cards and search need them.
  `BrowseBook` gains `note: string | null`.
- **Editing:** a "Notes" text box in the detail panel that autosaves 0.8 s
  after typing stops and when the panel closes, with "Saving…" / "Saved"
  under it. A failed save keeps the typed text and shows the reason; it is
  never rolled back. A save that fails after the panel has closed is logged.
- **Cards and rows:** books with a note show a 📝 marker (announced as
  "Has a note").
- **Search:** matches note text as well as titles and authors; the box
  becomes "Search titles, authors, and notes".
- **Export:** gains a `notes` list (reader email, book identity as for
  statuses, `note`, `updatedAt`), since notes can exist without a status.

## Steps (TDD)

1. Migration + schema/RLS/grant tests: notes save and replace; blank and
   over-long notes are rejected; one note per reader and book; cascade on
   user delete; readers see and change only their own; anon is refused.
   Regenerate types.
2. Data layer `src/data/notes.ts`: `fetchNotes`, `saveNote` (blank deletes).
   Integration tests.
3. Search: `matchesFilters` includes the note. Unit tests.
4. UI: `useBooks` pairs notes; `useBookNote` autosave hook; Notes box in the
   detail panel; 📝 marker; search label. Integration tests (autosave,
   saved-on-close, failure keeps text, clearing deletes, search finds a
   note); E2E note survives a reload.
5. Export: `notes` list. Integration test; shelf-life-data README note.
6. Production migration (needs Stephanie's OK) before merge; spec update.
