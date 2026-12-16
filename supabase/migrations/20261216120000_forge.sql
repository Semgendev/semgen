-- ClipForge Studio (src/features/forge/, docs/features/clipforge.md): 1 to 4 reference videos are
-- analysed (frames + sound), an original script is written from that analysis, narrated by an
-- ElevenLabs voice and produced as a vertical video from footage the user owns or licensed assets.
-- A ClipForge project is an ordinary row of public.projects (kind 'forge'): jobs, credits, storage
-- folders and deletion work as for every other project. Additive only.

alter type public.job_type add value if not exists 'forge_analyze';
alter type public.job_type add value if not exists 'forge_script';
alter type public.job_type add value if not exists 'forge_voice';
alter type public.job_type add value if not exists 'forge_produce';

alter table public.projects drop constraint projects_kind_check;
alter table public.projects
  add constraint projects_kind_check check (kind in ('video', 'clips', 'forge'));

-- ---------------------------------------------------------------------------
-- The creative state of a ClipForge project (one row per project). Users edit their own choices
-- (settings, script draft, subtitles, voice, audio); the server alone writes analysis results,
-- script versions made by the AI, narration and production.
-- ---------------------------------------------------------------------------

create table public.forge_projects (
  project_id uuid primary key references public.projects (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  step smallint not null default 1 check (step between 1 and 9),
  settings jsonb not null default '{}'::jsonb,
  analysis jsonb,
  scripts jsonb not null default '[]'::jsonb,
  approved_script jsonb,
  subtitles jsonb not null default '{}'::jsonb,
  voice jsonb not null default '{}'::jsonb,
  narration jsonb,
  audio jsonb not null default '{}'::jsonb,
  production jsonb,
  output_project_id uuid references public.projects (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint forge_projects_sizes check (
    pg_column_size(settings) <= 16384
    and pg_column_size(subtitles) <= 65536
    and pg_column_size(voice) <= 8192
    and pg_column_size(audio) <= 65536
    and (approved_script is null or pg_column_size(approved_script) <= 131072)
    and pg_column_size(scripts) <= 1048576
  )
);

create index forge_projects_user_idx on public.forge_projects (user_id);

alter table public.forge_projects enable row level security;

create policy "forge_projects_select_own" on public.forge_projects
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "forge_projects_update_own" on public.forge_projects
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on table public.forge_projects from anon, authenticated;
grant select on table public.forge_projects to authenticated;
grant update (step, settings, approved_script, subtitles, voice, audio)
  on table public.forge_projects to authenticated;

create trigger forge_projects_set_updated_at
  before update on public.forge_projects
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- References (analysis only, never production footage) and production assets (each with its
-- rights status: the render refuses anything that is not owned, licensed or AI-made).
-- ---------------------------------------------------------------------------

create table public.forge_references (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  position smallint not null check (position between 0 and 3),
  source text not null check (source in ('youtube', 'tiktok', 'upload', 'link')),
  url text check (url is null or char_length(url) <= 2048),
  storage_key text,
  title text check (title is null or char_length(title) <= 300),
  thumbnail_url text check (thumbnail_url is null or char_length(thumbnail_url) <= 2048),
  metadata jsonb not null default '{}'::jsonb,
  status text not null default 'pending'
    check (status in ('pending', 'analyzing', 'done', 'failed')),
  error_code text check (error_code is null or char_length(error_code) <= 64),
  analysis jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint forge_references_has_source check (url is not null or storage_key is not null),
  constraint forge_references_sizes check (
    pg_column_size(metadata) <= 16384 and (analysis is null or pg_column_size(analysis) <= 262144)
  ),
  unique (project_id, position)
);

alter table public.forge_references enable row level security;

create policy "forge_references_select_own" on public.forge_references
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "forge_references_delete_own" on public.forge_references
  for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on table public.forge_references from anon, authenticated;
grant select, delete on table public.forge_references to authenticated;

create trigger forge_references_set_updated_at
  before update on public.forge_references
  for each row execute function private.set_updated_at();

create table public.forge_assets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('video', 'music', 'sfx')),
  origin text not null check (origin in ('upload', 'stock', 'ai', 'library')),
  rights text not null
    check (rights in ('owned', 'licensed', 'ai_generated', 'reference_only', 'uncertain')),
  license text check (license is null or char_length(license) <= 200),
  attribution text check (attribution is null or char_length(attribution) <= 500),
  title text check (title is null or char_length(title) <= 300),
  storage_key text,
  url text check (url is null or char_length(url) <= 2048),
  metadata jsonb not null default '{}'::jsonb,
  status text not null default 'ready' check (status in ('uploading', 'analyzing', 'ready', 'failed')),
  analysis jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint forge_assets_has_source check (url is not null or storage_key is not null),
  constraint forge_assets_sizes check (
    pg_column_size(metadata) <= 16384 and (analysis is null or pg_column_size(analysis) <= 131072)
  )
);

