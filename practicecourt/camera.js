// Live practice looks for a centered ball. Tapping selects a color manually.
const canvas = $('view'), ctx = canvas.getContext('2d',{willReadFrequently:true}), feed = $('feed');
let stream, token = 0, signature, previous, pixels, frameId, lastFrame, game, current, locked;
let ballUrl,soloAt=0,stableAt=0,waitingAt=0,missingSince=0,tapFailed=false,playTimer;
let autoAt=0,holdAnchor=null,soccerIdentity=null;
let shoes=null,foreground=null;
const ballControls=['camera','guided','demo','basketball','soccer','cameraSide','ballFile'];
function detect(data,w,h,color,prior,acquiring=false,accept=null,initialDiameter=0) {
  const mask = new Uint8Array(w*h), queue = new Int32Array(w*h);
  const orange=color==='orange',short=Math.min(w,h);
  for(let i=0;i<mask.length;i++){
    const k=i*4;
    if(orange){
      const r=data[k],g=data[k+1],b=data[k+2],warm=r-g;
      if(warm>26 && r>1.61*g && g<153 && g>=b-4 && g-b<warm*.9 && r-b>30)mask[i]=1;
      continue;
    }
    const d=(data[k]-color[0])**2+(data[k+1]-color[1])**2+(data[k+2]-color[2])**2;
    if(d<57*57) mask[i]=1;
  }
  let best=null, bestScore=0;
  for(let i=0;i<mask.length;i++) {
    if(!mask[i]) continue;
    let n=1,sx=0,sy=0,minX=w,maxX=0,minY=h,maxY=0;
    mask[i]=0;queue[0]=i;
    for(let j=0;j<n;j++){
      const k=queue[j], x=k%w, y=Math.floor(k/w);
      sx+=x;sy+=y;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
      for(const v of [x?k-1:-1,x<w-1?k+1:-1,k-w,k+w]){
        if(v>=0 && v<mask.length && mask[v]) {mask[v]=0;queue[n++]=v;}
      }
    }
    const bw=maxX-minX+1,bh=maxY-minY+1,ratio=bw/bh;
    if(n<9 || n>w*h*.09 || ratio<.38 || ratio>2.5 || n/(bw*bh)<.25) continue;
    const x=sx/n/w,y=sy/n/h,dist=prior?Math.hypot(x-prior.x,y-prior.y):0;
    if(orange){
      const d=Math.round((bw+bh)/2),fill=n/(bw*bh);
      if(d<short*.038||d>short*.22||fill<.40||ratio<.48||ratio>2)continue;
      // Centering is only required at setup. Recover at either gate when
      // the player keeps dribbling through a brief occlusion.
      if(acquiring){
        if(ratio<.70||ratio>1.5||fill<.53||fill>.94)continue;
        if(initialDiameter){
          if(y<.27||d<initialDiameter*.72||d>initialDiameter*1.42)continue;
        }else if(Math.abs(x-.5)>.09||y<.40||y>.71||d<short*.052||d>short*.14)continue;
      }
      if(initialDiameter&&(d<initialDiameter*.57||d>initialDiameter*1.65))continue;
      if(prior&&(dist>.31||d<prior.d*.48||d>prior.d*1.8))continue;
      if(accept&&!accept(data,x*w,y*h,d))continue;
      const score=Math.sqrt(n)*Math.min(ratio,1/ratio)/(1+14*(prior?dist:Math.hypot(x-.5,y-.56)));
      if(score>bestScore){bestScore=score;best={x,y,size:n,d};}
      continue;
    }
    if(prior?.tap){
      const dx=Math.max(minX-prior.x*w,prior.x*w-maxX,0),dy=Math.max(minY-prior.y*h,prior.y*h-maxY,0);
      if(Math.hypot(dx,dy)>3||dist>.13)continue;
    }else if(prior && (dist>.35 || n/prior.size>5 || n/prior.size<.18))continue;
    if(accept&&!accept(data,x*w,y*h,2*Math.sqrt(n/Math.PI)))continue;
    const score=Math.sqrt(n)/(1+(prior?.tap?95:24)*dist);
    if(score>bestScore){bestScore=score;best={x,y,size:n};}
  }
  return best;
}
function releaseCam(){
  foreground=null;
  shoes?.close();shoes=null;
  if(PracticeCoach.active())PracticeCoach.end();
  token++;cancelAnimationFrame(frameId);
  if(stream)stream.getTracks().forEach(t=>t.stop());
  clearTimeout(playTimer);feed.onended=null;feed.onerror=null;feed.pause();stream=null;feed.srcObject=null;feed.removeAttribute('src');feed.load();
  if(ballUrl)URL.revokeObjectURL(ballUrl);ballUrl=null;soloAt=stableAt=waitingAt=missingSince=0;tapFailed=false;
  game=null;signature=null;pixels=null;previous=null;current=null;locked=autoAt=0;holdAnchor=soccerIdentity=null;
  $('ballFile').value='';
  ctx.clearRect(0,0,canvas.width,canvas.height);
  $('camPanel').hidden=true;
  for(const id of ballControls)$(id).disabled=false;
}
function finishCamera(){
  const g=game,seconds=Math.min(30,Math.round((performance.now()-g.start)/1000));
  const coverage=Math.round(100*g.seen/Math.max(1,g.frames));
  lastId=String(Date.now());
  const trace={version:1,source:"camera",localFile:!!ballUrl,sport,drill:g.id,frames:g.trace};
  if(g.autoBall){trace.autoBall=true;trace.edge=g.edge;}
  const pattern=g.pattern.report(),touches=g.touches?.report();
  if(g.shoeSamples)trace.shoeSamples=g.shoeSamples;
  practiceHistory.unshift({id:lastId,sport,drill:g.id,trace,pattern,touches,seconds,cue:$('cue').value.trim(),note:'',camera:true,focus:$('focus').value,bpm:PracticeCoach.tempo(),interval:g.times.length?g.times.reduce((a,b)=>a+b,0)/g.times.length/1000:null,hits:g.hits,attempts:g.attempts,coverage});
  PracticeCoach.finish(coverage>=75?pattern.count:null);
  const local=!!ballUrl;
  releaseCam();$('result').hidden=false;$('note').value='';$('figures').replaceChildren();$('debrief').textContent='';
  $('summary').textContent=g.hits+' on target out of '+g.attempts+' observed crossings. Target accuracy: '+(g.attempts?Math.round(100*g.hits/g.attempts)+'%':'unavailable')+'. Tracking coverage: '+coverage+'%.'+(coverage<75?' Partial tracking. Some movements may be missing.':'');
  if(local)$('summary').textContent='Local video. '+$('summary').textContent;
  $('summary').textContent+=' '+PracticeMotion.plan(g.id,sport)[1];
  if(touches)$('summary').textContent+=touches.observed>=3?' Estimated touches near each shoe · '+touches.left+' left and '+touches.right+' right.':' Touch estimate unavailable. Keep both shoes and the ball visible together.';
  if(!g.attempts)$('summary').textContent+=' Start in one green gate and move all the way to the other.'+(sport==='soccer'?' Small touches in the middle do not count.':' A bounce in place does not count.');
  $('saved').textContent=persist()?'Round saved.':'Device storage unavailable.';renderHistory();
  $('mode').textContent='COMPLETE';$('coach').textContent='What helped you reach the target?';
  $('result').scrollIntoView({block:'start'});
}

