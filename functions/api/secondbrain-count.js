// No account or arbitrary browser fields are forwarded. The tools service assigns
// an independent event ID and time. Nothing links one action to another.
const events = new Map([
  ['prompt', 'tool_milestone_reached'],
  ['kit', 'tool_milestone_reached'],
  ['guide', 'tool_milestone_reached'],
  ['first_save', 'tool_activated'],
  ['probe', 'tool_milestone_reached'] // excluded from all reports
]);
const origins = new Set(['https://ericfarewell.com','https://www.ericfarewell.com']);
const reply = status => new Response(null,{status,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex'}});
export async function onRequest({request}) {
  if (request.method !== 'POST') return reply(405);
  const url = new URL(request.url);
  const h = request.headers;
  if (!origins.has(url.origin) || h.get('Origin') !== url.origin ||
      (h.has('Sec-Fetch-Site') && h.get('Sec-Fetch-Site') !== 'same-origin') ||
      h.has('cookie') || h.has('authorization') || h.get('X-Second-Brain') !== '1') return reply(403);
  if (url.search || !/^text\/plain(;.*)?$/i.test(h.get('content-type')||'') ||
      !/^([1-9]|1[0-2])$/.test(h.get('content-length')||'')) return reply(400);
  const action = await request.text();
  const eventName = events.get(action);
  if (!eventName) return reply(400);
  if (action !== 'first_save' && (h.get('Sec-GPC')==='1' || h.get('DNT')==='1')) return reply(409);
  try {
    const result = await fetch('https://royals-time-audit.ericfarewell.chatgpt.site/api/journey/event', {
      method:'POST', redirect:'manual',
      headers:{'Content-Type':'application/json',Origin:'https://ericfarewell.com','X-Forwarded-Host':'ericfarewell.com','X-Forwarded-Proto':'https'},
      body:JSON.stringify({eventName,toolId:'paper-plane',source:'sb1_'+action})
    });
    const response=reply(result.status===204 ? 204 : 503);
    if(action==='probe')response.headers.set('X-Count-Status',String(result.status));
    return response;
  } catch { return reply(503) }
}
