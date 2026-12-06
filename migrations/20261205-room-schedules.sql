-- Preserve the existing daily times and enable switch. The paired bridge still
-- claims ordinary room commands, whether a person or a schedule queued them.
alter table public.room_controllers
  add column if not exists schedule_time_zone text not null default 'America/New_York',
  add column if not exists schedule_rules jsonb not null default '[
    {"id":"day", "enabled":true, "time":"07:00", "days":[0,1,2,3,4,5,6], "targets":["all"], "action":{"kind":"preset","preset":"day"}},
    {"id":"work", "enabled":true, "time":"17:00", "days":[0,1,2,3,4,5,6], "targets":["all"], "action":{"kind":"preset","preset":"work"}},
    {"id":"party", "enabled":true, "time":"21:00", "days":[0,1,2,3,4,5,6], "targets":["all"], "action":{"kind":"preset","preset":"party"}},
    {"id":"night", "enabled":true, "time":"00:00", "days":[0,1,2,3,4,5,6], "targets":["all"], "action":{"kind":"preset","preset":"night"}}
  ]'::jsonb,
  add column if not exists schedule_revision integer not null default 0;

-- The legacy slots belong to existing controllers. New controllers start empty.
alter table public.room_controllers alter column schedule_rules set default '[]'::jsonb;

-- Some deployed relays also used a separate catch-up scheduler. Retire its
-- pending work while preserving the preset switch and any claimed sends.
do $$
declare
  legacy_id uuid;
begin
  if exists (select 1 from pg_attribute where attrelid = 'public.room_controllers'::regclass
      and attname = 'schedule_enabled' and not attisdropped) then
    for legacy_id in select id from public.room_controllers
        where schedule_enabled or pending_preset->>'source' = 'schedule' for update
    loop
      update public.room_commands set status = 'cancelled', completed_at = now()
        where controller_id = legacy_id and source = 'schedule' and status = 'queued';
      update public.room_controllers set schedule_enabled = false,
        pending_preset = case when pending_preset->>'source' = 'schedule' then null else pending_preset end,
        preset_last_slot = greatest(preset_last_slot, date_trunc('minute', clock_timestamp() at time zone schedule_time_zone))
        where id = legacy_id;
    end loop;
  end if;
end $$;

-- Save against an exact revision under the same controller lock used by the relay.
create or replace function public.room_save_schedule(p_user uuid, p_enabled boolean, p_time_zone text, p_rules jsonb, p_revision integer)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  c public.room_controllers;
  local_minute timestamp;
begin
  select * into c from public.room_controllers where user_id = p_user for update;
  if not found then
    raise exception 'No room controller is linked to this account.' using errcode = '42501';
  end if;
  if c.schedule_revision is distinct from p_revision then
    raise exception 'The schedule changed elsewhere. Reload it before saving.' using errcode = '55000';
  end if;
  local_minute := date_trunc('minute', clock_timestamp() at time zone p_time_zone);

  update public.room_controllers set preset_schedule_enabled = p_enabled, schedule_time_zone = p_time_zone,
    schedule_rules = p_rules, schedule_revision = schedule_revision + 1,
    preset_last_slot = case when c.schedule_time_zone = p_time_zone then greatest(c.preset_last_slot, local_minute)
                            else local_minute end
    where id = c.id returning * into c;

  return jsonb_build_object('enabled', c.preset_schedule_enabled, 'timeZone', c.schedule_time_zone,
    'rules', c.schedule_rules, 'revision', c.schedule_revision);
end $$;
revoke all on function public.room_save_schedule(uuid, boolean, text, jsonb, integer) from public, anon, authenticated;
grant execute on function public.room_save_schedule(uuid, boolean, text, jsonb, integer) to service_role;

create or replace function public.room_light_steps(p_devices jsonb, p_targets jsonb, p_action jsonb)
returns jsonb language plpgsql immutable security invoker set search_path = '' as $$
declare
  kind text := p_action->>'kind';
  preset text := p_action->>'preset';
  step jsonb;
  steps jsonb[];
  targets jsonb;
  resolved jsonb := '[]'::jsonb;
