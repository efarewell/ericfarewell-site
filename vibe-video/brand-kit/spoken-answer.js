'use strict';

// Each recognizer owns exactly one answer, even if a late result follows navigation.
const spokenAnswer = (() => {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const tools = byId('speech-tools');
  const speak = byId('speak-answer');
  const type = byId('type-answer');
  const hint = byId('speech-hint');
  const status = byId('speech-status');
  const interim = byId('speech-interim');
  let input;
  let active;
  let preferTyping = false;

  function append(target, text) {
    const words = text.trim();
    if (!words) return;
    const space = target.value && !/\s$/.test(target.value) ? ' ' : '';
    target.value += space + words;
    target.dispatchEvent(new Event('input', {bubbles:true}));
  }

  function finish(session, message) {
    if (session !== active) return;
    active = null;
    append(session.target, session.pending);
    session.target.readOnly = false;
    session.target.hidden = false;
    speak.disabled = false;
    speak.textContent = session.target.value ? 'Add to my answer' : 'Speak my answer';
    speak.setAttribute('aria-pressed','false');
    type.hidden = true;
    interim.textContent = '';
    status.textContent = message;
  }

  function leave() {
    if (active) {
      const session = active;
      finish(session,'');
      session.recognition.abort();
    }
    if (input) input.hidden = false;
    input = null;
    tools.hidden = true;
  }

  function offer(target) {
    input = target;
    tools.hidden = false;
    status.textContent = '';
    interim.textContent = '';
    target.hidden = Boolean(Recognition && !preferTyping && !target.value);
    speak.hidden = !Recognition;
    type.hidden = !target.hidden;
    speak.textContent = target.value ? 'Add to my answer' : 'Speak my answer';
    hint.textContent = Recognition
      ? 'Your browser may send audio to its speech service. You can edit the words before continuing.'
      : 'Type your answer here, or use dictation on your keyboard.';
  }

  type.addEventListener('click', () => {
    preferTyping = true;
    input.hidden = false;
    type.hidden = true;
    input.focus();
  });
  speak.addEventListener('click', () => {
    if (active) {
      speak.disabled = true;
      status.textContent = 'Finishing your answer…';
      active.recognition.stop();
      return;
    }
    if (!input || !Recognition) return;
    const recognition = new Recognition();
    recognition.lang = document.documentElement.lang || 'en';
    recognition.continuous = true;
    recognition.interimResults = true;
    const session = {recognition, target:input, finalIndices:new Set(), pending:''};
    active = session;
    input.hidden = false;
    input.readOnly = true;
    type.hidden = true;
    speak.textContent = 'Stop listening';
    speak.setAttribute('aria-pressed','true');
    status.textContent = 'Waiting for the microphone…';
    recognition.onstart = () => {
      if (active === session) status.textContent = 'Listening. Take your time.';
    };
    recognition.onresult = event => {
      if (active !== session) return;
      const pending = [];
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        if (!result.isFinal) pending.push(result[0].transcript);
        else if (!session.finalIndices.has(i)) {
          session.finalIndices.add(i);
          append(session.target, result[0].transcript);
        }
      }
      session.pending = pending.join(' ').trim();
      interim.textContent = session.pending;
    };
    recognition.onend = () => finish(session, 'You can edit your answer or keep going.');
    recognition.onerror = event => {
      const messages = {
        'not-allowed':'Microphone access is off. Type below or allow the microphone in your browser.',
        'service-not-allowed':'Speech recognition is unavailable here. You can type below.',
        'audio-capture':'Your browser couldn’t find a microphone. You can type below.',
        'network':'The speech service couldn’t connect. Type below or try speaking again.',
        'no-speech':'I didn’t catch that. Try again or type below.'
      };
      finish(session, messages[event.error] || 'Listening stopped. You can type below or try again.');
    };
    try { recognition.start(); }
    catch { finish(session, 'The microphone couldn’t start. You can type below.'); }
  });
  function stopWhenHidden() {
    if (active) {
      const session = active;
      finish(session, 'Listening stopped.');
      session.recognition.abort();
    }
  }
  window.addEventListener('pagehide',stopWhenHidden);
  document.addEventListener('visibilitychange',()=>{if (document.hidden) stopWhenHidden();});
  return {offer,leave};
})();
