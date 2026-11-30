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

test('a real choice leads to its cost, then to a visible decision', () => {
  const choice = follow('I want it polished, but I still want to see the pencil marks.', '', []);
  assert.equal(choice.key, 'choice');
  assert.equal(follow('The pencil marks.', 'choice', ['choice']).key, 'cost');
  assert.equal(follow('I can live with a rough edge.', 'cost', ['choice','cost']).key, 'proof');
});

test('a change of subject, uncertainty and a request to finish take different paths', () => {
  assert.equal(follow('I’d rather not share.', 'choice', ['choice']).key, 'pivot');
  assert.equal(follow('I’m not sure.', 'choice', ['choice']).key, 'uncertain');
  assert.equal(follow('I don’t know.', 'uncertain', ['uncertain']).key, 'open');
  assert.equal(follow('That’s it.', 'cost', ['cost']).key, 'finish');
  assert.equal(follow('That’s it. I want the green one.', 'cost', ['cost']).key, 'proof');
  assert.equal(follow('My old record sleeve.', 'pivot', ['pivot']).key, 'keep');
});
