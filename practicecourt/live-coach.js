// Runtime coaching uses the browser's speech engine. No microphone is needed.
const PracticeCoach=(()=>{
 const byId=id=>document.getElementById(id);
 const pref='practice-court-audio-v1',modeSelect=byId('audioMode'),mute=byId('liveMute');
 let mode='voice',previousMode='voice',context,voiceFailed=false,active=null,voiceTimer,session;
 let lastPrompt=-Infinity,style=byId('voice');
 const synth=window.speechSynthesis,tones=new Set();
 const focus=byId('focus'),speed=byId('tempo'),preview=byId('previewBeat');
 const tempo=()=>focus?.value==='rhythm'&&speed ? Number(speed.value) : null;
 let beat=null;
 function syncTempo(){
  if(!speed)return;
  byId('metronome').hidden=!tempo();
  speed.disabled=byId('camera').disabled;
  preview.disabled=quiet()||speed.disabled;
  const seconds=60/Number(speed.value);
  const interval=seconds===1?'One click per second.':'One click every '+seconds+' seconds.';
  byId('tempoHelp').textContent=quiet()?'Choose Signals only or Spoken coaching to hear the beat.':
   interval+' The beat starts after GO in camera and timer rounds.';
 }
 function stopBeat(){
  if(!beat)return;
  const source=beat;beat=null;
  source.disconnect();
  try{source.stop()}catch{}
  preview.textContent='Hear 4 beats';
 }
 // The audio clock repeats the click independently of camera frame rate,
 // speech and tracking alerts. On unmute, rejoin the original beat.
 function startBeat(test=false){
  stopBeat();
  const bpm=test?tempo():session?.bpm;
  if(!bpm||quiet()||document.hidden)return;
  const period=60/bpm,elapsed=test?0:(performance.now()-session.began)/1000;
  const delay=test?0:period-elapsed%period;
  const remaining=test?3*period+.1:30-elapsed;
  if(remaining<=delay+.01)return;
  try{
   const rate=context.sampleRate;
   const buffer=context.createBuffer(1,Math.round(rate*period),rate);
   const samples=buffer.getChannelData(0);
   for(let i=0;i<rate*.065;i++){
    const t=i/rate;
    samples[i]=.38*Math.min(1,1200*t)*Math.exp(-95*t)*Math.sin(2*Math.PI*1450*t);
   }
   const source=context.createBufferSource();
   source.buffer=buffer;source.loop=true;source.connect(context.destination);
   source.onended=()=>{
    if(beat===source){beat=null;preview.textContent='Hear 4 beats'}
    source.disconnect();
   };
   beat=source;
   const now=context.currentTime;
   source.start(now+delay);source.stop(now+remaining);
   if(test)preview.textContent='Stop preview';
  }catch{
   stopBeat();
   byId('tempoHelp').textContent='Metronome unavailable. Try Test sound, then preview again.';
  }
 }
 if(speed){
  const key='practice-court-tempo-v1';
  try{
   const saved=localStorage.getItem(key);
   if([...speed.options].some(o=>o.value===saved))speed.value=saved;
  }catch{}
  speed.onchange=()=>{
   stopBeat();syncTempo();
   try{localStorage.setItem(key,speed.value)}catch{}
  };
  focus.addEventListener('change',()=>{stopBeat();syncTempo()});
  preview.onclick=()=>{
   if(beat){stopBeat();return}
   silence();unlock();startBeat(true);
  };
  new MutationObserver(syncTempo).observe(byId('camera'),{attributes:true,attributeFilter:['disabled']});
 }
 try{mode=localStorage.getItem(pref)||'voice'}catch{}
 if(!['voice','tones','off'].includes(mode))mode='voice';
 const quiet=()=>mode==='off'||style?.value==='quiet';
 function sync(){
  syncTempo();
  modeSelect.value=mode;
  mute.textContent=quiet()?'Turn sound on':'Mute';
  mute.setAttribute('aria-pressed',String(quiet()));
  byId('audioStatus').textContent=quiet()?'Sound off. Follow the screen.':
   mode==='tones'||voiceFailed||!synth||!window.SpeechSynthesisUtterance?
    (context||window.AudioContext||window.webkitAudioContext?'Signals only. A high beep means go. Two short beeps mean tracking was lost.':'Audio unavailable. Follow the screen.'):
    'Hear the countdown, drill cues and finish. No microphone needed.';
 }
 function stopSpeech(){
  clearTimeout(voiceTimer);
  if(active){active=null;try{synth.cancel()}catch{}}
 }
 function silence(){
  stopSpeech();
  for(const tone of tones){try{tone.stop()}catch{}}
  tones.clear();
 }
 function unlock(){
  if(quiet())return;
  try{
   const Audio=window.AudioContext||window.webkitAudioContext;
   if(Audio&&!context)context=new Audio();
   if(context&&context.state!=='running')context.resume().catch(()=>{});
  }catch{}
 }
 function signal(kind){
  if(quiet()||!context||document.hidden)return;
  const hz={go:1050,ready:550,tick:650,lost:300,back:800,done:400,rep:850,tip:540}[kind]||620;
  try{
   for(let i=0;i<(kind==='lost'?2:1);i++){
    const osc=context.createOscillator(),gain=context.createGain();
    const t=context.currentTime+i*.20,length=kind==='done' ? .42 : kind==='go' ? .24 : .12;
    osc.frequency.value=hz;osc.connect(gain);gain.connect(context.destination);
    gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.14,t+.012);
    gain.gain.exponentialRampToValueAtTime(.0001,t+length);
    tones.add(osc);osc.onended=()=>{tones.delete(osc);gain.disconnect();osc.disconnect()};
    osc.start(t);osc.stop(t+length+.02);
   }
  }catch{}
 }
 function tell(text,kind='tip',priority=false){
  if(!text||quiet()||document.hidden)return;
  const now=performance.now();
  if(!priority&&(active||now-lastPrompt<1700))return;
  if(priority)silence();
  lastPrompt=now;
  if(mode==='tones'||voiceFailed||!synth||!window.SpeechSynthesisUtterance){
   if(kind!=='tip')signal(kind);
   return;
  }
  try{
   const u=new SpeechSynthesisUtterance(text);
   u.lang='en-US';u.rate=kind==='tick'?1.12:1;
   const local=synth.getVoices?.().find(v=>v.localService&&/^en[-_]/i.test(v.lang));
   if(local)u.voice=local;
   active=u;
   const fallback=()=>{
    if(active!==u)return;
    stopSpeech();voiceFailed=true;sync();signal(kind);
   };
   u.onstart=()=>{
    if(active!==u)return;
    clearTimeout(voiceTimer);voiceTimer=setTimeout(()=>{if(active===u)stopSpeech()},6500);
   };
   u.onend=()=>{if(active===u){clearTimeout(voiceTimer);active=null}};
   u.onerror=fallback;
   voiceTimer=setTimeout(fallback,kind==='tick'?650:1600);
   synth.speak(u);
  }catch{stopSpeech();voiceFailed=true;sync();signal(kind)}
 }
 function select(value,preview=false){
  stopBeat();silence();
  if(value==='off'&&mode!=='off')previousMode=mode;
  mode=value;
  if(mode!=='off'&&style?.value==='quiet')style.value='direct';
  try{localStorage.setItem(pref,mode)}catch{}
  if(mode==='voice')voiceFailed=false;
  sync();unlock();
  if(session?.bpm)startBeat();
  if(preview)tell('Sound on. Listen for go.','go',true);
 }
 modeSelect.onchange=()=>select(modeSelect.value,true);
 mute.onclick=()=>select(quiet()?previousMode:'off',true);
 byId('testAudio').onclick=()=>{
  if(!session)stopBeat();
  if(quiet())select('voice');
  voiceFailed=false;sync();unlock();tell('Coach ready. Wait for go.','go',true);
 };
 if(style)style.addEventListener('change',()=>{
  if(style.value==='quiet')select('off');
  else if(mode==='off')select('voice');
 });
 function end(){session=null;stopBeat();silence()}
 function arm(kind,id,sport,manual=false){
  end();unlock();
  session={kind,plan:PracticeMotion.plan(id,sport),countdown:null,armed:performance.now(),next:0};
  if(manual)return;
  tell(kind==='feet'?'Step back. Show both shoes.':sport==='soccer'?'Set the ball in the circle.':'Hold the ball at your waist.','ready',true);
 }
 function wait(left,help){
  const s=session;if(!s||s.running)return;
  if(left>0){
   if(left!==s.countdown){s.countdown=left;tell(String(left),'tick',true)}
  }else{
   if(s.countdown!==null){s.countdown=null;stopSpeech();s.armed=performance.now()-4900}
   if(help&&performance.now()-s.armed>7400){
    s.armed=performance.now();tell(help,'ready');
   }
  }
 }
 function go(recall=false){
  if(!session)return;
  session.bpm=session.kind==='ball'&&!recall?tempo():null;
  session.began=performance.now();
  Object.assign(session,{running:true,recall,next:4400,scheduled:0,lastCount:0,lastRep:-6000,missing:null,lost:false,final:false});
  tell('Go!','go',true);
  if(session.bpm){unlock();startBeat()}
 }
 function progress(elapsed,count,visible=true,help){
  const s=session;
  if(!s?.running||elapsed<0||elapsed>=30000)return;
  if(!visible){
   s.missing??=elapsed;
   if(!s.lost&&elapsed-s.missing>=750){
    s.lost=true;tell(help||(s.kind==='feet'?'Show both shoes. Return to start.':'Ball lost. Bring it back to center.'),'lost',true);
   }
   return;
  }
  if(s.lost){
   s.lost=false;s.next=Math.max(s.next,elapsed+2800);
   tell('Back on track.','back',true);
  }
  s.missing=null;
  if(!s.final&&elapsed>=25000){s.final=true;tell('Five seconds.','tick',true);return;}
  if(s.recall||elapsed>24400)return;
  // Keep signal-only reps from introducing off-beat clicks.
  if(count>s.lastCount&&(!s.bpm||mode==='voice'&&!voiceFailed&&synth&&window.SpeechSynthesisUtterance)){
   s.lastCount=count;
   if(elapsed-s.lastRep>=3900){
    s.lastRep=elapsed;
    tell(String(count),'rep');
   }
  }
  if(elapsed>=s.next&&!active&&performance.now()-lastPrompt>=1800){
   s.next=elapsed+8700;
   const cue=s.plan[2+s.scheduled%2];s.scheduled++;
   tell(style?.value==='playful'?'Try this. '+cue:cue,'tip');
  }
 }
 function finish(count){
  const s=session;
  if(!s)return;
  end();
  const label=count===1?s.plan[0].toLowerCase().replace(/(pass|go)es$|s$/,'$1'):s.plan[0].toLowerCase();
  tell('Time.'+(count!=null?' '+count+' '+label+'.':''),'done',true);
 }
 for(const event of ['pagehide','visibilitychange']){
  window.addEventListener(event,()=>{if(event==='pagehide'||document.hidden)end()});
 }
 sync();
 return {arm,wait,go,progress,finish,end,unlock,tell,tempo,active:()=>!!session};
})();
