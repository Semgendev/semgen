-- Translation of captions (docs/features/05-translation.md). Additive only.
-- A translated track is a transcript row with is_original = false, one per project and language,
-- written by the Trigger.dev worker (service_role). Users keep read-only access through RLS.

-- Translations are written by Claude: allow it as a provider.
alter table public.transcripts drop constraint if exists transcripts_provider_check;
alter table public.transcripts
  add constraint transcripts_provider_check
  check (provider in ('assemblyai', 'elevenlabs', 'claude'));

create unique index transcripts_one_translation_per_language
  on public.transcripts (project_id, language)
  where not is_original;

-- ---------------------------------------------------------------------------
-- User entry point: queue the translation of a project's captions into 1 to 10 languages.
-- Credits are reserved by the worker once it knows the real duration (1 credit / minute / language).
-- ---------------------------------------------------------------------------

create function public.request_translation(p_project_id uuid, p_languages text[])
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_source text;
  v_language text;
  v_count integer;
  v_recent integer;
  v_job_id uuid;
begin
  if v_user_id is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  v_count := coalesce(cardinality(p_languages), 0);
  if v_count < 1 or v_count > 10
    or (select count(distinct l) from unnest(p_languages) as l) <> v_count then
    raise exception 'invalid_languages' using errcode = '22023';
  end if;

  foreach v_language in array p_languages loop
    if v_language is null or v_language !~ '^[a-z]{2,3}(_[a-z]{2})?$' then
      raise exception 'invalid_languages' using errcode = '22023';
    end if;
  end loop;

  perform 1
  from public.projects
  where id = p_project_id and user_id = v_user_id
  for update;

  if not found then
    raise exception 'project_not_found' using errcode = 'P0002';
  end if;

  select language into v_source
  from public.transcripts
  where project_id = p_project_id and is_original;

  if not found then
    raise exception 'no_transcript' using errcode = 'P0001';
  end if;

  if v_source = any (p_languages) then
    raise exception 'same_language' using errcode = '22023';
  end if;

  -- Each job calls a paid API: a daily cap per account on top of the credits.
  select count(*) into v_recent
  from public.jobs
  where user_id = v_user_id and type = 'translate' and created_at > now() - interval '1 day';

  if v_recent >= 30 then
    raise exception 'translate_limit' using errcode = 'P0001';
  end if;

  begin
    insert into public.jobs (project_id, user_id, type, options)
    values (p_project_id, v_user_id, 'translate', jsonb_build_object('languages', to_jsonb(p_languages)))
    returning id into v_job_id;
  exception
    when unique_violation then
      raise exception 'job_already_running' using errcode = '23505';
  end;

  return v_job_id;
end;
$$;

revoke all on function public.request_translation(uuid, text[]) from public, anon;
grant execute on function public.request_translation(uuid, text[]) to authenticated;
