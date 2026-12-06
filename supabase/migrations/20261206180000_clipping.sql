-- Clipping (src/features/clips/): the user pastes a link to a long video (Google Drive, Dropbox),
-- says how many clips and how long; a Trigger.dev task (make-clips) downloads it, transcribes the
-- sound (1 credit per started minute, the usual rule, refunded on failure), lets Claude pick the
-- best moments, cuts them and makes one ordinary project per clip, captions ready.
-- Additive only: a new job type, three nullable / defaulted columns, one entry function.

alter type public.job_type add value if not exists 'clip';

-- 'video' = an ordinary project · 'clips' = a clipping request (no video of its own)
alter table public.projects
  add column kind text not null default 'video',
  add column clipping jsonb,
  add column clip_of uuid references public.projects (id) on delete set null;

alter table public.projects
  add constraint projects_kind_check check (kind in ('video', 'clips')),
  add constraint projects_clipping_shape check (
    clipping is null
    or (jsonb_typeof(clipping) = 'object' and pg_column_size(clipping) <= 65536)
  );

create index projects_clip_of_idx on public.projects (clip_of) where clip_of is not null;

-- No grant change: users keep select (all columns) and may only update the title.

-- ---------------------------------------------------------------------------
-- User entry point: a clipping request. The link is checked again by the server (host allow-list)
-- before anything is downloaded; here only its shape. One active request per user, 5 per day.
-- Returns the new project (the request) and its job.
-- ---------------------------------------------------------------------------

create function public.request_clips(
  p_title text,
  p_url text,
  p_count integer,
  p_length_s integer,
  p_language text default null
)
returns table (project_id uuid, job_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_project_id uuid;
  v_job_id uuid;
begin
  if v_user_id is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_title is null or char_length(p_title) not between 1 and 120 then
    raise exception 'invalid_title' using errcode = '22023';
  end if;
  if p_url is null or char_length(p_url) > 2048 or p_url !~ '^https://' then
    raise exception 'invalid_url' using errcode = '22023';
  end if;
  if p_count is null or p_count not between 1 and 10 then
    raise exception 'invalid_count' using errcode = '22023';
  end if;
  if p_length_s is null or p_length_s not between 15 and 90 then
    raise exception 'invalid_length' using errcode = '22023';
  end if;
  if p_language is not null and p_language !~ '^[a-z]{2,3}(_[a-z]{2})?$' then
    raise exception 'invalid_language' using errcode = '22023';
  end if;

  -- serialises two clicks of the same user
  perform pg_advisory_xact_lock(hashtextextended('clips:' || v_user_id::text, 0));

  if exists (
    select 1 from public.jobs
    where user_id = v_user_id and type = 'clip' and status in ('queued', 'running')
  ) then
    raise exception 'job_already_running' using errcode = '23505';
  end if;
  if (
    select count(*) from public.jobs
    where user_id = v_user_id and type = 'clip' and created_at > now() - interval '24 hours'
  ) >= 5 then
    raise exception 'daily_limit' using errcode = 'P0001';
  end if;

  insert into public.projects (user_id, title, status, kind, clipping)
  values (
    v_user_id,
    p_title,
    'processing',
    'clips',
    jsonb_build_object(
      'v', 1,
      'url', p_url,
      'count', p_count,
      'lengthS', p_length_s,
      'step', 'queued',
      'clips', '[]'::jsonb
    )
  )
  returning id into v_project_id;

  insert into public.jobs (project_id, user_id, type, options)
  values (
    v_project_id,
    v_user_id,
    'clip',
    jsonb_build_object('language', p_language)
  )
  returning id into v_job_id;

  return query select v_project_id, v_job_id;
end;
$$;

revoke all on function public.request_clips(text, text, integer, integer, text) from public, anon;
grant execute on function public.request_clips(text, text, integer, integer, text) to authenticated;
