-- ABOUTME: Adds the on_hold status (a library hold) and the format a read book was read in.
-- ABOUTME: Like the date read and rating, a read format is only allowed on read books.

alter type public.book_status add value 'on_hold' after 'want_to_read';

create type public.read_format as enum ('print', 'ebook', 'audiobook');

alter table public.book_statuses add column read_format public.read_format;

alter table public.book_statuses drop constraint read_details_only_when_read;
alter table public.book_statuses add constraint read_details_only_when_read
  check (status = 'read' or (date_read is null and rating_quarters is null and read_format is null));
