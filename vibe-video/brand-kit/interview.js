'use strict';

(() => {
  const groups = {
    logos: 'Logos',
    palette: 'Brand colors',
    fonts: 'Fonts',
    people: 'Names and roles',
    end: 'Website or end card',
    motion: 'Logo animations'
  };
  const questions = {
    story: ['Your story', 'When did you first think, “I want to make this”?', 'Take me into that moment. If the idea is still taking shape, tell me what’s on your mind today.'],
    storyReply: ['Stay with that', 'What else comes to mind?', ''],
    audience: ['Your audience', 'Who are you making this for?', 'Picture one person who’d be glad you made this. Tell me a little about them and what you’re making for them.'],
    name: ['Brand name', 'What do you call it?', 'Give me the name you’d want someone to see on screen. A working name is fine.'],
    skill: ['First edit', 'What would you like to make first?'],
    brandReferences: ['Favorite brands', 'Which brand or logo do you keep coming back to?', 'Give me a name or link and the detail you love. It could be the lettering on a coffee bag you kept.'],
    brandDetail: ['What catches your eye', 'What caught your eye about that brand?', 'Think about the first thing you noticed. Was it the mark itself, the lettering, the colors, or the way they used it?'],
    artReferences: ['Art you like', 'What else catches your eye?', 'A painting, a record sleeve, a hand-painted sign. Describe one or pick a piece below.'],
    direction: ['Your look', 'What would you carry into your own brand?', 'Tell me what you’d keep or change. A few words in your own language are enough.'],
    action: ['After watching', 'When the video ends, what would you like that person to do?'],
    materials: ['Your materials', 'What do you already have handy?', 'Choose anything you want to add today. If you’re starting from scratch, we can write the brief with what you’ve told me.'],
    logo: ['Logo on light', 'Which logo goes on a light background?'],
    logo_dark: ['Logo on dark', 'And which version goes on a dark background?'],
    background: ['Background color', 'What color belongs behind your titles?'],
    text: ['Text color', 'What color should the words be?'],
    accent: ['Accent color', 'Which color would you use to draw someone’s eye?'],
    caption: ['Caption font', 'Which font do you want people to read on screen?'],
    family: ['Font family', 'What’s that font called in your font menu?'],
    heading: ['Heading font', 'Do you use a different font for headings?', 'You can leave this one for later. The kit uses your caption font for headings unless you choose another.'],
    body: ['Body font', 'How about longer passages of text?', 'If you use the same font here, you can skip this.'],
    titles: ['People on screen', 'Who should we introduce on screen?', 'Give each person a line, like “Avery Lane | Host”. The words after the vertical bar go under their name.'],
    url: ['Website', 'Where can someone find you after the video?'],
    lines: ['End card', 'What would you say in the last frame?', 'You have room for up to three short lines. Your logo and web address can stand on their own.'],
    splash: ['Logo animation', 'Do you have a longer logo animation for the opening?'],
    sting: ['Short logo sting', 'Which short logo clip goes after the introduction?']
  };
  const core = ['audience','name','skill','brandReferences','brandDetail','artReferences','direction','action','materials'];
  const followups = {logos:['logo','logo_dark'], palette:paletteKeys, fonts:['caption','family','heading','body'], people:['titles'], end:['url','lines'], motion:['splash','sting']};
  const positionKey = storageKey + '.interview';
  let state = {mode:'interview', current:'story', groups:[], panel:'0', editing:false};
  try {
    const saved = JSON.parse(localStorage.getItem(positionKey));
    if (saved && Array.isArray(saved.groups)) state = {...state, ...saved, groups:saved.groups.filter(g=>Object.hasOwn(groups,g))};
  } catch { /* Text fields still work when browser storage is unavailable. */ }
  if (!['0','1','2'].includes(state.panel)) state.panel = '0';
  if (!state.storyVersion && state.mode==='interview' && core.includes(state.current) && state.current!=='materials') state.current='story';
  state.storyVersion = 1;
  const anchors = [];
  function savePosition() {
    try {localStorage.setItem(positionKey, JSON.stringify(state));} catch { /* Navigation also works in memory. */ }
  }
  function groupAvailable(key) {
    if (key === 'motion') return needsMotion();
    if (key === 'people') return needsTitles();
    return true;
  }
  function sequence() {
    const reference = value('brandReferences');
    const followUpOnBrand = reference && (value('brandDetail') || reference.split(/\s+/).length <= 5);
    return core.filter(key=>key !== 'brandDetail' || followUpOnBrand).concat(...Object.keys(groups).filter(g=>groupAvailable(g) && state.groups.includes(g)).map(g=>followups[g]), 'review');
  }
  // Keep a single set of inputs so file selections and drafts survive switching views.
  function useControl(node) {
    const marker = document.createComment('interview control');
    node.before(marker);
    byId('answer').append(node);
    anchors.push([marker,node]);
  }
  function restoreControls() {
    for (const [marker,node] of anchors.splice(0)) {
      node.removeAttribute('aria-labelledby');
      node.removeAttribute('aria-describedby');
      marker.replaceWith(node);
    }
    byId('answer').replaceChildren();
  }
  function go(key, focus = true) {
    state.current = key;
    savePosition();
    render(focus);
  }
  function storyMode() { return ['story','storyReply'].includes(state.current); }
  function addReply() {
    // Finish pending speech before reading the controls.
    spokenAnswer.leave();
    const reply = value('storyReply');
    if (!reply) return;
    const before = value('story');
    let turns;
    try { turns = JSON.parse(value('turnLog')); } catch { turns = []; }
    if (!Array.isArray(turns) || turns.map(t=>t.words).join('\n\n') !== before) {
      turns = before ? [{prompt:questions.story[1],words:before}] : [];
    }
    const asked = state.replyPrompt || questions.storyReply[1];
    turns.push({prompt:asked, words:reply});
    field('turnLog').value = JSON.stringify(turns);
    field('story').value = [value('story'),reply].filter(Boolean).join('\n\n');
    field('storyReply').value = '';
    field('story').dispatchEvent(new Event('input',{bubbles:true}));
    state.discussed = [...(state.discussed || []), state.thread];
    delete state.thread;
  }
  function storyNotes() {
    return storyThreads.read(value('story'));
  }
  function useStory() {
    addReply();
    const notes = storyNotes().filter(n=>n.value);
    const applied = state.applied || {};
    for (const [key,prior] of Object.entries(applied).filter(([key])=>textFields.includes(key))) {
      if (value(key) === prior && !notes.some(n=>n.key===key && !state.omit?.includes(key))) field(key).value = '';
    }
    const accepted = {};
    for (const note of notes) {
      if (state.omit?.includes(note.key)) continue;
      if (!value(note.key) || value(note.key) === applied[note.key]) {
        field(note.key).value = note.value;
        accepted[note.key] = note.value;
      }
    }
    state.applied = accepted;
    field('story').dispatchEvent(new Event('input',{bubbles:true}));
    delete state.resumeAt;
    go('review');
  }
  function prepareConversation() {
    const notes = storyNotes();
    const suggested = byId('story-matches');
    suggested.replaceChildren();
    for (const note of notes.filter(n=>n.value && (!value(n.key) || value(n.key)===state.applied?.[n.key]))) {
      const label = document.createElement('label');
      const check = document.createElement('input');
      check.type = 'checkbox';
      check.checked = !state.omit?.includes(note.key);
      check.addEventListener('change',()=>{
        state.omit = [...(state.omit || []).filter(k=>k!==note.key), ...(check.checked ? [] : [note.key])];
        savePosition();
      });
      const descriptor = document.createElement('strong');
      descriptor.textContent = note.label;
      const preview = document.createElement('span');
      preview.append(descriptor, note.key==='skill' ? names[note.value] : note.value);
      label.append(check,preview);
      suggested.append(label);
    }
    byId('suggested-details').hidden = !suggested.children.length;
    byId('story-transcript').textContent = storyTranscript();
    const id = n=>n.key+'|'+n.line;
    const open = {key:'open',topic:'Anything else',question:'What would you want me to know before I put this together?',line:''};
    const seen = state.discussed || [];
    const story = value('story');
    let latest = story;
    try {
      const turns = JSON.parse(value('turnLog'));
      if (Array.isArray(turns) && turns.length && turns.map(t=>t.words).join('\n\n')===story) {
        latest = turns.at(-1).words;
      }
    } catch { /* A new or manually edited story is a single answer. */ }
    const asked = seen.filter(key=>typeof key==='string').map(key=>key.split('|')[0]);
    const imageTurn = seen.at(-2);
    const imageLine = typeof imageTurn==='string' && imageTurn.startsWith('image|') ? imageTurn.slice(6) : '';
    const response = storyThreads.follow(latest, asked.at(-1), asked, imageLine);
    const candidates = response ? [response,...notes] : [...notes];
    const reference = {key:'reference',topic:'A brand or a piece of art',line:'',
      question:'Think of a logo you can draw from memory, or a picture you’ve kept for years. What about it stayed with you?'};
    if (!notes.some(n=>['brandReferences','artReferences'].includes(n.key))) candidates.push(reference);
    const fresh = notes.find(n=>latest.includes(n.line) && !asked.includes(n.key));
    const chosen = [...candidates,open].find(n=>id(n)===state.thread)
      || response || fresh || open;
    function pick(note) {
      state.thread = id(note);
      byId('topic').textContent = note.topic;
      byId('question').textContent = note.question;
      const quote = byId('thread-quote');
      const excerpt = note.line.length > 230 ? note.line.slice(0,227).replace(/\s+\S*$/,'')+'…' : note.line;
      quote.textContent = excerpt ? '“'+excerpt+'”' : '';
      quote.hidden = !excerpt;
      state.replyPrompt = (excerpt ? '“'+excerpt+'” ' : '') + note.question;
      byId('cue').textContent = note.key==='permission' ? 'Say yes, pass, or tell me how you see it.' : '';
    }
    pick(chosen);
    savePosition();
    const list = byId('thread-list');
    list.replaceChildren();
    for (const note of [...candidates,open].filter(n=>id(n)!==id(chosen) && n.topic!==chosen.topic)) {
      const link = button(note.topic,()=>{
        // Keep a pending reply paired with the prompt that elicited it.
        if (value('storyReply')) addReply();
        state.thread = id(note);
        byId('other-threads').querySelector('details').open = false;
        savePosition();
        render(true);
      });
      link.className = 'text-btn';
      list.append(link);
    }
    byId('other-threads').hidden = !list.children.length;
  }
  function advance() {
    if (storyMode()) {
      if (state.current === 'storyReply') {
        spokenAnswer.leave();
        const pending = value('storyReply');
        if (storyThreads.follow(pending, '', [])?.key === 'finish') {
          field('storyReply').value = '';
          useStory();
          return;
        }
        addReply();
      } else { delete state.thread; state.discussed = []; }
      go('storyReply');
      return;
    }
    const path = sequence();
    go(state.editing ? 'review' : path[path.indexOf(state.current) + 1] || 'review');
  }
  function button(text, onClick) {
    const node = document.createElement('button');
    node.type = 'button';
    node.textContent = text;
    node.addEventListener('click', onClick);
    return node;
  }
  function addChoices(key) {
    const choices = document.createElement('div');
    choices.className = 'choices';
    if (key === 'skill') {
      for (const option of field('skill').options) {
        const choice = button(option.textContent, () => {
          field('skill').value = option.value;
          field('skill').dispatchEvent(new Event('input', {bubbles:true}));
          advance();
        });
        choice.setAttribute('aria-pressed', String(option.selected));
        choices.append(choice);
      }
    } else {
      for (const [group,title] of Object.entries(groups).filter(([g])=>groupAvailable(g))) {
        const label = document.createElement('label');
        const check = document.createElement('input');
        check.type = 'checkbox';
        check.checked = state.groups.includes(group);
        check.addEventListener('change', () => {
          state.groups = [...state.groups.filter(g=>g !== group), ...(check.checked ? [group] : [])];
          savePosition();
          updateButtons();
        });
        label.append(check,title);
        choices.append(label);
      }
    }
    byId('answer').append(choices);
  }
  function updateButtons() {
    const key = state.current;
    if (state.mode !== 'interview' || key === 'review') return;
    const input = field(key);
    const answered = key === 'artReferences' && selectedArt().length || input?.value.trim();
    byId('skip').hidden = storyMode() || key === 'materials' || key === 'skill' || Boolean(answered) || state.editing;
    byId('continue').hidden = key === 'skill';
    byId('continue').disabled = storyMode() ? !answered : !byId('skip').hidden;
    let next = state.editing ? 'Save and review' : 'Continue';
    if (key === 'materials') next = state.groups.some(groupAvailable) ? 'Add my materials' : 'Make my brief';
    if (storyMode()) next = key==='story' ? 'Let’s talk about that' : 'Add my reply';
    byId('use-story').hidden = !storyMode() || !(value('story') || value('storyReply'));
    byId('continue').textContent = next;
  }
  function recap() {
    const list = byId('answer-list');
    list.replaceChildren();
    for (const key of ['story',...core.filter(k=>k !== 'materials'), ...Object.values(followups).flat()]) {
      const control = field(key);
      let answer = control.type === 'file' ? file(key)?.name : value(key);
      if (key === 'skill' && answer) answer = field('skill').selectedOptions[0]?.textContent;
      if (key === 'artReferences') answer = [answer, ...selectedArt().map(o=>o.closest('.art-option').querySelector('a').textContent)].filter(Boolean).join('\n');
      if (!answer) continue;
      const row = document.createElement('div');
      const title = document.createElement('dt');
      title.textContent = questions[key][0];
      const detail = document.createElement('dd');
      detail.textContent = answer;
      const edit = button('Edit', () => {
        state.editing = key !== 'story';
        go(key);
      });
      edit.className = 'text-btn';
      edit.setAttribute('aria-label', 'Edit ' + title.textContent);
      row.append(title,detail,edit);
      list.append(row);
    }
  }
  function render(focus) {
    spokenAnswer.leave();
    restoreControls();
    const interviewing = state.mode === 'interview';
    const review = interviewing && state.current === 'review';
    document.body.classList.toggle('interview-mode', interviewing);
    document.body.classList.toggle('on-camera', interviewing && !review);
    byId('mode-switch').hidden = false;
    byId('mode-switch').textContent = interviewing ? 'Open the full form' : 'Return to the interview';
    const reflecting = interviewing && state.current === 'storyReply';
    document.body.classList.toggle('reflecting',reflecting);
    byId('conversation-notes').hidden = !reflecting;
    byId('other-threads').hidden = true;
    byId('thread-quote').hidden = true;
    byId('use-story').hidden = true;
    byId('review-now').hidden = !interviewing || review || storyMode();
    byId('steps').hidden = interviewing;
    document.querySelector('.workspace aside').hidden = interviewing;
    byId('interview').hidden = !interviewing || review;
    byId('recap').hidden = !review;
    if (!interviewing || review) {
      if (review) {
        state.editing = false;
        recap();
        byId('resume-interview').textContent = state.resumeAt ? 'Continue the interview' : 'Choose materials to add';
        savePosition();
      }
      showPanel(review ? '2' : state.panel, focus);
      return;
    }
    if (!Object.hasOwn(questions,state.current)) state.current = 'story';
    const key = state.current;
    document.querySelectorAll('[data-panel]').forEach(p=>{p.hidden=true;});
    const [topic,question,hint] = questions[key];
    byId('topic').textContent = topic;
    byId('question').textContent = question;
    byId('cue').textContent = hint || '';
    if (key === 'storyReply') prepareConversation();
    if (key === 'skill' && value('name')) byId('question').textContent = 'What would you like to make first for ' + value('name') + '?';
    if (key === 'brandDetail' && value('brandReferences').length < 45 && !value('brandReferences').includes('/')) {
      byId('question').textContent = 'What catches your eye about ' + value('brandReferences').replace(/[.!?]+$/,'') + '?';
    }
    if (key === 'direction' && selectedArt().length) {
      const title = selectedArt()[0].closest('.art-option').querySelector('a').textContent;
      byId('cue').textContent = 'You picked ' + title + '. Was it the color, the lines, or something else that felt right for your brand?';
    }
    if (key === 'skill' || key === 'materials') addChoices(key);
    else {
      const control = field(key);
      if (control.type === 'file' && !hint) byId('cue').textContent = control.closest('label').querySelector('small').textContent;
      useControl(paletteKeys.includes(key) ? control.closest('.swatch') : control);
      if (!paletteKeys.includes(key)) {
        control.setAttribute('aria-labelledby','question');
        control.setAttribute('aria-describedby','cue');
      }
      if (key === 'artReferences' || key === 'storyReply') useControl(byId('explore-art'));
    }
    const heading = byId('question');
    const words = heading.textContent.split(/\s+/);
    const motion = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (motion) {
      const phrase = heading.textContent;
      heading.setAttribute('aria-label', phrase);
      heading.replaceChildren();
      for (const [index, word] of words.entries()) {
        const span = document.createElement('span');
        span.textContent = word;
        span.setAttribute('aria-hidden','true');
        span.style.setProperty('--delay', Math.min(index,12) * 32 + 'ms');
        heading.append(span,' ');
      }
    } else heading.removeAttribute('aria-label');
    if (['story','storyReply','audience','name','brandReferences','brandDetail','artReferences','direction','action','lines','family'].includes(key)) {
      spokenAnswer.offer(field(key));
    }
    byId('previous').hidden = storyMode() || (key === 'audience' && !state.editing);
    updateButtons();
    if (focus) byId('question').focus();
  }
  byId('use-story').addEventListener('click',useStory);
  byId('revise-story').addEventListener('click',()=>{ addReply(); go('story'); });
  byId('return-story').addEventListener('click',()=>go(value('story') ? 'storyReply' : 'story'));
  byId('continue').addEventListener('click', advance);
  byId('skip').addEventListener('click', advance);
  byId('previous').addEventListener('click', () => {
    const path = sequence();
    go(state.editing ? 'review' : path[Math.max(0,path.indexOf(state.current)-1)]);
  });
  byId('review-now').addEventListener('click',()=>{
    state.resumeAt = state.current;
    go('review');
  });
  byId('resume-interview').addEventListener('click',()=>{
    const at = state.resumeAt;
    delete state.resumeAt;
    go(sequence().includes(at) ? at : 'materials');
  });
  byId('mode-switch').addEventListener('click',()=>{
    if (state.mode === 'interview') {
      state.panel = state.current === 'review' ? '2' : (storyMode() || core.includes(state.current)) ? '0' : '1';
      state.mode = 'form';
    } else {
      state.mode = 'interview';
    }
    savePosition();
    render(true);
  });
  document.querySelectorAll('[data-step]').forEach(node=>node.addEventListener('click',()=>{
    state.panel = node.dataset.step;
    savePosition();
  }));
  form.addEventListener('input',updateButtons);
  form.addEventListener('change',updateButtons);
  function openReferenceQuestion(focus) {
    if (location.hash !== '#references') return false;
    state.mode = 'interview';
    state.editing = false;
    history.replaceState(history.state, '', location.pathname + location.search);
    go('brandReferences', focus);
    return true;
  }
  window.addEventListener('hashchange', () => openReferenceQuestion(true));
  if (!openReferenceQuestion(false)) render(false);
})();
