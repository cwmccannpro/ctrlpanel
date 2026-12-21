-- Provider credentials stay in the backend. No browser policies or message cache.
create table if not exists public.inbox_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('gmail', 'outlook', 'instagram', 'facebook', 'twilio')),
  provider_id text not null,
  address text not null,
  access_token text not null,
  refresh_token text not null,
  expires_at bigint not null,
  created_at timestamptz not null default now(),
  unique (user_id, provider, provider_id)
);
-- Update an earlier local Inbox schema without deleting accounts or credentials.
alter table public.inbox_accounts drop constraint if exists inbox_accounts_provider_check;
alter table public.inbox_accounts add constraint inbox_accounts_provider_check
  check (provider in ('gmail', 'outlook', 'instagram', 'facebook', 'twilio')) not valid;
do $$
declare t text;
begin
  foreach t in array array['inbox_accounts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to service_role', t);
  end loop;
end $$;
