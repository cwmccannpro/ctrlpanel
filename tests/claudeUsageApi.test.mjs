import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { claudeApiWindows } from '../src/lib/agentUsage.js';
import { readClaudeUsage } from '../tools/claude-usage-api.mjs';

test('Claude usage API windows map utilization and ISO reset times', () => {
  assert.deepEqual(claudeApiWindows({
    five_hour: { utilization: 7, resets_at: '2026-12-14T11:00:00.000Z' },
    seven_day: { utilization: 1.5, resets_at: null },
    seven_day_opus: { utilization: 50 },
  }), [
    { label: '5h', used: 7, resetAt: Date.parse('2026-12-14T11:00:00.000Z') },
    { label: '7d', used: 1.5, resetAt: null },
  ]);
  assert.deepEqual(claudeApiWindows({ five_hour: null, seven_day: { utilization: 140 } }), []);
});

async function credentials(oauth) {
  const path = join(await mkdtemp(join(tmpdir(), 'claude-cred-')), '.credentials.json');
  await writeFile(path, JSON.stringify({ claudeAiOauth: { scopes: ['user:inference'], subscriptionType: 'pro', ...oauth } }));
  return path;
}

const usageBody = { five_hour: { utilization: 7, resets_at: '2026-12-14T11:00:00Z' }, seven_day: { utilization: 1, resets_at: '2026-12-19T00:00:00Z' } };

test('a valid sign-in is used as-is and never rewritten', async () => {
  const now = 1_797_000_000_000;
  const path = await credentials({ accessToken: 'live', refreshToken: 'r1', expiresAt: now + 3_600_000 });
  const before = await readFile(path, 'utf8');
  const calls = [];
  const sample = await readClaudeUsage({ path, now: () => now, fetchImpl: async (url, init) => {
    calls.push([url, init.headers.authorization, init.headers['anthropic-beta']]);
    return Response.json(usageBody);
  } });
  assert.deepEqual(calls, [['https://api.anthropic.com/api/oauth/usage', 'Bearer live', 'oauth-2025-04-20']]);
  assert.deepEqual(sample.windows.map(({ label, used }) => [label, used]), [['5h', 7], ['7d', 1]]);
  assert.equal(await readFile(path, 'utf8'), before);
});

test('an expired sign-in is renewed and saved back with its other fields intact', async () => {
  const now = 1_797_000_000_000;
  const path = await credentials({ accessToken: 'old', refreshToken: 'r1', expiresAt: now - 1 });
  const sample = await readClaudeUsage({ path, now: () => now, fetchImpl: async (url, init) => {
    if (url.endsWith('/v1/oauth/token')) {
      assert.deepEqual(JSON.parse(init.body), { grant_type: 'refresh_token', refresh_token: 'r1', client_id: '9d1c250a-e61b-44d9-88ed-5944d1962f5e' });
      return Response.json({ access_token: 'new', refresh_token: 'r2', expires_in: 28_800 });
    }
    assert.equal(init.headers.authorization, 'Bearer new');
    return Response.json(usageBody);
  } });
  assert.equal(sample.windows.length, 2);
  assert.deepEqual(JSON.parse(await readFile(path, 'utf8')).claudeAiOauth, {
    scopes: ['user:inference'], subscriptionType: 'pro', accessToken: 'new', refreshToken: 'r2', expiresAt: now + 28_800_000,
  });
});

test('a renewal never overwrites a sign-in Claude Code renewed meanwhile', async () => {
  const now = 1_797_000_000_000;
  const path = await credentials({ accessToken: 'old', refreshToken: 'r1', expiresAt: now - 1 });
  await readClaudeUsage({ path, now: () => now, fetchImpl: async (url, init) => {
    if (url.endsWith('/v1/oauth/token')) {
      await writeFile(path, JSON.stringify({ claudeAiOauth: { accessToken: 'cli', refreshToken: 'cli-r', expiresAt: now + 1e7 } }));
      return Response.json({ access_token: 'ours', refresh_token: 'ours-r', expires_in: 3600 });
    }
    assert.equal(init.headers.authorization, 'Bearer cli');
    return Response.json(usageBody);
  } });
  assert.equal(JSON.parse(await readFile(path, 'utf8')).claudeAiOauth.refreshToken, 'cli-r');
});

test('failed usage or renewal requests reject without touching the sign-in', async () => {
  const now = 1_797_000_000_000;
  const path = await credentials({ accessToken: 'old', refreshToken: 'r1', expiresAt: now - 1 });
  const before = await readFile(path, 'utf8');
  await assert.rejects(readClaudeUsage({ path, now: () => now, fetchImpl: async () => new Response('', { status: 400 }) }));
  assert.equal(await readFile(path, 'utf8'), before);
});
