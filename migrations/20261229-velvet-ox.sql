-- Per-owner Studio production board and transactional Overture lead intake.
create table if not exists public.studio_videos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 200),
  script text not null default '',
  stage text not null default 'Idea' check (stage in ('Idea','Script','Making','Needs approval','Scheduled','Posted')),
  scheduled_at timestamptz,
  preview_url text,
  post_url text,
  feedback text not null default '' check (length(feedback) <= 2000),
  created_at timestamptz not null default now(),
  check (stage <> 'Scheduled' or scheduled_at is not null),
  check (stage <> 'Posted' or (post_url is not null and post_url ~ '^https://'))
);
alter table public.studio_videos enable row level security;
drop policy if exists studio_owner on public.studio_videos;
create policy studio_owner on public.studio_videos for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid())
  ));
revoke all on public.studio_videos from public, anon, authenticated;
grant select, insert, update, delete on public.studio_videos to authenticated;
create index if not exists studio_videos_owner on public.studio_videos(user_id, project_id);

alter table public.business_contacts add column if not exists place_id text;
create unique index if not exists business_contact_place on public.business_contacts(business_id, place_id) where place_id is not null;

-- One transaction creates both rows. Opted-out and existing contacts are excluded.
create or replace function public.import_place_leads(target_business uuid, places jsonb)
returns integer language plpgsql security invoker set search_path = public as $$
declare
  venture public.businesses%rowtype;
  p jsonb;
  contact uuid;
  saved integer := 0;
  label text;
  phone_number text;
  address_email text;
begin
  select * into strict venture from public.businesses
    where id = target_business and user_id = auth.uid() for update;
  if jsonb_typeof(places) is distinct from 'array' or jsonb_array_length(places) > 100 then
    raise exception 'Choose up to 100 prospects';
  end if;
  for p in select value from jsonb_array_elements(places) loop
    label := left(trim(p->>'name'),200);
    phone_number := nullif(left(trim(p->>'phone'),50),'');
    address_email := nullif(left(lower(trim(p->>'email')),254),'');
    if coalesce(label,'') = '' or coalesce(p->>'id','') !~ '^[a-zA-Z0-9-]{1,80}$' then
      raise exception 'Invalid place';
    end if;
    if exists(select 1 from public.business_contacts c where c.business_id = target_business and (
      c.place_id = p->>'id' or lower(trim(c.name)) = lower(label) or lower(c.email) = address_email
      or (phone_number is not null and nullif(regexp_replace(c.phone,'[^0-9]','','g'),'') = regexp_replace(phone_number,'[^0-9]','','g'))
    )) then continue; end if;
    insert into public.business_contacts (business_id, name, place_id, phone, email, source, notes, tags, email_opt_in, sms_opt_in)
      values (venture.id,label,p->>'id',phone_number,address_email,'Overture Maps',
        left(concat_ws(E'\n',p->>'address',p->>'website','Overture release ' || (p->>'release'),p->>'sources',nullif(concat_ws(' · ',p->>'contact_name',p->>'position',p->>'email_status',p->>'verified_at',p->>'contact_sources'),''),p->'research'->>'source',p->'research'->'evidence'->>0,p->>'draft'),6000),
        array['Prospect'],false,false) returning id into contact;
    insert into public.business_deals (business_id,contact_id,title,source,stage)
      values (venture.id,contact,label,'Overture Maps',coalesce(venture.settings->'stages'->>0,'New lead'));
    saved := saved + 1;
  end loop;
  return saved;
end;
$$;
revoke all on function public.import_place_leads(uuid,jsonb) from public,anon;
grant execute on function public.import_place_leads(uuid,jsonb) to authenticated;

-- Capture a task and its calendar block together so an interrupted save cannot orphan either.
create or replace function public.capture_scheduled_task(task_title text, task_priority text, task_day date,
  board uuid, list_name text, venture uuid, starts_at timestamptz)