function ballFailure(message){
 releaseCam();
 $('cameraError').hidden=false;$('cameraError').textContent=message+' You can also track a saved video or use the timer.';
 $('cameraError').scrollIntoView({block:'center'});
}
function resetSelection(auto=false){
 foreground=null;
 if(!game)PracticeCoach.wait(0);
 current=previous=signature=holdAnchor=soccerIdentity=null;locked=stableAt=soloAt=missingSince=0;tapFailed=false;
 autoAt=auto?performance.now()+3000:0;
 $('go').disabled=true;$('go').hidden=!!game||auto;
 $('go').textContent=auto?'Start now':'Begin measured round';
 $('solo').textContent=auto?'Use center color instead':'Hands-free by color';
 $('resetBall').textContent=auto?'Select by tapping':stream?'Try auto start':'Select ball again';
 lastFrame=-1;
}
function banner(text,go=false){
 const w=canvas.width;
 ctx.fillStyle=go?'#99ffcf':'#062432';ctx.fillRect(0,0,w,34);
 ctx.fillStyle=go?'#062432':'#f0ffed';ctx.font='bold 19px system-ui';ctx.textAlign='center';
 ctx.fillText(text,w/2,24,w-16);
}
function ballEdge(drill,ball){
 if(!['cross','lateral'].includes(drill.id)||!ball?.d)return drill.edge;
 // Give a player farther from the camera two reachable gates.
 return Math.max(drill.edge,Math.min(.415,.5-1.3*ball.d/canvas.width));
}
function autoSetup(t,w,h,y){
 const soccer=sport==='soccer';
 if(!current){
  if(!stableAt)PracticeCoach.wait(0,'Bring the ball into the circle.');
  ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.setLineDash([6,4]);
  ctx.beginPath();ctx.arc(w*.5,h*(soccer?y:.555),Math.min(.095*w,.15*h),0,2*Math.PI);ctx.stroke();ctx.setLineDash([]);
  $('go').hidden=true;
  banner(t<autoAt?'Step back with the ball':t-autoAt>=8500?'No ball · center or tap it':soccer?'Set ball in circle on ground':'Hold ball at waist in circle');
  $('setup').textContent=t-autoAt>=8500?'No ball found. Try brighter light, move closer or tap the ball in the picture.':soccer?'Set the ball on the ground in the circle. Keep your shoes clear and wait for GO.':'Hold an orange or brown basketball still in the circle. The round starts on its own.';
  return;
 }
 if(!holdAnchor||Math.hypot(current.x-holdAnchor.x,current.y-holdAnchor.y)>(soccer ? .028 : .055)||Math.abs(current.d/holdAnchor.d-1)>.32){
  holdAnchor=current;stableAt=t;
 }
 $('go').hidden=false;$('go').disabled=locked<3;
 // Subtract timestamps first. Rounding an absolute timestamp can announce
 // a spurious "three" for a single frame on high-resolution clocks.
 const left=Math.max(1,Math.ceil((2000-(t-stableAt))/1000));
 banner('Hold still · '+left);
 PracticeCoach.wait(left);
 $('setup').textContent='Amber ring on the ball? Wait for GO. If it picked something else, tap the ball.';
 if(t-stableAt>=2000&&locked>=3)beginBall();
}
function sampleBall(x,y){
 const w=canvas.width,h=canvas.height;
 const a=Math.max(0,Math.min(w-1,Math.floor(x*w))),b=Math.max(0,Math.min(h-1,Math.floor(y*h)));
 // Prefer a patch at the exact tap, then sample around a seam or glare.
 for(const [dx,dy] of [[0,0],[-3,0],[3,0],[0,3],[0,-3]]){
  if(a+dx<0||a+dx>=w||b+dy<0||b+dy>=h)continue;
  const i=4*((b+dy)*w+a+dx),color=Array.from(pixels.slice(i,i+3));
  const hit=detect(pixels,w,h,color,{x,y,tap:true});
  if(hit&&(!soloAt||hit.size>=35&&hit.size<w*h*.035&&Math.hypot(hit.x-x,hit.y-y)<.055)){
   previous=current=hit;signature=color;locked=1;tapFailed=false;
   if(game)foreground=ballBackground(pixels,w,h,hit);
   return true;
  }
 }
 tapFailed=true;return false;
}
function paint(t){
 if(!stream&&!ballUrl)return;
 if(game&&t-game.start>=30000){finishCamera();return;}
 if(waitingAt&&t-waitingAt>8500){ballFailure(ballUrl?'Video stopped responding. Try a short MP4.':cameraHelp());return;}
 if(feed.readyState>=2&&feed.videoWidth&&feed.videoHeight&&!feed.seeking&&(feed.currentTime!==lastFrame||ballUrl&&!game&&lastFrame===-1)){
  // Time without fresh frames cannot qualify as a steady hold.
  if(!game&&stream&&t-waitingAt>400){
   locked=stableAt=0;holdAnchor=previous=null;
   if(autoAt||soloAt)signature=null;
  }
  lastFrame=feed.currentTime;waitingAt=ballUrl&&!game?0:t;
  const w=canvas.width,h=Math.round(w*feed.videoHeight/feed.videoWidth);
  if(canvas.height!==h){
   foreground=null;
   if(game){previous=null;game.diameter=0;soccerIdentity=null;}
   canvas.height=h;
   canvas.style.setProperty('--camera-ratio',w/h);
   if(autoAt)resetSelection(true);
  }
  ctx.drawImage(feed,0,0,w,h);pixels=ctx.getImageData(0,0,w,h).data;
  const drill=game||activeDrill();
  const {y,height:band}=drill;
  if(soloAt&&t>=soloAt&&!signature)sampleBall(.5,y);
  const prior=previous;
  if(autoAt&&t>=autoAt)signature=sport==='soccer'?'soccer':'orange';
  if(signature==='soccer'&&typeof soccerBall==='function'){
   current=soccerBall(pixels,w,h,y,autoAt?null:previous,soccerIdentity,foreground);
  }else if(signature==='soccer'){
   resetSelection();
   $('setup').textContent='Automatic soccer tracking did not load. Tap the ball or use hands-free color matching.';
   banner('Tap ball or reload to retry');frameId=requestAnimationFrame(paint);return;
  }else{
   current=signature?detect(pixels,w,h,signature,previous,!!autoAt||signature==='orange'&&!previous,foreground,game?.diameter):null;
  }
  if(current){
   if(game&&!foreground){
    foreground=ballBackground(pixels,w,h,current);
    if(signature==='soccer')soccerIdentity=current;
    if(signature==='orange')game.diameter=current.d;
   }
   if(soloAt&&prior&&Math.hypot(current.x-prior.x,current.y-prior.y)>.045)stableAt=0;
   previous=current;locked++;missingSince=0;
  }else{
   locked=0;missingSince||=t;
   if(signature!=='soccer'||t-missingSince>=150){stableAt=0;holdAnchor=null;}
   if(t-missingSince>350)previous=null;
  }
  const edge=autoAt?ballEdge(drill,current):drill.edge;
  ctx.strokeStyle='#d5ee86';ctx.lineWidth=2;
  ctx.strokeRect(1,(y-band)*h,edge*w-1,2*band*h);ctx.strokeRect((1-edge)*w,(y-band)*h,edge*w-1,2*band*h);
  if(current){ctx.beginPath();ctx.arc(current.x*w,current.y*h,Math.max(6,Math.sqrt(current.size/Math.PI)+3),0,2*Math.PI);ctx.strokeStyle='#ffbb51';ctx.stroke()}
  if(game){
   const elapsed=Math.max(0,Math.round(t-game.start));
   const point=current?{x:+current.x.toFixed(4),y:+current.y.toFixed(4)}:null;
   game.trace.push([elapsed,point?.x??null,point?.y??null]);
   scoreFrame(game,point,elapsed);$('seconds').textContent=Math.min(30,Math.ceil(Math.max(0,30000-t+game.start)/1000));
   game.pattern.update(game,point,elapsed);
   if(shoes){
    const ball=point&&current.d?{...point,d:current.d}:null;
    shoes.sample(game,feed,t,elapsed,ball,w,h);
   }
   const drillCount=game.pattern.count;
   const touchStatus=shoes?(shoes.status()||(elapsed-game.lastShoes>1100?'Show both shoes for touches':game.touches.events.length+' estimated touches')):'';
   const text=game.attempts+' crossings · '+game.hits+' on target'+(touchStatus?' · '+touchStatus:'');
   if($('metrics').textContent!==text)$('metrics').textContent=text;
   PracticeCoach.progress(elapsed,drillCount,!!point);
   const lost=!current&&t-missingSince>350;
   banner(lost?'Lost · center or tap ball':'GO · '+$('seconds').textContent+'s · '+drillCount+' '+game.pattern.label.toLowerCase(),!lost);
   $('setup').textContent=lost?'Lost the ball. Hold it in the middle again or tap it in the picture.':'Move from one green gate to the other.';
  }else if(autoAt){
   autoSetup(t,w,h,y);
  }else if(soloAt){
   ctx.beginPath();ctx.arc(w/2,y*h,17,0,Math.PI*2);ctx.strokeStyle='#fff';ctx.stroke();
   if(!current||Math.hypot(current.x-.5,current.y-y)>.065){signature=previous=null;stableAt=locked=0}
   else stableAt||=t;
   const countdown=stableAt?Math.min(2,Math.ceil((2200-(t-stableAt))/1000)):0;
   PracticeCoach.wait(stableAt?Math.max(1,countdown):0,'Center the ball.');
   const prompt=t<soloAt?'Step back · '+Math.ceil((soloAt-t)/1000):stableAt?'Hold still · '+Math.max(1,countdown):'Center the ball';
   banner(prompt);
   $('setup').textContent=prompt+'. Keep a bright patch inside the white circle. The round starts automatically.';
   if(stableAt&&t-stableAt>=2200&&locked>=3)beginBall();
  }else{
   $('go').disabled=!current||(!ballUrl&&locked<3);
   banner(current?'Ring on ball? Press Begin':tapFailed||signature?'Try another spot on ball':'Tap the ball to select it');
   $('setup').textContent=current?'Check the amber ring is on your ball. Begin when ready.':tapFailed||signature?'No clear match. Tap a solid patch away from seams or reflections.':ballUrl?'Find a clear frame and tap the ball.':'Tap the ball in the picture or try auto start again.';
  }
 }
 frameId=requestAnimationFrame(paint);
}
canvas.onclick=e=>{
 if(!pixels||feed.seeking)return;
 const rect=canvas.getBoundingClientRect();
 if(game){
  const elapsed=Math.round(performance.now()-game.start);
  game.trace.push([elapsed,null,null]);scoreFrame(game,null,elapsed);
  game.pattern.update(game,null,elapsed);
  if(game.touches){
   game.shoeEpoch++;game.shoeSamples.push([elapsed,null]);game.touches.clear();
   shoes?.close();shoes=null;
  }
 }
 resetSelection();sampleBall((e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height);
};
$('resetBall').onclick=()=>resetSelection(!!stream&&!autoAt);
$('solo').onclick=()=>{
 const cancel=!!soloAt;resetSelection(cancel);
 if(!cancel){soloAt=performance.now()+5000;$('solo').textContent='Cancel hands-free start'}
};
$('ballSeek').oninput=()=>{if(!game&&ballUrl){resetSelection();pixels=null;feed.currentTime=Number($('ballSeek').value)}};
async function openBall(file){
 if(round||stream||ballUrl)return;
 PracticeCoach.arm('ball',activeDrill().id,sport,!!file);
 const ticket=++token;
 for(const id of ballControls)$(id).disabled=true;
 for(const id of ['cameraError','result'])$(id).hidden=true;
 for(const id of ['camPanel','go','resetBall'])$(id).hidden=false;
 $('guideBall').hidden=$('solo').hidden=!!file;$('ballSeekWrap').hidden=true;
 $('closeCam').textContent=file?'Close video':'Close camera';$('metrics').textContent='';
 $('mode').textContent='BALL SETUP';$('seconds').textContent=30;$('coach').textContent='Look for the amber ring on the ball.';
 resetSelection();$('setup').textContent=file?'Opening local video…':'Allow camera access to see the preview.';
 $('camPanel').scrollIntoView({block:'start'});
 playTimer=setTimeout(()=>{if(ticket===token)ballFailure(file?'Could not read this video. Try an MP4.':cameraHelp())},30000);
 try{
  feed.muted=true;
  if(file){
   ballUrl=URL.createObjectURL(file);
   feed.onended=()=>{if(ticket===token&&game)finishCamera()};
   feed.onerror=()=>{if(ticket===token)ballFailure('This video cannot play in this browser. Try an MP4.')};
   feed.src=ballUrl;
   await feed.play();if(ticket!==token)return;feed.pause();
   if(Number.isFinite(feed.duration)){$('ballSeek').max=Math.max(0,feed.duration-.1);$('ballSeek').value=0;$('ballSeekWrap').hidden=false}
  }else{
   const acquired=await openPracticeCamera($('cameraSide').value);
   if(ticket!==token){acquired.getTracks().forEach(t=>t.stop());return;}
   stream=acquired;feed.srcObject=stream;
   stream.getVideoTracks()[0].onended=()=>{if(ticket===token)ballFailure('Camera disconnected. Reopen it to try again.')};
   await feed.play();
  }
  if(ticket!==token)return;
  if(!file)resetSelection(true);
  if(sport==='soccer'&&typeof shoeSensor==='function')shoes=shoeSensor();
  clearTimeout(playTimer);lastFrame=-1;waitingAt=performance.now();frameId=requestAnimationFrame(paint);
 }catch(e){if(ticket===token)ballFailure(file?'This file could not play. Try an MP4.':cameraHelp(e))}
}
$('camera').onclick=()=>openBall();
$('ballFile').onchange=()=>{const f=$('ballFile').files[0];if(f)openBall(f)};
function beginBall(){
 if(!current||(!ballUrl&&locked<3)||game)return;
 const ticket=token;
 game={start:performance.now(),...activeDrill(),trace:[],seen:0,frames:0,side:null,pending:null,hits:0,attempts:0,times:[]};
 game.pattern=new PracticeMotion.Ball(game);
 foreground=ballBackground(pixels,canvas.width,canvas.height,current);
 if(signature==='orange')game.diameter=current.d;
 if(sport==='soccer'){
  game.touches=new PracticeMotion.Touches();game.shoeSamples=[];game.shoeEpoch=0;game.lastShoes=-Infinity;
  if(signature!=='soccer'){shoes?.close();shoes=null;}
 }
 if(autoAt){
  game.autoBall=true;game.edge=ballEdge(game,current);
  if(sport==='soccer')soccerIdentity=current;
 }
 soloAt=autoAt=0;holdAnchor=null;waitingAt=performance.now();
 for(const id of ['go','solo','resetBall','guideBall','ballSeekWrap'])$(id).hidden=true;
 $('mode').textContent=ballUrl?'VIDEO ROUND':'CAMERA ROUND';$('closeCam').textContent='Finish round';$('seconds').textContent=30;
 PracticeCoach.go($('focus').value==='recall');
 if(ballUrl)feed.play().catch(()=>{if(ticket===token)ballFailure('Video playback failed.')});
}
$('go').onclick=beginBall;
$('closeCam').onclick=()=>game?finishCamera():releaseCam();
window.addEventListener('pagehide',releaseCam);
matchMedia('(orientation: portrait)').addEventListener?.('change',e=>{
 if(e.matches&&!$('camPanel').hidden)requestAnimationFrame(()=>$('camPanel').scrollIntoView({block:'start'}));
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!$('camPanel').hidden){if(game)finishCamera();else releaseCam()}});
new MutationObserver(()=>{$('ballFile').disabled=$('camera').disabled}).observe($('camera'),{attributes:true,attributeFilter:['disabled']});
