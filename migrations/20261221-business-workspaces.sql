-- ============================================
-- BUSINESS WORKSPACES (agency mode, 2026-12-21)
-- A project switched on as a business gets contacts, a deal pipeline, one activity
-- timeline, lead forms, automations, outgoing email/SMS and Google review management.
-- Everything is owner-only ("own rows"): customers never sign in. Public pages
-- (lead form, review request) go through the backend with the service role, which
-- validates the slug/token and writes on the owner's behalf.
-- Safe to re-run.
-- ============================================
create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  kind text not null default 'client' check (kind in ('own', 'client')),
  timezone text not null default 'America/New_York',
  email text,
  phone text,
  from_name text,
  sms_from text,
  review_url text,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (project_id)
);

create table if not exists public.business_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null default '',
  email text,
  phone text,
  tags text[] not null default '{}',
  source text,
  notes text,
  email_opt_in boolean not null default true,
  sms_opt_in boolean not null default true,
  last_activity_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists business_contacts_business on public.business_contacts (business_id, created_at desc);

create table if not exists public.business_deals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  contact_id uuid references public.business_contacts(id) on delete set null,
  title text not null default '',
  stage text not null default 'New lead',
  value numeric not null default 0,
  source text,
  task_id uuid references public.tasks(id) on delete set null,
  stage_changed_at timestamptz not null default now(),
  won_at timestamptz,
  lost_reason text,
  created_at timestamptz not null default now()
);
create index if not exists business_deals_business on public.business_deals (business_id, stage);

create table if not exists public.business_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  contact_id uuid references public.business_contacts(id) on delete cascade,
  deal_id uuid references public.business_deals(id) on delete set null,
  kind text not null check (kind in ('note', 'email', 'sms', 'form', 'stage', 'task', 'review', 'review_request', 'automation', 'call')),
  direction text check (direction in ('in', 'out')),
  summary text not null default '',
  body text,
  meta jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);
create index if not exists business_activities_business on public.business_activities (business_id, at desc);
create index if not exists business_activities_contact on public.business_activities (contact_id, at desc);

create table if not exists public.business_forms (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9-]{6,64}$'),
  name text not null default 'Contact us',
  fields jsonb not null default '[]'::jsonb,
  thank_you text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.business_automations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  key text,
  name text not null,
  trigger jsonb not null,
  steps jsonb not null default '[]'::jsonb,
  enabled boolean not null default true,
  runs integer not null default 0,
  created_at timestamptz not null default now(),
  unique (business_id, key)
);

create table if not exists public.business_automation_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  automation_id uuid not null references public.business_automations(id) on delete cascade,
  contact_id uuid references public.business_contacts(id) on delete cascade,
  deal_id uuid references public.business_deals(id) on delete cascade,
  review_id uuid,
  step_index integer not null default 0,
  run_at timestamptz not null default now(),
  status text not null default 'waiting' check (status in ('waiting', 'running', 'done', 'failed', 'cancelled')),
  error text,
  created_at timestamptz not null default now()
);
create index if not exists business_runs_due on public.business_automation_runs (status, run_at);

create table if not exists public.business_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  contact_id uuid references public.business_contacts(id) on delete set null,
  channel text not null check (channel in ('email', 'sms')),
  to_address text not null,
  subject text,
  body text not null,
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed', 'skipped')),
  attempts integer not null default 0,
  send_after timestamptz not null default now(),
  provider_id text,
  error text,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists business_messages_queue on public.business_messages (status, send_after);

create table if not exists public.business_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  source text not null default 'google',
  external_id text not null,
  rating integer check (rating between 1 and 5),
  author text,
  body text,
  reviewed_at timestamptz,
  reply text,
  draft_reply text,
  reply_status text not null default 'none' check (reply_status in ('none', 'drafted', 'posted', 'failed')),
  replied_at timestamptz,
  created_at timestamptz not null default now(),
  unique (business_id, source, external_id)
);

create table if not exists public.business_review_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  contact_id uuid references public.business_contacts(id) on delete set null,
  deal_id uuid references public.business_deals(id) on delete set null,
  token text not null unique check (token ~ '^[A-Za-z0-9_-]{20,64}$'),
  channel text,
  sent_at timestamptz,
  opened_at timestamptz,
  score integer check (score between 1 and 5),
  feedback text,
  clicked_at timestamptz,
  created_at timestamptz not null default now()
);

-- Google Business Profile sign-in per business. Backend only: RLS on, no browser policy.
create table if not exists public.business_google_tokens (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  google_email text,
  access_token text not null,
  refresh_token text not null,
  expires_at bigint not null,
  account_name text,
  location_name text,
  location_title text,
  synced_at timestamptz,
  created_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['businesses','business_contacts','business_deals','business_activities','business_forms',
    'business_automations','business_automation_runs','business_messages','business_reviews','business_review_requests'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
  end loop;
  execute 'alter table public.business_google_tokens enable row level security';
  execute 'revoke all on table public.business_google_tokens from anon, authenticated';
  execute 'grant select, insert, update, delete on table public.business_google_tokens to service_role';
end $$;

-- A business must sit on one of the owner's own projects.
create or replace function public.business_project_owner_check()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if not exists (select 1 from public.projects p where p.id = new.project_id and p.user_id = new.user_id) then
    raise exception 'project not found';
  end if;
  return new;
end $$;
drop trigger if exists businesses_project_owner on public.businesses;
create trigger businesses_project_owner before insert or update of project_id on public.businesses
  for each row execute function public.business_project_owner_check();

-- Every child row must belong to a business of the same owner.
create or replace function public.business_child_owner_check()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if not exists (select 1 from public.businesses b where b.id = new.business_id and b.user_id = new.user_id) then
    raise exception 'business not found';
  end if;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['business_contacts','business_deals','business_activities','business_forms',
    'business_automations','business_automation_runs','business_messages','business_reviews','business_review_requests','business_google_tokens'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_owner', t);
    execute format('create trigger %I before insert or update of business_id, user_id on public.%I for each row execute function public.business_child_owner_check()', t || '_owner', t);
  end loop;
end $$;

-- What a project is on the Business page: a plain project, a business (CRM, reviews,
-- automations) or a content channel made with Content Factory. `channel` holds the
-- channel's slug, niche, engine, platforms and cadence.
alter table public.projects add column if not exists kind text not null default 'project';
alter table public.projects add column if not exists channel jsonb not null default '{}'::jsonb;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'projects_kind_check') then
    alter table public.projects add constraint projects_kind_check check (kind in ('project', 'business', 'channel'));
  end if;
end $$;
update public.projects p set kind = 'business'
  where kind = 'project' and exists (select 1 from public.businesses b where b.project_id = p.id);
