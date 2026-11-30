'use strict';

// Pull short passages from the owner's words. Only explicit names and formats
// become structured values; other notes remain direct quotations.
const storyThreads = (() => {
  const lenses = [
    {key:'direction', label:'Look and feel', topic:'The look', question:'Where have you seen something that gets that feeling right?', match:/\b(feels? like|look and feel|hand[- ](?:drawn|lettered|painted)|warm|playful|quiet|gritty|bold|polished|rustic|muted|cinematic|texture|want it to feel)\b/i},
    {key:'audience', label:'Who it’s for', topic:'The person', question:'Picture one of those people. What’s happening in their life when they find you?', match:/\b(?:my audience|our audience|people who|anyone who|families who|it['’]s for|we serve|I serve|I help|we help|(?:work|make|making|create|creating|series|show|podcast|videos?|reels?) for)\b/i},
    {key:'brandReferences', label:'Brand references', topic:'The reference', question:'What’s the detail in that reference you’d want someone to recognize in your own work?', match:/\b(?:logo|packaging|label|brand I (?:like|love)|lettering on)\b/i},
    {key:'artReferences', label:'Art references', topic:'The image', question:'If you could borrow one quality from that piece, which would you keep?', match:/\b(?:painting|woodcut|record sleeve|photograph|poster|watercolou?r|album cover|screen ?print)\b/i},
    {key:'action', label:'After watching', topic:'The invitation', question:'What would make taking that next step feel natural to them?', match:/\b(?:after (?:they |people )?watch|(?:want|hope) (?:people|viewers|them|they|someone) (?:to |will )?(?:visit|call|join|book|try|watch|listen|find|sign|subscribe|come|feel|start|remember|see|go))\b/i}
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
    if (!notes.length && anchor) notes.push({key:'memory',topic:'That moment',question:'Take me back to the moment that made you want to do this. What happened?',line:anchor});
    return notes;
  }
  return {read};
})();
