-- ABOUTME: Grants the API roles exactly the table privileges the app needs, and nothing more.
-- ABOUTME: Hosted projects may not grant new tables to the API roles by default, so this does it explicitly.

revoke all on public.lists, public.books, public.list_entries, public.book_statuses from anon, authenticated;

grant select on public.lists, public.books, public.list_entries to authenticated;
grant select, insert, update, delete on public.book_statuses to authenticated;
