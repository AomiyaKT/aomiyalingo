import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import { readFileSync } from 'node:fs';
for (const route of ['/', '/teacher', '/teacher-editor', '/race-teacher']) {
  const r = await worker.fetch(new Request('https://classroom.test' + route), {});
  assert.equal(r.status, 200);
  assert.match(await r.text(), /teacher-music\.js/);
}
for (const route of ['/?student=1', '/student', '/race']) {
  const r = await worker.fetch(new Request('https://classroom.test' + route), {});
  assert.equal(r.status, 200);
  assert.doesNotMatch(await r.text(), /teacher-music\.js|teacher-lobby/);
}
const score = await worker.fetch(
  new Request('https://classroom.test/effects/classroom-score.js'),
  {},
);
assert.equal(score.status, 200);
assert.match(score.headers.get('content-type'), /javascript/);
assert.equal(await score.text(), readFileSync('public/effects/classroom-score.js', 'utf8'));
const old = await worker.fetch(new Request('https://classroom.test/assets/teacher-lobby.m4a'), {});
assert.equal(old.status, 404);
assert.match(readFileSync('public/settings.js', 'utf8'), /musicVolume:\s*20/);
console.log(
  'PASS: music loaded only in teacher home and teacher routes, excluded from student practice/student race, lazy Web Audio score served without the retired recording, default music volume 20%.',
);
