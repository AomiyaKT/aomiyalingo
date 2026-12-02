export function createRaceRepository({
  stmt,
  now,
  raceStations,
  raceRemaining,
  raceElapsed,
  raceAccuracy,
  raceSettings,
}) {
  async function raceRoom(env, id) {
    let r = await stmt(env, 'SELECT * FROM races WHERE id=? AND deleted_at=0', id).first();
    if (r?.status === 'running' && raceRemaining(r) <= 0) {
      await stmt(
        env,
        "UPDATE races SET status=?,remaining_ms=0,elapsed_ms=?,started_at=NULL,revision=revision+1 WHERE id=? AND deleted_at=0 AND status='running' AND revision=?",
        courseEndStatus(r.station || 0, raceStations(r) ? 3 : 1),
        raceElapsed(r),
        id,
        r.revision,
      ).run();
      r = await stmt(env, 'SELECT * FROM races WHERE id=? AND deleted_at=0', id).first();
    }
    return r;
  }
  async function raceRacers(env, id) {
    return (await stmt(env, 'SELECT * FROM racers WHERE race_id=? AND removed_at=0 ORDER BY number', id).all())
      .results;
  }
  async function raceSave(env, p, state, r, running = true) {
    const personal = running && raceAccuracy(r),
      stamp = now(),
      serialized = JSON.stringify(state);
    const result = await stmt(
      env,
      `UPDATE racers SET state=?,revision=revision+1,last_seen=? WHERE id=? AND revision=?${running ? " AND EXISTS (SELECT 1 FROM races WHERE id=? AND deleted_at=0 AND status='running' AND started_at<=? AND remaining_ms-(?-started_at)>0" + (personal ? ' AND elapsed_ms+MAX(0,?-started_at)-?<?' : '') + ')' : ''}`,
      serialized,
      stamp,
      p.id,
      p.revision,
      ...(running
        ? [
            r.id,
            stamp,
            stamp,
            ...(personal ? [stamp, state.joinedElapsed || 0, raceSettings(r).minutes * 60000] : []),
          ]
        : []),
    ).run();
    if (!Number(result.meta?.changes)) return null;
    return { ...p, state: serialized, revision: p.revision + 1 };
  }

  return { raceRoom, raceRacers, raceSave };
}
import { courseEndStatus } from '../../public/race/lifecycle.js';
