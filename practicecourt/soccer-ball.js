// Find a circular edge against the ground. Sample the whole rim so a
// spinning ball can show different panels without changing its identity.
const soccerBall = (()=>{
 const rings=new Map();
 function ring(w,r){
  const key=w+':'+r;
  if(rings.has(key))return rings.get(key);
  const offsets=[];
  // Opposite sides first so flat surfaces and straight lines fail early.
  for(const i of [0,8,4,12,2,10,6,14,1,9,3,11,5,13,7,15]){
   const a=i*Math.PI/8, at=d=>4*(Math.round(Math.cos(a)*d)+w*Math.round(Math.sin(a)*d));
   const margin=Math.max(1.55,.17*r);
   offsets.push(at(r-margin),at(r+margin),at(r*.57));
  }
  rings.set(key,offsets);
  return offsets;
 }
 function difference(p,a,b){
  return Math.max(Math.abs(p[a]-p[b]),Math.abs(p[a+1]-p[b+1]),Math.abs(p[a+2]-p[b+2]));
 }
 function contrast(p,k,offsets,strict){
  let support=0,strength=0,visible=0,rr=0,gg=0,bb=0,cardinal=0,diagonal=0;
  for(let i=0;i<48;i+=3){
   const a=k+offsets[i],b=k+offsets[i+1],c=k+offsets[i+2];
   const edge=difference(p,a,b);
   if(edge>=38){
    support++;strength+=Math.min(135,edge);
    if(i<12)cardinal++;
    if(i>=12&&i<24)diagonal++;
   }
   if(i===9 && cardinal<(strict?3:2))return null;
   if(i===21 && (diagonal<(strict?3:2)||support<(strict?6:5)))return null;
   const r=p[c],g=p[c+1],bl=p[c+2],high=Math.max(r,g,bl);
   if(high>=115&&(high>=145||high-Math.min(r,g,bl)>36)){
    visible++;rr+=r;gg+=g;bb+=bl;
   }
  }
  if(support<(strict?13:11)||visible<(strict?8:5)||strength<(strict?990:710))return null;
  return {score:support+strength/160,r:rr/visible,g:gg/visible,b:bb/visible};
 }
 return function locate(data,w,h,yGoal,prior,identity,accept=null){
  const short=Math.min(w,h),strict=!prior,ref=identity||prior;
  const low=ref?Math.max(4,Math.floor(ref.d*.38)):Math.max(5,Math.round(short*.025));
  const high=ref?Math.ceil(ref.d*.62):Math.round(short*.085);
  const cx=prior?prior.x*w:w/2,cy=prior?prior.y*h:yGoal*h;
  const recovering=!prior&&identity&&accept;
  const dx=prior?Math.min(w*.30,Math.max(46,prior.d*3.5)):w*(recovering ? .5 : .095);
  const dy=prior?Math.min(h*.205,Math.max(28,prior.d*2)):h*(recovering ? .25 : .115);
  let best=null,bestScore=0;
  function search(r,x0,x1,y0,y1,step){
   const offsets=ring(w,r),pad=Math.ceil(1.18*r)+1;
   const top=Math.max(pad,Math.floor(h*.49),Math.floor(y0)),bottom=Math.min(h-1-pad,y1);
   const left=Math.max(pad,Math.floor(x0)),right=Math.min(w-1-pad,x1);
   for(let y=top;y<=bottom;y+=step){
    for(let x=left;x<=right;x+=step){
     const shape=contrast(data,4*(y*w+x),offsets,strict);
     if(!shape)continue;
     const diff=ref?Math.max(Math.abs(ref.r-shape.r),Math.abs(ref.g-shape.g),Math.abs(ref.b-shape.b)):0;
     if(diff>85)continue;
     if(accept&&!accept(data,x,y,2*r))continue;
     // Prefer the outer circle over one bright panel inside it.
     const score=shape.score-diff*.044+(ref?-Math.abs(r*2/ref.d-1)*13:4*Math.log(Math.min(1.9,r/low)))
       -Math.hypot((x-cx)/dx,(y-cy)/dy)*(strict?2:4);
     if(score>bestScore){
      bestScore=score;
      best={...shape,x:x/w,y:y/h,d:2*r,size:Math.PI*r*r};
     }
    }
   }
  }
  // A one-pixel shift in a small ball can otherwise miss the whole rim.
  for(let r=low;r<=high;r+=r<14?1:2)search(r,cx-dx,cx+dx,cy-dy,cy+dy,strict&&!recovering&&r<=14?1:2);
  if(best){
   const x=Math.round(w*best.x),y=Math.round(h*best.y),r=best.d/2;
   for(let j=Math.max(low,r-1);j<=Math.min(high,r+1);j++)search(j,x-2,x+2,y-2,y+2,1);
  }
  return best;
 };
})();
