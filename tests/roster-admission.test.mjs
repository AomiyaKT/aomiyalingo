import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import { database } from './database.mjs';

const env = { DB: database(), TEACHER_PASSWORD: 'test-password' };
const realNow = Date.now;
let clock = realNow();
Date.now = () => clock;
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
function requireStatus(response, status = 200) {
  assert.equal(response.status, status, JSON.stringify(response.body));
  return response.body;
}
const auth = (token) => ({ authorization: 'Bearer ' + token });
try {
  const login = await request('/api/teacher/login', { password: 'test-password' });
  requireStatus(login);
  const teacher = { cookie: login.headers.get('set-cookie').split(';')[0] };
  const teacherPost = async (path, data, status = 200) =>
    requireStatus(await request(path, data, teacher), status);
  const rosterPath = '/api/teacher/rosters';
  assert.equal((await request(rosterPath)).status, 401);
  await teacherPost(rosterPath, { name: 'Grade 6', labels: ['01', '1'] }, 400);
  const roster = await teacherPost(rosterPath, { name: 'Grade 6', labels: ['01', '2', '3', '4'] });
  assert.deepEqual(roster.labels, ['1', '2', '3', '4']);

  const classroom = await teacherPost('/api/teacher/classes', {
    title: 'Practice',
    rosterId: roster.id,
  });
  const ask = async (mode, roomId, label, status = 200) =>
    requireStatus(await request('/api/admission', { mode, roomId, label }), status);
  const queue = async (mode, roomId) =>
    requireStatus(
      await request(
        '/api/teacher/admissions?' + new URLSearchParams({ mode, roomId }),
        undefined,
        teacher,
      ),
    );
  const decide = (mode, roomId, id, action, detail = {}, status = 200) =>
    teacherPost('/api/teacher/admissions', { mode, roomId, id, action, ...detail }, status);
  const statusFor = async (token) =>
    requireStatus(await request('/api/admission', undefined, auth(token))).status;
  const practiceJoin = async (label, extra = {}, status = 200) =>
    requireStatus(await request('/api/join', { classId: classroom.id, label, ...extra }), status);
  await teacherPost(rosterPath, { id: roster.id, name: 'Grade 6', labels: ['1', '2', '3', '5'] });
  assert.equal(
    (await practiceJoin('5', {}, 403)).code,
    'ROSTER_MISMATCH',
    'active class keeps its roster snapshot',
  );
  const practicePeer = await practiceJoin('4');
  assert.equal((await practiceJoin('4', { takeover: true }, 403)).code, 'APPROVAL_REQUIRED');
  await teacherPost('/api/teacher/class-state', { classId: classroom.id, action: 'join-stop' });
  await practiceJoin('2', {}, 409);
  const practiceRequest = await ask('practice', classroom.id, '2');
  assert.equal(await statusFor(practiceRequest.token), 'pending');
  assert.deepEqual(
    (await queue('practice', classroom.id)).requests.map((row) => row.label),
    ['2'],
  );
  await practiceJoin('2', { admission: practiceRequest.token }, 409);
  await decide('practice', classroom.id, practiceRequest.id, 'approve');
  const admitted = await practiceJoin('2', { admission: practiceRequest.token });
  assert.equal(await statusFor(practiceRequest.token), 'used');
  assert.equal((await practiceJoin('2', { admission: practiceRequest.token })).id, admitted.id);
  assert.equal(
    (await practiceJoin('3', { admission: practiceRequest.token }, 409)).code,
    'ADMISSION_CHANGED',
  );
  await practiceJoin('3', {}, 409);
  assert.equal(
    requireStatus(await request('/api/student/me', undefined, auth(practicePeer.token))).id,
    practicePeer.id,
  );

  const config = requireStatus(await request('/api/teacher/config', undefined, teacher));
  Object.assign(config.config.race, { modes: ['text'], countdown: 0, minutes: 2 });
  await teacherPost('/api/teacher/config', config);
  const { raceId } = await teacherPost('/api/teacher/race/create', {
    title: 'Race',
    rosterId: roster.id,
    endless: true,
  });
  const joinRace = async (label, extra = {}, status = 200) =>
    requireStatus(await request('/api/race/join', { raceId, label, ...extra }), status);
  const raceStudent = await joinRace('1');
  await joinRace('4', {}, 403);
  const control = (action, extra = {}) =>
    teacherPost('/api/teacher/race/state', { raceId, action, ...extra });
  const raceView = async (token, status = 200) =>
    requireStatus(await request('/api/race/me', undefined, auth(token)), status);
  await control('start');
  clock += 20000;
  const first = await raceView(raceStudent.token);
  const answer = config.config.words.find((word) => word.word === first.self.task.prompt).meaning;
  const answered = requireStatus(
    await request(
      '/api/race/answer',
      { questionId: first.self.task.id, answer },
      auth(raceStudent.token),
    ),
  );
  assert.equal(answered.receipt.correct, true);
  assert.equal((await joinRace('1', { takeover: true }, 403)).code, 'APPROVAL_REQUIRED');
  const switchRequest = await ask('race', raceId, '1');
  assert.equal((await queue('race', raceId)).requests[0].participantId, first.self.id);
  await decide('race', raceId, switchRequest.id, 'approve');
  const moved = await joinRace('1', { admission: switchRequest.token });
  assert.equal(moved.self.id, first.self.id);
  assert.equal(moved.self.score, answered.self.score);
  assert.equal(moved.self.remaining, answered.self.remaining);
  await raceView(raceStudent.token, 401);

  await teacherPost('/api/teacher/race/remove-player', {
    raceId,
    playerId: moved.self.id,
    label: '1',
    confirm: true,
  });
  assert.equal((await raceView(moved.token, 401)).code, 'PARTICIPATION_REMOVED');
  const late = await ask('race', raceId, '2');
  await decide('race', raceId, late.id, 'next', { station: 0 });
  assert.equal(await statusFor(late.token), 'scheduled');
  await joinRace('2', { admission: late.token }, 409);

  const [removed] = (await queue('race', raceId)).removed;
  clock += 15000;
  const restored = await teacherPost('/api/teacher/race/restore-player', {
    raceId,
    playerId: removed.id,
    removedAt: removed.removedAt,
    confirm: true,
  });
  assert.equal(restored.race.joinLocked, true);
  const resumed = await raceView(moved.token);
  assert.equal(resumed.self.id, moved.self.id);
  assert.equal(resumed.self.remaining, moved.self.remaining);
  assert.equal(resumed.self.score, moved.self.score);

  await control('endStation', { station: 0, confirm: true });
  const duringResults = await ask('race', raceId, '1');
  await decide('race', raceId, duringResults.id, 'approve');
  assert.equal(await statusFor(duringResults.token), 'approved');
  const returned = await joinRace('1', { admission: duringResults.token });
  assert.equal(returned.race.status, 'intermission');
  assert.equal(returned.self.score, resumed.self.score);
  await control('nextStation');
  assert.equal(await statusFor(late.token), 'approved');
  const lateJoined = await joinRace('2', { admission: late.token, waitForReady: true });
  assert.equal(lateJoined.race.station, 1);
  assert.equal(lateJoined.self.stationIndex, 0);
  assert.equal(lateJoined.self.remaining, 120000);
  assert.equal((await joinRace('3', {}, 403)).code, 'JOIN_LOCKED');
  assert.equal((await queue('race', raceId)).removed.length, 0);
  assert.equal((await request('/api/teacher/admissions?mode=race&roomId=' + raceId)).status, 401);
} finally {
  Date.now = realNow;
}
console.log(
  'Roster snapshots, individual approval, next-course admission, approved device changes and race restoration passed.',
);
