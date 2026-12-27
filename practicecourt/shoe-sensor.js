// Pair an occasional pose with the exact frame that produced a soccer ball
// position. Keep only timing and closest shoe. Ball tracking never awaits pose.
function shoeSensor(){
 const input=document.createElement('canvas'),ctx=input.getContext('2d');
 let closed=false,worker,model,last=-Infinity,pending=null,ready=false,tried=false;
 function close(){
  closed=true;ready=false;pending=null;
  worker?.terminate();worker=null;model?.close();model=null;input.width=0;
 }
 function result(poses,t){
  const row=pending;pending=null;
  if(!row||closed||row.t!==t||row.g!==game||row.epoch!==game.shoeEpoch)return;
  const {g,p,w,h,elapsed}=row;
  const foot=PracticeMotion.nearest(PracticeMotion.shoePair(poses),p,w,h);
  g.shoeSamples.push([elapsed,foot]);
  g.touches.update(elapsed,p,foot);
  if(foot!==null)g.lastShoes=elapsed;
 }
 async function fallback(){
  if(closed||tried)return;
  tried=true;ready=false;pending=null;worker?.terminate();worker=null;
  try{
   const detector=await (await import('./pose-engine.mjs?v=3')).loadPose();
   if(closed){detector.close();return;}
   model=detector;ready=true;
  }catch{close()}
 }
 async function init(){
  try{
   if(closed)return;
   if(!window.Worker||!window.OffscreenCanvas||!window.createImageBitmap)return fallback();
   worker=new Worker('pose-worker.mjs?v=3');
   worker.onmessage=({data})=>{
    if(closed||!worker)return;
    if(data.type==='ready')ready=true;
    else if(data.type==='pose')result(data.poses,data.t);
    else if(data.type==='error')fallback();
   };
   worker.onerror=fallback;worker.postMessage({type:'init'});
  }catch{fallback()}
 }
 init();
 function sample(g,video,t,elapsed,p,w,h){
  if(!ready||closed||pending||t-last<95)return;
  last=t;
  const width=Math.round(640*Math.min(1,w/h)),height=Math.round(width*h/w);
  if(input.width!==width||input.height!==height){input.width=width;input.height=height;}
  pending={t,elapsed,g,p,w,h,epoch:g.shoeEpoch};
  try{
   ctx.drawImage(video,0,0,width,height);
   if(model)result(model.detectForVideo(input,t).landmarks,t);
   else createImageBitmap(input).then(frame=>{
    if(closed||!worker||pending?.t!==t){frame.close();return;}
    worker.postMessage({type:'frame',t,frame},[frame]);
   }).catch(fallback);
  }catch{if(model)close();else fallback()}
 }
 return {sample,close,status:()=>closed?'Shoe tracking unavailable':!ready?'Finding shoes…':''};
}
