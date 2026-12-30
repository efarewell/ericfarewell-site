const tips={
 basketball:['Let the ball travel past the far edge of the marker.','Try the same width on both sides. Notice which crossing feels easier.','Give yourself one slow crossing before you pick up the pace.'],
 soccer:['Roll the ball through the gate and bring it back under control.','Keep the next touch close enough to change direction.','Choose one gate to look up after. Then find the ball again.']
};
let index=0;
function say(line,read=false){
 $('message').textContent=line;
 if(read&&!PracticeCoach.active()){
  PracticeCoach.unlock();PracticeCoach.tell(line,'tip',true);
 }
}
function offer(read=false){
 const plan=PracticeMotion.plan(activeDrill().id,sport);const line=[plan[2],plan[3],...tips[sport]][index++%5];
 say($('voice').value==='playful'?'Try this with me. '+line:line,read);
}
$('hint').onclick=()=>offer(true);
$('voice').onchange=()=>{if($('voice').value==='quiet')say('Sound off. Ask for a written cue whenever you like.');else offer();};
$('choose').onclick=()=>$('practice').scrollIntoView();
$('again').onclick=()=>{const last=practiceHistory.find(r=>r.id===lastId);$(last?.trace?.localFile?'ballFile':last?.camera?'camera':'guided').click();};
for(const name of Object.keys(sports))$(name).addEventListener('click',()=>{index=0;if($('voice').value!=='quiet')offer();});
new MutationObserver(()=>{
 if($('result').hidden)return;
 const item=practiceHistory.find(r=>r.id===lastId);if(!item)return;
 $('figures').replaceChildren();
 const stats=item.camera?[[item.attempts,'Crossings'],[item.attempts?Math.round(100*item.hits/item.attempts)+'%':'—','On target'],[item.coverage+'%','Tracking coverage']]:[[item.seconds+'s','Time practiced']];
 if(item.pattern)stats.unshift([item.pattern.count,item.pattern.label]);
 if(item.touches?.observed>=3)stats.push([item.touches.count,'Estimated touches']);
 if(item.bpm)stats.push([item.bpm+' BPM','Selected tempo']);
 if(item.interval && item.focus==='rhythm')stats.push([item.interval.toFixed(2)+'s','Mean crossing interval']);
 for(const [value,label] of stats){const cell=document.createElement('div'),number=document.createElement('strong'),caption=document.createElement('small');number.textContent=value;caption.textContent=label;cell.append(number,caption);$('figures').append(cell);}
 updateReminder();
 const feedback=item.pattern&&item.coverage>=75&&item.attempts>0&&!item.pattern.count?PracticeMotion.plan(item.drill,item.sport)[2]:!item.camera?'What did you notice when you changed sides?':item.coverage<75?'I lost sight of part of that round. Let’s bring the markers into better light.':!item.attempts?'Start inside one gate and travel all the way to the other.':item.hits===item.attempts?'Every observed crossing landed in the gate. Want to try it again and see how it feels?':item.hits+' of '+item.attempts+' observed crossings reached the target. Try the same width with a slower first move.';
 $('debrief').textContent=$('voice').value==='quiet'?'':feedback;
 if($('voice').value!=='quiet')say(feedback);
 $('result').scrollIntoView();
}).observe($('result'),{attributes:true,attributeFilter:['hidden']});

function updateReminder(){
 const last=practiceHistory.find(r=>r.sport===sport && r.cue);
 $('reuse').hidden=!last;
 if(last){$('reuse').textContent='Use last cue · '+last.cue;$('reuse').onclick=()=>{$('cue').value=last.cue;};}
}
$('focus').onchange=()=>say({control:'Pick one spot inside each gate. Send the ball there.',rhythm:'Pick a beat you can keep. Try a few slow crossings before you speed up.',recall:'Choose your own rhythm. I’ll keep the count.'}[$('focus').value]);
for(const name of Object.keys(sports))$(name).addEventListener('click',updateReminder);
new MutationObserver(()=>{$('focus').disabled=$('camera').disabled;$('cue').disabled=$('camera').disabled;$('reuse').disabled=$('camera').disabled;}).observe($('camera'),{attributes:true,attributeFilter:['disabled']});
updateReminder();
