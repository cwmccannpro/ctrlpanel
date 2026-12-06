import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kimiAvailableFor, kimiMessages, streamKimiChat } from '../backend/kimi.js';
import { getWorkspaceReview, refreshWorkspaceReview, reviewResult, runScheduledWorkspaceReview, scheduledReviewSlot } from '../backend/workspaceReview.js';

const owner = { id: '77ee90ca-6fbd-43dd-9b28-ead4f3330fdb', email: 'owner@example.test' };
const json = (value, status = 200) => Response.json(value, { status });

test('review schedule uses Eastern local dates and survives daylight saving changes', () => {
  for (const [time, expected] of [
    ['2026-12-06T13:00:00Z', '2026-12-06:morning'],
    ['2026-12-07T02:00:00Z', '2026-12-06:night'],
    ['2026-07-06T12:00:00Z', '2026-07-06:morning'],
    ['2026-07-07T01:00:00Z', '2026-07-06:night'],
    ['2026-12-06T12:45:00Z', null],
  ]) assert.equal(scheduledReviewSlot(Date.parse(time)), expected);
});

test('recommendation links come from the source record instead of model output', () => {
  const candidates = [{ id: '1', source: 'To Do', path: '/todo/my-board' }];
  const suggestion = { sourceId: '1', title: 'Review the draft', reason: 'It is due today.', minutes: 20, path: 'https://invalid.test' };
  const parse = (nextTask) => reviewResult(JSON.stringify({ summary: 'Draft due today.', nextTask }), candidates, {});
  assert.equal(parse(suggestion).nextTask.path, '/todo/my-board');
  assert.equal(parse({ ...suggestion, sourceId: '3' }).nextTask, null);
  assert.equal(parse(null).nextTask, null);
});

test('streamed Kimi tool fragments and usage survive the Master Controller round trip', async (t) => {
  process.env.MOONSHOT_API_KEY = 'kimi-fixture-key';
  t.after(() => { delete process.env.MOONSHOT_API_KEY; });
  const choice = (delta, finish_reason = null) => ({ choices: [{ delta, finish_reason }] });
  const events = [
    choice({ content: 'Checking.', reasoning_content: 'Use a query.' }),
    choice({ tool_calls: [{ index: 0, id: 'call_1', function: { name: 'query_records', arguments: '{"table":' } }] }),
    choice({ tool_calls: [{ index: 0, function: { arguments: '"tasks"}' } }] }),
    choice({}, 'tool_calls'),
    { choices: [], usage: { prompt_tokens: 1000, completion_tokens: 200 } },
  ];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(new URL(url).hostname, 'api.moonshot.ai');
    const body = JSON.parse(init.body);
    assert.equal(body.stream_options.include_usage, true);
    return new Response(events.map((event) => `data: ${JSON.stringify(event)}\r\n\r\n`).join('') + 'data: [DONE]\r\n\r\n');
  });
  const output = [];
  let spend;
  await streamKimiChat({ messages: [{ role: 'user', content: 'What is due?' }], system: 'System', tools: [] },
    (event) => output.push(event), { onUsage: (usage) => { spend = usage.estimated_cost_usd; } });
  assert.equal(output[0].text, 'Checking.');
  assert.equal(output[1].stop_reason, 'tool_use');
  assert.equal(spend, 0.004);
  assert.deepEqual(kimiMessages([
    { role: 'assistant', content: output[1].assistant },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'call_1', content: '[]' }] },
  ]), [
    { role: 'assistant', content: 'Checking.', reasoning_content: 'Use a query.',
      tool_calls: [{ id: 'call_1', type: 'function', function: { name: 'query_records', arguments: '{"table":"tasks"}' } }] },
    { role: 'tool', tool_call_id: 'call_1', content: '[]' },
  ]);
});

test('a scheduled review reads only owner data, saves the grounded next task and deduplicates its slot', async (t) => {
  Object.assign(process.env, {
    MOONSHOT_API_KEY: 'kimi-fixture-key', KIMI_REVIEW_OWNER_ID: owner.id,
    SUPABASE_URL: 'https://review-db.test', SUPABASE_SERVICE_ROLE_KEY: 'fixture-service',
  });
  t.after(() => {
    for (const key of ['MOONSHOT_API_KEY', 'KIMI_REVIEW_OWNER_ID', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']) delete process.env[key];
  });
  let row;
  let completions = 0;
  t.mock.method(globalThis, 'fetch', async (input, init = {}) => {
    const url = new URL(input);
    const method = init.method || 'GET';
    const body = init.body ? JSON.parse(init.body) : null;
    if (url.hostname === 'api.moonshot.ai') {
      completions += 1;
      const { context } = JSON.parse(body.messages[1].content);
      assert.deepEqual(context.tasks.map(({ title }) => title), ['Review the draft']);
      assert.equal(context.notes[0].content, '[Credential-like text omitted]');
      assert.equal(body.tools, undefined);
      return json({
        choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({
          summary: 'Draft due today.', nextTask: { sourceId: context.tasks[0].id, title: 'Review the draft', reason: 'Due today.', minutes: 20 },
        }) } }],
        usage: { prompt_tokens: 1000, completion_tokens: 200 },
      });
    }
    assert.equal(url.hostname, 'review-db.test');
    const table = url.pathname.split('/').at(-1);
    if (url.pathname.startsWith('/auth/v1/admin/users/')) {
      assert.equal(table, owner.id);
      return json({ user: owner });
    }
    if (table === 'ai_usage_reserve') {
      assert.equal(body.p_user, owner.id);
      return json([{ allowed: true, out_day: '2026-12-06' }]);
    }
    if (table === 'ai_usage_settle') return new Response(null, { status: 204 });
    if (table === 'kimi_workspace_reviews' && method === 'POST') {
      assert.equal(body.user_id, owner.id);
      if (row) return json({ code: '23505', message: 'Duplicate' }, 409);
      row = { ...body, started_at: new Date().toISOString(), status: 'running' };
      return new Response(null, { status: 201 });
    }
    assert.equal(url.searchParams.get('user_id'), `eq.${owner.id}`);
    if (table === 'kimi_workspace_reviews') {
      if (method === 'PATCH') Object.assign(row, body);
      return method === 'GET' ? json([row]) : new Response(null, { status: 204 });
    }
    if (table === 'user_settings') return json([{ ui_preferences: {} }]);
    if (table === 'knowledge_notes') return json([{ title: 'Example note', content: 'API_KEY=onlyFakeTestDataForCredentialRedaction' }]);
    if (table === 'boards') return json([{ id: 'board-1', name: 'Work', columns: ['To Do', 'Complete'] }]);
    if (table === 'tasks') return json([
      { id: 'task-1', board_id: 'board-1', title: 'Review the draft', priority: 'High', column_name: 'To Do' },
      { id: 'task-2', board_id: 'board-1', title: 'Already finished', column_name: 'Complete' },
    ]);
    return json([]);
  });
  const guest = { id: 'another-account' };
  assert.equal(kimiAvailableFor(owner), true);
  assert.equal(kimiAvailableFor(guest), false);
  assert.deepEqual(await getWorkspaceReview(guest), { enabled: false });
  await assert.rejects(refreshWorkspaceReview(guest), { status: 403 });
  const time = Date.parse('2026-12-06T13:00:00Z');
  await runScheduledWorkspaceReview(time);
  await runScheduledWorkspaceReview(time + 15 * 60_000);
  assert.equal(completions, 1);
  const { status, review } = await getWorkspaceReview(owner);
  assert.equal(status, 'ready');
  assert.equal(review.slot, 'morning');
  assert.equal(review.nextTask.path, '/todo/board-1');
});
