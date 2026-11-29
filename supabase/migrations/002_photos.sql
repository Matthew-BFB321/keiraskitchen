-- Keira's Kitchen: private storage for recipe photos.
-- Run once in the Supabase dashboard: SQL Editor > New query > paste > Run.
-- Files are stored as {user_id}/{recipe_id}.webp (or .jpg); each user can
-- only read and write files inside the folder named with their own user id.

-- 1. Private bucket ---------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'recipe-photos',
  'recipe-photos',
  false,                                   -- private: photos need a signed link
  2097152,                                 -- 2 MB safety limit (the app uploads ~150 KB)
  array['image/webp', 'image/jpeg']
)
on conflict (id) do nothing;

-- 2. Row level security on the files: own folder only -----------------------
create policy "Users can view their own recipe photos"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'recipe-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can upload their own recipe photos"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'recipe-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Needed to replace a photo (upload with upsert)
create policy "Users can replace their own recipe photos"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'recipe-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'recipe-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can delete their own recipe photos"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'recipe-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
