import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import routes from '../backend/routes/sheets.js';
import worker from '../worker/index.js';

test('CRM setup and workbooks require the same bearer owner in Express and Worker', async t => {
  const app = express();
  app.use('/api/sheets', routes);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  const settings = {
    SUPABASE_URL: origin, SUPABASE_ANON_KEY: 'test-anon', CRM_SHEETS_OWNER_ID: 'owner-id',
    GOOGLE_SERVICE_ACCOUNT_EMAIL: 'crm@example.test', GOOGLE_SERVICE_ACCOUNT_KEY: 'fixture',
    GOOGLE_SERVICE_ACCOUNT_JSON: '',
  };
  for (const [key, value] of Object.entries(settings)) {
    const previous = process.env[key];
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
    process.env[key] = value;
  }
  const requests = [];
  app.get('/auth/v1/user', (req, res) => {
    requests.push(req.headers.authorization);
    res.json({ id: req.headers.authorization === 'Bearer owner' ? 'owner-id' : 'other-id' });
  });
  for (const send of [
    request => fetch(request),
    request => worker.fetch(request, {}, {}),
  ]) {
    const get = (path, token) => send(new Request(origin + '/api/sheets/' + path, {
      headers: token ? { Authorization: 'Bearer ' + token } : {},
    }));
    requests.length = 0;
    assert.equal((await get('status?token=owner')).status, 401);
    assert.equal((await get('values?id=sheet12345&token=owner')).status, 401);
    assert.deepEqual(requests, []);
    assert.equal((await get('status', 'other')).status, 403);
    assert.equal((await get('meta?id=sheet12345', 'other')).status, 403);
    const response = await get('status', 'owner');
    assert.equal(response.status, 200);
    assert.equal((await response.json()).serviceEmail, settings.GOOGLE_SERVICE_ACCOUNT_EMAIL);
    assert.deepEqual(requests, ['Bearer other', 'Bearer other', 'Bearer owner']);
  }
});
