const by=id=>document.getElementById(id);
const area=by("area");
const guidance=["","Leave the pillars and headliner intact. Ask a technician to separate a call audio fault from a physical vibration.","Leave dash trim, vents and electronics alone. Note fan settings and temperature for a technician.","Do not pad or adjust a seat or latch. If a seat or belt may be insecure, do not drive. Contact service.","Only remove loose belongings while parked. Keep latch, stops and powered trim untouched.","Try emptying one bin while parked. Secure loose items before any drive.","Note road surface and speed. A seal kit may miss the cause.","Do not road test. Get to safety and contact service or roadside assistance.","Leave the trim intact. Ask a technician for help isolating the sound."];
const advise=()=>by("alert").textContent=guidance[area.selectedIndex];
area.onchange=advise;
by('car').onchange=()=>by('year').min=by('car').value==="Model Y"?2020:2012;
by('when').oninput=()=>by("when").setCustomValidity("");
by('entry').onsubmit=e=>{
e.preventDefault();let value=id=>by(id).value.trim();if(!value("when")){by("when").setCustomValidity("Please describe the sound.");by("when").reportValidity();return}
advise();by("result").textContent=[value("year")+" Tesla "+value("car")+"  /  "+new Date().toLocaleDateString(),"Heard near "+area.value.toLowerCase()+". Source unconfirmed.",value("when"),value("what")?"Comparison or prior work\n"+value("what"):"Comparison pending.","Next step\n"+by("alert").textContent,"Service request\nPlease document the cause if found and confirm any estimate with me before replacing parts."].join("\n\n");
by("msg").textContent="";by("entry").hidden=true;by("entry").style.display="none";by("out").hidden=false;by("ready").focus();by("out").scrollIntoView({block:"center"})};
by("edit").onclick=()=>{by("entry").hidden=false;by("entry").style.display="";by("out").hidden=true;by("car").focus()};
by("save").onclick=()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([by("result").textContent],{type:"text/plain;charset=utf-8"}));a.download="Cabin-note-"+by("year").value+".txt";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)};
by("copy").onclick=async()=>{try{await navigator.clipboard.writeText(by("result").textContent);by("msg").textContent="Copied to clipboard."}catch{const r=document.createRange();r.selectNodeContents(by('result'));getSelection().removeAllRanges();getSelection().addRange(r);by("msg").textContent="Text selected. Use your device’s Copy command."}};
by("print").onclick=()=>window.print();
