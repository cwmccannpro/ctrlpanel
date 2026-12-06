create table if not exists public.kimi_workspace_reviews (
  user_id uuid not null references auth.users(id) on delete cascade,
  slot text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running', 'ready', 'failed')),
  result jsonb,
  primary key (user_id, slot)
);

create index if not exists kimi_workspace_reviews_owner_started
  on public.kimi_workspace_reviews (user_id, started_at desc);

alter table public.kimi_workspace_reviews enable row level security;
revoke all on table public.kimi_workspace_reviews from public, anon, authenticated;
grant select, insert, update, delete on public.kimi_workspace_reviews to service_role;
