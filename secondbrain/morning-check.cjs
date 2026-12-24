// Node 18+. Only run a reviewed copy. Uses fictional records and a small in-memory interface.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'Second-Brain.html'),'utf8');
const js=html.split('<script>').at(-1).split('</script>')[0];
const fields=new Map();
function field(key){
 if(!fields.has(key))fields.set(key,{style:{setProperty(){}},dataset:{},setAttribute(){},removeAttribute(){},showModal(){this.open=true},close(){this.open=false},focus(){},scrollIntoView(){}});
 return fields.get(key)
}
const document={body:field('body'),documentElement:field('html'),querySelector:field,addEventListener(){}};
let seq=0;
const ctx=vm.createContext({document,structuredClone,TextEncoder,location:{hash:''},assert,
 crypto:{randomUUID:()=> 'fixture-'+(++seq)},window:{scrollTo(){}},innerWidth:1050,
 FormData:class{constructor(target){return new Map(Object.entries(target.values))}}});
const run=code=>vm.runInContext(code,ctx,{timeout:4000});
run(js);
const click=(a,id='')=>ctx.act(a,id);
const save=values=>field('#inside form').onsubmit({preventDefault(){},target:{values}});
const dialog=()=>field('#inside').innerHTML,screen=()=>field('main').innerHTML;
function paths(){
 const saved=run('structuredClone(db)');
 try{
  const before=run('JSON.stringify(db)');
  click('Map');assert.match(screen(),/id="canvas"/);
  const person=run("people().find(p=>notes().some(n=>n.who===p.id&&directSource(n)))");
  assert.ok(person,'Provide a fictional person with an assigned direct note.');
  const pid=person.id;
  ctx.testID=pid;
  click('node','P'+pid);const graph=screen();
  assert.equal(run('selected'),pid);assert.match(graph,/translate\(420 315\)/);
  click('People');
  const search=field('#search');
  search.oninput({target:{value:person.name}});
  search.onkeydown({key:'Enter',target:{value:person.name}});
  if(run("people().filter(p=>clean(p.name)===clean(person(testID).name)).length")>1){
   assert.equal(run('selected'),'');assert.ok(screen().includes('data-id="'+run("h(testID)")+'"'));click('person',pid)
  }
  assert.equal(screen(),graph);
  click('ask',pid);
  save({who:pid,kind:'Find a phrase',phrase:'',via:'',since:''});
  assert.match(field('#answers').innerHTML,/Original note/);
  click('dismiss');
  assert.equal(run('JSON.stringify(db)'),before);
  run("db=structuredClone(db);db.notes.push(...['Group','AI draft','Calendar'].map((via,i)=>({id:'context'+i,who:testID,work:'',via,day:date(),kind:'Promise',words:'NEVERDIRECT'})))");
  assert.equal(run("network().nodes.concat(personGraph(testID).nodes).filter(n=>n.id.startsWith('Ncontext')).length"),0);
  assert.doesNotMatch(ctx.findLocal({who:pid,kind:'What did I promise?'}),/NEVERDIRECT/);
  assert.match(ctx.findLocal({who:pid,phrase:'NEVERDIRECT'}),/Context only/);
  run("db.work.push({id:'trial',title:'A tiny exhibit',who:[testID],topics:'Studio',place:'',next:'Decide',tracks:[{name:'Panels',place:'Wall 917',day:date(),done:false}]});query='Wall 917'");
  assert.match(ctx.directory(),/Wall 917/);
  assert.match(ctx.findLocal({who:pid,kind:'Where did I leave off?',phrase:'Wall 917'}),/Wall 917/);
  run("person(testID).topics='One,Two,Three,Four,Five,Six,Seven,Eight';view('person',testID)");
  assert.match(screen(),/More connections/);const first=screen();click('paths');assert.notEqual(first,screen());
  run("person(testID).paused=true");assert.equal(ctx.findLocal({who:pid}),'');
  assert.doesNotMatch(ctx.directory(),/Wall 917/);
  assert.equal(ctx.personGraph(pid).nodes.length,0);
  assert.equal(run("network().nodes.some(n=>n.id==='P'+testID)"),false);
  run("db=fresh('practice');db.people=Array.from({length:450},(_,i)=>({id:'row'+i,name:'Fiction '+i,topics:'Area '+i%26+', Area '+(i+1)%26,context:'sample',question:'',paused:i===0})); view('Map')");
  assert.match(screen(),/data-grouped/);assert.equal(run("atlasData().items.length"),449);
  assert.doesNotMatch(screen(),/Fiction 0 ·/);
  const overview=screen();click('atlasNext');assert.notEqual(screen(),overview);
  click('node','TArea 1');assert.match(screen(),/Fiction 1 ·/);
  click('list');assert.match(screen(),/Fiction 27 ·/);
  click('node','Prow1');assert.equal(run('selected'),'row1');
  assert.match(screen(),/translate\(420 315\)/);
  console.log('Passed grouped map, paging and list for 450 profiles across 26 worlds.');
  console.log('Passed person focus, search, note filters, saved places, page changes and pause.')
 }finally{ctx.snapshot=saved;run("db=snapshot;view('Home')")}
}

