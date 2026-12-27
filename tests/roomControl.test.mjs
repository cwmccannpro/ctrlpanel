import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { handleRoomRequest } from '../backend/room.js';
import { appendRoomChange, roomOnline, validateRoomCommand } from '../src/lib/roomControl.js';
import { nextRoomRule, validateRoomSchedule } from '../src/lib/roomSchedule.js';

const devices = [{ id: 'bulb1', cct: true }, { id: 'bulb2', cct: true }, { id: 'bar', cct: false }];
const owner = 'aa605c35-fc52-485c-9fe4-84aad8c6f2e7';
const bridgeKey = `ctrb_${'a'.repeat(64)}`;
const request = (path, token, body, method = body === undefined ? 'GET' : 'POST') => new Request(`https://ctrlpanel.cwmccann.pro/api/room/${path}`, {
  method, headers: token ? { authorization: `Bearer ${token}` } : {}, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
function mock() {
  const calls = [];
  return { calls, verify: async token => token === 'owner-session' ? { id: owner } : token === 'other-session' ? { id: 'other-user' } : null,
    client: { rpc: async (name, args) => {
      calls.push({ name, ...args });
      if (args.p_user && args.p_user !== owner) return { error: { code: '42501', message: 'No room controller is linked to this account.' } };
      return { data: args.p_action === 'status' ? { controller: { devices } } : { ok: true } };
    } },
  };
}
test('whole-room temperature targets bulbs only; color/power reach all configured lights', () => {
  assert.deepEqual(validateRoomCommand({ target: 'all', patch: { temperature: 2700 } }, devices).targets, ['bulb1','bulb2']);
  assert.deepEqual(validateRoomCommand({ target: 'all', patch: { power: false } }, devices).targets, ['bulb1','bulb2','bar']);
  assert.equal(validateRoomCommand({ target: 'bulb1', patch: { color: '#ABCDEF' } }, devices).patch.color, '#abcdef');
});
test('invalid settings, arbitrary addresses, duplicate fields and unsupported temperature are rejected', () => {
  for (const body of [null, [], { target: '08:65:F0:29:CC:F3', patch: { power: true } },
    { target: 'all', patch: { brightness: 101 } }, { target: 'all', patch: { brightness: '50' } },
    { target: 'all', patch: { brightness: 0 } }, { target: 'all', patch: { power: 'true' } },
    { target: 'all', patch: { color: '#abc' } }, { target: 'bar', patch: { temperature: 3500 } },
    { target: 'all', patch: { temperature: 6501 } }, { target: 'all', patch: { raw: '123' } },
    { target: 'all', patch: { power: true, brightness: 50 } }, { target: 'all', patch: { power: true }, user_id: owner },
  ]) assert.throws(() => validateRoomCommand(body, devices));
});
test('online requires a live paired heartbeat', () => {
  const now = Date.now();
  assert.equal(roomOnline({ paired: true, last_seen: new Date(now - 29000).toISOString() }, now), true);
  assert.equal(roomOnline({ paired: true, last_seen: new Date(now - 31000).toISOString() }, now), false);
  assert.equal(roomOnline({ paired: false, last_seen: new Date(now).toISOString() }, now), false);
});
test('every route rejects absent/query-only tokens before touching storage', async () => {
  for (const path of ['status?token=owner-session', 'command', 'pair', 'revoke', 'bridge/poll', 'bridge/ack']) {
    const deps = mock();
    assert.equal((await handleRoomRequest(request(path, null, path.startsWith('status') ? undefined : {}), deps)).status, 401);
    assert.equal(deps.calls.length, 0);
  }
});
test('bridge key cannot issue commands or rotate keys; session cannot impersonate bridge', async () => {
  for (const path of ['command', 'preset', 'pair', 'revoke']) {
    const deps = mock();
    assert.equal((await handleRoomRequest(request(path, bridgeKey, {}), deps)).status, 401);
    assert.equal(deps.calls.length, 0);
  }
  assert.equal((await handleRoomRequest(request('bridge/poll', 'owner-session', {}), mock())).status, 401);
});
test('presets require a known name and pass only the verified owner to the queue', async () => {
  const deps = mock();
  const invalid = await handleRoomRequest(request('preset', 'owner-session', { preset: 'other' }), deps);
  assert.equal(invalid.status, 400);
  assert.equal(deps.calls.length, 0);
  const accepted = await handleRoomRequest(request('preset', 'owner-session', { preset: 'work', user_id: 'another-user' }), deps);
  assert.equal(accepted.status, 202);
  assert.deepEqual(deps.calls[0], { name: 'room_apply_preset', p_user: owner, p_preset: 'work' });
});
test('ownership comes only from verified user; other account is denied', async () => {
  const deps = mock();
  assert.equal((await handleRoomRequest(request('pair', 'other-session', { user_id: owner }), deps)).status, 403);
  assert.equal(deps.calls[0].p_user, 'other-user');
});
test('bridge sends only the SHA256 credential hash to storage', async () => {
  const deps = mock();
  assert.equal((await handleRoomRequest(request('bridge/poll', bridgeKey, { user_id: owner }), deps)).status, 200);
  assert.equal(deps.calls[0].p_user, null);
  assert.equal(deps.calls[0].p_hash, createHash('sha256').update(bridgeKey).digest('hex'));
  assert.deepEqual(deps.calls[0].p_body, {});
});
test('command validates before enqueue and returns accepted, never false success', async () => {
  const deps = mock();
  const response = await handleRoomRequest(request('command', 'owner-session', { target: 'all', patch: { temperature: 3500 } }), deps);
  assert.equal(response.status, 202);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(deps.calls[1].p_body.targets, ['bulb1','bulb2']);
  const bad = mock();
  assert.equal((await handleRoomRequest(request('command', 'owner-session', { target: 'all', patch: { brightness: 999 } }), bad)).status, 400);
  assert.equal(bad.calls.length, 1);
});
test('database failure closes access and oversized requests are rejected', async () => {
  const deps = mock(); deps.client.rpc = async () => ({ error: { code: 'XX000', message: 'private details' } });
  const res = await handleRoomRequest(request('status', 'owner-session'), deps);
  assert.equal(res.status, 503); assert.doesNotMatch(await res.text(), /private details/);
  const big = mock();
  assert.equal((await handleRoomRequest(request('command', 'owner-session', { filler: 'a'.repeat(17000) }), big)).status, 413);
  assert.equal(big.calls.length, 0);
});

const scheduleRule = (overrides = {}) => ({ id: 'sunset', enabled: true, time: '21:30', days: [1, 2, 3, 4, 5],
  targets: ['bar'], action: { kind: 'color', color: '#FFBF80', brightness: 25 }, ...overrides });
const scheduleInput = (rules = [scheduleRule()]) => ({ enabled: true, timeZone: 'America/New_York', revision: 3, rules });

test('schedules validate targets, days, hardware capabilities, and simultaneous changes', () => {
  const input = scheduleInput();
  assert.equal(validateRoomSchedule(input, devices).rules[0].action.color, '#ffbf80');
  for (const rule of [scheduleRule({ days: [] }), scheduleRule({ time: '24:00' }), scheduleRule({ targets: ['a stranger'] }),
    scheduleRule({ targets: ['all', 'bar'] }), scheduleRule({ action: { kind: 'white', temperature: 2700, brightness: 30 } })]) {
    assert.throws(() => validateRoomSchedule(scheduleInput([rule]), devices));
  }
  assert.throws(() => validateRoomSchedule(scheduleInput([scheduleRule(), scheduleRule({ id: 'overlap', targets: ['all'] })]), devices), /two rules/);
  assert.doesNotThrow(() => validateRoomSchedule(scheduleInput([scheduleRule(), scheduleRule({ id: 'off', targets: ['bulb1'], action: { kind: 'off' } })]), devices));
  assert.throws(() => validateRoomSchedule(scheduleInput(devices.map(device => scheduleRule({ id: device.id, targets: [device.id] }))), devices), /Move some changes/);
  assert.doesNotThrow(() => validateRoomSchedule(scheduleInput([scheduleRule(), scheduleRule({ id: 'paused', enabled: false })]), devices));
});

test('schedule saves use the verified owner and exact revision without queuing anything', async () => {
  const deps = mock();
  const input = scheduleInput();
  const accepted = await handleRoomRequest(request('schedule', 'owner-session', { ...input, user_id: 'another-user' }), deps);
  assert.equal(accepted.status, 200);
  assert.deepEqual(deps.calls[1], { name: 'room_save_schedule', p_user: owner, p_enabled: input.enabled,
    p_time_zone: input.timeZone, p_rules: validateRoomSchedule(input, devices).rules, p_revision: 3 });
  assert.equal(deps.calls.length, 2);
  assert.equal((await handleRoomRequest(request('schedule', bridgeKey, input), mock())).status, 401);
  assert.equal((await handleRoomRequest(request('schedule', 'other-session', input), mock())).status, 403);
});

test('next rule respects local weekdays, pause, midnight, and the DST transitions', () => {
  const rule = scheduleRule({ days: [0], time: '02:30' });
  const spring = nextRoomRule(scheduleInput([rule]), Date.parse('2026-03-08T06:00:00Z'));
  assert.equal(new Date(spring.at).toISOString(), '2026-03-15T06:30:00.000Z');
  const fall = nextRoomRule(scheduleInput([{ ...rule, time: '01:30' }]), Date.parse('2026-11-01T04:00:00Z'));
  assert.equal(new Date(fall.at).toISOString(), '2026-11-01T06:30:00.000Z');
  const midnight = nextRoomRule(scheduleInput([{ ...rule, time: '00:00' }]), Date.parse('2026-12-06T04:59:00Z'));
  assert.equal(midnight.isTomorrow, true);
  assert.equal(new Date(midnight.at).toISOString(), '2026-12-06T05:00:00.000Z');
  assert.equal(nextRoomRule({ ...scheduleInput(), enabled: false }), null);
});

test('rapid edits replace only unsent values for the same setting, with preset order preserved', () => {
  const brightness = brightness => ({ target: 'bar', patch: { brightness } });
  const color = { target: 'bar', patch: { color: '#ffbf80' } };
  const preset = { target: 'all', preset: 'night' };
  assert.deepEqual(appendRoomChange([brightness(10), color], brightness(80)), [color, brightness(80)]);
  assert.deepEqual(appendRoomChange([brightness(10), preset, brightness(20)], brightness(80)), [brightness(10), preset, brightness(80)]);
});
test('schema source contains identical additive migration, no browser access', () => {
  const migration = readFileSync(new URL('../migrations/20261115-room-control.sql', import.meta.url), 'utf8');
  assert.ok(readFileSync(new URL('../supabase-schema.sql', import.meta.url), 'utf8').replaceAll('\r\n','\n').includes(migration.replaceAll('\r\n','\n').trim()));
  assert.match(migration, /revoke all on function public.room_relay.*from public,anon,authenticated/);
  assert.match(migration, /security invoker/);
  assert.match(migration, /for update/);
  const schedules = readFileSync(new URL('../migrations/20261205-room-schedules.sql', import.meta.url), 'utf8');
  assert.ok(readFileSync(new URL('../supabase-schema.sql', import.meta.url), 'utf8').replaceAll('\r\n','\n').includes(schedules.replaceAll('\r\n','\n').trim()));
});

test('camera frames require the paired owner and an outstanding desktop capture, and are consumed once', async () => {
  const deps = mock();
  const digest = createHash('sha256').update(bridgeKey).digest('hex');
  deps.client.from = table => {
    assert.equal(table, 'room_controllers');
    return { select: () => ({ eq: (field, value) => ({ maybeSingle: async () => ({
      data: (field === 'user_id' && value === owner) || (field === 'key_hash' && value === digest) ? { key_hash: digest } : null,
    }) }) }) };
  };
  const id = crypto.randomUUID();
  const jpeg = Buffer.from([255, 216, 255, 217]).toString('base64');
  const call = (path, token, extra) => handleRoomRequest(request(path, token, { id, ...extra }), deps);
  assert.equal((await call('camera/request', 'other-session', { user_id: owner })).status, 403);
  assert.equal((await call('camera/result', bridgeKey)).status, 401);
  assert.equal((await call('bridge/camera', 'owner-session')).status, 401);
  assert.equal((await call('camera/request', 'owner-session')).status, 200);
  assert.equal((await call('bridge/camera', bridgeKey, { jpeg })).status, 409);
  assert.deepEqual((await (await call('bridge/poll', bridgeKey, { camera: true })).json()).camera, { id });
  assert.equal((await call('bridge/camera', bridgeKey, { jpeg })).status, 200);
  const frame = await call('camera/result', 'owner-session');
  assert.match(frame.headers.get('cache-control'), /no-store/);
  assert.equal((await frame.json()).jpeg, jpeg);
  assert.equal((await call('camera/result', 'owner-session')).status, 410);
  await call('camera/request', 'owner-session');
  await call('camera/stop', 'owner-session');
  assert.deepEqual((await (await call('bridge/poll', bridgeKey, { camera: true })).json()).camera, {});
});
