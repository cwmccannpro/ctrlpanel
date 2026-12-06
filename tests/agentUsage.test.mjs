import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { handleAgentUsage } from '../backend/agentUsage.js';
import { claudeWindows, codexWindows } from '../src/lib/agentUsage.js';

const endpoint = 'https://ctrlpanel.test/api/agent-usage';

test('only the configured, bearer-authenticated owner can trigger a desktop usage read', async () => {
  let reads = 0;
  const options = {
    env: { AGENT_USAGE_OWNER_ID: 'owner' },
    verify: async (token) => token === 'invalid' ? null : { id: token },
    readDesktop: async () => {
      reads++;
      return { codex: { windows: [{ label: '5h', used: 26, resetAt: null }] } };
    },
  };
  const get = (token) => handleAgentUsage(new Request(endpoint, {
    headers: { authorization: `Bearer ${token}` },
  }), options);
  const missing = await handleAgentUsage(new Request(`${endpoint}?token=owner`), options);
  assert.equal(missing.status, 401);
  assert.equal((await get('invalid')).status, 401);
  assert.equal((await (await get('other')).json()).codex.windows, undefined);
  assert.equal(reads, 0);
  const response = await get('owner');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal((await response.json()).codex.windows[0].used, 26);
  assert.equal(reads, 1);
});

test('Codex and Claude meters preserve reported zero and omit unreported windows', () => {
  const reset = 1_796_550_000;
  assert.deepEqual(codexWindows({ rateLimitsByLimitId: { codex: {
    primary: { usedPercent: 0, windowDurationMins: 300, resetsAt: reset },
    secondary: { usedPercent: null, windowDurationMins: 10080 },
  } } }), [{ label: '5h', used: 0, resetAt: reset * 1000 }]);
  assert.deepEqual(claudeWindows({ rate_limits: {
    seven_day: { used_percentage: 19.5 },
  } }), [{ label: '7d', used: 19.5, resetAt: null }]);
  assert.deepEqual(claudeWindows({ context_window: { used_percentage: 95 } }), []);
});

test('desktop uploads retain only usage windows and cannot read a report or choose its owner', async () => {
  const token = `ctpu_${'a'.repeat(64)}`;
  const sampledAt = 1_796_550_000_000;
  const window = { label: '5h', used: 0, resetAt: null };
  const body = { user_id: 'different-owner', codex: { windows: [{ ...window, extra: 'discard' }], sampledAt } };
  const calls = [];
  const db = { rpc: async (...args) => { calls.push(args); return { data: true }; } };
  const send = (authorization, input) => handleAgentUsage(new Request(endpoint, {
    method: 'POST', headers: { authorization }, body: JSON.stringify(input),
  }), { db, now: () => sampledAt });
  assert.equal((await send('Bearer fake-user-session', body)).status, 401);
  assert.equal((await send(`Bearer ${token}`, { codex: { sampledAt, windows: [{ ...window, used: 101 }] } })).status, 400);
  assert.equal((await send(`Bearer ${token}`, { padding: 'x'.repeat(4096) })).status, 400);
  assert.equal((await send(`Bearer ${token}`, body)).status, 200);
  assert.deepEqual(calls, [['publish_agent_usage', {
    p_key_hash: createHash('sha256').update(token).digest('hex'),
    p_reports: { codex: { windows: [window], sampledAt } },
  }]]);
  const read = await handleAgentUsage(new Request(endpoint, { headers: { authorization: `Bearer ${token}` } }), {
    verify: async () => assert.fail('publisher key must never reach the session verifier'), db,
  });
  assert.equal(read.status, 401);
});

test('production reads use only the verified user ID and keep stale readings distinct from missing reports', async () => {
  const timestamp = 1_796_550_000_000;
  const sample = { sampledAt: timestamp - 1000, windows: [{ label: '7d', used: 25, resetAt: timestamp - 1 }] };
  const db = { from: (table) => {
    assert.equal(table, 'agent_usage_desktops');
    return { select: (columns) => {
      assert.equal(columns, 'reports,last_seen_at');
      return { eq: (key, value) => {
        assert.deepEqual([key, value], ['user_id', 'owner']);
        return { maybeSingle: async () => ({ data: { reports: { codex: sample }, last_seen_at: new Date(timestamp).toISOString() } }) };
      } };
    } };
  } };
  const request = new Request(`${endpoint}?user_id=other`, { headers: { authorization: 'Bearer user-session' } });
  const response = await handleAgentUsage(request, { verify: async () => ({ id: 'owner' }), db, now: () => timestamp });
  assert.deepEqual(await response.json(), {
    codex: { ...sample, status: 'Awaiting Codex', stale: true }, claude: { status: 'Awaiting Claude Code' },
  });
});
