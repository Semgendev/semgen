-- ClipForge: a job whose task died (crash, lost worker) no longer blocks its step forever.
-- A queued or running forge job with no news for 50 minutes (every task stops at 45) is marked
-- failed and its credits refunded when the user asks again. Additive: same signature, same grants.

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
  v_stale uuid;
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
  for v_stale in
    select id from public.jobs
    where project_id = p_project_id and type = v_type and status in ('queued', 'running')
      and coalesce(updated_at, created_at) < now() - interval '50 minutes'
  loop
    if exists (select 1 from public.credit_ledger where job_id = v_stale and reason = 'job') then
      perform public.refund_credits(v_stale);
    end if;
    update public.jobs
    set status = 'failed', error_code = 'timeout', finished_at = now()
    where id = v_stale;
  end loop;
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
