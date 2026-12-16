const $=id=>document.getElementById(id),chunk=1048576;
const params=new URLSearchParams(location.hash.slice(1)),owner=params.has('owner');
$('key').value=params.get('owner')||params.get('invite')||'';
if(location.hash)history.replaceState(null,'',location.pathname);
if(owner){$('title').textContent='Private inbox';$('send').hidden=true;$('owner').hidden=false}
const status=s=>$('status').textContent=s;
const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
let url;
$('train').onchange=()=>{$('labels').hidden=!$('train').checked};
function resetConsent(){
 $('agree').checked=$('train').checked=false;$('labels').hidden=true;$('sport').value=$('focus').value='';
}
resetConsent();
$('file').onchange=()=>{
 if(url)URL.revokeObjectURL(url);
 const f=$('file').files[0];$('preview').hidden=true;resetConsent();status('');
 if(!f)return;
 if(!f.size||f.size>64*chunk)return status('Choose a nonempty clip up to 64 MiB.');
 $('preview').src=url=URL.createObjectURL(f);$('preview').hidden=false;
};
async function api(path,opts={}){
 const key=$('key').value.trim();
 if(!/^[\w-]{43}$/.test(key))throw Error('Enter your private access code.');
 for(let i=0;i<3;i++){
  let r;
  try{r=await fetch('/practicecourt/intake/'+path,{...opts,credentials:'omit',redirect:'error',headers:{...opts.headers,Authorization:'Bearer '+key},signal:AbortSignal.timeout(45000)})}catch{}
  if(r?.ok)return r;
  if(r&&r.status<500)throw Error(({400:'Check the code and file.',401:'Enter your access code.',403:'Check your access code or ask Eric for a new invitation.',409:'This file already has a different consent choice. Use the original settings or contact Eric.',413:'Trim the clip to 64 MiB or less.',415:'Export your video as MP4 and try again.',429:'The inbox is full. Contact Eric.'})[r.status]||'Could not confirm the transfer. Try again.');
  await new Promise(resolve=>setTimeout(resolve,800*(i+1)));
 }
 throw Error('Connection interrupted. Retry with the same file.');
}
async function run(fn){
 const controls=document.querySelectorAll('button,input');controls.forEach(c=>c.disabled=true);
 status('Connecting…');$('meter').hidden=false;$('meter').value=0;
 try{await fn()}catch(e){status(e.message)}finally{controls.forEach(c=>c.disabled=false);$('meter').hidden=true}
}
$('submit').onclick=()=>run(async()=>{
 const f=$('file').files[0];
 if(!f||f.size<16||f.size>64*chunk||!/[.](mov|mp4|webm)$/i.test(f.name))throw Error('Choose an MP4, MOV or WebM up to 64 MiB.');
 if(!$('agree').checked)throw Error('Review the consent box before sending.');
 const training=$('train').checked;
 if(training&&(!$('sport').value||!$('focus').value))throw Error('Choose a sport and practice focus.');
 const labels=training?{'x-training':'movement-v1','x-sport':$('sport').value,'x-focus':$('focus').value}:{};
 const id=await hash(await f.arrayBuffer()),total=Math.ceil(f.size/chunk);
 let n=0,row;
 while(n<total){
  status('Sending part '+(n+1)+' of '+total+'…');
  const body=await f.slice(n*chunk,(n+1)*chunk).arrayBuffer();
  row=await (await api('part/'+id+'/'+n,{method:'PUT',body,headers:{...labels,'x-size':String(f.size),'x-consent':'adult-own-v1','x-digest':await hash(body)}})).json();
  if(row.total!==total||!Number.isInteger(row.received)||row.received<=n||row.received>total)throw Error('Transfer unconfirmed. Retry.');
  n=row.received;$('meter').value=n/total;
 }
 if((row.version==='movement-v1')!==training)throw Error('Consent could not be verified. Contact Eric.');
 status((training?'Model training allowed. ':'Private review only. ')+'Received in Eric’s inbox. Receipt '+id.slice(0,12)+'. Expires '+new Date(row.expires).toLocaleString()+'.');
 resetConsent();
});
$('withdraw').onclick=()=>run(async()=>{
 const f=$('file').files[0];
 if(!f||f.size>64*chunk)throw Error('Select the original video first.');
 if(!confirm('Withdraw consent and delete this training clip from the server?'))return;
 await api('withdraw/'+await hash(await f.arrayBuffer()),{method:'DELETE'});
 resetConsent();status('Training permission withdrawn. Server copy deleted.');
});
async function list(){
 const rows=await (await api('list')).json();$('items').replaceChildren();
 status(rows.length+' completed clips');
 for(const row of rows){
  const line=document.createElement('p');line.textContent=(row.version==='movement-v1'?'Training allowed · '+row.sport+' · '+row.focus+' · ':'Private review only · ')+row.id.slice(0,12)+' · '+(row.size/chunk).toFixed(1)+' MiB · expires '+new Date(row.expires).toLocaleString()+' ';
  const button=(label,fn)=>{const b=document.createElement('button');b.textContent=label;b.onclick=()=>run(fn);line.append(b)};
  button('Download',async()=>{
   const parts=[];
   for(let n=0;n<row.total;n++){parts.push(await (await api('part/'+row.id+'/'+n)).arrayBuffer());$('meter').value=(n+1)/row.total}
   const blob=new Blob(parts,{type:'application/octet-stream'});
   if(blob.size!==row.size||await hash(await blob.arrayBuffer())!==row.id)throw Error('Integrity check failed. Keep the inbox copy.');
   const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='practice-'+row.id.slice(0,12)+'.'+row.ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);status('File verified. Check your downloads.');
  });
  button('Delete',async()=>{if(confirm('Delete this inbox copy permanently?'))await api('clip/'+row.id,{method:'DELETE'});await list()});
  $('items').append(line);
 }
}
$('refresh').onclick=()=>run(list);
if(owner&&$('key').value)run(list);
