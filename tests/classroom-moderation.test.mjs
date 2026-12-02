import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import { database } from './database.mjs';

const env = { DB: database(), TEACHER_PASSWORD: 'test-password' };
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
const login = await request('/api/teacher/login', { password: 'test-password' });
const teacher = { cookie: login.headers.get('set-cookie').split(';')[0] };
const auth = ({ token }) => ({ authorization: 'Bearer ' + token });

async function expectError(path, data, headers, status, code) {
  const result = await request(path, data, headers);
  assert.equal(result.status, status, JSON.stringify(result.body));
  if (code) assert.equal(result.body.code, code);
}

const classroom = (await request('/api/teacher/classes', { title: 'Practice' }, teacher)).body;
const joinPractice = (label, takeover) => ({ classId: classroom.id, label, takeover });
const a = (await request('/api/join', joinPractice('8'))).body;
const b = (await request('/api/join', joinPractice('9'))).body;
const practiceAction = {
  classId: classroom.id,
  classTitle: classroom.title,
  scope: 'student',
  studentId: a.id,
  label: a.label,
  lockJoining: true,
  confirm: true,
};
const practiceStatus = '/api/teacher/progress?class=' + classroom.id;
const practiceKick = '/api/teacher/records-delete';

await expectError(practiceKick, practiceAction, auth(a), 401);
await expectError(practiceKick, { ...practiceAction, label: b.label }, teacher, 409);
const practice = await request(practiceKick, practiceAction, teacher);
assert.equal(practice.status, 200);
const board = (await request(practiceStatus, undefined, teacher)).body;
assert.deepEqual(
  board.students.map((student) => student.id),
  [b.id],
);
assert.equal(board.classroom.accepting, 0);
assert.equal(board.classroom.join_locked, 1);
assert.equal(board.trash[0].id, practice.body.trashId);
await expectError('/api/student/me', undefined, auth(a), 401, 'PARTICIPATION_REMOVED');
await expectError('/api/student/label', { label: '25' }, auth(a), 401);
for (const [label, takeover] of [
  ['8', false],
  ['25', false],
  ['9', true],
])
  await expectError('/api/join', joinPractice(label, takeover), {}, 403, 'JOIN_LOCKED');
await expectError('/api/recovery/request', joinPractice('9'), {}, 403, 'JOIN_LOCKED');
const keptPractice = await request('/api/student/me', undefined, auth(b));
assert.equal(keptPractice.body.id, b.id);
const task = keptPractice.body.lesson.queue[0];
assert.equal(
  (await request('/api/student/answer', { questionId: task.id, answer: ['wrong'] }, auth(b)))
    .status,
  200,
);
await request('/api/teacher/class-state', { classId: classroom.id, action: 'join-open' }, teacher);
const correctStudent = await request('/api/join', joinPractice('8'));
assert.equal(correctStudent.status, 200);
assert.notEqual(correctStudent.body.id, a.id);

const { raceId } = (
  await request('/api/teacher/race/create', { title: 'Race', endless: true }, teacher)
).body;
const joinRace = (label, takeover) => ({ raceId, label, takeover });
const racer = (await request('/api/race/join', joinRace('8'))).body;
const peer = (await request('/api/race/join', joinRace('9'))).body;
const raceAction = { raceId, playerId: racer.self.id, label: racer.self.label, confirm: true };
const raceKick = '/api/teacher/race/remove-player';
const raceBoard = '/api/teacher/race/board?race=' + raceId;
await expectError(raceKick, raceAction, auth(racer), 401);
await expectError(raceKick, { ...raceAction, label: peer.self.label }, teacher, 409);

// The admission lock and removal commit together, even if saving fails after the first write.
const originalBatch = env.DB.batch;
env.DB.batch = (items) =>
  originalBatch([
    items[0],
    {
      run() {
        throw Error('simulated moderation failure');
      },
    },
  ]);
await expectError(raceKick, raceAction, teacher, 503);
env.DB.batch = originalBatch;
assert.equal((await request('/api/race/me', undefined, auth(racer))).status, 200);
assert.equal((await request(raceBoard, undefined, teacher)).body.race.accepting, true);

const controlRace = (action) => request('/api/teacher/race/state', { raceId, action }, teacher);
assert.equal((await controlRace('start')).status, 200);
await env.DB.prepare('UPDATE races SET started_at=? WHERE id=?')
  .bind(Date.now() - 100, raceId)
  .run();
const removed = await request(raceKick, raceAction, teacher);
assert.equal(removed.status, 200);
assert.equal(removed.body.race.accepting, false);
assert.equal(removed.body.race.joinLocked, true);
assert.deepEqual(
  removed.body.players.map((player) => player.id),
  [peer.self.id],
);
await expectError('/api/race/me', undefined, auth(racer), 401, 'PARTICIPATION_REMOVED');
await expectError('/api/race/answer', { questionId: 'old', answer: 'x' }, auth(racer), 401);
for (const [label, takeover] of [
  ['8', false],
  ['25', false],
  ['9', true],
])
  await expectError('/api/race/join', joinRace(label, takeover), {}, 403, 'JOIN_LOCKED');
const activePeer = await request('/api/race/me', undefined, auth(peer));
assert.equal(activePeer.status, 200);
assert.deepEqual(
  activePeer.body.board.map((player) => player.id),
  [peer.self.id],
);
assert.equal(activePeer.body.team.participants, 1);
const activeTask = activePeer.body.self.task;
assert.ok(activeTask);
const activeAnswer = activeTask.mode === 'spelling' ? activeTask.spoken : activeTask.options[0].value;
assert.equal(
  (
    await request(
      '/api/race/answer',
      { questionId: activeTask.id, answer: activeAnswer },
      auth(peer),
    )
  ).status,
  200,
);

await env.DB.prepare("UPDATE races SET status='intermission' WHERE id=?").bind(raceId).run();
assert.equal((await controlRace('nextStation')).status, 200);
assert.equal((await controlRace('openJoin')).status, 200);
const replacementRacer = await request('/api/race/join', joinRace('8'));
assert.equal(replacementRacer.status, 200);
assert.notEqual(replacementRacer.body.self.id, racer.self.id);
await expectError(raceKick, raceAction, teacher, 409);
assert.equal((await request('/api/race/me', undefined, auth(replacementRacer.body))).status, 200);
assert.equal((await request(practiceStatus, undefined, teacher)).body.classroom.accepting, 1);

console.log(
  'Classroom moderation: scoped removal, atomic admission lock, QR and takeover rejection, retained peer sessions, reopening and race station transitions passed.',
);
