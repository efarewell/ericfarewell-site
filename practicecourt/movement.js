// Counts visible patterns in image coordinates. Measurements are approximate.
const PracticeMotion=(()=>{
 const plans={
  'basketball/cross':['Bounce crossings','Change sides with a visible bounce between gates.','Bounce once through the middle.','Try to reach the opposite gate.'],
  'basketball/wide':['Wide crossings','Bounce across at least 56% of the picture and reach the far gate.','Reach wide on both sides.','Show me the whole bounce.'],
  'basketball/low':['Low crossings','Bounce between gates with the ball below the top of the low band for most of the trip.','Keep the bounce low.','Stay below the top line.'],
  'basketball/burst':['Pace sets','Two slower crossings, then two whose average time is at least 20% shorter.','Two easy, then two quick.','Keep the same width when you speed up.'],
  'soccer/lateral':['Round trips','Go through the opposite gate and back through the starting gate.','Across and back.','Settle the ball in each gate.'],
  'soccer/wide':['Wide returns','Reach an outside gate, reverse, and travel at least 56% of the picture back to the opposite gate.','Take it wide, then cut back.','Reach the outside gate before you turn.'],
  'soccer/tight':['In-lane passes','Reach the opposite gate with the ball inside the narrow lane for at least 85% of the trip.','Small touches. Stay in the lane.','Keep it between the two lines.'],
  'soccer/tempo':['Stop and goes','Hold the ball still in a gate for at least a third of a second, then cross to the other gate.','Stop the ball, then go.','Pause inside the gate before you move.'],
  'step-slide':['Slide returns','One foot leads sideways, the other follows, then both settle back at the start.','Lead with the outside foot.','Keep space between your feet.'],
  'front-pivot':['Pivot estimates','One foot stays near its marker while the line between the feet turns, then returns.','Turn around the foot on the marker.','Bring the moving foot back home.'],
  'jab-reset':['Jab resets','Move one foot beyond its ring, keep the other near home, then reset.','Show the jab, then reset.','Keep your support foot near its mark.'],
  'inside-exchange':['Exchange pairs','Move one shoe inward and back, then repeat with the other shoe.','Inside, back, switch feet.','Alternate feet. Come back to center.'],
  'sole-roll':['Follow steps','Draw one foot across the body, bring the other foot along, then return to your stance.','Roll across, then follow.','Let the other foot follow.'],
  'v-pull':['V patterns','Move one foot back, then diagonally forward and out. Return to your starting stance.','Pull back, push out.','Trace a V with the same foot.']
 };
 const plan=(id,sport)=>plans[sport+'/'+id]||plans[id];
 const sides=['left','right'];
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 class Pattern {
  constructor(id,sport){
   this.id=id;this.label=plan(id,sport)[0];this.count=0;this.events=[];
  }
  credit(t,side){
   this.count++;this.events.push({t:Math.round(t),side});
  }
  report(){return {version:1,label:this.label,count:this.count,events:this.events.slice()}}
 }
 class Ball extends Pattern{
  constructor(d){
   super(d.id,d.sport);this.sport=d.sport;this.reset();
  }
  reset(){
   this.trip=null;this.tempo=[];this.half=false;this.last=null;
  }
  begin(side,p,t){
   this.trip={side,start:t,peak:p.x,high:p.y,bottom:p.y,down:false,bounce:false,
    insideMs:0,totalMs:0,still:p,stillAt:t,stopped:false,previous:p};
  }
  update(g,p,t){
   if(this.last!==null&&t-this.last>180)this.reset();
   if(!p){
    if(!g.autoBall)this.reset();
    if(this.trip)this.trip.stillAt=t;
    return;
   }
   const dt=this.last===null?0:t-this.last;this.last=t;
   if(!this.trip){
    if(g.side&&(p.x<g.edge||p.x>1-g.edge))this.begin(g.side,p,t);
    return;
   }
   const a=this.trip,left=a.side==='left',inY=Math.abs(p.y-g.y)<=g.height;
   if(Math.abs(p.x-a.previous.x)>.4||Math.abs(p.y-a.previous.y)>.55){
    this.reset();return;
   }
   a.previous=p;
   a.peak=left?Math.min(a.peak,p.x):Math.max(a.peak,p.x);
   a.totalMs+=dt;
   if(this.id==='low'?p.y>=g.y-g.height:inY)a.insideMs+=dt;
   if((left?p.x<g.edge:p.x>1-g.edge)&&inY){
    if(dist(a.still,p)>.024){a.still=p;a.stillAt=t;}
    if(t-a.stillAt>=340)a.stopped=true;
   }else{a.still=p;a.stillAt=t;}
   a.high=Math.min(a.high,p.y);
   if(!a.down&&p.y-a.high>=.09&&p.x>.22&&p.x<.78){
    a.down=true;a.bottom=p.y;
   }
   if(a.down){
    a.bottom=Math.max(a.bottom,p.y);
    if(a.bottom-p.y>=.065)a.bounce=true;
   }
   if(!g.side||a.side===g.side)return;
   const duration=t-a.start,span=Math.abs(p.x-a.peak),inBand=a.insideMs/Math.max(1,a.totalMs);
   let earned=false;
   if(duration<150||duration>6500){this.half=false;this.tempo=[];}
   else if(this.sport==='basketball'){
    if(this.id==='cross')earned=a.bounce;
    if(this.id==='wide')earned=a.bounce&&span>=.56;
    if(this.id==='low')earned=a.bounce&&inBand>=.80;
    if(this.id==='burst'){
     this.tempo.push(duration);
     if(this.tempo.length===4){
      const [u,v,x,y]=this.tempo;
      earned=x+y<=(u+v)*.8&&Math.max(x,y)<(u+v)/2;
      this.tempo=earned?[]:this.tempo.slice(1);
     }
    }
   }else if(this.id==='tight')earned=inY&&inBand>=.85;
   else if(this.id==='tempo')earned=inY&&a.stopped;
   else if(this.id==='lateral'||this.id==='wide'){
    const reached=inY&&(this.id!=='wide'||span>=.56);
    earned=reached&&this.half;
    this.half=this.id==='wide'?reached:reached&&!earned;
   }
   if(earned)this.credit(t,g.side);
   this.begin(g.side,p,t);
  }
 }
 class Feet extends Pattern{
  constructor(id,base,threshold){
   super(id);this.base=base;this.unit=threshold;
   this.gap=Math.abs(base.left.x-base.right.x);
   this.reset();
  }
  reset(){this.phase=null;this.lastInward=null;this.last=null;this.settled=null;}
  update(f,t){
   if(!f){this.reset();return}
   if(this.last!==null&&t-this.last>350)this.reset();
   this.last=t;
   const u=this.unit,base=this.base;
   const move=s=>({x:(f[s].x-base[s].x)/u,y:(f[s].y-base[s].y)/u});
   const extent=s=>dist(f[s],base[s])/u;
   const home=sides.every(s=>extent(s)<.56);
   if(!this.phase){
    const lead=extent('left')>extent('right')?'left':'right';
    const follow=lead==='left'?'right':'left';
    if(extent(lead)<.88||extent(follow)>.65)return;
    const out=Math.sign(base[lead].x-base[follow].x);
    if(!out||this.gap<.032)return;
    this.phase={lead,follow,start:t,out,valid:false,bad:false,visits:0,first:move(lead)};
   }
   const a=this.phase,s=a.lead,b=a.follow,m=move(s),n=move(b);
   if(t-a.start>5500){this.reset();return;}
   if(home){
    this.settled??=t;
    if(t-this.settled<180)return;
    if(a.valid&&!a.bad){
     if(this.id==='inside-exchange'){
      if(this.lastInward&&this.lastInward.side!==s&&t-this.lastInward.t<3600){
       this.credit(t,s);this.lastInward=null;
      }else this.lastInward={side:s,t};
     }else this.credit(t,s);
    }
    this.phase=null;this.settled=null;return;
   }
   this.settled=null;
   const anchor=extent(b)<.65;
   if(['jab-reset','front-pivot'].includes(this.id)&&!anchor)a.bad=true;
   let qualifies=false;
   switch(this.id){
    case 'step-slide':
     if((f[s].x-f[b].x)*a.out<this.gap*.45)a.bad=true;
     qualifies=a.first.x*a.out>.65&&m.x*a.out>.90&&n.x*a.out>.65&&t>a.start;
     break;
    case 'front-pivot': {
     const oldAngle=Math.atan2(base[s].y-base[b].y,base[s].x-base[b].x);
     const turn=Math.atan2(f[s].y-f[b].y,f[s].x-f[b].x)-oldAngle;
     const radius=dist(f[s],f[b])/dist(base[s],base[b]);
     qualifies=anchor&&radius>.52&&radius<1.48&&Math.acos(Math.cos(turn))>=.43&&extent(s)>1;
     break;
    }
    case 'jab-reset':qualifies=anchor&&extent(s)>1&&(m.x*a.out>.55||m.y>.55);break;
    case 'inside-exchange':qualifies=-m.x*a.out>.84&&extent(b)<.76;break;
    case 'sole-roll':
     if(-m.x*a.out>.90&&anchor)a.drawn=true;
     qualifies=a.drawn&&-n.x*a.out>.68&&-m.x*a.out>.60;
     break;
    case 'v-pull':
     // The lens faces the player. Away from the lens projects upward.
     if(!a.back&&m.y<-.65)a.back=m;
     qualifies=a.back&&m.y-a.back.y>.94&&Math.abs(m.x-a.back.x)>.85;
     break;
   }
   if(qualifies){
    a.visits++;
    if(a.visits>=2&&t-a.start>=90)a.valid=true;
   }else a.visits=0;
  }
 }
 // A shoe close to a ball alone is not evidence of a touch. Require a
 // subsequent departure after a stop or a reversal, with no tracking gap.
 class Touches {
  constructor(){this.events=[];this.observed=0;this.last=-Infinity;this.clear();}
  clear(){this.window=[];this.candidate=null;}
  update(t,p,near){
   if(!p||near===null){this.clear();return}
   this.observed++;
   const prev=this.window.at(-1);
   if(prev&&(t-prev.t>240||dist(prev.p,p)>.27))this.clear();
   this.window.push({t,p});
   while(this.window.length&&t-this.window[0].t>420)this.window.shift();
   if(this.candidate){
    const a=this.candidate,dx=p.x-a.p.x,dy=p.y-a.p.y;
    if(t-a.t>410)this.candidate=null;
    else if(Math.hypot(dx,dy)>.033&&t-a.t>=55){
     const dot=dx*a.vx+dy*a.vy;
     if(a.stopped||dot<-.00032){
      this.events.push({t:a.t,side:a.side});this.last=t;this.clear();return;
     }
     this.candidate=null;
    }
   }
   if(!near||t-this.last<230)return;
   const before=this.window.filter(v=>t-v.t>=90&&t-v.t<=300).at(-1);
   if(!before)return;
   const vx=p.x-before.p.x,vy=p.y-before.p.y;
   // A player can trap the ball for longer than the departure window.
   // Refresh a stationary contact while the same shoe is still there.
   if(!this.candidate||dist(this.candidate.p,p)>.012||Math.hypot(vx,vy)<.014){
    this.candidate={t,p,vx,vy,side:near,stopped:Math.hypot(vx,vy)<.014};
   }
  }
  report(){
   return {count:this.events.length,left:this.events.filter(e=>e.side==='left').length,right:this.events.filter(e=>e.side==='right').length,observed:this.observed,events:this.events.slice()};
  }
 }
 function shoePair(poses){
  if(!Array.isArray(poses)||poses.length!==1)return null;
  const landmarks=poses[0];
  const seen=i=>{
   const q=landmarks?.[i];
   return q&&q.x>=.025&&q.x<=.975&&q.y>=.025&&q.y<=.975&&q.visibility>=.65&&(q.presence??1)>=.65;
  };
  // A ball can cover a heel. Require both ankles and at least one
  // reliable shoe endpoint per foot. Ignore any endpoint below threshold.
  if(![23,24,25,26,27,28].every(seen)||!(seen(29)||seen(31))||!(seen(30)||seen(32)))return null;
  return {landmarks,left:landmarks[27],right:landmarks[28],seen};
 }
 function nearest(feet,p,w,h){
  if(!feet||!p?.d)return null;
  const distance=ids=>Math.min(...ids.map(id=>{
   if(feet.seen&&!feet.seen(id))return Infinity;
   const q=feet.landmarks[id];return Math.hypot((q.x-p.x)*w,(q.y-p.y)*h);
  }));
  const l=distance([29,31]),r=distance([30,32]);
  if(Math.min(l,r)>p.d*1.18||Math.abs(l-r)<.22*p.d)return '';
  return l<r?'left':'right';
 }
 return {Ball,Feet,Touches,shoePair,nearest,plan};
})();
