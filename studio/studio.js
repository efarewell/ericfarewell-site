'use strict';

const byId = id => document.getElementById(id);
const BOOK = 'creative-ai-studio.logbook.v2';
const DRAFT = 'creative-ai-studio.session.v2';
const LEGACY = 'creative-ai-studio.walk.v1';
const steps = ['start', 'notice', 'play', 'kept', 'logbook'];
const modes = {
  playful: {label:'More playful', rule:'Give the next line a playful surprise.'},
  strange: {label:'Stranger', rule:'Let one ordinary thing do something impossible.'},
  short: {label:'Shorter', rule:'Use as few extra words as you can.'}
};
const scenes = {
  peak: {
    detail:'One crooked peak sticks up like a tooth.',
    story:['The mountain had one tooth left.', 'I drew the crooked peak on the back of my hand.'],
    game:['Find the tooth in the skyline.', 'Trace the jagged ridge with one finger.'],
    name:'One crooked tooth'
  },
  cloud: {
    detail:'A low cloud hangs just above the ridge.',
    story:['The cloud had come down to ask for directions.', 'All morning the ridge wore its cloud sideways.'],
    game:['Spot the cloud that nearly touches the ridge.', 'Give that cloud a name before it changes shape.'],
    name:'The low cloud'
  },
  snow: {
    detail:'A pocket of white snow sits in a fold of the ridge.',
    story:['The mountain had saved a little winter in its pocket.', 'One patch of snow had missed the trip north.'],
    game:['Find the last pocket of winter.', 'Pick the patch of snow you would put on a treasure map.'],
    name:'A pocket of winter'
  }
};
const endings = {
  game: {
    playful:['Now give it a name a pirate would envy.', 'Give yourself a point if your next clue makes you laugh.'],
    strange:['Find its long-lost cousin in something a tenth its size.', 'Play the next round from the point of view of a passing crow.'],
    short:['Look away. Find it again.', 'One clue. One guess.']
  },
  story: {
    playful:['It looked especially pleased with itself.', 'Naturally, nobody had told it there was a dress code.'],
    strange:['By morning, its shadow had started a life of its own.', 'That evening a postcard arrived in its handwriting.'],
    short:['I stayed.', 'I looked twice.']
  }
};

