import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';

// Run the real loader, scene transitions and synthesized score against an audio clock.
const timers = new Map(),
  sources = [],
  levels = [];
let timer = 0;
globalThis.setTimeout = (fn, ms) => {
  timers.set(++timer, { fn, ms });
  return timer;
};
globalThis.clearTimeout = (id) => timers.delete(id);
function fire() {
  assert.equal(timers.size, 1);
  const [id, { fn }] = timers.entries().next().value;
  timers.delete(id);
  fn();
}
const node = () => ({ connect() {}, disconnect() {} });
class Context {
  state = 'running';
  currentTime = 0;
  sampleRate = 12000;
  createBuffer(_, len) {
    const data = new Float32Array(len);
    return { getChannelData: () => data };
  }
  createGain() {
    return {
      ...node(),
      gain: {
        setTargetAtTime(value) {
          levels.push(value);
        },
      },
    };
  }
  createBufferSource() {
    const source = {
      ...node(),
      playbackRate: {},
      start(at) {
        sources.push({ at, source });
      },
      stop() {
        this.stopped = true;
      },
    };
    return source;
  }
}
const control = () => Object.assign(new EventTarget(), { setAttribute() {} });
const button = control(),
  status = control();
globalThis.window = Object.assign(new EventTarget(), {
  AudioContext: Context,
  appSettings: { values: { musicVolume: 20 } },
});
globalThis.document = Object.assign(new EventTarget(), {
  body: { matches: () => true },
  querySelector: (selector) => (selector === '#music-play-toggle' ? button : status),
  hidden: false,
});
globalThis.location = { pathname: '/race-teacher', search: '' };
globalThis.sessionStorage = globalThis.localStorage = {
  getItem() {
    return null;
  },
  setItem() {},
};
await import('../public/teacher-music.js');
const scene = (status, extra = {}) =>
  window.dispatchEvent(
    new CustomEvent('aomiyalingo-race-music', { detail: { id: 'one', status, ...extra } }),
  );
assert.equal(sources.length, 0);
button.dispatchEvent(new Event('click'));
for (let i = 0; i < 30 && !sources.length; i++) await tick();
assert.ok(sources.length);
assert.ok(sources[0].source.buffer.getChannelData(0).some((x) => Math.abs(x) > 0.01));
scene('countdown', { startsIn: 3000 });
assert.ok(sources.every((x) => x.source.stopped));
assert.equal([...timers.values()][0].ms, 3000);
fire();
const start = sources.length;
scene('running');
assert.equal(sources.length, start, 'ordinary polls cannot restart the melody');
const a = {},
  b = {};
window.aomiVoiceActivity(a, true);
window.aomiVoiceActivity(b, true);
window.aomiVoiceActivity(a, false);
assert.ok(Math.abs(levels.at(-1) - 0.028) < 1e-6);
window.aomiVoiceActivity(b, false);
assert.equal(levels.at(-1), 0.2);
scene('paused');
assert.equal(timers.size, 0);
scene('running');
assert.equal(timers.size, 1);
assert.notEqual(sources.length - start, 4, 'resume should not replay the downbeat');
scene('running', { sprint: true });
assert.equal(timers.size, 1);
scene('finished');
assert.equal(timers.size, 1, 'live finish plays the victory cue');
scene('countdown', { id: 'two', startsIn: 3000 });
scene('finished', { id: 'two' });
assert.equal(timers.size, 0);
window.appSettings.values.musicVolume = 0;
window.dispatchEvent(new Event('aomiyalingo-settings'));
scene('running', { id: 'three' });
assert.equal(timers.size, 0);
assert.equal(levels.at(-1), 0);
window.aomiVoiceActivity = null;
location.search = '?embedded=1';
await import('../public/teacher-music.js?embed');
assert.equal(window.aomiVoiceActivity, null);
console.log(
  'PASS: synthesized audio, gesture unlock, countdown, cancellation, pause, sprint, victory, overlapping voices, mute and embedded teacher settings.',
);
