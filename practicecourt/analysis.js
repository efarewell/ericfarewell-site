function analyze(trace){
 const drill=drills.find(d=>d.sport===trace?.sport&&d.id===trace.drill);
 if(!drill||trace.version!==1||!['camera','synthetic'].includes(trace.source)||!Array.isArray(trace.frames)||!trace.frames.length||trace.frames.length>5000)throw Error('Invalid trace');
 const state={...drill,events:[],frames:0,seen:0,hits:0,attempts:0,times:[]};
 if(trace.autoBall===true){
   const maxEdge=['cross','lateral'].includes(drill.id) ? .415 : drill.edge;
   if(trace.source!=='camera'||trace.localFile||!Number.isFinite(trace.edge)||trace.edge<drill.edge||trace.edge>maxEdge)throw Error('Invalid '+drill.sport+' gates');
   state.autoBall=true;state.edge=trace.edge;
 }
 const pattern=new PracticeMotion.Ball(drill);
 const samples=trace.shoeSamples||[];
 if(!Array.isArray(samples)||samples.length>trace.frames.length||samples.some(a=>!Array.isArray(a)||a.length!==2||!Number.isInteger(a[0])||![null,'','left','right'].includes(a[1])))throw Error('Invalid shoe samples');
 const touches=new PracticeMotion.Touches();
 let last=-1,gaps=0,missing=false,sample=0;
 for(const frame of trace.frames){
   if(!Array.isArray(frame)||frame.length!==3)throw Error('Invalid frame');
   const [t,x,y]=frame;
   if(!Number.isInteger(t)||t<last||t<0||t>120000)throw Error('Invalid time');
   last=t;
   const lost=x===null&&y===null;
   if(!lost&&![x,y].every(v=>Number.isFinite(v)&&v>=0&&v<=1))throw Error('Invalid coordinates');
   if(lost&&!missing)gaps++;missing=lost;
   const point=lost?null:{x,y};
   scoreFrame(state,point,t);pattern.update(state,point,t);
   if(sample<samples.length&&samples[sample][0]===t)touches.update(t,point,samples[sample++][1]);
 }
 const rules=state.autoBall?(drill.sport==='soccer'?'soccer-1':'basketball-2'):'gates-1';
 const result={rules,attempts:state.attempts,hits:state.hits,coverage:Math.round(state.seen/state.frames*100),left:state.events.filter(e=>e.side==='left').length,right:state.events.filter(e=>e.side==='right').length,gaps,events:state.events};
 result.pattern=pattern.report();
 if(sample!==samples.length)throw Error('Missing shoe timing');
 if(drill.sport==='soccer')result.touches=touches.report();
 if(trace.labels!==undefined){
   if(!Array.isArray(trace.labels)||trace.labels.length>2000||trace.labels.some((t,i)=>!Number.isInteger(t)||t<0||t>last||i&&t<trace.labels[i-1]))throw Error('Invalid labels');
   let i=0,j=0,matched=0;const detected=state.events;
   while(i<trace.labels.length&&j<detected.length){const d=detected[j].t-trace.labels[i];if(d< -250)j++;else if(d>250)i++;else{matched++;i++;j++;}}
   result.validation={toleranceMs:250,matched,missed:trace.labels.length-matched,extra:detected.length-matched};
 }
 return result;
}