returns public.tasks language plpgsql security invoker set search_path = public as $$
declare saved public.tasks; prefs jsonb;
begin
  if auth.uid() is null or starts_at is null or coalesce(length(trim(task_title)),0) not between 1 and 200
    or task_priority not in ('Low','Medium','High','Urgent') then raise exception 'Invalid task'; end if;
  if board is not null and not exists(select 1 from public.boards b where b.id=board and b.user_id=auth.uid()) then raise exception 'Board unavailable'; end if;
  if venture is not null and not exists(select 1 from public.projects p where p.id=venture and p.user_id=auth.uid()) then raise exception 'Venture unavailable'; end if;
  insert into public.tasks(title,priority,due_date,board_id,column_name,project_id)
    values(trim(task_title),task_priority,task_day,board,left(list_name,100),venture) returning * into saved;
  prefs := public.merge_ui_preferences('calendar','{}'::jsonb);
  perform public.merge_ui_preferences('calendar',jsonb_build_object('blocks',
    coalesce(prefs->'calendar'->'blocks','{}'::jsonb) || jsonb_build_object(saved.id::text,jsonb_build_object('start',starts_at,'mins',30))));
  return saved;
end;
$$;
revoke all on function public.capture_scheduled_task(text,text,date,uuid,text,uuid,timestamptz) from public,anon;
grant execute on function public.capture_scheduled_task(text,text,date,uuid,text,uuid,timestamptz) to authenticated;

alter table public.business_deals add column if not exists next_step text;
alter table public.business_deals add column if not exists next_step_date date;

-- Issued documents are immutable. Public access needs the complete private link.
create table if not exists public.venture_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  deal_id uuid not null references public.business_deals(id) on delete cascade,
  kind text not null check (kind in ('Proposal','Agreement','Invoice','Audit','Call recap')),
  title text not null check (length(trim(title)) between 1 and 200),
  body text not null check (length(trim(body)) between 1 and 30000),
  business_name text not null,
  recipient text not null,
  payment_url text check (payment_url ~ '^https://(invoice\.stripe\.com|buy\.stripe\.com)/'),
  access_key text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text,'-',''),
  created_at timestamptz not null default now(),
  opened_at timestamptz,
  signed_at timestamptz,
  signer_name text,
  consent text
);
alter table public.venture_documents enable row level security;
drop policy if exists document_owner on public.venture_documents;
create policy document_owner on public.venture_documents to authenticated using (user_id=auth.uid())
  with check (user_id=auth.uid() and exists (
    select 1 from public.business_deals d where d.id=venture_documents.deal_id and d.business_id=venture_documents.business_id and d.user_id=auth.uid()
  ));
