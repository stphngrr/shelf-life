-- ABOUTME: Creates book_notes: each reader's private free-form note on a book, one per book.
-- ABOUTME: A note belongs to the book, not its status, so any book can have one and it survives unmarking.

create table public.book_notes (
  user_id uuid not null references auth.users (id) on delete cascade,
  book_id uuid not null references public.books (id),
  note text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, book_id),
  -- Clearing a note deletes its row, so a stored note is never blank.
  constraint note_not_blank check (btrim(note, E' \t\n\r') <> ''),
  constraint note_length check (char_length(note) <= 10000)
);

create index book_notes_book_id_idx on public.book_notes (book_id);

create trigger book_notes_set_updated_at
  before update on public.book_notes
  for each row execute function public.set_updated_at();

alter table public.book_notes enable row level security;

-- `(select auth.uid())` is evaluated once per statement rather than once per row.
create policy "Users can read their own notes"
  on public.book_notes for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own notes"
  on public.book_notes for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own notes"
  on public.book_notes for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own notes"
  on public.book_notes for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Like every table, only what the app needs: nothing for anonymous visitors.
revoke all on public.book_notes from anon, authenticated;
grant select, insert, update, delete on public.book_notes to authenticated;
