// This suite has no network client, connection string or application imports.
// Use a fresh, in-memory PG17 instance and a minimal Supabase platform fixture.
import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const schema = read('supabase-schema.sql');
const owner = '00000000-0000-4000-8000-000000000001';
const second = '00000000-0000-4000-8000-000000000002';
const platform = `
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create schema storage;
    create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth,storage,public to anon,authenticated,service_role;
    alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
    alter default privileges in schema public grant execute on functions to anon,authenticated,service_role;
    create table storage.buckets(id text primary key,name text, public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(bucket_id text,name text);
    alter table storage.objects enable row level security;
    grant select,insert,update,delete on storage.objects to authenticated;
    create function storage.foldername(text) returns text[] language sql as $$ select (string_to_array($1,'/'))[1:array_length(string_to_array($1,'/'),1)-1] $$;
    create publication supabase_realtime;
`;

async function snapshot(db) {
  const { rows } = await db.query(`
    select schemaname, tablename, rowsecurity from pg_tables
    where schemaname in ('public', 'auth', 'storage') order by 1,2
  `);
  const result = {};
  for (const { schemaname, tablename, rowsecurity } of rows) {
    if (schemaname === 'public') assert.ok(rowsecurity, tablename + ' requires RLS');
    const table = schemaname + '.' + tablename;
    assert.match(table, /^[a-z_]+\.[a-z_]+$/);
    result[table] = (await db.query(`select to_jsonb(t) as data from ${table} t order by 1`)).rows;
  }
  return result;
}