begin
  if kind = 'preset' then
    steps := case preset
      when 'day' then array['{"power":true}', '{"brightness":100}', '{"temperature":5000}', '{"color":"#ffffff"}']::jsonb[]
      when 'relax' then array['{"power":true}', '{"brightness":40}', '{"temperature":2700}', '{"color":"#ffbf80"}']::jsonb[]
      when 'party' then array['{"power":true}', '{"brightness":100}', '{"color":"#ff0000"}']::jsonb[]
      when 'night' then array['{"power":false}']::jsonb[]
      when 'work' then array['{"power":true}', '{"brightness":100}', '{"color":"#a020ff"}']::jsonb[] end;
  elsif kind = 'on' or kind = 'off' then
    steps := array[jsonb_build_object('power', kind = 'on')];
  elsif kind in ('brightness', 'color', 'white') then
    steps := array['{"power":true}'::jsonb, jsonb_build_object('brightness', p_action->'brightness')];
    if kind = 'color' then steps := array_append(steps, jsonb_build_object('color', p_action->'color')); end if;
    if kind = 'white' then steps := array_append(steps, jsonb_build_object('temperature', p_action->'temperature')); end if;
  end if;
  if steps is null then
    raise exception 'Choose a light action.' using errcode = '22023';
  end if;

  foreach step in array steps loop
    select jsonb_agg(d->'id' order by ordinal) into targets
      from jsonb_array_elements(p_devices) with ordinality as devices(d, ordinal)
      where (p_targets ? 'all' or p_targets ? (d->>'id')) and case
        when step ? 'temperature' then d->>'cct' = 'true'
        when step ? 'color' and preset in ('day', 'relax') then d->>'cct' is distinct from 'true'
        else true end;
    if targets is not null then
      resolved := resolved || jsonb_build_array(jsonb_build_object('targets', targets, 'patch', step));
    end if;
  end loop;
  return resolved;
end $$;
revoke all on function public.room_light_steps(jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.room_light_steps(jsonb, jsonb, jsonb) to service_role;

create or replace function public.room_enqueue_steps(p_user uuid, p_steps jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  step jsonb;
  result jsonb;
  ids jsonb := '[]'::jsonb;
  queued_at timestamptz := clock_timestamp();
begin
  -- Preserve the order and allow a full Bluetooth window per step. A rejected
  -- step rolls back the batch, including any already inserted steps.
  for step in select value from jsonb_array_elements(p_steps) loop
    result := public.room_relay('command', p_user, null, step);
    update public.room_commands
      set created_at = queued_at, expires_at = queued_at + interval '90 seconds' * (jsonb_array_length(ids) + 1)
      where id = (result->>'id')::uuid;
    queued_at := queued_at + interval '1 microsecond';
    ids := ids || jsonb_build_array(result->'id');
  end loop;
  return jsonb_build_object('ids', ids, 'status', 'queued');
end $$;
revoke all on function public.room_enqueue_steps(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.room_enqueue_steps(uuid, jsonb) to service_role;

create or replace function public.room_apply_preset(p_user uuid, p_preset text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  c public.room_controllers;
  steps jsonb;
begin
  select * into c from public.room_controllers where user_id = p_user for update;
  if not found then
    raise exception 'No room controller is linked to this account.' using errcode = '42501';
  end if;
  steps := public.room_light_steps(c.devices, '["all"]', jsonb_build_object('kind', 'preset', 'preset', p_preset));
  if steps = '[]'::jsonb then
    raise exception 'No lights are configured for this preset.' using errcode = '22023';
  end if;
  return public.room_enqueue_steps(c.user_id, steps);
end $$;

create or replace function public.room_run_preset_schedule()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  slot timestamp := date_trunc('minute', new.last_seen at time zone new.schedule_time_zone);
  rule jsonb;
  steps jsonb := '[]'::jsonb;
begin
  if new.preset_last_slot >= slot then return null; end if;
  -- PostgreSQL resolves a repeated autumn minute to standard time. Match that
  -- resolution so an occurrence can run only once, even after a reconnect.
  if (slot at time zone new.schedule_time_zone) <> date_trunc('minute', new.last_seen) then return null; end if;

  for rule in select value from jsonb_array_elements(new.schedule_rules)
    where value->>'enabled' = 'true' and value->>'time' = to_char(slot, 'HH24:MI')
      and (value->'days') @> jsonb_build_array(extract(dow from slot)::integer)
  loop
    steps := steps || public.room_light_steps(new.devices, rule->'targets', rule->'action');
  end loop;
  if steps = '[]'::jsonb then return null; end if;

  -- Give existing work the rest of this minute to clear. Missed runs never replay.
  if exists (select 1 from public.room_commands where controller_id = new.id
      and status in ('queued', 'sending') and expires_at > now()) then return null; end if;

  perform public.room_enqueue_steps(new.user_id, steps);
  update public.room_controllers set preset_last_slot = slot where id = new.id;
  return null;
exception when others then
  raise warning 'Room schedule could not queue a command (%).', sqlstate;
  return null;
end $$;
