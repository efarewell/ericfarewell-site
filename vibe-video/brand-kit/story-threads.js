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
      let line;
      for (const sentence of sentences) {
        if (lens.match.test(sentence)) line = sentence;
        else if (lens.key==='direction' && line && /^(?:not quite[,.]?\s*)?more like\b/i.test(sentence)) {
          line = sentence;
        }
      }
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
  // Quote a comparison the visitor actually made. Long or ambiguous phrases
  // still work as ordinary story notes, without being inserted into a question.
  function comparison(text) {
    const match = /\b(?:want (?:it|this|the brand|my work) to (?:feel|look|sound) like|reminds me of|more like)\s+([^.!?;\n]+)/i.exec(text);
    if (!match) return '';
    const phrase = match[1].split(/,|\s+(?:because|except|but|than)\s+/i)[0].trim();
    return phrase.length <= 58 && !/[“”"<>]/.test(phrase) ? phrase : '';
  }

  // A follow-up is an invitation about the latest answer. Only read() fills kit fields.
  function follow(latest, previous, asked, imageLine = '') {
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
    if (previous==='permission') {
      if (/^(?:no(?:[, ]+thanks)?|nah|nope|not (?:today|now|really)|i.d rather not)[.! ]*$/i.test(plain)) {
        return note('pivot','Another direction','Sure. Which part of the work would you rather talk about?','');
      }
      if (/^(?:(?:yes|yeah|yep|sure|okay|ok|absolutely|of course)(?:[, ]+(?:go ahead|please do))?|go ahead|please do|let.s try it)[.!, ]*$/i.test(plain)) {
        return note('taste','Your call','If you could set that expectation down for one draft, what would you try?','');
      }
    }
    const correction = /^(?:no[, ]+(?:that.s not|i mean)|(?:actually[, ]+)?(?:that.s not (?:quite |really )?(?:it|what i meant)|not quite|what i (?:really )?meant was|let me (?:say that differently|start (?:over|again))))\b/i.test(plain);
    if (correction && !comparison(latest)) {
      return note('clarify','In your words',lines.length===1 && plain.split(/\s+/).length<=7
        ? 'Where did I miss it?' : 'Which part of what you just said should I carry into the brief?',end);
    }
    const shift = lines.find(line=>/\b(?:used to|changed my mind|stopped trying|no longer|finally realized|finally realised)\b/i.test(line));
    if (shift && unused('shift')) return note('shift','What changed','What changed for you there?',shift);
    const borrowed = lines.find(line=>/\b(?:supposed to|expected (?:of me|of us|to look)|everyone (?:says|expects)|people (?:say|expect) (?:i|we|me|us)|keep telling (?:me|us))\b/i.test(line));
    if (borrowed && unused('permission')) return note('permission','A different angle','Can I push on that expectation a little?',borrowed);
    const tension = lines.find(line=>/\b(?:torn between|on the other hand|at the same time|but (?:i|we|it|they|also|still|don.t|not|never|without))\b/i.test(line));
    if (tension && unused('choice')) return note('choice','What matters most','What would it look like if you could keep both?',tension);
    if (previous==='choice' && unused('experiment')) {
      return note('experiment','Try it on','How could you tell, looking at a first cut, whether that worked?');
    }
    const unwanted = lines.find(line=>/\b(?:don['’]t|do not|never) want (?:it|this|the brand|my work) to (?:feel|look|sound) like\b/i.test(line));
    if (unwanted && unused('avoid')) return note('avoid','What feels off','What gives it that feeling for you?',unwanted);
    const image = lines.find(line=>line!==unwanted && comparison(line));
    if (image && (unused('image') || correction)) {
      return note('image','That image','What is it about “'+comparison(image)+'” that feels right to you?',image);
    }
    if (previous==='image') return note('imagePerson','Who comes to mind','Who would you love to give that feeling to?');
    if (previous==='imagePerson' && comparison(imageLine)) {
      return note('proof','The first cut','Think back to “'+comparison(imageLine)+'”. What would you put on screen so that person could feel it?');
    }
    if (previous==='avoid') return note('change','One change','What would you put in its place?');
    if (previous==='shift') return note('changeDetail','What you see now','What do you notice in your work now that you used to walk right past?');
    const quality = /\b(trustworthy|trust|honest|authentic|welcoming|welcome|safe|belonging|premium|accessible|professional)\b/i;
    const line = lines.find(s=>quality.test(s));
    if (line && unused('meaning')) {
      const word = line.match(quality)[0];
      return note('meaning','In your words','If I spent an hour with you, what would I see that would help me understand “'+word+'”?',line);
    }
    const scene = lines.find(line=>/\b(?:the (?:first|last) time|yesterday|I remember|one (?:morning|afternoon|night)|last (?:week|month|year))\b/i.test(line));
    if (scene && unused('scene')) return note('scene','Inside that moment','What happened right then that’s stayed with you?',scene);
    if (['meaning','audience','memory','scene'].includes(previous) && unused('notice')) {
      return note('notice','Stay with that moment','If I’d been there, what would I have noticed first?');
    }
    if (['artReferences','brandReferences','reference','direction','uncertain','pivot'].includes(previous) && unused('keep')) {
      return note('keep','Your own taste','What part of that would you still choose if nobody else got a vote?');
    }
    if (['notice','cost','keep','taste','action','experiment','clarify','changeDetail'].includes(previous) && unused('proof')) {
      return note('proof','The first cut','Picture the first few seconds of your video. What could we show that would let someone see what you mean?');
    }
    if (previous==='proof') return note('check','Before we wrap','When you picture that cut, what still feels a little off?', '');
    if (previous==='check' && unused('change')) return note('change','One change','What’s the first thing you’d change to make it feel like yours?');
    return null;
  }
  return {read, follow};
})();
