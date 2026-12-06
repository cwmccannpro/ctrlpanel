-- The desktop publishes only its latest subscription usage windows.
create table if not exists public.agent_usage_desktops (
  user_id uuid primary key references auth.users(id) on delete cascade,
  key_hash text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  reports jsonb not null default '{}'::jsonb,
  last_seen_at timestamptz
);

alter table public.agent_usage_desktops enable row level security;
revoke all on public.agent_usage_desktops from public, anon, authenticated;
grant select, update on public.agent_usage_desktops to service_role;

create or replace function public.publish_agent_usage(p_key_hash text, p_reports jsonb)
returns boolean
language plpgsql security invoker
set search_path = ''
as $$
begin
  update public.agent_usage_desktops as desktop
  set reports = desktop.reports || coalesce((
    select jsonb_object_agg(item.key, item.value)
    from jsonb_each(p_reports) as item
    where item.key in ('codex', 'claude')
      and (item.value->>'sampledAt')::bigint >=
          coalesce((desktop.reports->item.key->>'sampledAt')::bigint, 0)
  ), '{}'::jsonb), last_seen_at = now()
  where desktop.key_hash = p_key_hash;
  return found;
end;
$$;
revoke all on function public.publish_agent_usage(text, jsonb) from public, anon, authenticated;
grant execute on function public.publish_agent_usage(text, jsonb) to service_role;
