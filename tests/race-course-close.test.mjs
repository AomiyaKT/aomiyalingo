import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import { database } from './database.mjs';

const env = { DB: database(), TEACHER_PASSWORD: 'test-password' };
const originalNow = Date.now;
let time = originalNow();
Date.now = () => time;

async function request(path, data, headers = {}) {
  const response = await worker.fetch(
    new Request('https://classroom.test' + path, {
      method: data === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      ...(data === undefined ? {} : { body: JSON.stringify(data) }),
    }),
    env,
  );
  return { status: response.status, body: await response.json(), headers: response.headers };
}

try {
  const login = await request('/api/teacher/login', { password: 'test-password' });
  const teacher = { cookie: login.headers.get('set-cookie').split(';')[0] };
  const { config, revision } = (await request('/api/teacher/config', undefined, teacher)).body;
  Object.assign(config.race, { modes: ['text'], minutes: 2, countdown: 3 });
  assert.equal((await request('/api/teacher/config', { config, revision }, teacher)).status, 200);

  const { raceId } = (
    await request(
      '/api/teacher/race/create',
      { title: 'Settle each course', endless: true },
      teacher,
    )
  ).body;
  const statePath = '/api/teacher/race/state';
  const control = (action, details = {}) =>
    request(statePath, { raceId, action, ...details }, teacher);
  const close = (station, confirm = true) => control('endStation', { station, confirm });
  const join = (label) => request('/api/race/join', { raceId, label }).then((r) => r.body);
  const auth = (student) => ({ authorization: 'Bearer ' + student.token });
  const me = (student) => request('/api/race/me', undefined, auth(student)).then((r) => r.body);
  const submit = (student, task, answer) =>
    request('/api/race/answer', { questionId: task.id, answer }, auth(student));
  async function answer(student) {
    const { task } = (await me(student)).self;
    const expected = config.words.find((word) => word.word === task.prompt).meaning;
    const result = await submit(student, task, expected);
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal(result.body.receipt.correct, true);
    return result.body;
  }

  const first = await join('1');
  assert.equal((await close(0)).status, 409, 'the lobby cannot be settled');
  assert.equal((await control('start')).status, 200);
  assert.equal((await close(0)).status, 409, 'the start countdown cannot be settled');
  time += 4000;
  const firstSaved = await answer(first);
  time += 40000;
  const late = await join('2');
  assert.equal((await request('/api/race/ready', { avatar: 'fox' }, auth(late))).status, 200);
  const lateSaved = await answer(late);
  const lateTask = (await me(late)).self.task;
  assert.ok(lateTask);
  assert.ok(lateSaved.self.remaining > firstSaved.self.remaining);
  assert.equal(
    (
      await request(
        statePath,
        { raceId, action: 'endStation', station: 0, confirm: true },
        auth(late),
      )
    ).status,
    401,
  );
  assert.equal((await close(0, false)).status, 400);
  assert.equal((await close(1)).status, 409);

  const settled = await close(0);
  assert.equal(settled.status, 200, JSON.stringify(settled.body));
  assert.equal(settled.body.race.status, 'intermission');
  assert.equal(settled.body.race.station, 0);
  assert.equal(settled.body.team.participants, 2);
  assert.equal(settled.body.stationResults[0].closed, true);
  assert.equal(settled.body.stationResults[1].closed, false);
  assert.equal(settled.body.stationResults[0].players.length, 2);
  for (const record of [firstSaved, lateSaved]) {
    const row = settled.body.stationResults[0].players.find((p) => p.id === record.self.id);
    assert.equal(row.score, record.self.score);
    assert.equal(row.answered, 1);
  }
  assert.equal((await close(0)).status, 200, 'retrying the same settlement is harmless');
  assert.equal((await submit(late, lateTask, lateTask.options[0].value)).status, 423);

  const second = await control('nextStation');
  assert.equal(second.status, 200);
  assert.equal(second.body.race.station, 1);
  assert.equal((await close(0)).status, 409, 'stale confirmation cannot close another course');
  time += 3000;
  for (const student of [first, late]) {
    const view = await me(student);
    assert.equal(view.self.id, student.self.id);
    assert.equal(view.self.answered, 1);
    assert.equal(view.self.remaining, 120000);
    assert.equal(view.self.stationIndex, 0);
    assert.ok(view.self.task);
    assert.deepEqual(view.stationResults[0], settled.body.stationResults[0]);
  }
  const secondAnswer = await answer(late);
  assert.equal(secondAnswer.self.answered, 2);
  assert.equal((await control('pause')).status, 200);
  assert.equal((await close(1)).body.race.status, 'intermission');
  assert.equal((await control('nextStation')).body.race.station, 2);
  time += 3000;
  assert.equal((await close(2)).status, 409, 'the final course uses the normal end-race control');
  assert.equal((await control('end', { confirm: true })).body.race.status, 'finished');
} finally {
  Date.now = originalNow;
}
console.log(
  'Manual course settlement preserves late students, accumulated scores, and fresh next-course time.',
);
