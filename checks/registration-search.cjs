const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { PGlite } = require('@electric-sql/pglite');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const id = number => '00000000-0000-0000-0000-'+String(number).padStart(12,'0');

async function checkDatabase() {
 const db = new PGlite();
 try {
  await db.exec(`
   create role anon;
   create role authenticated;
   create schema auth;
   create schema cheongla_private;
   grant usage on schema cheongla_private to authenticated;
   create function auth.uid() returns uuid language sql as
     $$ select nullif(current_setting('test.user_id', true), '')::uuid $$;
   create function cheongla_private.can_manage_life() returns boolean language sql as
     $$ select auth.uid() in ('${id(1)}', '${id(2)}') $$;
   create table public.cheongla_profiles (id uuid primary key, full_name text);
   create table cheongla_private.learning_records (
     id uuid primary key, kind text, record_on date, payload jsonb, student_id uuid, archived_at timestamptz
   );
   insert into public.cheongla_profiles values ('${id(10)}', '김예시');
   insert into cheongla_private.learning_records values
    ('${id(11)}', 'registration', '2026-11-03', '{"name":"김예시"}', null, null),
    ('${id(12)}', 'registration', '2024-01-01', '{}', '${id(10)}', null),
    ('${id(13)}', 'registration', '2026-11-25', '{"name":"김예시"}', null, now()),
    ('${id(14)}', 'study', '2026-11-24', '{"name":"김예시"}', null, null);
  `);
  await db.exec(read('supabase/migrations/20261202232854_registration_name_search.sql'));
  const search = (name, offset = 0) => db.query(
   'select public.cheongla_search_registration_names($1,$2) as cards',[name, offset]
  ).then(result => result.rows[0].cards);
  await db.exec('set role anon');
  await assert.rejects(search('김예시'), {code:'42501'});
  await db.exec('set role authenticated');
  await assert.rejects(search('김예시'), {code:'42501'});
  for (const user of [3,4]) {
   await db.exec(`set test.user_id = '${id(user)}'`);
   await assert.rejects(search('김예시'), {code:'42501'});
  }
  for (const user of [1,2]) {
   await db.exec(`set test.user_id = '${id(user)}'`);
   assert.deepEqual((await search(' 예시 ')).map(card => card.id),[id(11),id(12)]);
   assert.deepEqual((await search('김',1)).map(card => card.id),[id(12)]);
  }
  assert.deepEqual(await search('%'),[]);
  await assert.rejects(search(' '), {code:'22023'});
 } finally {
  await db.close();
 }
}

async function checkScreen() {
 const dom = new JSDOM('<main id="learningPanel"></main><main id="externalPanel"></main><main id="registrationPanel"></main>',{runScripts:'outside-only'});
 const { window } = dom;
 try {
  window.eval(read('learning-records.js'));
  const panel = window.document.querySelector('#registrationPanel');
  const calls = [];
  const owner = { id:id(1),role:'owner',approval_status:'approved',membership_state:'active' };
  const makeCard = (number,date,name) => ({
   id:id(number),kind:'registration',record_on:date,payload:{name,category:'상담'},state:'submitted'
  });
  const records = [makeCard(11,'2026-12-22','김예시'),makeCard(12,'2026-12-03','박예시'),makeCard(13,'2024-03-15','김예시')];
  const ui = window.CheonglaLearning.mount({
   profile:()=>owner,manager:()=>true,principal:()=>true,confirm:()=>false,readable:error=>error.message,
   client:async()=>({rpc:async(name,args)=>{
    calls.push([name,args]);
    if(name==='cheongla_search_registration_names') {
     return {data:records.filter(card=>card.payload.name.includes(args.student_name_query))};
    }
    return {data:{students:[],items:records.filter(card=>card.record_on>=args.from_on&&card.record_on<=args.to_on)}};
   }})
  });
  const settle = () => new Promise(setImmediate);
  const summaries = () => Array.from(panel.querySelectorAll('details.lr-card > summary'),node=>node.textContent);
  await ui.open('registration',{date:'2026-12-03'});
  assert.match(panel.querySelector('.lr-registration-picker summary').textContent,/2026년 12월/);
  assert.deepEqual(summaries().slice(1),['2026-12-22 · 김예시 · 상담','2026-12-03 · 박예시 · 상담']);
  const card = panel.querySelectorAll('details.lr-card')[1];
  assert.equal(card.open,false);
  card.querySelector('summary').click();
  assert.equal(card.open,true);
  const name = panel.querySelector('input[type=search]');
  name.value='김';
  name.dispatchEvent(new window.Event('input'));
  assert.deepEqual(summaries().slice(1),['2026-12-22 · 김예시 · 상담']);
  assert.equal(calls.length,1);
  panel.querySelector('[aria-pressed]').click();
  await settle();
  assert.equal(calls.at(-1)[1].student_name_query,'김');
  assert.deepEqual(summaries().slice(1),['2026-12-22 · 김예시 · 상담','2024-03-15 · 김예시 · 상담']);
  panel.querySelector('[aria-label="다음 달"]').click();
  await settle();
  assert.equal(calls.at(-1)[1].from_on,'2027-01-01');
  assert.equal(calls.at(-1)[1].to_on,'2027-01-31');
  assert.equal(panel.querySelector('[aria-pressed]').getAttribute('aria-pressed'),'false');
  const year = panel.querySelector('.lr-registration-picker input');
  const month = panel.querySelector('.lr-registration-picker select');
  year.value='2024';
  month.value='3';
  month.dispatchEvent(new window.Event('change'));
  await settle();
  assert.equal(calls.at(-1)[1].from_on,'2024-03-01');
  assert.deepEqual(summaries().slice(1),['2024-03-15 · 김예시 · 상담']);
  ui.accountChanged();
  assert.equal(panel.children.length,0);
 } finally {
  window.close();
 }
}

(async()=>{
 await checkDatabase();
 await checkScreen();
 console.log('PASS: registration month navigation, expandable records, all-period name search, and server access rules');
})().catch(error=>{console.error(error);process.exitCode=1});
