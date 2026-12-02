-- Keira's Kitchen: a harmless function for the keep-alive workflow.
-- Run once in the Supabase dashboard: SQL Editor > New query > paste > Run.
-- .github/workflows/keep-alive.yml calls it every 3 days through the REST
-- API (POST /rest/v1/rpc/keep_alive) with the anon key, so the free project
-- sees activity and doesn't pause. It returns 1 and reads no tables.
-- Nothing about public.recipes, its policies or grants changes: anon still
-- has no access to recipes.

-- 1. The function -----------------------------------------------------------
create or replace function public.keep_alive()
returns integer
language sql
stable
security invoker          -- runs with the caller's (anon's) own rights
set search_path = ''      -- can't be pointed at other objects
as $$
  select 1;
$$;

-- 2. Who may call it: only the API roles, not every database role -----------
revoke execute on function public.keep_alive() from public;
grant execute on function public.keep_alive() to anon, authenticated;

-- 3. Let the REST API see the new function straight away ---------------------
notify pgrst, 'reload schema';
