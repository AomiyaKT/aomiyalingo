export const admittanceRoom = {
  practice: {
    room: 'SELECT id,active,ended,roster FROM classrooms WHERE id=? AND deleted_at=0',
    active: (room) => room.active === 1 && room.ended === 0,
    enterable: (room) => room.active === 1 && room.ended === 0,
    liveParticipant:
      'SELECT id,token_hash FROM students WHERE class_id=? AND label=? AND deleted_at=0',
  },
  race: {
    room: "SELECT id,status,station,roster,json_extract(tasks,'$[0].rules') AS rules FROM races WHERE id=? AND deleted_at=0",
    active: (room) => room.status !== 'finished',
    enterable: (room) => ['lobby', 'running', 'paused'].includes(room.status),
    canSchedule: (room) =>
      ['running', 'paused', 'intermission'].includes(room.status) &&
      room.station < 2 &&
      (room.rules || 1) >= 5,
    liveParticipant:
      'SELECT id,token_hash FROM racers WHERE race_id=? AND label=? AND removed_at=0',
  },
};
