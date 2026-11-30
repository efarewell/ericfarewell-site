import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source = readFileSync(new URL('../vibe-video/brand-kit/story-threads.js', import.meta.url), 'utf8');
const {follow, read} = runInNewContext(source + '\nstoryThreads');

test('a value leads to evidence the owner can put on screen', () => {
  const words = 'I want people to feel welcome.';
  const first = follow(words, undefined, []);
  assert.equal(first.key, 'meaning');
  assert.equal(first.line, words);
  assert.match(first.question, /“welcome”/);
  assert.equal(follow('I pull up a spare chair.', 'meaning', ['meaning']).key, 'notice');
  assert.equal(follow('There is already a place for them.', 'notice', ['meaning','notice']).key, 'proof');
  assert(!read(words).some(note => note.value === first.question));
});

test('two wishes can coexist and the owner can test the result', () => {
  const choice = follow('I want it polished, but I still want to see the pencil marks.', '', []);
  assert.equal(choice.key, 'choice');
  assert.match(choice.question, /keep both/);
  assert.equal(follow('Clean type over the pencil marks.', 'choice', ['choice']).key, 'experiment');
  assert.equal(follow('I can still see how it was drawn.', 'experiment', ['choice','experiment']).key, 'proof');
});

test('a change of subject, uncertainty and a request to finish take different paths', () => {
  assert.equal(follow('I’d rather not share.', 'choice', ['choice']).key, 'pivot');
  assert.equal(follow('I’m not sure.', 'choice', ['choice']).key, 'uncertain');
  assert.equal(follow('I don’t know.', 'uncertain', ['uncertain']).key, 'open');
  assert.equal(follow('That’s it.', 'cost', ['cost']).key, 'finish');
  assert.equal(follow('That’s it. I want the green one.', 'cost', ['cost']).key, 'proof');
  assert.equal(follow('My old record sleeve.', 'pivot', ['pivot']).key, 'keep');
});

test('an image comes back when the visitor gets to the first frame', () => {
  const words = 'I want it to feel like a borrowed jacket.';
  const image = follow(words, undefined, []);
  assert.match(image.question, /“a borrowed jacket”/);
  assert.equal(follow('Somebody left it out for me.', 'image', ['image']).key, 'imagePerson');
  assert.match(follow('The new kid.', 'imagePerson', ['image','imagePerson'], image.line).question, /borrowed jacket/);
  assert.equal(follow('I don’t want it to feel like a waiting room.', '', []).key, 'avoid');
});

test('permission, a substantive reply, a correction and a pass take different paths', () => {
  assert.equal(follow('Everyone says I need a gold logo.', '', []).key, 'permission');
  assert.equal(follow('Sure, go ahead.', 'permission', ['permission']).key, 'taste');
  assert.equal(follow('No thanks.', 'permission', ['permission']).key, 'pivot');
  assert.equal(follow('Yes, but I want blue.', 'permission', ['permission']).key, 'choice');
  assert.equal(follow('Not quite.', 'image', ['image']).key, 'clarify');
  assert.match(follow('Not quite. More like a warm coat.', 'image', ['image']).question, /warm coat/);
  const revised = read('I want it to feel like a meeting room.\n\nNot quite. More like a workbench.');
  assert.equal(revised.find(note=>note.key==='direction').value, 'More like a workbench.');
  assert.equal(follow('I used to hide all my brush marks.', '', []).key, 'shift');
});