function cleanDraft() {
  return {id:'', detail:'', kind:'game', sample:'', pick:null, anchor:'', tone:'playful',
    version:'', title:'', rule:'', carry:'', customRule:false, edited:false};
}
function read(store, key, fallback) {
  try {
    const raw = window[store].getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch { return fallback; }
}
function write(store, key, value) {
  try { window[store].setItem(key, JSON.stringify(value)); return true; }
  catch { return false; }
}
function validEntry(entry) {
  return entry && typeof entry.id === 'string' && typeof entry.title === 'string' &&
    typeof entry.version === 'string' && ['game','story'].includes(entry.kind);
}
function loadEntries() {
  const list = read('localStorage', BOOK, null);
  if (Array.isArray(list)) return list.filter(validEntry);
  const old = read('localStorage', LEGACY, null);
  if (!old || typeof old.mission !== 'string' || typeof old.title !== 'string') return [];
  return [{...cleanDraft(), id:'first-field-card', title:old.title, detail:old.detail || '',
    anchor:old.mission, version:old.mission, pick:0, edited:true}];
}
let entries = loadEntries();
let volatileBook = false;
let current = null;
let state = cleanDraft();
const storedDraft = read('sessionStorage', DRAFT, null);
if (storedDraft && ['game','story'].includes(storedDraft.kind) && typeof storedDraft.detail === 'string' &&
    Object.hasOwn(modes, storedDraft.tone)) state = {...state, ...storedDraft};
let active = '';
let stored = true;
function persistDraft() { write('sessionStorage', DRAFT, state); }
function resetDraft(carry='', tone='playful') {
  state = {...cleanDraft(), carry, tone, rule:carry, customRule:Boolean(carry)};
  persistDraft();
}
function updateBook(update) {
  entries = update(volatileBook ? entries : loadEntries());
  stored = write('localStorage', BOOK, entries);
  volatileBook = !stored;
  if (stored) {
    try { window.localStorage.removeItem(LEGACY); } catch {}
  }
  updateCount();
}
function updateCount() { byId('count').textContent = entries.length ? '(' + entries.length + ')' : ''; }
function go(page) {
  if (location.hash === '#' + page) show();
  else location.hash = page;
}
function scrolledFocus(el) { el.focus({preventScroll:true}); }
function show() {
  let page = location.hash.slice(1) || 'start';
  page = ({observation:'notice', invitation:'play', card:'kept'})[page] || page;
  if (!steps.includes(page)) page = 'start';
  if (page === 'play' && !state.detail.trim()) page = 'notice';
  if (page === 'kept') {
    current = entries.find(row=>row.id === state.id) || current || entries[0];
    if (!current) page = 'logbook';
  }
  steps.forEach(id=>{byId(id).hidden = id !== page;});
  byId('resume-draft').hidden = !state.detail || Boolean(state.id);
  if (page === 'notice') fillNotice();
  if (page === 'play') fillPlay();
  if (page === 'kept') fillKept();
  if (page === 'logbook') fillBook();
  if (active) scrolledFocus(byId(page).querySelector('h1'));
  active = page;
  window.scrollTo(0,0);
}
function begin(photo=false, carry='', tone='playful') {
  resetDraft(carry,tone);
  go('notice');
  if (photo) requestAnimationFrame(()=>byId('notice-photo').querySelector('button').focus());
}
function fillNotice() {
  byId('detail').value = state.detail;
  document.querySelector('input[name=kind][value="'+state.kind+'"]').checked = true;
  byId('carry-hint').textContent = state.carry ? 'From your logbook: ' + state.carry : '';
  byId('carry-hint').hidden = !state.carry;
}
function startsFor() {
  if (Object.hasOwn(scenes, state.sample)) return scenes[state.sample][state.kind];
  const detail = state.detail.replace(/[.!?]+$/, '');
  if (state.kind === 'game') return ['Your first clue: ' + detail + '.', 'Find a cousin for this detail: ' + detail + '.'];
  return [detail + '. That was the part I almost missed.', 'Of all the things I could have noticed, this stayed with me: ' + detail + '.'];
}
function makeButton(label, className, action) {
  const el = document.createElement('button');
  el.type = 'button'; el.className = className; el.textContent = label;
  el.addEventListener('click',action);
  return el;
}
function line(tag, content, className='') {
  const el = document.createElement(tag); el.className = className; el.textContent = content; return el;
}
function suggestedRule() {
  return 'Keep my favorite line word for word. ' + modes[state.tone].rule;
}
function suggestedTitle() {
  if (Object.hasOwn(scenes,state.sample)) return scenes[state.sample].name;
  const words = state.detail.replace(/[.!?]+$/,'').split(/\s+/);
  const title = words.slice(0,7).join(' ').slice(0,85);
  return title + (words.length > 7 ? '…' : '');
}
function suggestedVersion() {
  return state.anchor + ' ' + endings[state.kind][state.tone][state.pick || 0];
}
function canReplace() {
  return !state.edited || window.confirm('Replace the words in Your version with this written variation? Cancel to keep editing your words.');
}
function chooseStart(index) {
  if (state.pick === index) return;
  if (!canReplace()) return;
  state.pick = index; state.anchor = startsFor()[index]; state.edited = false;
  if (!state.title) state.title = suggestedTitle();
  state.version = suggestedVersion();
  if (!state.customRule) state.rule = suggestedRule();
  persistDraft(); fillPlay();
  byId('anchor').focus({preventScroll:true});
  byId('turn').scrollIntoView({block:'start'});
}
function aiRequest() {
  const format = state.kind === 'game' ? 'a tiny game with a playable clue' : 'a tiny fictional story';
  return ['I noticed this: ' + state.detail, 'Help me make ' + format + '.',
    'Keep this line exactly: “' + state.anchor + '”', 'My direction: ' + state.rule,
    ...(state.customRule ? ['For this variation: ' + modes[state.tone].rule] : []),
    'Give me two different versions, each under 45 words. Let me choose.'].join('\n\n');
}
function refreshTurn() {
  byId('anchor').value = state.anchor; byId('version').value = state.version;
  byId('piece-title').value = state.title; byId('rule').value = state.rule;
  byId('ai-request').value = aiRequest();
  byId('preview-title').textContent = state.kind === 'game' ? 'Your pocket game' : 'Your tiny story';
  byId('copy-status').textContent = '';
  Array.from(byId('tones').children).forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.tone === state.tone)));
}
function fillPlay() {
  byId('play-detail').textContent = state.detail;
  const options = startsFor().map((wording,index)=>{
    const button = makeButton('', 'start-card', ()=>chooseStart(index));
    button.setAttribute('aria-pressed',String(state.pick === index));
    button.append(line('span',wording,'opening-line'), line('span',state.pick === index ? 'Keeping this line ✓' : 'Keep this line →','pick-action'));
    return button;
  });
  byId('starts').replaceChildren(...options);
  byId('turn').hidden = state.pick === null;
  if (state.pick !== null) refreshTurn();
}
function playCard(entry) {
  const game = document.createElement('section');
  game.className = 'game-card';
  game.append(line('h3','Play three rounds'),line('p','Open one round at a time. Play from where you are.','game-help'));
  const rounds = [
    ['1. Find it', entry.version],
    ['2. Find its cousin', 'Look or listen for something that shares one feature with your first find. You get to decide what makes them cousins.'],
    ['3. Make the next clue', 'Give your second find a clue of its own. Leave its name out. Can you still picture it when you close your eyes?']
  ];
  rounds.forEach(([title, text])=>{
    const fold = document.createElement('details');
    fold.append(line('summary',title),line('p',text));
    game.append(fold);
  });
  return game;
}
function drawPiece(entry, node) {
  node.replaceChildren(line('span',entry.kind === 'game' ? 'Pocket game' : 'Tiny story','micro'),
    line('h2',entry.title), line('p',entry.version,'finished-words'));
  if (entry.kind === 'game') node.append(playCard(entry));
  if (entry.rule) node.append(line('h3','A direction to keep'),line('p',entry.rule,'saved-rule'));
}
function fillKept() {
  drawPiece(current,byId('finished'));
  byId('kept-intro').textContent = current.kind === 'game' ? 'Try your game right where you are. Would you play a second round?' : 'Read it aloud once. Which line sounds like something only you would have kept?';
  byId('save-info').textContent = stored ? 'Your piece is in this browser’s logbook. Download a copy to keep or print.' : 'Browser saving is unavailable. Download your piece before closing this tab.';
}
function fillBook() {
  if (!volatileBook) entries = loadEntries();
  updateCount();
  const container = byId('entries');
  container.replaceChildren();
  if (!entries.length) { container.append(line('p','Your first page is still blank. Start a walk and bring back something worth keeping.')); return; }
  entries.forEach(entry=>{
    const row = document.createElement('article'); row.className = 'book-row';
    const open = makeButton(entry.title,'entry-link',()=>{current=entry; state={...cleanDraft(),...entry};persistDraft();go('kept');});
    const remove = makeButton('Remove','text-link',()=>{
      if (!window.confirm('Remove “'+entry.title+'” from this browser’s logbook?')) return;
      updateBook(list=>list.filter(item=>item.id!==entry.id));
      if (state.id === entry.id) resetDraft();
      if (current?.id === entry.id) current = null;
      fillBook(); scrolledFocus(byId('logbook').querySelector('h1'));
    });
    row.append(open,line('span',entry.kind==='game'?'Pocket game':'Tiny story','entry-kind'),remove);
    container.append(row);
  });
}
function escapeHtml(value) {
  const el = document.createElement('div'); el.textContent=value; return el.innerHTML;
}
function downloadPiece(entry) {
  const text = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+
    escapeHtml(entry.title)+'</title><style>body{background:#f5efe3;color:#10262c;max-width:36rem;margin:8vh auto;padding:24px;font:19px/1.6 Georgia,serif}h1{font-size:2.6em;line-height:1.1}p{white-space:pre-wrap;overflow-wrap:anywhere}small{color:#6d542c}summary{cursor:pointer;font-weight:bold;padding:8px 0}details{border-bottom:1px solid #c6a15b77}hr{border:0;border-top:1px solid #c6a15b}</style><main><small>ERIC FAREWELL · CREATIVE AI STUDIO</small><h1>'+
    escapeHtml(entry.title)+'</h1><p>'+escapeHtml(entry.version)+'</p>'+(entry.kind === 'game' ? playCard(entry).outerHTML : '')+'<hr><h2>My direction</h2><p>'+escapeHtml(entry.rule || '')+'</p></main></html>';
  const url = URL.createObjectURL(new Blob([text],{type:'text/html;charset=utf-8'}));
  const a=document.createElement('a'); a.href=url; a.download=(entry.title.replace(/[^\p{L}\p{N} -]/gu,'').trim().slice(0,70)||'My studio piece')+'.html';
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
byId('begin').addEventListener('click',()=>begin());
byId('photo-start').addEventListener('click',()=>begin(true));
byId('resume-draft').addEventListener('click',()=>go(state.detail.trim() ? 'play' : 'notice'));
byId('book-start').addEventListener('click',()=>begin());
byId('back-notice').addEventListener('click',()=>go('notice'));
byId('again').addEventListener('click',()=>begin(false,current.rule || '',current.tone || 'playful'));
byId('edit').addEventListener('click',()=>{state={...cleanDraft(),...current};persistDraft();go('play');});
byId('download').addEventListener('click',()=>downloadPiece(current));
document.querySelectorAll('[data-detail]').forEach(btn=>btn.addEventListener('click',()=>{
  byId('detail').value=scenes[btn.dataset.detail].detail;
  byId('detail').dispatchEvent(new Event('input')); byId('detail').focus();
}));
byId('notice-form').addEventListener('input',()=>{
  const detail=byId('detail').value;
  const kind=document.querySelector('input[name=kind]:checked').value;
  if (detail !== state.detail || kind !== state.kind) {
    const id=state.id, carry=state.carry, tone=state.tone;
    state={...cleanDraft(), id, carry, tone, rule:carry, customRule:Boolean(carry), detail, kind};
    state.sample=Object.keys(scenes).find(key=>scenes[key].detail===detail.trim()) || '';
  }
  byId('detail').setCustomValidity('');persistDraft();
});
byId('notice-form').addEventListener('submit',event=>{
  event.preventDefault(); state.detail=byId('detail').value.trim();
  if (!state.detail) {byId('detail').setCustomValidity('Choose or write one detail first.');byId('detail').reportValidity();return;}
  persistDraft();go('play');
});
Object.entries(modes).forEach(([key,mode])=>{
  const btn=makeButton(mode.label,'chip',()=>{
    if (key===state.tone || !canReplace()) return;
    state.tone=key;state.edited=false;state.version=suggestedVersion();
    if (!state.customRule) state.rule=suggestedRule();
    persistDraft();refreshTurn();
  });
  btn.dataset.tone=key;byId('tones').append(btn);
});
byId('anchor').addEventListener('input',()=>{
  state.anchor=byId('anchor').value;
  if (!state.edited) {state.version=suggestedVersion();byId('version').value=state.version;}
  byId('ai-request').value=aiRequest();persistDraft();
});
byId('version').addEventListener('input',()=>{state.version=byId('version').value;state.edited=true;persistDraft();});
byId('piece-title').addEventListener('input',()=>{state.title=byId('piece-title').value;persistDraft();});
byId('rule').addEventListener('input',()=>{state.rule=byId('rule').value;state.customRule=true;byId('ai-request').value=aiRequest();persistDraft();});
byId('copy-request').addEventListener('click',async()=>{
  persistDraft();
  try { await navigator.clipboard.writeText(aiRequest()); byId('copy-status').textContent='Copied. Paste it into your AI chat, then come back to choose your version.'; }
  catch {byId('ai-request').select();byId('copy-status').textContent='Your request is selected. Choose Copy on your device.';}
});
byId('keep-form').addEventListener('submit',event=>{
  event.preventDefault();
  for (const id of ['version','piece-title']) {
    if (!byId(id).value.trim()) { byId(id).focus(); return; }
  }
  state.title=state.title.trim();state.version=state.version.trim();
  if (!state.id) state.id=typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
  current={...state};
  updateBook(list=>[current,...list.filter(item=>item.id!==current.id)]);
  persistDraft();go('kept');
});
window.addEventListener('hashchange',show);
window.addEventListener('storage',event=>{
  if (event.key===BOOK && !volatileBook) {entries=loadEntries();updateCount();if(active==='logbook') fillBook();}
});
updateCount();
show();
