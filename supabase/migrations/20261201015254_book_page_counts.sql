-- ABOUTME: Adds each book's page count, which NPR's feed lacks, filled in from Open Library by a weekly job.
-- ABOUTME: Records where the count came from and when the job last looked, so unknown books are retried later.

alter table public.books
  add column page_count integer check (page_count > 0),
  -- The book's own edition, or the median across the work's editions.
  add column page_count_source text check (page_count_source in ('open_library_edition', 'open_library_median')),
  -- When the job last looked the book up, whether or not it found a count.
  add column page_count_checked_at timestamptz;
