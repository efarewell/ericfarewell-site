// Identity is calibrated from a tap on a distinctive patch of the ball.
const canvas = $('view'), ctx = canvas.getContext('2d',{willReadFrequently:true}), feed = $('feed');
let stream, token = 0, signature, previous, pixels, frameId, lastFrame, game, current, locked;
let ballUrl,soloAt=0,stableAt=0,waitingAt=0,missingSince=0,tapFailed=false,playTimer;
const ballControls=['camera','guided','demo','basketball','soccer','cameraSide','ballFile'];
function detect(data,w,h,color,prior) {
  const mask = new Uint8Array(w*h), queue = new Int32Array(w*h);
  for(let i=0;i<mask.length;i++){
    const k=i*4;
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
    if(prior?.tap){
      const dx=Math.max(minX-prior.x*w,prior.x*w-maxX,0),dy=Math.max(minY-prior.y*h,prior.y*h-maxY,0);
      if(Math.hypot(dx,dy)>3||dist>.13)continue;
    }else if(prior && (dist>.35 || n/prior.size>5 || n/prior.size<.18))continue;
    const score=Math.sqrt(n)/(1+(prior?.tap?95:24)*dist);
    if(score>bestScore){bestScore=score;best={x,y,size:n};}
  }
  return best;
}
function releaseCam(){
  token++;cancelAnimationFrame(frameId);
  if(stream)stream.getTracks().forEach(t=>t.stop());
  clearTimeout(playTimer);feed.onended=null;feed.onerror=null;feed.pause();stream=null;feed.srcObject=null;feed.removeAttribute('src');feed.load();
  if(ballUrl)URL.revokeObjectURL(ballUrl);ballUrl=null;soloAt=stableAt=waitingAt=missingSince=0;tapFailed=false;
  game=null;signature=null;pixels=null;previous=null;current=null;locked=0;
  $('camPanel').hidden=true;
  for(const id of ballControls)$(id).disabled=false;
}
function finishCamera(){
  const g=game,seconds=Math.min(30,Math.round((performance.now()-g.start)/1000));
  const coverage=Math.round(100*g.seen/Math.max(1,g.frames));
  lastId=String(Date.now());
  practiceHistory.unshift({id:lastId,sport,drill:g.id,trace:{version:1,source:"camera",localFile:!!ballUrl,sport,drill:g.id,frames:g.trace},seconds,cue:$('cue').value.trim(),note:'',camera:true,focus:$('focus').value,interval:g.times.length?g.times.reduce((a,b)=>a+b,0)/g.times.length/1000:null,hits:g.hits,attempts:g.attempts,coverage});
  const local=!!ballUrl;
  releaseCam();$('result').hidden=false;$('note').value='';$('figures').replaceChildren();$('debrief').textContent='';
  $('summary').textContent=g.hits+' on target out of '+g.attempts+' observed crossings. Target accuracy: '+(g.attempts?Math.round(100*g.hits/g.attempts)+'%':'unavailable')+'. Tracking coverage: '+coverage+'%.'+(coverage<75?' Partial tracking. Some movements may be missing.':'');
  if(local)$('summary').textContent='Local video. '+$('summary').textContent;
  $('saved').textContent=persist()?'Round saved.':'Device storage unavailable.';renderHistory();
  $('mode').textContent='COMPLETE';$('coach').textContent='What helped you reach the target?';
}

