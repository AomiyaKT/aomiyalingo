import { admittanceRoom } from './admission-room.mjs';
import { body, db, hash, json, now, stmt, token, validLabel } from './infrastructure.mjs';

const lifetime = 2 * 60 * 60 * 1000;
const applicantLimit = 180;

export async function rosterSnapshot(env, id) {
  if (!id) return '';
  return (
    (await stmt(env, 'SELECT labels FROM attendance_rosters WHERE id=?', String(id)).first())
      ?.labels ?? null
  );
}

export function onRoster(room, label) {
  return !room.roster || JSON.parse(room.roster).includes(label);
}

export const rosterMismatch = () =>
  json(
    { code: 'ROSTER_MISMATCH', error: 'この名簿に出席番号がありません。先生に確認してください。' },
    403,
  );

export const needsApproval = () =>
  json({ code: 'APPROVAL_REQUIRED', error: '参加するには先生の許可が必要です。' }, 403);

export const invalidApproval = () =>
  json(
    { code: 'ADMISSION_CHANGED', error: '参加申請の状態が変わりました。先生に確認してください。' },
    409,
  );

function canRedeem(mode, room, participantId) {
  return (
    admittanceRoom[mode].enterable(room) ||
    (mode === 'race' && !!participantId && room.status === 'intermission')
  );
}

export async function admissionPass(env, raw, mode, room, label, existing) {
  if (typeof raw !== 'string' || raw.length !== 72) return null;
  const proof = await hash(raw);
  const pass = await stmt(
    env,
    "SELECT * FROM admission_requests WHERE proof=? AND mode=? AND room_id=? AND label=? AND created>? AND status IN ('approved','used')",
    proof,
    mode,
    room.id,
    label,
    now() - lifetime,
  ).first();
  if (!pass) return null;
  if (pass.status === 'used') return existing?.token_hash === proof ? pass : null;
  if (pass.participant_id !== (existing?.id ?? null)) return null;
  if (existing && pass.prior_hash !== existing.token_hash) return null;
  if (!canRedeem(mode, room, pass.participant_id) || (room.station || 0) < pass.station)
    return null;
  return pass;
}

// Apply a grant and consume it in the same transaction as the existing join write.
// The participant query is scoped to the grant's exact room, number and credential.
export async function writeAdmission(env, pass, write) {
  if (!pass) return write.run();
  const target = admittanceRoom[pass.mode];
  const result = await db(env).batch([
    write,
    stmt(
      env,
      "UPDATE admission_requests SET status='used' WHERE id=? AND status='approved' AND EXISTS (" +
        target.liveParticipant +
        ' AND token_hash=?)',
      pass.id,
      pass.room_id,
      pass.label,
      pass.proof,
    ),
  ]);
  return result[0];
}

export const grantGuard =
  "EXISTS (SELECT 1 FROM admission_requests WHERE id=? AND status='approved')";

