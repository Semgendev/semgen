-- Automatic b-roll (src/features/broll/plan.ts): the user's own photos and clips for a project and
-- where they go, chosen by Claude (Trigger.dev task place-broll) or by hand. Additive only.
-- Written by the server (service_role, server actions and the task), read by the owner through RLS.

alter table public.projects
  add column broll jsonb;

alter table public.projects
  add constraint projects_broll_shape check (
    broll is null
    or (jsonb_typeof(broll) = 'object' and pg_column_size(broll) <= 131072)
  );

-- The b-roll photos (and their small previews) go in the same private bucket as the videos, under
-- <user>/<project>/broll/. The real type of each file is checked by the server from its first bytes.
update storage.buckets
  set allowed_mime_types = array[
    'video/mp4', 'video/quicktime', 'video/webm', 'video/x-matroska',
    'image/jpeg', 'image/png', 'image/webp'
  ]
  where id = 'videos';