create index forge_assets_project_idx on public.forge_assets (project_id, created_at);

alter table public.forge_assets enable row level security;

create policy "forge_assets_select_own" on public.forge_assets
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "forge_assets_delete_own" on public.forge_assets
  for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on table public.forge_assets from anon, authenticated;
grant select, delete on table public.forge_assets to authenticated;

create trigger forge_assets_set_updated_at
  before update on public.forge_assets
  for each row execute function private.set_updated_at();

alter publication supabase_realtime add table public.forge_projects;
alter publication supabase_realtime add table public.forge_references;

-- Narration, music and analysis frames: written by the server only, read through signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'forge-media',
  'forge-media',
  false,
  52428800,
  array['audio/mpeg', 'audio/mp4', 'audio/wav', 'image/jpeg', 'video/mp4']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "forge_media_select_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'forge-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ---------------------------------------------------------------------------
-- Entry points (security definer: ownership and limits checked here, not in the browser).
-- ---------------------------------------------------------------------------

create or replace function public.create_forge_project(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_project_id uuid;
begin
  if v_user_id is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 120 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('forge:' || v_user_id::text, 0));
  if (
    select count(*) from public.projects
    where user_id = v_user_id and kind = 'forge' and created_at > now() - interval '24 hours'
  ) >= 30 then
    raise exception 'daily_limit' using errcode = 'P0001';
  end if;

  insert into public.projects (user_id, title, status, kind)
  values (v_user_id, btrim(p_name), 'ready', 'forge')
  returning id into v_project_id;

  insert into public.forge_projects (project_id, user_id) values (v_project_id, v_user_id);
  return v_project_id;
end;
$$;

revoke all on function public.create_forge_project(text) from public, anon;
grant execute on function public.create_forge_project(text) to authenticated;

-- A reference: a link (checked again by the server before anything is fetched) or a file the user
-- uploaded into videos/{user}/{project}/ (its existence is checked here).
create or replace function public.add_forge_reference(
  p_project_id uuid,
  p_source text,
  p_url text,
  p_storage_key text,
  p_title text,
  p_thumbnail_url text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_position smallint;
  v_id uuid;
begin
  if v_user_id is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not exists (
    select 1 from public.projects
    where id = p_project_id and user_id = v_user_id and kind = 'forge'
  ) then
    raise exception 'project_not_found' using errcode = 'P0002';
  end if;
  if p_source not in ('youtube', 'tiktok', 'upload', 'link') then
    raise exception 'invalid_source' using errcode = '22023';
  end if;
  if p_source = 'upload' then
    if p_storage_key is null
      or p_storage_key not like v_user_id::text || '/' || p_project_id::text || '/ref-%'
      or not exists (
        select 1 from storage.objects
        where bucket_id = 'videos' and name = p_storage_key
      ) then
      raise exception 'upload_not_found' using errcode = 'P0002';
    end if;
  elsif p_url is null or p_url !~ '^https://' or char_length(p_url) > 2048 then
    raise exception 'invalid_url' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('forge-ref:' || p_project_id::text, 0));
  select min(s.i)::smallint into v_position
  from generate_series(0, 3) as s(i)
  where not exists (
    select 1 from public.forge_references r where r.project_id = p_project_id and r.position = s.i
  );
  if v_position is null then
    raise exception 'too_many_references' using errcode = 'P0001';
  end if;

  insert into public.forge_references
    (project_id, user_id, position, source, url, storage_key, title, thumbnail_url)
  values (
    p_project_id,
    v_user_id,
    v_position,
    p_source,
    case when p_source = 'upload' then null else p_url end,
    case when p_source = 'upload' then p_storage_key else null end,
    left(p_title, 300),
    case when p_thumbnail_url ~ '^https://' then left(p_thumbnail_url, 2048) else null end
  )
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.add_forge_reference(uuid, text, text, text, text, text)
  from public, anon;