export function createAdmissionRoute({ teacher }) {
  return async function admission(req, env, url) {
    const path = url.pathname;
    if (!['/api/admission', '/api/teacher/admissions', '/api/teacher/rosters'].includes(path))
      return null;
    if (path.startsWith('/api/teacher/') && !(await teacher(req, env)))
      return json({ error: 'ログインしてください。' }, 401);

    if (path === '/api/teacher/rosters') {
      if (req.method === 'GET') {
        const rows = (await stmt(env, 'SELECT * FROM attendance_rosters ORDER BY name,id').all())
          .results;
        return json({
          rosters: rows.map(({ id, name, labels }) => ({ id, name, labels: JSON.parse(labels) })),
        });
      }
      if (req.method !== 'POST') return json({ error: '見つかりません。' }, 404);
      const data = await body(req);
      const name = typeof data.name === 'string' ? data.name.trim() : '';
      const labels = Array.isArray(data.labels) ? data.labels.map(validLabel) : [];
      if (
        !name ||
        name.length > 60 ||
        !labels.length ||
        labels.length > 60 ||
        labels.includes(null) ||
        new Set(labels).size !== labels.length
      )
        return json({ error: '名簿名と、重複のない出席番号を1〜60人分入力してください。' }, 400);
      const id = String(data.id || crypto.randomUUID());
      if (data.id && !(await rosterSnapshot(env, id)))
        return json({ error: '名簿が見つかりません。' }, 404);
      labels.sort((a, b) => Number(a) - Number(b));
      await stmt(
        env,
        'INSERT INTO attendance_rosters (id,name,labels) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,labels=excluded.labels',
        id,
        name,
        JSON.stringify(labels),
      ).run();
      return json({ id, name, labels });
    }

    const staff = path === '/api/teacher/admissions';
    const data = req.method === 'POST' ? await body(req) : Object.fromEntries(url.searchParams);
    if (path === '/api/admission' && req.method === 'GET') {
      const value = req.headers.get('authorization')?.match(/^Bearer (.{72})$/)?.[1];
      const row = value
        ? await stmt(
            env,
            'SELECT * FROM admission_requests WHERE proof=? AND created>?',
            await hash(value),
            now() - lifetime,
          ).first()
        : null;
      if (!row) return json({ error: '参加申請が見つかりません。' }, 404);
      const target = admittanceRoom[row.mode];
      const room = await stmt(env, target.room, row.room_id).first();
      if (!room || !target.active(room)) return json({ status: 'denied' });
      const waiting =
        !canRedeem(row.mode, room, row.participant_id) || (room.station || 0) < row.station;
      return json({ status: row.status === 'approved' && waiting ? 'scheduled' : row.status });
    }

    const mode = data.mode;
    const target = Object.hasOwn(admittanceRoom, mode) ? admittanceRoom[mode] : null;
    if (!target) return json({ error: '参加先を確認してください。' }, 400);
    const room = await stmt(env, target.room, String(data.roomId || '')).first();
    if (!room || !target.active(room)) return json({ error: 'この活動は終了しました。' }, 409);

    if (staff && req.method === 'GET') {
      const { results: requests } = await stmt(
        env,
        "SELECT id,label,participant_id AS participantId,status,station FROM admission_requests WHERE mode=? AND room_id=? AND created>? AND status IN ('pending','approved') ORDER BY created,id",
        mode,
        room.id,
        now() - lifetime,
      ).all();
      const removed =
        mode === 'race'
          ? (
              await stmt(
                env,
                'SELECT id,label,removed_at AS removedAt FROM racers WHERE race_id=? AND removed_at>0 ORDER BY removed_at DESC,number DESC LIMIT 60',
                room.id,
              ).all()
            ).results
          : [];
      return json({ requests, removed });
    }

    if (staff && req.method === 'POST') {
      const applicant = await stmt(
        env,
        "SELECT * FROM admission_requests WHERE id=? AND mode=? AND room_id=? AND created>? AND status IN ('pending','approved')",
        String(data.id || ''),
        mode,
        room.id,
        now() - lifetime,
      ).first();
      if (!applicant) return invalidApproval();
      if (data.action === 'deny') {
        const changed = await stmt(
          env,
          "UPDATE admission_requests SET status='denied' WHERE id=? AND status IN ('pending','approved')",
          applicant.id,
        ).run();
        return Number(changed.meta?.changes) ? json({ ok: true }) : invalidApproval();
      }
      if (!['approve', 'next'].includes(data.action) || applicant.status !== 'pending')
        return invalidApproval();
      const participant = await stmt(env, target.liveParticipant, room.id, applicant.label).first();
      if ((participant?.id ?? null) !== applicant.participant_id) return invalidApproval();
      const next = data.action === 'next';
      if (
        next &&
        (mode !== 'race' ||
          participant ||
          !target.canSchedule(room) ||
          data.station !== room.station)
      )
        return invalidApproval();
      if (!next && !canRedeem(mode, room, applicant.participant_id)) return invalidApproval();
      const station = mode === 'race' ? Number(room.station) + Number(next) : 0;
      const changed = await stmt(
        env,
        "UPDATE admission_requests SET status='approved',prior_hash=?,station=? WHERE id=? AND status='pending' AND NOT EXISTS (SELECT 1 FROM admission_requests WHERE mode=? AND room_id=? AND label=? AND status='approved' AND created>?)",
        participant?.token_hash ?? null,
        station,
        applicant.id,
        mode,
        room.id,
        applicant.label,
        now() - lifetime,
      ).run();
      return Number(changed.meta?.changes) ? json({ ok: true }) : invalidApproval();
    }

    if (!staff && req.method === 'POST') {
      const label = validLabel(data.label);
      if (!label) return json({ error: '出席番号を確認してください。' }, 400);
      if (!onRoster(room, label)) return rosterMismatch();
      const participant = await stmt(env, target.liveParticipant, room.id, label).first();
      const id = crypto.randomUUID();
      const value = token();
      const stamp = now();
      const written = await stmt(
        env,
        "INSERT INTO admission_requests (id,mode,room_id,label,proof,participant_id,created) SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM admission_requests WHERE mode=? AND room_id=? AND status IN ('pending','approved') AND created>?)<? AND (SELECT COUNT(*) FROM admission_requests WHERE mode=? AND room_id=? AND label=? AND status IN ('pending','approved') AND created>?)<4",
        id,
        mode,
        room.id,
        label,
        await hash(value),
        participant?.id ?? null,
        stamp,
        mode,
        room.id,
        stamp - lifetime,
        applicantLimit,
        mode,
        room.id,
        label,
        stamp - 60000,
      ).run();
      if (!Number(written.meta?.changes))
        return json({ error: '申請が多すぎます。少し待ってから先生に確認してください。' }, 429);
      return json({ id, token: value, status: 'pending' });
    }
    return json({ error: '見つかりません。' }, 404);
  };
}
