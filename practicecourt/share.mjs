const $=id=>document.getElementById(id),chunk=1048576;
const params=new URLSearchParams(location.hash.slice(1)),owner=params.has('owner');
$('key').value=params.get('owner')||params.get('invite')||'';
const storageKey='pc.contributor.v1';
if(owner){$('return').hidden=true}
else{
 try{$('key').value||=localStorage.getItem(storageKey)||''}catch{}
 if($('key').value)$('return').querySelector('summary').textContent='My private return code';
}
if(location.hash)history.replaceState(null,'',location.pathname);
if(owner){$('title').textContent='Private inbox';$('send').hidden=true;$('owner').hidden=false}
const status=s=>$('status').textContent=s;
const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
$('copy').onclick=async()=>{
 if(!$('key').value)return status('Submit your first clip to get a return code.');
 try{await navigator.clipboard.writeText($('key').value);status('Private code copied. Save it somewhere safe.')}
 catch{status('Copy the code manually.');$('key').type='text';$('key').select()}
};
let url;
const terms='alpha-2026-12-15';
function resetConsent(){
 $('agree').checked=false;$('sport').value=$('focus').value='';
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
  try{r=await fetch('/practicecourt/intake/'+path+(owner?'?slot='+$('slot').value:''),{...opts,credentials:'omit',redirect:'error',headers:{...opts.headers,Authorization:'Bearer '+key},signal:AbortSignal.timeout(45000)})}catch{}
  if(r?.ok)return r;
  if(r&&r.status<500)throw Error(({400:'Check the code and file.',401:'Enter your access code.',403:'Check your private code or reopen your original link.',410:'The free alpha is full. You can still practice locally.',409:'An earlier submission has different permissions or labels. Contact Eric with your receipt.',413:'Trim the clip to 64 MiB or less.',415:'Export your video as MP4 and try again.',429:'Upload or signup limit reached. Try again later or contact Eric.'})[r.status]||'Could not confirm the transfer. Try again.');
  await new Promise(resolve=>setTimeout(resolve,800*(i+1)));
 }
 throw Error('Connection interrupted. Retry with the same file.');
}
async function run(fn){
 const controls=document.querySelectorAll('button,input,select');controls.forEach(c=>c.disabled=true);
 status('Connecting…');$('meter').hidden=false;$('meter').value=0;
 try{await fn()}catch(e){status(e.message)}finally{controls.forEach(c=>c.disabled=false);$('meter').hidden=true}
}
$('submit').onclick=()=>run(async()=>{
 const f=$('file').files[0];
 if(!f||f.size<16||f.size>64*chunk||!/[.](mov|mp4|webm)$/i.test(f.name))throw Error('Choose an MP4, MOV or WebM up to 64 MiB.');
 if(!$('agree').checked)throw Error('Review the consent box before sending.');
 const training=true;
 if(training&&(!$('sport').value||!$('focus').value))throw Error('Choose a sport and practice focus.');
 const labels=training?{'x-terms':terms,'x-sport':$('sport').value,'x-focus':$('focus').value}:{};
 const id=await hash(await f.arrayBuffer()),total=Math.ceil(f.size/chunk);
 if(!$('key').value.trim()){
  $('key').value=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll('+','-').replaceAll('/','_').slice(0,43);
 }
 const joined=await (await api('join',{method:'POST',headers:{'x-terms':terms,'x-public':'adult-training'}})).json();
 if(joined.version!==terms)throw Error('Reload to review the latest terms.');
 $('return').querySelector('summary').textContent='My private return code';
 try{localStorage.setItem(storageKey,$('key').value.trim())}catch{$('return').open=true}
 $('submit').textContent='Send clip for training';
 let n=0,row;
 while(n<total){
  status('Sending part '+(n+1)+' of '+total+'…');
  const body=await f.slice(n*chunk,(n+1)*chunk).arrayBuffer();
  row=await (await api('part/'+id+'/'+n,{method:'PUT',body,headers:{...labels,'x-size':String(f.size),'x-consent':'adult-own-v1','x-digest':await hash(body)}})).json();
  if(row.total!==total||!Number.isInteger(row.received)||row.received<=n||row.received>total)throw Error('Transfer unconfirmed. Retry.');
  n=row.received;$('meter').value=n/total;
 }
 if((row.version===terms)!==training)throw Error('Consent could not be verified. Contact Eric.');
 status('You’re in the alpha. '+'Received in Eric’s inbox. Receipt '+id.slice(0,12)+'. Expires '+new Date(row.expires).toLocaleString()+'.');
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
  const line=document.createElement('p');line.textContent=(row.version?'Training allowed · '+row.sport+' · '+row.focus+' · ':'Private review only · ')+row.id.slice(0,12)+' · '+(row.size/chunk).toFixed(1)+' MiB · expires '+new Date(row.expires).toLocaleString()+' ';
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
$('slot').onchange=()=>run(list);
async function refresh(){
 const active=await (await api('members')).json();
 const old=$('slot').value;
 $('slot').replaceChildren(...[...new Set(['1',...active])].map(n=>new Option('Contributor '+n,n)));
 $('slot').value=old;await list();
}
$('refresh').onclick=()=>run(refresh);
if(owner&&$('key').value)run(refresh);

$('loading').hidden=true;
$('send').hidden=owner;
