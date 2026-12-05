-- Auto-reframe (docs/features/10-reframe.md): where the person is in the video, as the path of a
-- virtual camera (src/features/reframe/track.ts). Additive only: two nullable columns.
-- Written by the server (service_role, Trigger.dev task track-faces), read by the owner through RLS.

alter table public.projects
  add column face_track jsonb,
  add column face_track_status text;

alter table public.projects
  add constraint projects_face_track_shape check (
    face_track is null
    or (jsonb_typeof(face_track) = 'object' and pg_column_size(face_track) <= 1048576)
  );

-- processing: being analysed · ready: path found · none: nobody to follow (the frame stays centred)
-- · failed: the analysis broke (it can be asked again)
alter table public.projects
  add constraint projects_face_track_status_values check (
    face_track_status is null
    or face_track_status in ('processing', 'ready', 'none', 'failed')
  );

-- The export may follow the person (fit 'follow'): same function as 20261204130000, one more fit.
create or replace function public.request_render(p_project_id uuid, p_options jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_job_id uuid;
  v_recent integer;
  v_captions text := coalesce(p_options ->> 'captions', 'burned');
  v_fps text := coalesce(p_options ->> 'fps', '30');
  v_language text := nullif(p_options ->> 'language', '');
begin
  if v_user_id is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if p_options is null
    or jsonb_typeof(p_options) <> 'object'
    or not (p_options ->> 'format' in ('original', '9:16', '4:5', '1:1', '16:9'))
    or not (p_options ->> 'fit' in ('crop', 'blur', 'follow'))
    or not (p_options ->> 'quality' in ('720p', '1080p', '4k'))
    or not (v_captions in ('burned', 'none'))
    or not (v_fps in ('30', '60'))
    or (v_language is not null and v_language !~ '^[a-z]{2,3}(_[a-z]{2})?$') then
    raise exception 'invalid_options' using errcode = '22023';
  end if;

  -- 60 images per second belong to the Business plan (docs/DECISIONS.md D21), not sold yet: refused
  -- until subscriptions exist (it doubles the render time, so the AWS bill).
  if v_fps = '60' then
    raise exception 'plan_required' using errcode = '42501';
  end if;

  perform 1
  from public.projects
  where id = p_project_id and user_id = v_user_id
  for update;

  if not found then
    raise exception 'project_not_found' using errcode = 'P0002';
  end if;

  if not exists (
    select 1 from public.transcripts where project_id = p_project_id and is_original
  ) then
    raise exception 'no_transcript' using errcode = 'P0001';
  end if;

  -- A translated export needs that translation to exist.
  if v_language is not null and not exists (
    select 1 from public.transcripts
    where project_id = p_project_id and not is_original and language = v_language
  ) then
    raise exception 'no_translation' using errcode = 'P0001';
  end if;

  -- Exports are free for most qualities: a cap keeps one account from running up the AWS bill.
  select count(*) into v_recent
  from public.jobs
  where user_id = v_user_id and type = 'render' and created_at > now() - interval '1 day';

  if v_recent >= 30 then
    raise exception 'render_limit' using errcode = 'P0001';
  end if;

  begin
    insert into public.jobs (project_id, user_id, type, options)
    values (
      p_project_id,
      v_user_id,
      'render',
      jsonb_build_object(
        'format', p_options ->> 'format',
        'fit', p_options ->> 'fit',
        'quality', p_options ->> 'quality',
        'captions', v_captions,
        'fps', v_fps::integer,
        'language', v_language
      )
    )
    returning id into v_job_id;
  exception
    when unique_violation then
      raise exception 'job_already_running' using errcode = '23505';
  end;

  return v_job_id;
end;
$$;

revoke all on function public.request_render(uuid, jsonb) from public, anon;
grant execute on function public.request_render(uuid, jsonb) to authenticated;
