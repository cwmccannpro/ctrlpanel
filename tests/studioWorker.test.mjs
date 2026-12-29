import test from 'node:test';
import assert from 'node:assert/strict';
import {captionPages,runOnce} from '../public/desktop/studio-worker.mjs';
import {enrichDomain} from '../backend/leadEnrichment.js';

test('render captions preserve words and bound long tokens and pages', () => {
  const pages=captionPages(('Example script with punctuation. ').repeat(25)+'z'.repeat(100));
  assert.ok(pages.length>1);
  for (const page of pages) {
    assert.ok(page.split('\n').length<=5);
    for(const line of page.split('\n')) assert.ok(Array.from(line).length<=22);
  }
  assert.throws(()=>captionPages('x'.repeat(2501)));
});

test('idle render workers make no delivery or completion call', async () => {
  const calls=[];
  assert.equal(await runOnce(async payload=>{calls.push(payload);return null;},'.'),false);
  assert.deepEqual(calls,[{action:'poll'}]);
});

test('directory lookup scopes spend and preserves verification provenance',async()=>{
  const env={HUNTER_API_KEY:'fixture',ENRICHMENT_USER_IDS:'owner'};
  let reads=0;
  const read=async(url,options)=>{
    reads++;
    assert.equal(url.hostname,'api.hunter.io');assert.equal(url.searchParams.get('domain'),'acme.com');
    assert.equal(options.headers['X-API-KEY'],'fixture');
    return Response.json({data:{organization:'Acme',emails:[
      {value:'person@acme.com',position:'Buyer',verification:{status:'valid',date:'2026-03-01'},sources:[{uri:'https://acme.com/team'}]},
      {value:'office@acme.com'}, {value:'wrong@different.com'}]}});
  };
  await assert.rejects(enrichDomain('https://acme.com','other',read,env));
  await assert.rejects(enrichDomain('http://127.0.0.1','owner',read,env));
  assert.equal(reads,0);
  const {contacts}=await enrichDomain('https://www.acme.com','owner',read,env);
  assert.equal(contacts.length,2);
  assert.deepEqual(contacts[0].sources,['https://acme.com/team']);
  assert.equal(contacts[1].verification,'unknown');
  assert.equal(contacts[0].verifiedAt,'2026-03-01');
  await assert.rejects(enrichDomain('https://acme.com','owner',async()=>new Response(null,{status:429}),env),{status:429});
});
