// Classic worker supports the MediaPipe runtime's importScripts calls.
let detector;
self.onmessage=async({data})=>{
 try{
  if(data.type==='init'){
   detector=await (await import('./pose-engine.mjs?v=3')).loadPose();
   self.postMessage({type:'ready'});
  }else if(data.type==='frame'){
   try{
    const result=detector.detectForVideo(data.frame,data.t);
    self.postMessage({type:'pose',t:data.t,poses:result.landmarks});
   }finally{data.frame.close()}
  }
 }catch{self.postMessage({type:'error'})}
};