revoke all on public.venture_documents from public,anon,authenticated;
grant select on public.venture_documents to authenticated;
grant insert (id,business_id,deal_id,kind,title,body,business_name,recipient,payment_url) on public.venture_documents to authenticated;
create index if not exists venture_documents_deal on public.venture_documents(user_id,deal_id);
create or replace function public.read_venture_document(link_key text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare doc public.venture_documents;
begin
  if link_key !~ '^[0-9a-f]{64}$' then return null; end if;
  select * into doc from public.venture_documents where access_key=link_key and (kind<>'Audit' or created_at>now()-interval '30 days');
  if not found then return null; end if;
  if doc.opened_at is null then update public.venture_documents set opened_at=now() where id=doc.id and opened_at is null; end if;
  return jsonb_build_object('kind',doc.kind,'title',doc.title,'body',doc.body,'business_name',doc.business_name,
    'recipient',doc.recipient,'payment_url',doc.payment_url,'created_at',doc.created_at,'signed_at',doc.signed_at,'signer_name',doc.signer_name,'consent',doc.consent);
end; $$;
create or replace function public.sign_venture_document(link_key text, signer text, accept boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if accept is not true or coalesce(length(trim(signer)),0) not between 2 and 160 or link_key !~ '^[0-9a-f]{64}$' then raise exception 'Name and agreement required'; end if;
  update public.venture_documents set signed_at=now(),signer_name=trim(signer),consent='I agree to this document and consent to sign it electronically.'
    where access_key=link_key and kind='Agreement' and signed_at is null;
  if not found and not exists(select 1 from public.venture_documents where access_key=link_key and kind='Agreement' and signer_name=trim(signer) and signed_at is not null)
    then raise exception 'Agreement unavailable or already signed'; end if;
  return public.read_venture_document(link_key);
end; $$;
revoke all on function public.read_venture_document(text),public.sign_venture_document(text,text,boolean) from public;
grant execute on function public.read_venture_document(text),public.sign_venture_document(text,text,boolean) to anon,authenticated;

-- Knowledge: one page about you, shared rules, and one page per venture. Every change is kept.
create table if not exists public.context_pages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  scope text not null check (scope in ('you','all','channels','venture')),
  project_id uuid references public.projects(id) on delete cascade,
  fields jsonb not null default '{}'::jsonb check (jsonb_typeof(fields) = 'object'),
  history jsonb not null default '[]'::jsonb check (jsonb_typeof(history) = 'array'),
  updated_at timestamptz not null default now(),
  check ((scope = 'venture') = (project_id is not null))
);
create unique index if not exists context_pages_shared on public.context_pages(user_id, scope) where project_id is null;
create unique index if not exists context_pages_venture on public.context_pages(project_id) where project_id is not null;

-- What Claude or Codex asked to remember. Nothing here is used until the owner saves it.
create table if not exists public.context_suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  field text not null check (field ~ '^[a-z]{2,20}$'),
  value text not null check (length(btrim(value)) between 1 and 6000),
  created_at timestamptz not null default now()
);
create index if not exists context_suggestions_owner on public.context_suggestions(user_id, created_at);

do $$ declare t text; begin
  foreach t in array array['context_pages','context_suggestions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all to authenticated
      using (user_id = (select auth.uid()))
      with check (user_id = (select auth.uid()) and (project_id is null or exists (
        select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid()))))', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- p_changes is { field: { from, to } }. All fields save together, or none do if one changed elsewhere.
create or replace function public.save_context_page(p_scope text, p_project uuid, p_changes jsonb)
returns public.context_pages language plpgsql security invoker set search_path = public as $$
declare
  page public.context_pages;
  item record;
  before text;
  after text;
  log jsonb := '[]'::jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  if jsonb_typeof(p_changes) is distinct from 'object' then raise exception 'Nothing to save.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || ':' || p_scope || ':' || coalesce(p_project::text,''), 0));
  select * into page from public.context_pages
    where user_id = auth.uid() and scope = p_scope and project_id is not distinct from p_project for update;
  if not found then
    insert into public.context_pages(scope, project_id) values (p_scope, p_project) returning * into page;
  end if;
  for item in select key, value from jsonb_each(p_changes) loop
    before := coalesce(page.fields->>item.key, '');
    after := btrim(coalesce(item.value->>'to', ''));
    if item.key !~ '^[a-z]{2,20}$' or length(after) > 6000 then raise exception 'That is too long to save.'; end if;
    if before <> coalesce(item.value->>'from', '') then
      raise exception 'This changed somewhere else.' using errcode = '40001';
    end if;
    if before = after then continue; end if;
    page.fields := page.fields || jsonb_build_object(item.key, after);
    log := jsonb_build_array(jsonb_build_object('field', item.key, 'from', before, 'to', after, 'at', now())) || log;
  end loop;
  if jsonb_array_length(log) = 0 then return page; end if;
  update public.context_pages set fields = page.fields, updated_at = now(),
    history = (select coalesce(jsonb_agg(value order by ordinality), '[]'::jsonb)
      from jsonb_array_elements(log || page.history) with ordinality where ordinality <= 60)
    where id = page.id returning * into page;
  return page;
end $$;
revoke all on function public.save_context_page(text, uuid, jsonb) from public, anon;
grant execute on function public.save_context_page(text, uuid, jsonb) to authenticated;
