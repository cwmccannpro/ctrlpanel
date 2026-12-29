alter table public.studio_videos add column if not exists rendered_preview boolean not null default false;
create table if not exists public.studio_devices (
  project_id uuid primary key references public.projects(id) on delete cascade,
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  last_seen timestamptz
);
alter table public.studio_devices enable row level security;
drop policy if exists studio_device_owner on public.studio_devices;
create policy studio_device_owner on public.studio_devices to authenticated using
  (exists(select 1 from public.projects p where p.id=project_id and p.user_id=auth.uid()));
revoke all on public.studio_devices from public, anon, authenticated;
grant select,insert,update,delete on public.studio_devices to authenticated;

create table if not exists public.studio_render_jobs (
  video_id uuid primary key references public.studio_videos(id) on delete cascade,
  status text not null check(status in ('waiting','rendering','review','failed')),
  title text not null, script text not null, feedback text not null,
  queued_at timestamptz not null default now(), claimed_at timestamptz,
  attempts integer not null default 0, lease uuid, error text, preview text
);
alter table public.studio_render_jobs enable row level security;
drop policy if exists studio_job_owner on public.studio_render_jobs;
create policy studio_job_owner on public.studio_render_jobs for select to authenticated using
  (exists(select 1 from public.studio_videos v where v.id=video_id and v.user_id=auth.uid()));
revoke all on public.studio_render_jobs from public, anon, authenticated;
grant select(video_id,status,queued_at,error,preview) on public.studio_render_jobs to authenticated;

create or replace function public.queue_studio_render(video uuid) returns void
language plpgsql security definer set search_path='' as $$
declare v public.studio_videos;
begin
  select * into strict v from public.studio_videos where id=video and user_id=auth.uid() for update;
  if v.stage not in ('Idea','Script','Making','Needs approval') or length(v.script) > 2500 then
    raise exception 'Choose a draft stage and a script of up to 2500 characters.';
  end if;
  if not exists(select 1 from public.studio_devices where project_id=v.project_id) then raise exception 'Connect a render computer first.'; end if;
  insert into public.studio_render_jobs(video_id,status,title,script,feedback) values(video,'waiting',v.title,v.script,v.feedback)
    on conflict(video_id) do update set status='waiting',title=excluded.title,script=excluded.script,feedback=excluded.feedback,
    queued_at=now(),claimed_at=null,attempts=0,lease=null,error=null,preview=null;
  update public.studio_videos set stage='Making',rendered_preview=false where id=video;
end $$;
revoke all on function public.queue_studio_render(uuid) from public,anon;
grant execute on function public.queue_studio_render(uuid) to authenticated;

create or replace function public.studio_worker(channel uuid, device_key text, action text, job uuid default null,
  claim uuid default null, result text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare j public.studio_render_jobs; v public.studio_videos; draft text;
begin
  update public.studio_devices set last_seen=now() where project_id=channel and
    key_hash=encode(sha256(convert_to(device_key,'UTF8')),'hex');
  if not found then raise exception 'Device disconnected'; end if;
  if action='poll' then
    update public.studio_render_jobs r set status='failed',error='Computer disconnected twice. Queue again to retry.',lease=null
      from public.studio_videos s where s.id=r.video_id and s.project_id=channel and r.status='rendering'
      and r.claimed_at < now()-interval '4 minutes' and attempts>=2;
    select r.* into j from public.studio_render_jobs r join public.studio_videos s on s.id=r.video_id
      where s.project_id=channel and s.stage='Making' and (r.status='waiting' or
        (r.status='rendering' and r.claimed_at < now()-interval '4 minutes'))
      order by r.queued_at limit 1 for update of r skip locked;
    if not found then return null; end if;
    update public.studio_render_jobs set status='rendering',attempts=attempts+1,claimed_at=now(),lease=gen_random_uuid()
      where video_id=j.video_id returning * into j;
    return jsonb_build_object('id',j.video_id,'lease',j.lease,'title',j.title,'script',j.script,'feedback',j.feedback,'rules',(select left(fields::text,6000) from public.context_pages where project_id=channel and scope='venture'));
  end if;
  select * into strict v from public.studio_videos where id=job and project_id=channel for update;
  select * into strict j from public.studio_render_jobs where video_id=job and lease=claim and status='rendering' for update;
  if action='complete_draft' then
    draft := result::jsonb->>'script';
    if coalesce(length(trim(draft)),0) not between 1 and 2500 then raise exception 'Invalid script'; end if;
    result := result::jsonb->>'preview';
    action := 'complete';
  end if;
  if v.stage<>'Making' or (v.title,v.script,v.feedback) is distinct from (j.title,j.script,j.feedback) then
    update public.studio_render_jobs set status='failed',lease=null,error='Video changed. Queue the latest script.' where video_id=job;
    return 'false'::jsonb;
  elsif action='error' then
    update public.studio_render_jobs set status='failed',lease=null,error=left(result,240) where video_id=job;
  elsif action='complete' and length(result) between 32 and 2500000 and substring(decode(result,'base64') from 5 for 4)=decode('66747970','hex') then
    update public.studio_render_jobs set status='review',lease=null,preview=result,error=null where video_id=job;
    update public.studio_videos set stage='Needs approval',script=coalesce(draft,v.script),
      feedback=case when draft is null then v.feedback else '' end,rendered_preview=true,preview_url=null where id=job;
  else raise exception 'Invalid worker result'; end if;
  return 'true'::jsonb;
end $$;
revoke all on function public.studio_worker(uuid,text,text,uuid,uuid,text) from public;
grant execute on function public.studio_worker(uuid,text,text,uuid,uuid,text) to anon,authenticated;