function ballFailure(message){
 releaseCam();
 $('cameraError').hidden=false;$('cameraError').textContent=message+' You can also track a saved video or use the timer.';
 $('cameraError').scrollIntoView({block:'center'});
}
function resetSelection(){
 current=previous=signature=null;locked=stableAt=soloAt=missingSince=0;tapFailed=false;
 $('go').disabled=true;$('solo').textContent='Hands-free start';lastFrame=-1;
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
   previous=current=hit;signature=color;locked=1;tapFailed=false;return true;
  }
 }
 tapFailed=true;return false;
}
function paint(t){
 if(!stream&&!ballUrl)return;
 if(game&&t-game.start>=30000){finishCamera();return;}
 if(waitingAt&&t-waitingAt>8500){ballFailure(ballUrl?'Video stopped responding. Try a short MP4.':cameraHelp());return;}
 if(feed.readyState>=2&&feed.videoWidth&&feed.videoHeight&&!feed.seeking&&(feed.currentTime!==lastFrame||ballUrl&&!game&&lastFrame===-1)){
  lastFrame=feed.currentTime;waitingAt=ballUrl&&!game?0:t;
  const w=canvas.width,h=Math.round(w*feed.videoHeight/feed.videoWidth);
  if(canvas.height!==h)canvas.height=h;
  ctx.drawImage(feed,0,0,w,h);pixels=ctx.getImageData(0,0,w,h).data;
  const {y,edge,height:band}=game||activeDrill();
  if(soloAt&&t>=soloAt&&!signature)sampleBall(.5,y);
  const prior=previous;
  current=signature?detect(pixels,w,h,signature,previous):null;
  if(current){
   if(soloAt&&prior&&Math.hypot(current.x-prior.x,current.y-prior.y)>.045)stableAt=0;
   previous=current;locked++;missingSince=0;
  }else{
   locked=stableAt=0;missingSince||=t;
   if(t-missingSince>350)previous=null;
  }
  ctx.strokeStyle='#d5ee86';ctx.lineWidth=2;
  ctx.strokeRect(1,(y-band)*h,edge*w-1,2*band*h);ctx.strokeRect((1-edge)*w,(y-band)*h,edge*w-1,2*band*h);
  if(current){ctx.beginPath();ctx.arc(current.x*w,current.y*h,Math.max(6,Math.sqrt(current.size/Math.PI)+3),0,2*Math.PI);ctx.strokeStyle='#ffbb51';ctx.stroke()}
  if(game){
   game.trace.push([Math.max(0,Math.round(t-game.start)),current?+current.x.toFixed(4):null,current?+current.y.toFixed(4):null]);
   scoreFrame(game,current,t);$('seconds').textContent=Math.min(30,Math.ceil(Math.max(0,30000-t+game.start)/1000));
   $('metrics').textContent=game.attempts+' crossings · '+game.hits+' on target';
   $('setup').textContent=current?'Move from one green gate to the other.':'Lost the ball. Show the selected color again or tap the ball to reacquire.';
  }else if(soloAt){
   ctx.beginPath();ctx.arc(w/2,y*h,17,0,Math.PI*2);ctx.strokeStyle='#fff';ctx.stroke();
   if(!current||Math.hypot(current.x-.5,current.y-y)>.065){signature=previous=null;stableAt=locked=0}
   else stableAt||=t;
   const countdown=stableAt?Math.ceil((stableAt+2200-t)/1000):0;
   const prompt=t<soloAt?'Step back · '+Math.ceil((soloAt-t)/1000):stableAt?'Hold still · '+Math.max(1,countdown):'Center the ball';
   ctx.font='bold 19px system-ui';ctx.fillStyle='#102834';ctx.fillRect(0,0,w,32);ctx.fillStyle='#adffea';ctx.fillText(prompt,10,23);
   $('setup').textContent=prompt+'. Keep a bright patch inside the white circle. The round starts automatically.';
   if(stableAt&&t-stableAt>=2200&&locked>=3)beginBall();
  }else{
   $('go').disabled=!current||(!ballUrl&&locked<3);
   $('setup').textContent=current?'Check the amber ring is on your ball. Begin when ready.':tapFailed||signature?'No clear match. Tap a solid patch away from seams or reflections.':ballUrl?'Find a clear frame and tap the ball.':'Choose Hands-free start or tap the ball in the picture.';
  }
 }
 frameId=requestAnimationFrame(paint);
}
canvas.onclick=e=>{
 if(!pixels||feed.seeking)return;
 const rect=canvas.getBoundingClientRect();
 if(game){game.trace.push([Math.round(performance.now()-game.start),null,null]);scoreFrame(game,null,performance.now())}
 resetSelection();sampleBall((e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height);
};
$('resetBall').onclick=resetSelection;
$('solo').onclick=()=>{
 const cancel=!!soloAt;resetSelection();
 if(!cancel){soloAt=performance.now()+5000;$('solo').textContent='Cancel hands-free start'}
};
$('ballSeek').oninput=()=>{if(!game&&ballUrl){resetSelection();pixels=null;feed.currentTime=Number($('ballSeek').value)}};
async function openBall(file){
 if(round||stream||ballUrl)return;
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
  clearTimeout(playTimer);lastFrame=-1;waitingAt=performance.now();frameId=requestAnimationFrame(paint);
 }catch(e){if(ticket===token)ballFailure(file?'This file could not play. Try an MP4.':cameraHelp(e))}
}
$('camera').onclick=()=>openBall();
$('ballFile').onchange=()=>{const f=$('ballFile').files[0];if(f)openBall(f)};
function beginBall(){
 if(!current||(!ballUrl&&locked<3)||game)return;
 const ticket=token;
 game={start:performance.now(),...activeDrill(),trace:[],seen:0,frames:0,side:null,pending:null,hits:0,attempts:0,times:[]};
 soloAt=0;waitingAt=performance.now();
 for(const id of ['go','solo','resetBall','guideBall','ballSeekWrap'])$(id).hidden=true;
 $('mode').textContent=ballUrl?'VIDEO ROUND':'CAMERA ROUND';$('closeCam').textContent='Finish round';$('seconds').textContent=30;
 if(ballUrl)feed.play().catch(()=>{if(ticket===token)ballFailure('Video playback failed.')});
}
$('go').onclick=beginBall;
$('closeCam').onclick=()=>game?finishCamera():releaseCam();
window.addEventListener('pagehide',releaseCam);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!$('camPanel').hidden){if(game)finishCamera();else releaseCam()}});
new MutationObserver(()=>{$('ballFile').disabled=$('camera').disabled}).observe($('camera'),{attributes:true,attributeFilter:['disabled']});
