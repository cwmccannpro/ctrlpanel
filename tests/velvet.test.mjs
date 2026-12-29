import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ventureCapture} from '../src/lib/ventureCapture.js';
import {todayActions,tomorrowMorning} from '../src/lib/todayActions.js';
import {placeFilter,placeRecord,prospectCsv,searchTiles} from '../src/lib/prospects.js';
import {businessEvidence,outreachDraft,publicWebsite} from '../src/lib/websiteResearch.js';
import {videoChanges} from '../src/lib/studio.js';
import {channelAccountIds,personalAccounts} from '../src/lib/channelAccounts.js';
import {readProductionSchedule,channelSchedule} from '../src/lib/productionSchedule.js';
import {velvetNavigation} from '../src/lib/velvetNavigation.js';

test('capture resolves a venture and local time across a date rollover',()=>{
 const project={id:'p',name:'Dock Due'};
 const now=new Date(2026,11,31,13);
 const parsed=ventureCapture('Call Dave tomorrow 3pm #DockDue',[project],now);
 assert.equal(parsed.title,'Call Dave');assert.equal(parsed.due,'2027-01-01');
 assert.equal(parsed.project,project);assert.equal(new Date(parsed.start).getHours(),15);
 assert.equal(ventureCapture('Follow up #Other',[],now).title,'Follow up #Other');
 assert.equal(ventureCapture('Review @tomorrow',[],now).due,'2027-01-01');
});
test('action ordering omits future tasks, respects snoozes and restores due actions',()=>{
 const now=new Date(2026,11,29);
 const input={now:+now,day:'2026-12-29',tasks:[{id:'a',title:'Late',due_date:'2026-12-28'},{id:'b',title:'Future',due_date:'2027-01-01'}],
  videos:[{id:'c',stage:'Needs approval',title:'Review'}],setup:{skipped1:true}};
 assert.deepEqual(todayActions(input).map(x=>x.id),['task:a','video:c','setup:1']);
 const until=tomorrowMorning(now);
 assert.deepEqual(todayActions({...input,hidden:{'task:a':until,'video:c':'dismissed'}}).map(x=>x.id),['setup:1']);
 assert.equal(todayActions({...input,now:until,hidden:{'task:a':until}})[0].id,'task:a');
});
test('lead radius spans the antimeridian and excludes remote matches',()=>{
 const tiles=searchTiles(0,179.999,1);assert.ok(tiles.every(t=>t.x>=0 && t.x<16384));
 assert.throws(()=>searchTiles(90,0,10));
 const props={id:'a','@name':'Local Roofing',phones:'["+12125550123"]',websites:'["https://example.com/"]',addresses:'[{"locality":"Albany"}]'};
 const query={lat:42.65,lon:-73.75,radius:5,keyword:'roofing',release:'sample'};
 const row=placeRecord(props,[-73.75,42.65],query);
 assert.equal(row.address,'Albany');assert.equal(row.distance,0);
 assert.equal(placeRecord(props,[0,0],query),null);
 assert.equal(placeRecord({...props,operating_status:'permanently_closed'},[-73.75,42.65],query),null);
 assert.equal(placeFilter([{name:'Other',phone:'+1 (212) 555-0123',email_opt_in:false}])(row),false);
 assert.equal(placeFilter([])(row),true);
 assert.match(prospectCsv([{name:'=1+1'}]),/"'=1\+1"/);
});
test('website research uses observed same-domain addresses and keeps drafts bounded',()=>{
 const site='https://company.org/';
 const proof=businessEvidence('Title: The Company\nMarkdown Content:\nAppointments are available on weekdays.\nContact team@company.org or someone@another.org',site);
 assert.deepEqual(proof.emails,['team@company.org']);assert.equal(proof.source,site);
 assert.equal(outreachDraft('Company','offer',''), '');
 assert.ok(outreachDraft('Company','offer '.repeat(300),proof.evidence[0]).split(/\s+/).length<120);
 assert.equal(publicWebsite('http://127.0.0.1'), '');assert.equal(publicWebsite('https://name:pwd@company.org'),'');
});
test('Studio requires a scheduled time or a published link at the respective stages',()=>{
 assert.throws(()=>videoChanges({title:'Video',stage:'Posted'}),/post link/);
 assert.throws(()=>videoChanges({title:'Video',stage:'Scheduled'}),/posting time/);
 assert.throws(()=>videoChanges({title:'Video',stage:'Making',preview_url:'javascript:alert(0)'}),/HTTPS/);
 assert.equal(videoChanges({title:' Video ',stage:'Idea'}).title,'Video');
});
test('channel links read old single IDs and multiple accounts and keep personal accounts separate',()=>{
 const p={channel:{accounts:{youtube:'c',instagram:['i','j','j']}}};
 assert.deepEqual(channelAccountIds(p,'instagram'),['i','j']);
 assert.deepEqual(personalAccounts({channels:[{id:'c'},{id:'personal'}]},[p]).channels,[{id:'personal'}]);
});
test('schedule snapshots discard local file paths and preserve source statuses',()=>{
 const rows=readProductionSchedule({rows:[{id:'v',channel:'test',title:'Short',video:'private-path',date:'2027-01-01',status:'Ready to post',posts:{x:{status:'posted',url:'https://x.com/post'}}}]});
 assert.ok(!JSON.stringify(rows).includes('private-path'));assert.equal(channelSchedule(rows,'test','2026-12-29').next.id,'v');
 assert.equal(channelSchedule(rows,'test','2027-01-02').late,1);
});
test('section navigation keeps old workspace links reachable',()=>{
 const nav=velvetNavigation({projects:[{id:'b',name:'Shop',kind:'business'}]});
 assert.ok(nav.links.find(x=>x.to==='/ventures').items.some(x=>x.to==='/businesses/b'));
 assert.ok(nav.folders[0].items.some(x=>x.to==='/calendar?view=tasks'));
});
