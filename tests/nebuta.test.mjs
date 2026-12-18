import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const get = (path, headers) =>
  worker.fetch(new Request('https://class.test' + path, { headers }), {});
async function content(path) {
  const response = await get(path);
  assert.equal(response.status, 200, path);
  return response.text();
}
const home = await content('/');
const modes = home.split('class="mode-choice-cards"')[1].split('</div>')[0];
assert.deepEqual(
  Array.from(modes.matchAll(/<a\s+href="([^"]+)"/g), (m) => m[1]),
  ['/teacher', '/race-teacher'],
);
const art = new Set();
for (const path of [
  '/',
  '/teacher',
  '/race-teacher',
  '/student',
  '/race',
  '/artwork.html',
  '/nebuta.js',
  '/ui/home.css',
  '/ui/teacher.css',
  '/ui/student.css',
  '/ui/race.css',
  '/ui/editor.css',
]) {
  const page = await content(path);
  assert.doesNotMatch(page, /battle|紅白|\/(?:practice|race)-demo|data-local-password/i, path);
  if (['/teacher', '/race-teacher'].includes(path)) {
    assert.doesNotMatch(page, /attendance-setup|attendance-roster|名簿を作成/);
    assert.match(page, /data-admission-list/);
  }
  if (['/student', '/race'].includes(path)) assert.doesNotMatch(page, /festival-music/);
  if (['/', '/teacher', '/race-teacher'].includes(path)) assert.match(page, /festival-music\.js/);
  for (const [asset] of page.matchAll(/\/art\/[\w./-]+\.(?:webp|svg|png)/g)) art.add(asset);
}
assert.ok(art.has('/art/dragon.webp'));
for (const path of art) assert.equal((await get(path)).status, 200, path);
for (const path of [
  '/battle',
  '/battle-teacher',
  '/battle.js',
  '/battle-teacher.js',
  '/api/battle/x/student',
])
  assert.equal((await get(path)).status, 404, path);
const audio = await get('/music/shw-nebuta.m4a', { range: 'bytes=0-31' });
assert.equal(audio.status, 206);
assert.equal(audio.headers.get('content-type'), 'audio/mp4');
assert.equal((await audio.arrayBuffer()).byteLength, 32);
assert.match(await content('/music/shw-credit.txt'), /SHW/);
