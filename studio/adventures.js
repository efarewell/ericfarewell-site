'use strict';

// Use the maintained eric-voice skill for studio teaching. The sample answers below are fictional.
const contextKeys = ['who', 'work', 'audience', 'values', 'wish', 'why'];
const adventures = {
  self: {
    name: 'Something for me',
    headings: ['A little about you.', 'What matters here?', 'What would you love to make room for?'],
    questions: ['Who are you, in the parts of your life that matter here?', 'What do you spend your days doing?',
      'Who else, if anyone, would you like to bring along?', 'What’s important to you about this?',
      'What would you love to bring into the world, even just for yourself?', 'Why does that matter to you?'],
    example: ['I’m a gardener with a small balcony.', 'I spend weekdays at a desk and weekends growing things.',
      'Mostly me. Sometimes my neighbor comes over for coffee.', 'I like noticing small changes.',
      'A pocket guide to the first signs of spring on my block.', 'I’d like that walk home to feel like part of my day again.'],
    purpose: 'A hobby, a half-finished idea, or something you miss doing will do. Pick one part of your life to play with today.',
    lens: 'Take a moment for yourself. What small thing would be worth remembering from today?',
    noteName: 'A field note', noteHelp: 'Leave yourself a small record of something worth remembering.',
    noteStarts: ['I want to remember this.', 'A detail to look for when I come back.'],
    noteGoal: 'a short field note for my future self'
  },
  person: {
    name: 'Someone I care about',
    headings: ['Who came to mind?', 'What matters to them?', 'What would you love to make possible?'],
    questions: ['Who is this person to you?', 'What do they do with their days?',
      'Who do they look after, work with, or serve?', 'What do they care about enough to bring up in conversation?',
      'What would you love to help them make, feel, or do?', 'Why does that matter to them, or to you?'],
    example: ['My friend who just moved into the neighborhood.', 'She teaches and walks home after school.',
      'Her students and the families she’s getting to know.', 'She likes finding places she can get to on foot.',
      'A little welcome guide she can explore in an afternoon.', 'I want her to have somewhere familiar to go on a hard day.'],
    purpose: 'Someone’s name can stay private. A detail about what they love usually gives us more to work with.',
    lens: 'Walk, sit, or look at the photograph with that person in mind. What would you point out if they were beside you?',
    noteName: 'A note for them', noteHelp: 'Write a few lines for the person who came to mind.',
    noteStarts: ['I thought of you when I saw this.', 'There’s something I’d show you if you were here.'],
    noteGoal: 'a short personal note for someone I care about'
  },
  project: {
    name: 'A business or an idea',
    headings: ['What are you building?', 'Who is it for?', 'What could it make possible?'],
    questions: ['What’s the business or idea, and where do you fit in?', 'What does it do, or what could it do?',
      'Who would it serve? Picture one person who might use it.', 'What matters most to you about how they’re treated?',
      'What would you love to bring into the world through this idea?', 'Why is that worth doing for you or for them?'],
    example: ['I’m sketching out a repair café.', 'Neighbors could fix small things together on Saturday mornings.',
      'Someone with a broken lamp and no idea where to start.', 'Nobody should feel foolish for asking how something works.',
      'A first visit that feels easy enough to try.', 'Knowing how to fix one thing can make the next thing less intimidating.'],
    purpose: 'An idea can still be rough. Start with the person it might help and what an ordinary day looks like for them.',
    lens: 'Look at a place somebody enters for the first time. What detail would help them feel their way in? The photograph works too.',
    noteName: 'A welcome note', noteHelp: 'Give someone a first glimpse of what this idea is for.',
    noteStarts: ['If this is your first visit, start here.', 'Here’s the detail I’d show someone at the door.'],
    noteGoal: 'a short welcome note for someone discovering a business or idea'
  }
};

function contextRows(brief) {
  if (!brief || !Object.hasOwn(adventures, brief.path)) return [];
  const route = adventures[brief.path];
  return contextKeys.flatMap((key, index) => {
    const answer = brief[key];
    return typeof answer === 'string' && answer.trim() ? [[route.questions[index], answer.trim()]] : [];
  });
}

function contextText(brief) {
  return [adventures[brief.path].name, ...contextRows(brief).map(([question, answer]) => question + '\n' + answer)].join('\n\n');
}
