// A still ball is valid, especially in stop-and-go drills. Compare candidates
// with the same spot at setup, not with the preceding frame. Only keep this
// reference in memory for the current camera session.
function ballBackground(setup,w,h,ball){
 const cx=ball.x*w,cy=ball.y*h,diameter=ball.d||2*Math.sqrt(ball.size/Math.PI);
 return function matches(data,x,y,d){
  // The player covered the background at the starting position.
  if(Math.hypot(x-cx,y-cy)<diameter*.62)return true;
  const step=Math.max(1,Math.round(d/6));
  let changed=0,samples=0;
  for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
   if(dx*dx+dy*dy>5)continue;
   const i=Math.round(x)+dx*step,j=Math.round(y)+dy*step;
   if(i<0||i>=w||j<0||j>=h)continue;
   const k=4*(j*w+i);
   samples++;
   if(Math.max(Math.abs(data[k]-setup[k]),Math.abs(data[k+1]-setup[k+1]),Math.abs(data[k+2]-setup[k+2]))>36)changed++;
  }
  return changed>=samples*.36;
 };
}
