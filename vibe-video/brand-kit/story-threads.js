'use strict';

// Pull short passages from the owner's words. Only explicit names and formats
// become structured values; other notes remain direct quotations.
const storyThreads = (() => {
  const lenses = [
    {key:'direction', label:'Look and feel', topic:'The look', question:'Where have you felt that before? Take me there for a minute.', match:/\b(feels? like|look and feel|hand[- ](?:drawn|lettered|painted)|warm|playful|quiet|gritty|bold|polished|rustic|muted|cinematic|texture|want it to feel)\b/i},
    {key:'audience', label:'Who it’s for', topic:'The person', question:'Picture one of those people. What would they tell you over coffee that they probably wouldn’t put on a form?', match:/\b(?:my audience|our audience|people who|anyone who|families who|it['’]s for|we serve|I serve|I help|we help|(?:work|make|making|create|creating|series|show|podcast|videos?|reels?) for)\b/i},
    {key:'brandReferences', label:'Brand references', topic:'The reference', question:'If the name were covered up, what detail would still make you reach for it?', match:/\b(?:logo|packaging|label|brand I (?:like|love)|lettering on)\b/i},
    {key:'artReferences', label:'Art references', topic:'The image', question:'Where does your eye go first, and what keeps it there?', match:/\b(?:painting|woodcut|record sleeve|photograph|poster|watercolou?r|album cover|screen ?print)\b/i},
    {key:'action', label:'After watching', topic:'The invitation', question:'What would they need to see from you before they’d take that step?', match:/\b(?:after (?:they |people )?watch|(?:want|hope) (?:people|viewers|them|they|someone) (?:to |will )?(?:visit|call|join|book|try|watch|listen|find|sign|subscribe|come|feel|start|remember|see|go))\b/i}
  ];
  function read(text) {
    const sentences = text.trim().split(/(?<=[.!?])\s+|\n+/).map(s=>s.trim()).filter(Boolean);
    const notes = [];
    for (const lens of lenses) {
      const line = sentences.slice().reverse().find(s=>lens.match.test(s));
      if (line) notes.push({...lens, line, value:line});
    }
    for (const line of sentences.slice().reverse()) {
      const named = /\b(?:(?:(?:my|our) (?:show|brand|studio|podcast|business)|it)(?: is|['’]s) (?:called|named)|(?:I|we) call it)\s+(.+)/i.exec(line);
      const name = (named?.[1] || '').split(/[,;.!?]|\s+(?:and|because|for|which|but)\s+/i)[0].trim().replace(/^["“]+|["”]+$/g,'');
      if (name && name.split(/\s+/).length <= 8 && !notes.some(n=>n.key==='name')) notes.push({key:'name',label:'Working name',topic:'The name',question:'How did that name come about?',line,value:name});
    }
    const formats = {podcast:'longform',reel:'reel',testimonial:'testimonial'};
    const choices = new Map();
    for (const line of sentences) {
      const m = /\b(?:I['’]m|we['’]re|I am|we are) (?:making|recording|starting|launching|editing) (?:a |an |my |our )?(?:multi-camera |vertical |talking-head |event )?(podcast|reel|testimonial)\b/i.exec(line);
      if (m && !/\b(?:not|instead|rather|but|or)\b/i.test(line)) choices.set(formats[m[1].toLowerCase()], line);
    }
    if (choices.size===1) {
      const [value,line] = [...choices][0];
      notes.push({key:'skill',label:'First edit',topic:'The first cut',question:'Take me into the scene you’d want someone to see first.',line,value});
    }
    const anchor = sentences.find(s=>s.length>12) || text.trim();
    if (!notes.length && anchor) notes.push({key:'memory',topic:'That moment',question:'Which part of that story do you most want someone to understand?',line:anchor});
    return notes;
  }
  // A follow-up is an invitation about the latest answer. Only read() fills kit fields.
  function follow(latest, previous, asked) {
    const plain = latest.trim().replace(/[’‘]/g,"'");
    const lines = latest.trim().split(/(?<=[.!?])\s+|\n+/);
    const end = lines.at(-1);
    const note = (key,topic,question,line=end)=>({key,topic,question,line});
    const unused = key=>!asked.includes(key);
    if (/^(?:i'm done|that's (?:all|it)|let's (?:finish|wrap up)|done)[.! ]*$/i.test(plain)) {
      return note('finish','Your brief','What, if anything, would you change before you make your brief?','');
    }
    if (/\b(?:rather not (?:say|share|go into|talk)|(?:keep|leave) (?:that|this|it) private|skip (?:that|this)|change the subject)\b/i.test(plain) || /^pass[.! ]*$/i.test(plain)) {
      return note('pivot','Something you like','Let’s leave that there. Is there a logo, a book cover or a piece of art you keep coming back to?','');
    }
    if (/^(?:(?:honestly|hmm|well)[, ]+)?(?:i (?:don't know|have no idea)|(?:i'm )?(?:not sure|unsure))(?: yet)?[.! ]*$/i.test(plain)) {
      return unused('uncertain')
        ? note('uncertain','An easier place to start','Think of the last thing you saved because you liked how it looked. What was it?','')
        : note('open','Anything else','What would you like to leave me with?','');
    }
    const tension = lines.find(line=>/\b(?:torn between|on the other hand|at the same time|but (?:i|we|it|they|also|still|don.t|not|never|without))\b/i.test(line));
    if (tension && unused('choice')) return note('choice','What matters most','If those two pull you in different directions, which one do you want to protect?',tension);
    if (previous==='choice' && unused('cost')) return note('cost','Holding onto that','What would you be willing to give up to keep that part of it?');
    const borrowed = lines.find(line=>/\b(?:supposed to|expected (?:of me|of us|to look)|everyone (?:says|expects)|people (?:say|expect) (?:i|we|me|us))\b/i.test(line));
    if (borrowed && unused('taste')) return note('taste','Your own taste','If you took that expectation out of it for a minute, what would you choose for yourself?',borrowed);
    const quality = /\b(trustworthy|trust|honest|authentic|welcoming|welcome|safe|belonging|premium|accessible|professional)\b/i;
    const line = lines.find(s=>quality.test(s));
    if (line && unused('meaning')) {
      const word = line.match(quality)[0];
      return note('meaning','In your words','If I spent an hour with you, what would I see that would help me understand “'+word+'”?',line);
    }
    const scene = lines.find(line=>/\b(?:the (?:first|last) time|yesterday|I remember|one (?:morning|afternoon|night)|last (?:week|month|year))\b/i.test(line));
    if (scene && unused('scene')) return note('scene','Inside that moment','What happened right then that’s stayed with you?',scene);
    if (['meaning','audience','memory','scene'].includes(previous) && unused('notice')) {
      return note('notice','Stay with that moment','What would the person on the other side of that moment notice first?');
    }
    if (['artReferences','brandReferences','reference','direction','uncertain','pivot'].includes(previous) && unused('keep')) {
      return note('keep','Your own taste','What part of that would you still choose if nobody else got a vote?');
    }
    if (['notice','cost','keep','taste','action'].includes(previous) && unused('proof')) {
      return note('proof','The first cut','Picture the first few seconds of your video. What could we show that would let someone see what you mean?');
    }
    if (previous==='proof') return note('check','Before we wrap','When you picture that cut, what still feels a little off?', '');
    if (previous==='check' && unused('change')) return note('change','One change','What’s the first thing you’d change to make it feel like yours?');
    return null;
  }
  return {read, follow};
})();
