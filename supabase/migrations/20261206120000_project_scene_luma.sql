-- Readable captions (src/features/captions/readable.ts): how bright the video is, band by band, twice
-- a second, measured with the face tracking (Trigger.dev task track-faces). Additive only: one
-- nullable column. Written by the server (service_role), read by the owner through RLS.

alter table public.projects
  add column scene_luma jsonb;

alter table public.projects
  add constraint projects_scene_luma_shape check (
    scene_luma is null
    or (jsonb_typeof(scene_luma) = 'object' and pg_column_size(scene_luma) <= 1048576)
  );
