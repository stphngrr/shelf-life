-- ABOUTME: A function the daily keep-alive job calls through the API so the free-tier project never pauses.
-- ABOUTME: It reads nothing and returns true; anonymous callers may run it and nothing else.

create function public.keep_alive() returns boolean
  language sql
  stable
  set search_path = ''
  as $$ select true $$;

revoke all on function public.keep_alive() from public, anon, authenticated;
grant execute on function public.keep_alive() to anon;
