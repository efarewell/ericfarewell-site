'use strict';
const form = document.querySelector('#builder');
const byId = id => document.getElementById(id);
const field = name => form.elements.namedItem(name);
const value = name => field(name).value.trim();
const paletteKeys = ['background', 'text', 'accent'];
const textFields = ['story','storyReply','turnLog','name', 'audience', 'brandReferences', 'brandDetail', 'artReferences', 'direction', 'action', 'skill', 'url', 'lines', 'titles', 'family', ...paletteKeys];
const validHex = color => /^#[0-9a-f]{6}$/i.test(color);
const storageKey = 'vibe-brand-kit.draft.v1';
const assets = [
  ['logo', 'logos', 'Logo for light backgrounds', '.png', 'Transparent PNG, at least 1000 pixels wide'],
  ['logo_dark', 'logos', 'Logo for dark backgrounds', '.png', 'Transparent PNG, at least 1000 pixels wide'],
  ['caption', 'fonts', 'Caption font file', '.ttf,.otf', 'This file also supplies the headings and body unless you choose others below.'],
  ['heading', 'fonts', 'Separate heading font', '.ttf,.otf', 'Optional'],
  ['body', 'fonts', 'Separate body font', '.ttf,.otf', 'Optional'],
  ['splash', 'motion', 'Logo animation', '.mov,.mp4,.m4v', '3 to 8 seconds with sound, 1920 × 1080 or larger'],
  ['sting', 'motion', 'Short logo sting', '.mov,.mp4,.m4v', 'A different clip, 1.5 to 4 seconds']
];
for (const key of paletteKeys) {
  const label = document.createElement('label');
  label.textContent = key[0].toUpperCase() + key.slice(1);
  const group = document.createElement('span');
  group.className = 'swatch';
  const picker = document.createElement('input');
  picker.type = 'color';
  picker.setAttribute('aria-label', 'Pick ' + key + ' color');
  const hex = document.createElement('input');
  hex.type = 'text';
  hex.name = key;
  hex.setAttribute('aria-label', key + ' hex color');
  hex.maxLength = 7;
  hex.placeholder = '#RRGGBB';
  picker.addEventListener('input', () => { hex.value = picker.value; });
  group.append(picker, hex);
  label.append(group);
  byId('palette').append(label);
}
for (const [key, group, title, accept, hint] of assets) {
  const label = document.createElement('label');
  label.textContent = title;
  const help = document.createElement('small');
  help.textContent = hint;
  const input = document.createElement('input');
  Object.assign(input, {type:'file', name:key, accept});
  label.append(help, input);
  byId(group).append(label);
}
const artOptions = [...form.querySelectorAll('[name="artPick"]')];
const selectedArt = () => artOptions.filter(option => option.checked);
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
  for (const key of textFields) {
    if (typeof saved?.[key] === 'string') field(key).value = saved[key];
  }
  if (Array.isArray(saved?.artPicks)) {
    for (const option of artOptions) option.checked = saved.artPicks.includes(option.value);
    byId('explore-art').open = selectedArt().length > 0;
  }
} catch { /* A new session works with browser storage disabled. */ }