grant execute on function public.add_forge_reference(uuid, text, text, text, text, text)
  to authenticated;

-- A production video the user uploaded (they declare they own it or may use it).
create or replace function public.add_forge_upload_asset(
  p_project_id uuid,
  p_storage_key text,
  p_title text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_id uuid;
begin
  if v_user_id is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not exists (
    select 1 from public.projects
    where id = p_project_id and user_id = v_user_id and kind = 'forge'
  ) then
    raise exception 'project_not_found' using errcode = 'P0002';
  end if;
  if p_storage_key is null
    or p_storage_key not like v_user_id::text || '/' || p_project_id::text || '/asset-%'
    or not exists (select 1 from storage.objects where bucket_id = 'videos' and name = p_storage_key)
  then
    raise exception 'upload_not_found' using errcode = 'P0002';
  end if;
  if (select count(*) from public.forge_assets where project_id = p_project_id and kind = 'video') >= 30
  then
    raise exception 'too_many_assets' using errcode = 'P0001';
  end if;

  insert into public.forge_assets
    (project_id, user_id, kind, origin, rights, license, title, storage_key, status)
  values (
    p_project_id, v_user_id, 'video', 'upload', 'owned', 'user_declared_owner',
    left(coalesce(p_title, 'video'), 300), p_storage_key, 'analyzing'
  )
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.add_forge_upload_asset(uuid, text, text) from public, anon;
grant execute on function public.add_forge_upload_asset(uuid, text, text) to authenticated;

-- A ClipForge job (analysis, script, voice, production): one of each kind at a time per project,
-- and a daily cap per user and kind (the expensive AI calls are paid by Likolight).
create or replace function public.request_forge_job(
  p_project_id uuid,
  p_type text,
  p_options jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_type public.job_type;
  v_cap integer;
  v_job_id uuid;
begin
  if v_user_id is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_type not in ('forge_analyze', 'forge_script', 'forge_voice', 'forge_produce') then
    raise exception 'invalid_type' using errcode = '22023';
  end if;
  if p_options is null or jsonb_typeof(p_options) <> 'object' or pg_column_size(p_options) > 32768
  then
    raise exception 'invalid_options' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.projects
    where id = p_project_id and user_id = v_user_id and kind = 'forge'
  ) then
    raise exception 'project_not_found' using errcode = 'P0002';
  end if;
  v_type := p_type::public.job_type;
  v_cap := case p_type
    when 'forge_analyze' then 20
    when 'forge_script' then 80
    when 'forge_voice' then 60
    else 15
  end;

  perform pg_advisory_xact_lock(hashtextextended('forge-job:' || v_user_id::text, 0));
  if exists (
    select 1 from public.jobs
    where project_id = p_project_id and type = v_type and status in ('queued', 'running')
  ) then
    raise exception 'job_already_running' using errcode = '23505';
  end if;
  if (
    select count(*) from public.jobs
    where user_id = v_user_id and type = v_type and created_at > now() - interval '24 hours'
  ) >= v_cap then
    raise exception 'daily_limit' using errcode = 'P0001';
  end if;

  insert into public.jobs (project_id, user_id, type, options)
  values (p_project_id, v_user_id, v_type, p_options)
  returning id into v_job_id;
  return v_job_id;
end;
$$;

revoke all on function public.request_forge_job(uuid, text, jsonb) from public, anon;
grant execute on function public.request_forge_job(uuid, text, jsonb) to authenticated;