test('rehearse schema and restore in memory', async t => {
  const db = new PGlite();
  t.after(() => db.close());
  const query = async (sql, params) => (await db.query(sql, params)).rows;
  const value = async (sql, params) => Object.values((await query(sql, params))[0])[0];
  await db.exec(platform);
  await db.exec(schema);
  await query('insert into auth.users(id) values ($1), ($2)', [owner, second]);
  const signIn = async id => {
    await db.exec('set role authenticated');
    await query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
  };
  await signIn(owner);
  assert.equal(await value('select count(*) from profiles'), 1);
  assert.equal(await value('select count(*) from projects'), 0);
  const project = await value("insert into projects(name, kind) values ('Fixture', 'business') returning id");
  const business = await value("insert into businesses(name, project_id) values ('Fixture', $1) returning id", [project]);
  await query(`insert into business_automations(business_id,name,trigger,steps,enabled)
    values ($1, 'Held', '{}', '[{"type":"send_sms"}]',false)`, [business]);
  await query('insert into knowledge_notes(title,project_id) values (\'Keep\',$1)', [project]);
  await query("insert into storage.objects values ('reading-library', $1)", [owner + '/test.txt']);
  await query(`select merge_ui_preferences('employees','{"one":{"name":"Example"}}')`);
  await query(`select merge_ui_preferences('calendar','{"blocks":[]}')`);
  const prefs = await value(`select merge_ui_preferences('calendar','{"taskLayout":{}}')`);
  assert.deepEqual(prefs.calendar, { blocks: [], taskLayout: {} });
  assert.equal(prefs.employees.one.name, 'Example');

  await t.test('isolate owners, reading files, service tables and linked records', async () => {
    await signIn(second);
    for (const table of ['projects', 'businesses', 'business_automations', 'knowledge_notes', 'storage.objects']) {
      assert.equal(await value(`select count(*) from ${table}`), 0, table);
    }
    assert.deepEqual(await query('update projects set name=\'Changed\' where id=$1 returning id', [project]), []);
    await assert.rejects(query("insert into business_contacts(business_id) values ($1)", [business]), /business not found/i);
    await assert.rejects(query("insert into knowledge_notes(title,project_id) values ('Wrong',$1)", [project]), { code: '42501' });
    await assert.rejects(query("insert into storage.objects values ('reading-library',$1)", [owner + '/other.txt']), { code: '42501' });
    for (const table of ['inbox_accounts', 'business_google_tokens', 'room_commands', 'local_ai_jobs']) {
      await assert.rejects(query(`select * from ${table}`), { code: '42501' });
    }
    await db.exec("reset role; reset request.jwt.claim.sub; set role anon");
    await assert.rejects(query("select merge_ui_preferences('employees','{}')"), /not authenticated|permission denied/i);
    await assert.rejects(query("select set_nutrition_target('protein',1)"), /sign in|permission denied/i);
    await db.exec('reset role');
  });

  await t.test('pair one channel, claim once, reject stale work and release the preview for review', async () => {
    await signIn(owner);
    const key = 'example-local-worker-secret';
    const video = await value("insert into studio_videos(project_id,title,script) values($1,'Trial','First script') returning id",[project]);
    await query("insert into studio_devices(project_id,key_hash) values($1,encode(sha256(convert_to($2,'UTF8')),'hex'))",[project,key]);
    const queue = () => query('select queue_studio_render($1)',[video]);
    const worker = (action, lease=null, result=null, token=key) =>
      value('select studio_worker($1,$2,$3,$4,$5,$6)',[project,token,action,video,lease,result]);
    await signIn(second);
    await assert.rejects(queue());
    assert.deepEqual(await query('select last_seen from studio_devices'),[]);
    await signIn(owner);
    await queue();
    await db.exec("reset role; reset request.jwt.claim.sub; set role anon");
    await assert.rejects(worker('poll',null,null,'wrong'),/disconnected/i);
    const first = await worker('poll');
    assert.equal(first.script,'First script');
    assert.equal(await worker('poll'),null);
    await signIn(owner);
    await query("update studio_videos set script='Revised' where id=$1",[video]);
    assert.equal(await worker('complete',first.lease,'stale'),false);
    await queue();
    const next = await worker('poll');
    const sample = Buffer.concat([Buffer.from([0,0,0,24]),Buffer.from('ftypisom'),Buffer.alloc(24)]).toString('base64');
    assert.equal(await worker('complete',next.lease,sample),true);
    assert.equal(await value('select stage from studio_videos where id=$1',[video]),'Needs approval');
    assert.equal(await value('select preview from studio_render_jobs where video_id=$1',[video]),sample);
    await assert.rejects(worker('complete',next.lease,sample));
    // A requested change is used once: the note clears with the revised draft, so later edits render as written.
    const revised = JSON.stringify({ script: 'Shorter script', preview: sample });
    const saved = async () => (await query('select script,feedback from studio_videos where id=$1',[video]))[0];
    await signIn(owner);
    await query("update studio_videos set stage='Making',feedback='Make it shorter' where id=$1",[video]);
    await queue();
    const early = await worker('poll');
    assert.equal(early.feedback,'Make it shorter');
    await query("update studio_videos set feedback='Make it funnier' where id=$1",[video]);
    assert.equal(await worker('complete_draft',early.lease,revised),false);
    assert.deepEqual(await saved(),{ script: 'Revised', feedback: 'Make it funnier' });
    await queue();
    assert.equal(await worker('complete_draft',(await worker('poll')).lease,revised),true);
    assert.deepEqual(await saved(),{ script: 'Shorter script', feedback: '' });
    await query("update studio_videos set script='Edited by hand' where id=$1",[video]);
    await queue();
    const last = await worker('poll');
    assert.equal(last.script,'Edited by hand');
    assert.equal(last.feedback,'');
    assert.equal(await worker('complete',last.lease,sample),true);
    assert.equal((await saved()).script,'Edited by hand');
    await signIn(second);
    assert.deepEqual(await query('select preview from studio_render_jobs'),[]);
    await signIn(owner);
    await query('delete from studio_devices where project_id=$1',[project]);
    await assert.rejects(worker('poll'),/disconnected/i);
    await db.exec('reset role');
  });

  await t.test('replay the schema on saved fixtures without changing any row', async () => {
    const before = await snapshot(db);
    await db.exec(schema);
    assert.deepEqual(await snapshot(db), before);
  });

  await t.test('change only the new-account accent default and reverse it in a transaction', async () => {
    await db.exec("alter table user_settings alter column accent_color set default '#e11d48'");
    const currentDefault = () => value(`select column_default from information_schema.columns
      where table_schema='public' and table_name='user_settings' and column_name='accent_color'`);
    const before = await snapshot(db);
    const oldDefault = await currentDefault();
    await db.exec('begin');
    try {
      const migration = read('migrations/20261214-obsidian.sql');
      await db.exec(migration);
      await db.exec(migration);
      assert.equal(await currentDefault(), "'#f52229'::text");
      assert.deepEqual(await snapshot(db), before);
      await db.exec("insert into auth.users(id) values ('00000000-0000-4000-8000-000000000003')");
      assert.equal(await value("select accent_color from user_settings where user_id='00000000-0000-4000-8000-000000000003'"), '#f52229');
    } finally {
      await db.exec('rollback');
    }
    assert.equal(await currentDefault(), oldDefault);
    assert.deepEqual(await snapshot(db), before);
  });

  await t.test('claim a simulated room command once, including after a repeated poll', async () => {
    await query(`insert into room_controllers(user_id,devices,key_hash,last_seen)
      values ($1,'[{"id":"sim"}]',repeat('a',64),now())`, [owner]);
    await db.exec('set role service_role');
    const command = await value(`select room_relay('command',$1,null,'{"targets":["sim"],"patch":{"power":true}}')`, [owner]);
    const poll = () => value("select room_relay('poll',null,repeat('a',64))");
    assert.equal((await poll()).command.id, command.id);
    assert.equal((await poll()).command, null);
    await db.exec('reset role');
  });

  await t.test('roll back the legacy schedule transition and preserve any claimed command', async () => {
    const before = await snapshot(db);
    await db.exec('begin');
    try {
      await db.exec(`
        alter table room_controllers add column schedule_enabled boolean default true,
          add column schedule_slot text, add column pending_preset jsonb default '{"source":"schedule"}';
        alter table room_commands add column preset text, add column source text default 'schedule';
        insert into room_commands(controller_id,user_id,targets,patch)
          select id,user_id,'["sim"]','{"power":false}' from room_controllers;
      `);
      const migration = read('migrations/20261205-room-schedules.sql');
      await db.exec(migration);
      assert.equal(await value('select schedule_enabled from room_controllers'), false);
      assert.deepEqual(await query('select status from room_commands order by status'), [{ status:'cancelled' }, { status:'sending' }]);
      const first = await snapshot(db);
      await db.exec(migration);
      assert.deepEqual(await snapshot(db), first);
    } finally {
      await db.exec('rollback');
    }
    assert.deepEqual(await snapshot(db), before);
  });

  await t.test('restore a fresh database from the synthetic archive and compare all rows', async () => {
    const before = await snapshot(db);
    const archive = await db.dumpDataDir();
    const restored = new PGlite({ loadDataDir: archive });
    try {
      assert.deepEqual(await snapshot(restored), before);
      const { rows } = await restored.query("select room_relay('poll',null,repeat('a',64)) as response");
      assert.equal(rows[0].response.command, null);
    } finally {
      await restored.close();
    }
  });
});