const file = key => field(key).files[0];
const names = {reel:'a vertical reel', longform:'a podcast episode', testimonial:'an event testimonial', all:'all three video formats'};
const needsMotion = () => ['all','longform'].includes(value('skill'));
const needsTitles = () => value('skill') !== 'testimonial';
const lines = key => value(key).split(/\r?\n/).map(line => line.trim()).filter(Boolean);
const extension = item => item.name.slice(item.name.lastIndexOf('.')).toLowerCase();
function assetPath(key) {
  const item = file(key);
  if (!item) return '';
  const group = assets.find(([id]) => id === key)[1];
  return ({logos:'logo', fonts:'fonts', motion:'splash'})[group] + '/' + key + extension(item);
}
function brand() {
  const titles = Object.create(null);
  for (const line of lines('titles')) {
    const [name, ...rest] = line.split('|');
    const role = rest.join('|').trim();
    if (name.trim() && role) titles[name.trim()] = role;
  }
  const colors = Object.fromEntries(paletteKeys.map(key => [key, value(key)]));
  return {
    name:value('name'), url:value('url'), colors,
    fonts:{caption:assetPath('caption'), caption_family:value('family'), heading:assetPath('heading') || assetPath('caption'), body:assetPath('body') || assetPath('caption')},
    logo:assetPath('logo'), logo_dark:assetPath('logo_dark'), splash:assetPath('splash'), sting:assetPath('sting'),
    end_card:{lines:lines('lines').slice(0,3),url:value('url'),bg:colors.background,logo:assetPath('logo_dark'),url_color:colors.text},
    titles, logo_words:value('name') ? [value('name')] : [], emphasis:[], pronunciations:{}
  };
}
function pending(b) {
  const list = [];
  if (!value('skill')) list.push('Choose the kind of video you want to make first.');
  if (!b.name || b.name === 'Your Brand') list.push('Enter your brand or show name.');
  if (!b.url || /yourbrand/i.test(b.url)) list.push('Add your web address.');
  for (const key of paletteKeys) if (!validHex(b.colors[key])) list.push('Choose your ' + key + ' color.');
  for (const [key,,title,accept,hint] of assets) {
    const item = file(key);
    if (item && !accept.split(',').includes(extension(item))) list.push(title + ' needs a ' + accept.replaceAll(',', ' or ') + ' file.');
    if (!item && !['heading','body'].includes(key) && (needsMotion() || !['splash','sting'].includes(key))) list.push(title + '. ' + hint);
  }
  if (!b.fonts.caption_family) list.push('Add the caption font family name.');
  if (needsTitles() && (!Object.keys(b.titles).length || lines('titles').length !== Object.keys(b.titles).length)) list.push('Give each speaker a name and role on a separate line.');
  if (lines('lines').length > 3) list.push('Choose which three end card lines to keep. The export uses the first three.');
  return list;
}
const assignments = {
  direction:'Help me choose a visual direction. Read my interview first. Carry my own words forward. If a choice is unclear, ask for a moment when it mattered to me. Start with the logos, brands and art I already like. If I haven’t named any, ask me about a label I kept or a picture I saved. Ask what draws me to each one. Help me spot a common thread, then ask if it feels right. If you can’t see a reference, ask me to describe it. Use those qualities to develop original work. Offer two distinct directions and show how each would look on a video title and an end card. Let me choose before treating anything as final.',
  design:'Work from my approved choices. If I have a logo, ask for the source and preserve its shape. If I need one, show me concepts to choose from. Prepare transparent PNG logos for light and dark backgrounds at least 1000 pixels wide. Give me the three hex colors and licensed TTF or OTF files with the caption family name. Explain what I need to export myself if you cannot supply the files.',
  motion:'Use my approved logo. Storyboard a 3 to 8 second logo animation with sound at 1920 × 1080 or larger, plus a distinct 1.5 to 4 second sting. Show the timing, movement and sound cue for each. Use audio I have permission to use. Give me an export checklist for the animation tool I choose.',
  edit:'Help me prepare a Vibe Video edit. Inspect the files in my exported folder, run the brand check for my chosen edit and explain the first missing item in plain English. Use the approved choices and ask before changing them. Show me a proof before a final render.'
};
function storyTranscript() {
  const story = value('story');
  try {
    const turns = JSON.parse(value('turnLog'));
    if (Array.isArray(turns) && turns.length && turns.map(t=>t.words).join('\n\n') === story) {
      return turns.map(t=>t.prompt + '\n' + t.words).join('\n\n');
    }
  } catch { /* A free-form or revised story stands on its own. */ }
  return story;
}
function makeBrief(b, missing, task) {
  const details = [
    ['Interview notes',[storyTranscript(),value('storyReply')].filter(Boolean).join('\n\n')], ['Brand', b.name], ['Audience and work',value('audience')], ['Logos and brands I like',value('brandReferences')], ['What catches my eye',value('brandDetail')], ['Art I come back to',value('artReferences')],
    ['Art I picked', selectedArt().map(option => {
      const link = option.closest('.art-option').querySelector('a');
      return link.textContent + ' (' + link.href + ')';
    }).join('\n')], ['What I want for my own brand',value('direction')], ['After watching',value('action')],
    ['First use',names[value('skill')]], ['Website',b.url], ['Palette',paletteKeys.filter(k=>validHex(b.colors[k])).map(k=>k+' '+b.colors[k]).join(', ')],
    ['Caption family',b.fonts.caption_family], ['End card',b.end_card.lines.join(' / ')], ['People',lines('titles').join(', ')],
    ['Files supplied',assets.filter(([k])=>file(k)).map(([k,,title])=>title+' ('+assetPath(k)+')').join(', ')]
  ];
  return [details.filter(([,v])=>v).map(([label,v])=>label+' | '+v).join('\n'),
    'What I need help with\n'+assignments[task],
    missing.length ? 'Still to gather or decide\n'+missing.map(m=>'- '+m).join('\n') : 'Run the local brand checker to verify the supplied files.',
    'Keep my decisions. Treat new ideas as suggestions. Ask me for a file or a fact when you need one.'].join('\n\n');
}
function brightness(hex) {
  const channels = hex.slice(1).match(/../g).map(pair => {
    const n = parseInt(pair, 16) / 255;
    return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}
function refresh() {
  const b = brand();
  document.querySelector('[data-for="titles"]').hidden = !needsTitles();
  byId('motion').hidden = !needsMotion();
  const card = byId('card');
  for (const key of paletteKeys) {
    const color = b.colors[key];
    if (validHex(color)) field(key).previousElementSibling.value = color;
    card.style.setProperty(({background:'background-color',text:'color',accent:'--accent'})[key],validHex(color) ? color : '');
  }
  byId('card-name').textContent = b.name || 'Your brand name';
  byId('card-lines').textContent = b.end_card.lines.join('\n');
  byId('card-url').textContent = b.url;
  const {background, text} = b.colors;
  const legibility = byId('legibility');
  legibility.textContent = '';
  if (validHex(background) && validHex(text)) {
    const [dark, light] = [brightness(background), brightness(text)].sort((a,z)=>a-z);
    const ratio = (light + 0.05) / (dark + 0.05);
    legibility.textContent = 'Text contrast ' + ratio.toFixed(1) + ' to 1.' + (ratio < 4.5 ? ' Try a lighter or darker text color and compare.' : '');
  }
  const checklist = pending(b);
  const firstUse = names[value('skill')];
  byId('readiness').textContent = checklist.length
    ? 'You can download a draft now.' + (firstUse ? ' For '+firstUse+', these items still need attention.' : ' You can choose your first video later.')
    : 'Your files are gathered. Unzip your kit and have your assistant check the files before rendering.';
  byId('checklist').hidden = checklist.length === 0;
  byId('missing').replaceChildren(...checklist.map(m=>{const li=document.createElement('li');li.textContent=m;return li;}));
  byId('brief').value = makeBrief(b,checklist,byId('assignment').value);
}
let markUrl;
field('logo_dark').addEventListener('change', () => {
  if (markUrl) URL.revokeObjectURL(markUrl);
  const mark = byId('mark');
  mark.hidden = true;
  mark.removeAttribute('src');
  if (file('logo_dark')) {
    markUrl = URL.createObjectURL(file('logo_dark'));
    mark.onload = () => { mark.hidden = false; };
    mark.src = markUrl;
  }
});
let fontRevision = 0;
let previewFace;
async function updateFont() {
  const revision = ++fontRevision;
  const chosen = file('heading') || file('caption');
  if (previewFace) document.fonts.delete(previewFace);
  previewFace = null;
  byId('card-name').style.fontFamily = '';
  if (!chosen) return;
  try {
    const face = new FontFace('KitHeading', await chosen.arrayBuffer());
    await face.load();
    if (revision !== fontRevision) return;
    previewFace = face;
    document.fonts.add(face);
    byId('card-name').style.fontFamily = 'KitHeading';
  } catch { /* The local checker reports unusable font files. */ }
}
field('heading').addEventListener('change', updateFont);
field('caption').addEventListener('change', updateFont);
form.addEventListener('submit', event => event.preventDefault());
form.addEventListener('input', event => {
  byId('result').textContent = '';
  if (textFields.includes(event.target.name) || event.target.name === 'artPick' || event.target.type === 'color') {
    try {
      const draft = Object.fromEntries(textFields.map(k=>[k,field(k).value]));
      draft.artPicks = selectedArt().map(option => option.value);
      localStorage.setItem(storageKey, JSON.stringify(draft));
    }
    catch {byId('storage').textContent='Browser storage is unavailable. Download your kit before leaving. Your files stay on this device.';}
  }
  refresh();
});
form.addEventListener('change', refresh);
function showPanel(step, focus = true) {
  document.querySelectorAll('[data-panel]').forEach(panel => {panel.hidden = panel.dataset.panel !== step;});
  document.querySelectorAll('#steps button').forEach(link => {
    if (link.dataset.step === step) link.setAttribute('aria-current','step');
    else link.removeAttribute('aria-current');
  });
  refresh();
  if (focus) document.querySelector('[data-panel="'+step+'"] h2').focus();
}
document.querySelectorAll('[data-step]').forEach(button => button.addEventListener('click', () => showPanel(button.dataset.step)));
byId('copy').addEventListener('click', async () => {
  try {await navigator.clipboard.writeText(byId('brief').value);byId('result').textContent='Brief copied.';}
  catch {byId('brief').focus();byId('brief').select();byId('result').textContent='Brief selected. Use Copy on your device.';}
});
byId('export').addEventListener('click',async () => {
  const button = byId('export');
  button.disabled = true;
  byId('result').textContent = 'Packing your files…';
  try {
    const b = brand();
    const checklist = pending(b);
    const skill = value('skill') || 'all';
    const zip = new JSZip();
    const folder = zip.folder('Brand Pack');
    folder.file('brand.json',JSON.stringify(b,null,2)+'\n');
    folder.file('Creative brief.txt',byId('brief').value+'\n');
    const briefs = folder.folder('Briefs');
    for (const task of Object.keys(assignments)) briefs.file(task+'.txt',makeBrief(b,checklist,task)+'\n');
    folder.file('Start here.txt',[
      'Put the Brand Pack folder inside My First Edit. Open My First Edit in your editing assistant and give it this message.',
      'Read my Creative brief.txt and brand.json in the Brand Pack folder. Run python3 shared/tools/brand.py check "Brand Pack" --for '+skill+' from the kit folder. Explain what needs work, one item at a time. Wait until the check passes before rendering.',
      checklist.length ? 'Still to gather or decide\n'+checklist.join('\n') : 'The local checker verifies the files you supplied.'
    ].join('\n\n')+'\n');
    for (const [key] of assets) {
      if (file(key)) folder.file(assetPath(key),file(key));
    }
    const blob = await zip.generateAsync({type:'blob'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = (b.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || 'my')+'-brand-pack.zip';
    document.body.append(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    byId('result').textContent='Open the ZIP and put Brand Pack inside My First Edit. Start here.txt has the message for your assistant.';
  } catch {byId('result').textContent='The download could not finish. Check your available memory or try smaller copies of your motion files.';}
  finally {button.disabled=false;}
});
refresh();
