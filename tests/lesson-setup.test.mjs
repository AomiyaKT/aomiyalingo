import assert from 'node:assert/strict';
import {
  lastLesson,
  rememberLesson,
  selectSavedRoster,
  repeatRequested,
} from '../public/shared/lesson-setup.js';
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
rememberLesson('practice', { grade: 5, unit: '5', rosterId: 'roster-a', modes: ['listen'] });
rememberLesson('race', { grade: 6, unit: '3' });
assert.equal(lastLesson().surface, 'race');
assert.equal(lastLesson('practice').material, '5');
assert.equal(lastLesson('practice').rosterId, 'roster-a');
assert.equal(lastLesson().material, '6-3');
rememberLesson('practice', { grade: 6, unit: '99' });
assert.equal(lastLesson(), null);
rememberLesson('battle', { grade: 6, unit: '1' });
assert.equal(lastLesson(), null);
saved = '{';
assert.equal(lastLesson(), null);
globalThis.Option = class {
  constructor(text) {
    this.textContent = text;
  }
  remove() {
    this.removed = true;
  }
};
const select = Object.assign(new EventTarget(), {
  options: [{ value: 'r1' }],
  prepend(opt) {
    this.options.unshift(opt);
  },
  setCustomValidity(v) {
    this.invalid = v;
  },
});
selectSavedRoster(select, 'r1');
assert.equal(select.value, 'r1');
selectSavedRoster(select, 'deleted');
assert.ok(select.invalid);
assert.ok(select.options[0].disabled);
select.dispatchEvent(new Event('change'));
assert.equal(select.invalid, '');
assert.ok(select.options[0].removed);
console.log(
  'PASS: last lesson, independent profiles, missing roster protection and corrupt storage.',
);
