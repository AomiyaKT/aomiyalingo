export function createStudentAdmission({ mode, request, storage, notice, accept }) {
  const key = 'aomi.admission.' + mode;
  let pending = null;
  let timer;
  let generation = 0;
  function stop() {
    pending = null;
    generation++;
    if (timer !== undefined) clearTimeout(timer);
    try {
      storage.removeItem(key);
    } catch {}
  }
  function schedule(owner) {
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(() => check(owner), 3000);
  }
  async function check(owner) {
    if (pending !== owner) return;
    if (globalThis.document?.hidden) return schedule(owner);
    try {
      const status = await request('/api/admission', undefined, { token: owner.token });
      if (pending !== owner) return;
      if (status.status === 'denied') {
        stop();
        notice('参加申請は許可されませんでした。先生に確認してください。', false);
        return;
      }
      if (status.status === 'scheduled')
        notice('許可されました。次のコースまでお待ちください。', true);
      if (status.status === 'approved' || status.status === 'used') {
        const joined = await accept(owner, () => pending === owner);
        if (pending !== owner) return;
        if (joined === false) return schedule(owner);
        stop();
        return;
      }
    } catch (error) {
      if (pending !== owner) return;
      if (error.status === 404 || error.code === 'ADMISSION_CHANGED') {
        stop();
        notice(error.message, false);
        return;
      }
    }
    if (pending === owner) schedule(owner);
  }
  function wait(value) {
    pending = value;
    notice('参加申請を送りました。先生の許可をお待ちください。', true);
    schedule(value);
  }
  return {
    get pending() {
      return !!pending;
    },
    stop,
    resume(roomId) {
      if (!roomId || pending?.roomId === roomId) return;
      if (pending) stop();
      try {
        const stored = JSON.parse(storage.getItem(key));
        if (stored?.roomId === roomId && stored.token) wait(stored);
      } catch {}
    },
    async apply(roomId, rawLabel) {
      const label = String(Number(rawLabel));
      if (pending?.roomId === roomId && pending.label === label) return;
      stop();
      const owner = generation;
      try {
        const result = await request('/api/admission', { mode, roomId, label });
        if (generation !== owner) return;
        const value = { roomId, label, token: result.token };
        try {
          storage.setItem(key, JSON.stringify(value));
        } catch {}
        wait(value);
      } catch (error) {
        if (generation === owner) notice(error.message, false);
      }
    },
  };
}
