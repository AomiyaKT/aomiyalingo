import assert from 'node:assert/strict';
import { lastLesson, rememberLesson, repeatRequested } from '../public/shared/lesson-setup.js';
globalThis.location = new URL('https://classroom.test/teacher?reuse=1&lang=ja#lesson');
globalThis.history = {
  replaceState(_, title, url) {
    globalThis.location = new URL(url, location);
  },
};
assert.equal(repeatRequested(), true);
assert.equal(repeatRequested(), false);
assert.equal(location.href, 'https://classroom.test/teacher?lang=ja#lesson');
let saved;
globalThis.localStorage = {
  getItem: () => saved,
  setItem: (_, v) => {
    saved = v;
  },
};
rememberLesson('practice', { grade: 5, unit: '5', modes: ['listen'] });
rememberLesson('race', { grade: 6, unit: '3' });
assert.equal(lastLesson().surface, 'race');
assert.equal(lastLesson('practice').material, '5');
assert.deepEqual(lastLesson('practice').modes, ['listen']);
assert.equal(lastLesson().material, '6-3');
rememberLesson('practice', { grade: 6, unit: '99' });
assert.equal(lastLesson(), null);
rememberLesson('battle', { grade: 6, unit: '1' });
assert.equal(lastLesson(), null);
saved = '{';
assert.equal(lastLesson(), null);
for (const mode of ['practice', 'race']) {
  rememberLesson(mode, { grade: 5, unit: '5', rosterId: 'restricted' });
  assert.equal(lastLesson(mode), null);
  assert.equal(lastLesson(), null);
  rememberLesson(mode, { grade: 5, unit: '5', rosterId: '' });
  assert.equal(lastLesson().material, '5');
}
console.log('PASS: independent lesson presets, restricted legacy lessons and corrupt storage.');