function practice(){
 click('Home');assert.match(screen(),/What needs me today/);
 const legacy=run('structuredClone(db)');delete legacy.days;delete legacy.receipts;
 for(const p of legacy.work){delete p.mode;delete p.tracks}
 legacy.name='Daybook';legacy.theme='Forest';
 assert.equal(ctx.check(legacy).name,'Daybook');assert.equal(legacy.theme,'Forest');
 assert.equal(legacy.days.length,0);
 run("db.rest=date(1); render()");
 assert.doesNotMatch(screen(),/print night|pump|Caption 3/i);
 click('moment');save({intent:'Walk to the pond',memory:'Two herons'});
 assert.match(screen(),/Walk to the pond/);assert.doesNotMatch(screen(),/Two herons/);
 click('moments');assert.match(dialog(),/Two herons/);click('dismiss');click('resume');
 click('today');assert.match(dialog(),/My decisions/);click('project','w0');
 click('track','captions');save({name:'Captions',place:'Page <4>',state:'In progress'});
 assert.match(screen(),/Page &lt;4&gt;/);
 assert.ok(run("project('w0').tracks[0].done && !project('w0').tracks[1].done"));
 click('undo');assert.match(screen(),/Caption 3/);
 click('part','w0');save({name:'Signs',place:'Draft B',state:'In progress'});
 assert.equal(run("project('w0').tracks.length"),3);
 click('complete','w0');assert.ok(run("tasks().some(x=>x.id==='r2'&&!x.done)"));
 click('Home');click('meeting','n10');
 const data={other:'second-copy',proof:'Eli, 11 minutes, checked both notes',title:'Check the trail map',role:'I promised',due:run('date()'),verified:'on'};
 const total=run('db.reminders.length');
 save({...data,verified:''});assert.equal(run('db.reminders.length'),total);
 save(data);assert.equal(run('db.reminders.length'),total+1);
 click('meeting','second-copy');assert.match(dialog(),/Check the trail map/);
 assert.equal(run('db.reminders.length'),total+1);
 const invalid=run('structuredClone(db)');
 invalid.reminders.push({...invalid.reminders.at(-1),id:'repeat'});
 assert.throws(()=>ctx.check(invalid));
 const words=Array.from({length:90},(_,i)=>'word'+i);
 assert.match(ctx.compareCopies(words.join(' '),words.slice(0,45).join(' ')),/ending/);
 assert.match(ctx.compareCopies(words.join(' '),words.join(' ')),/each third/);
 assert.match(ctx.compareCopies('short','short'),/Short/);
 click('dismiss');click('turn','n4');
 save({stage:'Resolved',words:'We walked on Sunday',proof:'My notebook',day:run('date()')});
 assert.match(run("profile('p0')"),/We walked on Sunday/);
 assert.doesNotMatch(ctx.checkIn(),/walk on Sunday/);
 assert.equal(run("get(db.notes,'n4').kind"),'Invitation');
 click('pause','p2');assert.doesNotMatch(ctx.home(),/Check the trail map/);
 assert.ok(run("!tasks().some(x=>x.title==='Check the trail map')"));
 click('pause','p2');assert.ok(run("tasks().some(x=>x.title==='Check the trail map')"));
 click('checks');assert.match(dialog(),/Last completed check/);
 click('receipt');save({name:'Print folder',day:run('date()'),result:'Failed',proof:'Drive unavailable',gap:'Check again'});
 click('checks');assert.match(dialog(),/Drive unavailable/);assert.match(dialog(),/Read all four proofs/);
 const restored=ctx.check(JSON.parse(run('JSON.stringify(db)')));
 assert.equal(restored.days[0].memory,'Two herons');assert.equal(restored.work[0].tracks.length,3);
 assert.equal(restored.reminders.filter(t=>t.sources).length,1);
 console.log('Passed quiet Home, independent places, undo, follow-ups, paired notes, relationship updates, pauses, receipts and backup validation.')
}
(async()=>{await new Promise(resolve=>setImmediate(resolve));
 const initial=run('tab');
 paths();
 if(!process.argv.includes('--adapted')){click(initial);practice()}
 await click('switch');assert.equal(run('db.days.length+db.receipts.length+db.people.length'),0);
 assert.equal(run('db.work.length+db.reminders.length+db.notes.length'),0);
 console.log('Personal workspace stayed empty. Browser layout, manual opening and live accounts were not tested.')
})().catch(err=>{console.error(err);process.exitCode=1})
