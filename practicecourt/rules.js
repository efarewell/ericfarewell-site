function scoreFrame(g,p,t){
  g.frames++;
  // A fast bounce can blur for a few frames. Never score a missing position
  // or assume that a player switched sides during a longer loss.
  if(g.autoBall && g.lastSeen!=null && t-g.lastSeen>180){
    g.side=null;g.pending=null;g.lastCross=null;g.arrival=null;
  }
  if(!p){
    if(!g.autoBall){g.side=null;g.lastCross=null;}
    g.pending=null;return;
  }
  g.lastSeen=t;
  g.seen++;
  const side=p.x<g.edge?'left':p.x>1-g.edge?'right':null;
  const inGate=Math.abs(p.y-g.y)<=g.height;
  if(!side){g.pending=null;g.arrival=null;return;}
  // The ball can rise into the gate just after it reaches the opposite side.
  if(g.autoBall && g.arrival && side===g.side && t-g.arrival.t<=300 && !g.arrival.hit && inGate){
    g.arrival.hit=true;g.hits++;
  }
  if(g.pending!==side){g.pending=side;g.since=t;g.entered=inGate;return;}
  if(g.autoBall && inGate)g.entered=true;
  if(t-g.since<60 || side===g.side)return;
  if(g.side){
    const hit=g.autoBall?g.entered:inGate;
    g.arrival={t,side,hit};
    if(g.events)g.events.push(g.arrival);
    if(g.lastCross!=null)g.times.push(t-g.lastCross);
    g.lastCross=t;g.attempts++;
    if(hit)g.hits++;
  }
  g.side=side;
}
