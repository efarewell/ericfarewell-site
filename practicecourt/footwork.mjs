import {FeetTracker,visibleFeet} from './feet-rules.mjs?v=5';
const $=id=>document.getElementById(id),tracker=new FeetTracker();
const curriculum={basketball:[['step-slide','Step and slide','Take one or two small slides right, pause, then return left. Lead with the foot in the direction of travel. Keep the feet apart.','Keep space between your feet.'],['front-pivot','Front pivot','Start stationary. Keep your chosen pivot foot in place as you make a small quarter-turn with the free foot. Return slowly. Swap pivot foot next round.','Turn around the foot on the marker.'],['jab-reset','Jab and reset','Choose a pivot foot. Take a short jab with the other foot, then return to your starting stance. Begin without the ball.','Show the step. Find your base again.']],soccer:[['inside-exchange','Inside-foot exchange','Begin with small side steps without the ball. Add gentle inside-foot touches when ready, repositioning the supporting foot to stay within reach.','Move your feet with the ball.'],['sole-roll','Sole roll and follow','Roll the ball a short distance across your body with the sole. Follow with your feet, settle, then reverse. Walk through without a ball first.','Roll, follow, settle.'],['v-pull','V-pull footwork','Pull the ball back with the sole, adjust your supporting foot, then push diagonally away with the inside of that same foot. Pause between parts.','Pull it in. Open the next lane.']]};
let solo=false,autoTime=0,frameEpoch=0,openingTimer,worker,ready=false,stream,sourceUrl,sessionToken=0,pending=false,raf,run,lastSend=0,lastResult=0,lastPoses=[],modelWait,lastSample=-1,latency=0;
let poseState={},lastCapture=0,awaySince=0;
let groundFrame=null,groundBall=null,groundRef=null,groundSeen=0,foreground=null;
const ground=document.createElement('canvas'),groundCtx=ground.getContext('2d',{willReadFrequently:true});
// Match the ball and shoes from the same frame, including in worker mode.
function sampleGround(t){
 groundFrame=null;
 if(!tracker.baseline||$('footSport').value!=='soccer'||typeof soccerBall!=='function')return;
 const w=320,h=Math.round(w*inputCanvas.height/inputCanvas.width);
 if(ground.width!==w||ground.height!==h){ground.width=w;ground.height=h;groundBall=groundRef=foreground=null;groundSeen=0;}
 groundCtx.drawImage(inputCanvas,0,0,w,h);
 const y=Math.min(.85,Math.max(.64,(tracker.baseline.left.y+tracker.baseline.right.y)/2-.035));
 const pixels=groundCtx.getImageData(0,0,w,h).data;
 const p=soccerBall(pixels,w,h,y,groundRef?groundBall:null,groundRef,foreground);
 groundFrame={t,w,h,p,pixels};
}
function confirmGround(t,feet){
 if(!groundFrame||groundFrame.t!==t)return null;
 const {p,w,h}=groundFrame;
 if(!p||!feet){groundBall=null;groundSeen=0;return null;}
 // First identify a separate ball between the shoes. A bright shoe or
 // a moving player without a ball should not create a touch count.
 if(groundSeen<4||!groundRef||!groundBall){
  const left=Math.min(feet.left.x,feet.right.x),right=Math.max(feet.left.x,feet.right.x);
  const clear=[27,28,29,30,31,32].every(i=>{
   if(feet.seen&&!feet.seen(i))return true;
   const q=feet.landmarks[i];
   return Math.hypot((q.x-p.x)*w,(q.y-p.y)*h)>p.d*.78;
  });
  if(!clear||p.x<=left||p.x>=right){
   groundBall=null;groundSeen=0;return null;
  }
  if(!groundBall||Math.hypot(p.x-groundBall.x,p.y-groundBall.y)>.022)groundSeen=0;
  groundBall=p;
  if(++groundSeen<4)return null;
  groundRef=p;
  foreground??=ballBackground(groundFrame.pixels,w,h,p);
 }
 groundBall=p;
 return p;
}
const inputCanvas=document.createElement('canvas'),inputCtx=inputCanvas.getContext('2d');
const video=$('footFeed'),canvas=$('footView'),ctx=canvas.getContext('2d'),key='practice-court-feet-v1';
let history=[];try{history=JSON.parse(localStorage.getItem(key)||'[]');if(!Array.isArray(history))history=[];}catch{}
function persist(){try{localStorage.setItem(key,JSON.stringify(history.slice(0,100)));return true;}catch{return false;}}
function renderHistory(){
 $('footHistory').replaceChildren();
 for(const row of history){
  const li=document.createElement('li');
  const drill=row.pattern?row.pattern.count+' '+row.pattern.label.toLowerCase()+' · ':'';
  li.textContent=new Date(row.id).toLocaleString()+' · '+row.sport+' · '+row.title+' · '+row.seconds+'s · '+(row.mode==='timer'?'Timer only':drill+row.leftReturns+' left / '+row.rightReturns+' right foot returns · '+row.coverage+'% estimated coverage'+(row.coverage<75?' · Incomplete tracking':''));
  if(row.touches?.observed>=3)li.textContent+=' · '+row.touches.count+' estimated touches';
  $('footHistory').append(li);
 }
}
function pick(){
 const sport=$('footSport').value,options=curriculum[sport];
 $('footDrill').replaceChildren(...options.map(d=>new Option(d[1],d[0])));
 for(const a of [document.querySelector('header .brand'),$('ballLink')])a.href='./?sport='+sport;
 describe();
}
if(new URLSearchParams(location.search).get('sport')==='soccer')$('footSport').value='soccer';
function selected(){return curriculum[$('footSport').value].find(d=>d[0]===$('footDrill').value);}
function describe(){
 const d=selected(),plan=PracticeMotion.plan(d[0]);
 $('footInstruction').textContent=d[2];$('footCue').textContent=d[3];
 $('patternTitle').textContent=plan[0];$('patternGuide').textContent=plan[1];
 $('shoeNote').hidden=$('footSport').value!=='soccer';
}
$('footSport').onchange=pick;$('footDrill').onchange=describe;pick();renderHistory();
function lock(on){for(const id of ['footSport','footDrill','footCamera','footFile','footTimer','footSide'])$(id).disabled=on;}
function setupMode(automatic){
 PracticeCoach.wait(0);
 solo=automatic;autoTime=awaySince=0;poseState={};tracker.calibrate();tracker.calibrating=solo;
 $('footSolo').textContent=solo?'Switch to manual start':'Hands-free start';
 $('footCalibrate').hidden=$('footStart').hidden=solo;
 $('footCalibrate').disabled=solo||!visibleFeet(lastPoses);
 $('footStart').disabled=true;
 $('footClose').hidden=false;
 $('footSignal').textContent=solo?'Show your hips, knees and shoes. Stand still until GO.':'Show both shoes and calibrate when ready.';
}
function stopResources(){
 if(PracticeCoach.active())PracticeCoach.end();
 groundBall=groundFrame=groundRef=foreground=null;groundSeen=0;groundCtx.clearRect(0,0,ground.width,ground.height);
 sessionToken++;clearTimeout(openingTimer);solo=false;autoTime=0;frameEpoch=0;
 lastSample=-1;lastCapture=0;poseState={};$('footSeek').disabled=false;
 video.onloadeddata=video.onerror=null;tracker.active=false;
 cancelAnimationFrame(raf);clearTimeout(modelWait);worker?.terminate();worker=null;ready=false;pending=false;lastPoses=[];lastResult=0;lastSend=0;tracker.calibrating=false;tracker.baseline=null;
 stream?.getTracks().forEach(t=>t.stop());stream=null;video.pause();video.srcObject=null;video.removeAttribute('src');video.load();if(sourceUrl)URL.revokeObjectURL(sourceUrl);sourceUrl=null;$('footFile').value='';
 ctx.clearRect(0,0,canvas.width,canvas.height);inputCtx.clearRect(0,0,inputCanvas.width,inputCanvas.height);
 $('footStage').hidden=true;$('footCalibrate').disabled=true;$('footStart').disabled=true;lock(false);
}
function finish(){
 if(!run)return;const now=performance.now(),seconds=Math.min(30,Math.round((now-run.start)/1000));
 const result=run.mode==='timer'?{}:tracker.report(now);
 if(run.pattern){
  result.pattern=run.pattern.report();
  if(run.touches)result.touches=run.touches.report();
 }
 PracticeCoach.finish(result.coverage>=75?result.pattern?.count:null);
 if(run.mode!=='timer'){$('footCoverage').textContent=result.coverage+'%';$('footLeft').textContent=result.leftReturns;$('footRight').textContent=result.rightReturns;}
 history.unshift({id:Date.now(),sport:run.sport,drill:run.drill,title:run.title,mode:run.mode,seconds,...result,inferenceMs:Math.round(latency)});history=history.slice(0,100);
 $('footResult').textContent=run.mode==='timer'?seconds+' seconds of guided footwork. No camera measurement.':result.leftReturns+' left and '+result.rightReturns+' right foot returns observed. Estimated coverage '+result.coverage+'%.'+(result.coverage<75?' Incomplete tracking. Do not compare this round with a fully tracked round.':' These are movement observations, not technique scores.');
 if(result.pattern){
  $('footResult').textContent=result.pattern.label+' · '+result.pattern.count+'. '+$('footResult').textContent;
  if(result.touches)$('footResult').textContent+=result.touches.observed>=3?' Estimated touches · '+result.touches.left+' left and '+result.touches.right+' right.':' No touch estimate. Keep the ball and both shoes in view.';
 }
 $('footHistoryStatus').textContent=persist()?'Saved on this device.':'Device storage is unavailable. Export before leaving.';
 $('footStatus').textContent='Round complete. Choose another video or start a new round.';run=null;tracker.active=false;$('footStop').hidden=true;stopResources();renderHistory();
 $('footResult').scrollIntoView({block:'center'});
}
function fail(message){if(run)finish();else stopResources();$('footStatus').textContent=message+' Timer practice is still available.';$('footStatus').scrollIntoView({block:'center'});}
function draw(){
 if(video.readyState<2||!video.videoWidth||!video.videoHeight)return;
 const h=Math.round(canvas.width*video.videoHeight/video.videoWidth);
 if(canvas.height!==h){
  canvas.height=h;canvas.style.setProperty('--camera-ratio',canvas.width/h);
  if(!run&&stream&&ready){
   lastPoses=[];lastResult=0;frameEpoch=performance.now();setupMode(solo);
  }
 }
 ctx.drawImage(video,0,0,canvas.width,canvas.height);
 if(groundRef&&groundSeen>=4&&groundBall&&performance.now()-groundFrame?.t<320){
  ctx.beginPath();ctx.strokeStyle='#ffbd5b';ctx.lineWidth=3;
  ctx.arc(groundBall.x*canvas.width,groundBall.y*canvas.height,groundBall.d+4,0,2*Math.PI);ctx.stroke();
 }
 const feet=visibleFeet(lastPoses),fresh=performance.now()-lastResult<500;
 if(tracker.baseline){for(const [side,p] of Object.entries(tracker.baseline)){ctx.strokeStyle=side==='left'?'#89efd2':'#ffb15f';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(p.x*canvas.width,p.y*canvas.height,tracker.threshold*canvas.width,tracker.threshold*canvas.height,0,0,Math.PI*2);ctx.stroke();}}
 if(!feet||!fresh)return;
 for(const [name,ids,color] of [['Your left',[27,29,31],'#89efd2'],['Your right',[28,30,32],'#ffb15f']]){
  ctx.strokeStyle=color;ctx.lineWidth=3;ctx.beginPath();for(let i=0;i<ids.length;i++){const p=feet.landmarks[ids[i]];if(i)ctx.lineTo(p.x*canvas.width,p.y*canvas.height);else ctx.moveTo(p.x*canvas.width,p.y*canvas.height);}ctx.closePath();ctx.stroke();
  for(const id of ids){const p=feet.landmarks[id];ctx.fillStyle=color;ctx.beginPath();ctx.arc(p.x*canvas.width,p.y*canvas.height,4,0,Math.PI*2);ctx.fill();}
  const p=feet.landmarks[ids[0]],x=Math.min(canvas.width-90,Math.max(0,p.x*canvas.width-28));ctx.font='16px system-ui';ctx.fillStyle='#07151c';ctx.fillRect(x,p.y*canvas.height-34,90,23);ctx.fillStyle=color;ctx.fillText(name,x+4,p.y*canvas.height-17);
 }
}
function guidance(now){
 const feet=visibleFeet(lastPoses);
 if(solo&&ready){
  const remaining=autoTime&&!awaySince?Math.max(1,Math.ceil((autoTime-now)/1000)):0;
  if(!awaySince)PracticeCoach.wait(remaining,lastPoses.length>1?'One player at a time.':feet?'Stand still for a moment.':'Step back and show both shoes.');
 }
 let text,go=false;
 if(!ready)text='Loading foot tracker…';
 else if(lastPoses.length>1)text='One player at a time';
 else if(!feet)text=run?'Show both shoes · return to start':'Step back · show hips and shoes';
 else if(run){
  go=!poseState.reacquiring;
  text=go?'GO · '+$('footSeconds').textContent+'s · '+run.pattern.count+' '+run.pattern.label.toLowerCase():'Return to start · hold still';
 }else if(awaySince&&autoTime)text='Hold your starting stance';
 else if(autoTime)text='Hold still · '+Math.max(1,Math.ceil((autoTime-now)/1000));
 else if(tracker.calibrating)text='Stand still · '+Math.floor(100*(poseState.progress||0))+'%';
 else text=tracker.baseline?'Ready · press Start':'Both shoes visible · calibrate';
 ctx.fillStyle=go?'#99ffcf':'#062432';ctx.fillRect(0,0,canvas.width,62);
 ctx.save();ctx.textAlign='center';ctx.font='bold 34px system-ui';ctx.fillStyle=go?'#062432':'#f0ffed';ctx.fillText(text,canvas.width/2,44,canvas.width-26);ctx.restore();
}
function updateDisplay(){
 if(!run)return;
 const now=performance.now();$('footSeconds').textContent=Math.max(0,Math.ceil(30-(now-run.start)/1000));
 if(run.mode!=='timer'){const r=tracker.report(now);$('footLeft').textContent=r.leftReturns;$('footRight').textContent=r.rightReturns;$('footCoverage').textContent=r.coverage+'%';}
 const visible=run.mode==='timer'||(!!visibleFeet(lastPoses)&&now-lastResult<500&&!poseState.reacquiring);
 PracticeCoach.progress(now-run.start,run.pattern?.count||0,visible,lastPoses.length>1?'One player at a time.':null);
 if(now-run.start>=30000)finish();
}
function loop(now){
 updateDisplay();if(!worker)return;
 draw();
 if(ready&&now-Math.max(lastSend,frameEpoch)>10000){fail('No video frames arrived. Close other camera apps and reopen the tracker.');return;}

 if(lastResult&&now-lastResult>500){lastResult=0;autoTime=0;if(solo)tracker.calibrate();tracker.update(null,now);lastPoses=[];$('footStart').disabled=true;$('footSignal').textContent='Tracking paused. Bring both legs and shoes into view, then return to the starting stance.';}
 guidance(now);
 if(ready&&!pending&&!video.seeking&&video.readyState>=2&&video.videoWidth&&now-lastSend>=100&&
    (sourceUrl&&!run||video.currentTime!==lastSample)){
  pending=true;lastSend=now;lastSample=video.currentTime;const ticket=sessionToken;
  const width=Math.round(640*Math.min(1,video.videoWidth/video.videoHeight)),height=Math.round(width*video.videoHeight/video.videoWidth);
  if(inputCanvas.width!==width||inputCanvas.height!==height){inputCanvas.width=width;inputCanvas.height=height}inputCtx.drawImage(video,0,0,inputCanvas.width,inputCanvas.height);
  sampleGround(now);
  const active=worker;
  if(active.model){
   try{active.onmessage({data:{type:'pose',t:now,poses:active.model.detectForVideo(inputCanvas,now).landmarks}})}
   catch{fail('This browser could not analyze frames. Try a different browser.');return}
  }else createImageBitmap(inputCanvas).then(frame=>{
   if(ticket!==sessionToken||worker!==active){frame.close();return;}
   active.postMessage({type:'frame',t:now,frame},[frame]);
  }).catch(()=>{if(ticket===sessionToken&&worker===active)active.onerror()});
 }
 raf=requestAnimationFrame(loop);
}
async function initialize(file){
 if(run)finish();stopResources();lock(true);
 PracticeCoach.arm('feet',selected()[0],$('footSport').value,!!file);
 const ticket=sessionToken;
 $('footResult').textContent='';$('footStatus').textContent=file?'Reading local video…':'Allow camera access to see your live preview.';
 $('footMetrics').textContent='';
 setupMode(!file);
 $('footSeconds').textContent='30';$('footCoverage').textContent='Unavailable';$('footLeft').textContent=$('footRight').textContent='0';
 $('footStage').hidden=false;$('footSolo').hidden=!!file;$('seekWrap').hidden=true;
 $('footStage').scrollIntoView({block:'start'});
 openingTimer=setTimeout(()=>{if(ticket===sessionToken)fail(file?'Video load timed out. Try an MP4.':cameraHelp())},30000);
 try{
  video.muted=true;
  if(file){
   sourceUrl=URL.createObjectURL(file);video.src=sourceUrl;
   await video.play();if(ticket!==sessionToken)return;video.pause();
   if(Number.isFinite(video.duration)){$('footSeek').max=Math.max(0,video.duration-.1);$('footSeek').value=0;$('seekWrap').hidden=false}
  }else{
   const acquired=await openPracticeCamera($('footSide').value);
   if(ticket!==sessionToken){acquired.getTracks().forEach(t=>t.stop());return;}
   stream=acquired;stream.getVideoTracks()[0].onended=()=>{if(ticket===sessionToken)fail('Camera disconnected. Try reopening it.')};
   video.srcObject=stream;await video.play();
  }
  if(ticket!==sessionToken)return;
  clearTimeout(openingTimer);$('footStatus').textContent='Starting the foot tracker. The first download can take a moment.';
  modelWait=setTimeout(()=>{if(ticket===sessionToken)fail('The tracker timed out. Check your connection and reload.')},45000);
  const handle=({data})=>{
   if(ticket!==sessionToken)return;
   if(data.type==='ready'){
    clearTimeout(modelWait);ready=true;frameEpoch=performance.now();lastSend=0;
    $('footStatus').textContent=file?'Choose a clear starting frame and calibrate. The video will play from there.':'Keep both shoes in view. Wait for GO before moving.';
   }else if(data.type==='error'){fallback()}
   else if(data.type==='pose'){
    pending=false;if(data.t<frameEpoch||video.seeking)return;
    lastResult=performance.now();latency=lastResult-data.t;lastPoses=latency<500?data.poses:[];
    if(solo&&lastCapture&&data.t-lastCapture>350){autoTime=0;tracker.calibrate();}
    lastCapture=data.t;
    const feet=visibleFeet(lastPoses),state=tracker.update(feet,data.t);
    poseState=state;
    const shoes=PracticeMotion.shoePair(lastPoses);
    const confirmed=confirmGround(data.t,shoes);
    if(run?.pattern&&data.t>=run.start){
     const time=Math.round(data.t-run.start);
     const good=state.valid&&!state.reacquiring&&feet;
     run.pattern.update(good?feet:null,time);
     if(run.touches){
      run.touches.update(time,confirmed,confirmed?PracticeMotion.nearest(shoes,confirmed,groundFrame.w,groundFrame.h):null);
     }
     $('footMetrics').textContent=tracker.counts.left+' left · '+tracker.counts.right+' right returns'+(run.touches?.observed>=3?' · '+run.touches.events.length+' estimated touches':run.touches?' · Feet only':'');
    }
    if(solo){
     if(!feet){autoTime=awaySince=0;tracker.calibrate()}
     else if(state.calibrated){awaySince=0;autoTime=data.t+2000;}
     else if(autoTime&&['left','right'].some(side=>Math.hypot(feet[side].x-tracker.baseline[side].x,feet[side].y-tracker.baseline[side].y)>tracker.threshold*.55)){
      // A single noisy landmark must never start or restart a countdown.
      awaySince||=data.t;
      if(data.t-awaySince>=250){
       autoTime=awaySince=0;tracker.calibrate();state.calibrating=true;state.progress=0;
      }
     }else if(awaySince&&autoTime){
      awaySince=0;autoTime=Math.max(autoTime,data.t+150);
     }else if(autoTime&&data.t>=autoTime){
      // Start only on a fresh observation of both feet in the saved stance.
      autoTime=0;solo=false;start('pose',true);
     }
    }
    $('footCalibrate').disabled=!!run||!feet||tracker.calibrating||solo;
    $('footStart').disabled=!!run||!feet||!tracker.baseline||tracker.calibrating||solo;
    const signal=!feet?(data.poses.length>1?'More than one person detected. Practice alone in the frame.':file?'Try moving the slider to a frame showing hips, knees and both shoes.':'Show your hips, knees and both shoes. Leave a little floor below your feet.'):state.calibrating?'Hold your starting stance… '+Math.round(state.progress*100)+'%':autoTime?'Stay still for the countdown.':state.reacquiring?'Return both feet to the start and hold still.':tracker.baseline?(run?'Step out, then pause back at home. Mint marks your left foot.':'Starting stance saved. Start when ready.'):'Both feet visible. Calibrate your starting stance.';
    if($('footSignal').textContent!==signal)$('footSignal').textContent=signal;
   }
  };
  async function fallback(){
   if(ticket!==sessionToken||worker?.fallback)return;
   worker?.terminate();ready=pending=false;
   const local={fallback:true,onmessage:handle,terminate(){this.model?.close()}};worker=local;
   $('footStatus').textContent='Trying the alternate on-device tracker…';
   try{
    const model=await (await import('./pose-engine.mjs?v=3')).loadPose();
    if(ticket!==sessionToken){model.close();return}
    local.model=model;handle({data:{type:'ready'}});
   }catch{if(ticket===sessionToken)fail('Foot tracking could not load. Open in Safari or Chrome with hardware acceleration available.')}
  }
  try{
   if(!window.createImageBitmap||!window.Worker||!window.OffscreenCanvas)throw Error();
   const active=new Worker(new URL('./pose-worker.mjs?v=3',import.meta.url));worker=active;
   worker.onerror=()=>{if(worker===active)fallback()};
   worker.onmessage=e=>{if(worker===active)handle(e)};
   worker.postMessage({type:'init'});
  }catch{fallback()}
  raf=requestAnimationFrame(loop);
 }catch(e){if(ticket===sessionToken)fail(file?'Video could not play. Try an MP4.':cameraHelp(e))}
}
$('footCamera').onclick=()=>initialize();$('footFile').onchange=()=>{const file=$('footFile').files[0];if(file)initialize(file)};
$('footSeek').oninput=()=>{
 if(run||!sourceUrl)return;
 frameEpoch=performance.now();lastPoses=[];tracker.calibrating=false;tracker.baseline=null;
 $('footCalibrate').disabled=$('footStart').disabled=true;video.currentTime=Number($('footSeek').value);
};
$('footSolo').onclick=()=>{if(!run&&!sourceUrl)setupMode(!solo);};
$('footCalibrate').onclick=()=>{if(!visibleFeet(lastPoses))return;tracker.calibrate();$('footStart').disabled=true;$('footSignal').textContent='Hold both feet still for calibration.';};
function start(mode,verifiedStance=false){
 if(run)return;
 const d=selected(),t=performance.now();
 run={mode,start:t,sport:$('footSport').value,drill:d[0],title:d[1]};
 if(mode==='timer')PracticeCoach.arm('feet',d[0],run.sport,true);
 PracticeCoach.go();
 $('footSeconds').textContent=30;$('footLeft').textContent='0';$('footRight').textContent='0';$('footCoverage').textContent='Unavailable';
 $(mode==='timer'?'timerActions':'footActions').append($('footStop'));
 $('footStop').hidden=false;$('footResult').textContent='';lock(true);
 if(mode==='pose'){
  for(const id of ['footSolo','footStart','footCalibrate','footClose','seekWrap'])$(id).hidden=true;
  $('footSeek').disabled=true;$('footStatus').textContent='Tracking your foot returns.';
  tracker.start(t,verifiedStance);
  run.pattern=new PracticeMotion.Feet(d[0],tracker.baseline,tracker.threshold);
  if(run.sport==='soccer')run.touches=new PracticeMotion.Touches();
  const ticket=sessionToken;
  if(sourceUrl)video.play().catch(()=>{if(ticket===sessionToken)fail('The local video could not play.')});
 }else{
  $('footSeconds').scrollIntoView({block:'center'});
  const tick=()=>{if(!run||run.mode!=='timer')return;updateDisplay();raf=requestAnimationFrame(tick);};
  raf=requestAnimationFrame(tick);
 }
}
$('footStart').onclick=()=>{if(tracker.baseline&&visibleFeet(lastPoses))start('pose');};
$('footTimer').onclick=()=>{stopResources();start('timer');$('footStatus').textContent='Guided footwork. Count your own repetitions if you want to.';};
$('footStop').onclick=finish;$('footClose').onclick=()=>{if(run)finish();else stopResources();$('footStatus').textContent='Tracker closed. Camera released.';};
video.onended=()=>{if(run)finish();};
function exportHistory(){const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,rounds:history},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='practice-court-footwork.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('footExport').onclick=exportHistory;$('footClear').onclick=()=>{history=[];persist();renderHistory();$('footHistoryStatus').textContent='Footwork history cleared on this device.';};
function leavePractice(){
 if(run)finish();
 else if(!$('footStage').hidden){
  stopResources();
  $('footStatus').textContent='Tracker closed while the page was hidden. Start again when ready.';
 }
}
window.addEventListener('pagehide',leavePractice);
document.addEventListener('visibilitychange',()=>{if(document.hidden)leavePractice()});
matchMedia('(orientation: portrait)').addEventListener?.('change',e=>{
 if(e.matches&&!$('footStage').hidden)requestAnimationFrame(()=>$('footStage').scrollIntoView({block:'start'}));
});
