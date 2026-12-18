'use strict';
(() => {
  const path = location.pathname.replace(/\/$/, '');
  const teacher = document.body.matches('.teacher-page,.race-teacher');
  if (!teacher) return;
  if (new URLSearchParams(location.search).get('embedded') === '1') {
    if (window.parent && window.parent !== window) {
      const channel = {};
      try {
        const notify = window.parent.aomiVoiceActivity;
        window.aomiVoiceActivity = (_, speaking) => notify?.(channel, speaking);
        window.addEventListener('pagehide', () => notify?.(channel, false));
      } catch {}
    }
    return;
  }
  if (window.aomiVoiceActivity) return;

  const pausedKey = 'aomi.teacher.music.paused';
  const Context = window.AudioContext || window.webkitAudioContext;
  let userPaused = false;
  try {
    userPaused = sessionStorage.getItem(pausedKey) === 'true';
  } catch {}
  const button = document.querySelector('#music-play-toggle');
  const status = document.querySelector('#music-status');
  if (!button || !status) return;
  const volume = () => window.appSettings.values.musicVolume / 100;
  const voices = new Set();
  let context, score, loading, startTimer, previous;
  let theme = 'lobby';
  let failed = !Context;
  let leaving = false;
  const audible = () => !userPaused && !document.hidden && !leaving && volume() > 0;
  const playing = () => audible() && score && context.state === 'running';

  function sync() {
    const active = Boolean(playing() && theme);
    score?.volume(volume() * (voices.size ? 0.14 : 1), voices.size > 0);
    score?.change(active ? theme : '', previous?.id);
    button.textContent = active ? '音楽を一時停止' : '音楽を再生';
    button.setAttribute('aria-pressed', String(active));
    status.textContent = failed
      ? '音楽を読み込めませんでした。「音楽を再生」で再試行できます。'
      : volume() === 0
        ? '音量0% · 消音中'
        : userPaused || !theme
          ? '一時停止中'
          : active
            ? '再生中 · 先生のページだけで流れます。'
            : '画面をクリックすると音楽が始まります。';
  }
  function unlock() {
    if (!Context || !audible()) return;
    try {
      if (!context || context.state === 'closed') {
        context = new Context({ latencyHint: 'playback' });
        context.onstatechange = sync;
      }
      // Resume inside the gesture. Module and buffer preparation may finish later.
      if (context.state !== 'running') context.resume().then(sync, sync);
      if (!score && !loading) {
        loading = import('./effects/classroom-score.js')
          .then(({ createClassroomScore }) => {
            score = createClassroomScore(context, () => {
              if (theme === 'win') {
                theme = '';
                sync();
              }
            });
            failed = false;
          })
          .catch(() => {
            failed = true;
          })
          .finally(() => {
            loading = null;
            sync();
          });
      }
    } catch {
      failed = true;
      sync();
    }
  }
  button.addEventListener('click', () => {
    userPaused = Boolean(playing() && theme);
    try {
      sessionStorage.setItem(pausedKey, String(userPaused));
    } catch {}
    unlock();
    sync();
  });
  for (const type of ['pointerdown', 'keydown']) {
    document.addEventListener(
      type,
      (event) => {
        if (event.isTrusted && event.target !== button && !playing()) unlock();
      },
      { capture: true },
    );
  }
  window.aomiVoiceActivity = (owner, speaking) => {
    if (speaking) voices.add(owner);
    else voices.delete(owner);
    score?.volume(volume() * (voices.size ? 0.14 : 1), speaking);
  };
  window.addEventListener('aomiyalingo-settings', () => {
    unlock();
    sync();
  });
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', () => {
    leaving = true;
    voices.clear();
    clearTimeout(startTimer);
    sync();
  });
  window.addEventListener('pageshow', () => {
    leaving = false;
    sync();
  });

  function scene(next) {
    const prior = previous;
    previous = next;
    clearTimeout(startTimer);
    if (next?.status === 'countdown') {
      theme = '';
      // Race timestamps are in milliseconds.
      if (Number.isFinite(next.startsIn)) {
        startTimer = setTimeout(
          () => scene({ ...next, status: 'running' }),
          Math.max(0, next.startsIn),
        );
      }
    } else if (next?.status === 'paused') theme = '';
    else if (next?.status === 'running') {
      theme = 'race' + (next.sprint ? '/sprint' : '');
    } else if (next?.status === 'finished' || next?.status === 'intermission') {
      if (prior?.id !== next.id || prior.status !== next.status) {
        const endingLiveGame =
          prior?.id === next.id && ['paused', 'running'].includes(prior.status);
        theme = endingLiveGame && playing() ? 'win' : '';
      }
    } else theme = path === '/teacher' ? 'practice' : 'lobby';
    sync();
  }
  window.addEventListener('aomiyalingo-race-music', (event) => scene(event.detail));
  scene(window.teacherRaceMusicState || null);
})();
