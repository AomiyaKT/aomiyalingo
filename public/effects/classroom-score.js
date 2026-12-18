// Eight-bar original scores. Each beat is two steps, with the same motif
// re-orchestrated for the playground, the relay, and the festival drums.
const tunes = {
  practice: [
    [74, 0, 0, 0, 78, 0, 0, 0],
    [71, 0, 0, 0, 0, 0, 74, 0],
    [71, 0, 0, 0, 79, 0, 0, 0],
    [76, 0, 0, 0, 0, 0, 73, 0],
    [74, 0, 0, 0, 81, 0, 0, 0],
    [78, 0, 0, 0, 74, 0, 0, 0],
    [76, 0, 0, 0, 73, 0, 0, 0],
    [74, 0, 0, 0, 0, 0, 0, 0],
  ],
  lobby: [
    [74, 0, 78, 0, 81, 78, 76, 0],
    [71, 0, 74, 76, 0, 0, 0, 0],
    [71, 0, 74, 0, 79, 78, 74, 0],
    [76, 0, 0, 0, 0, 69, 71, 73],
    [74, 0, 78, 81, 0, 78, 76, 0],
    [71, 74, 0, 0, 78, 76, 74, 0],
    [71, 0, 74, 0, 76, 0, 73, 0],
    [74, 0, 0, 0, 0, 0, 0, 0],
  ],
  race: [
    [74, 0, 74, 78, 81, 0, 78, 0],
    [76, 0, 74, 0, 71, 74, 76, 0],
    [74, 0, 74, 79, 83, 0, 79, 0],
    [81, 0, 76, 0, 73, 0, 69, 0],
    [74, 0, 78, 81, 86, 0, 81, 0],
    [83, 81, 78, 0, 76, 74, 71, 0],
    [74, 0, 71, 74, 76, 0, 73, 0],
    [74, 0, 0, 69, 74, 0, 76, 78],
  ],
  win: [
    [74, 78, 81, 0, 86, 0, 0, 0],
    [83, 81, 78, 76, 74, 0, 0, 0],
  ],
};
const chords = [
  [50, 66, 69],
  [47, 62, 66],
  [43, 59, 62],
  [45, 61, 64],
  [50, 66, 69],
  [47, 62, 66],
  [43, 59, 62],
  [50, 66, 69],
];

function instrument(context, voice) {
  const rate = context.sampleRate;
  const length = { mallet: 1.15, bass: 0.6, drum: 0.42, rim: 0.09 }[voice];
  const buffer = context.createBuffer(1, Math.round(rate * length), rate);
  const sample = buffer.getChannelData(0);
  const tau = 2 * Math.PI;
  for (let i = 0; i < sample.length; i++) {
    const t = i / rate;
    const attack = Math.min(1, t / 0.003);
    const release = Math.min(1, (length - t) / 0.02);
    let sound;
    if (voice === 'mallet') {
      const phase = tau * 440 * t;
      sound =
        Math.sin(phase) * Math.exp(-5.3 * t) +
        (0.26 * Math.sin(phase * 2.01) + 0.12 * Math.sin(phase * 3.98)) * Math.exp(-16 * t);
    } else if (voice === 'bass') {
      const phase = tau * 110 * t;
      sound = (Math.sin(phase) + 0.27 * Math.sin(phase * 2)) * Math.exp(-7 * t);
    } else if (voice === 'drum') {
      // Pitch settles into the resonant skin after the initial strike.
      const phase = tau * (91 * t + 0.93 * (1 - Math.exp(-85 * t)));
      const strike = (Math.random() - 0.5) * Math.exp(-125 * t);
      sound = (Math.sin(phase) + 0.34 * Math.sin(phase * 1.55)) * Math.exp(-10 * t) + strike;
    } else {
      sound = (Math.sin(tau * 1230 * t) * 0.4 + Math.random() - 0.5) * Math.exp(-52 * t);
    }
    sample[i] = sound * attack * release * 0.7;
  }
  return buffer;
}

export function createClassroomScore(context, onFinish = () => {}) {
  const output = context.createGain();
  output.gain.value = 0;
  output.connect(context.destination);
  const sounds = new Map();
  const sources = new Set();
  let lastTrack, owner;
  let sequence = '',
    timer,
    step = 0,
    nextAt = 0;
  function note(voice, pitch, intensity) {
    if (!sounds.has(voice)) sounds.set(voice, instrument(context, voice));
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = sounds.get(voice);
    source.playbackRate.value = pitch;
    gain.gain.value = intensity;
    source.connect(gain);
    gain.connect(output);
    source.onended = () => {
      sources.delete(source);
      source.disconnect();
      gain.disconnect();
    };
    sources.add(source);
    source.start(nextAt);
  }
  function playStep(track) {
    const melody = tunes[track];
    const bar = Math.floor(step / 8) % melody.length;
    const tick = step % 8;
    const pitch = melody[bar][tick];
    const soft = track === 'lobby' || track === 'practice';
    const fanfare = track === 'win';
    const [root, third, fifth] = fanfare ? chords[0] : chords[bar];
    if (pitch) note('mallet', 2 ** ((pitch - 69) / 12), fanfare ? 0.45 : 0.31);
    if (tick === 0 || (!soft && tick === 4)) note('bass', 2 ** ((root - 45) / 12), 0.33);
    if (tick === 0 || tick === 5) {
      note('mallet', 2 ** ((third - 69) / 12), 0.13);
      note('mallet', 2 ** ((fifth - 69) / 12), 0.11);
    }
    if (!soft) {
      if (tick === 0 || tick === 4) note('drum', 1.2, 0.32);
      if (tick === 2 || tick === 6 || (tick === 7 && bar % 4 === 3)) note('rim', 1, 0.32);
    }
  }
  function schedule() {
    const [track, sprint] = sequence.split('/');
    const bpm = { practice: 72, lobby: 88, race: 123, win: 151 }[track];
    const beat = 30 / (bpm * (sprint ? 1.2 : 1));
    if (nextAt < context.currentTime) nextAt = context.currentTime + 0.012;
    while (nextAt < context.currentTime + 0.16) {
      if (track === 'win' && step >= tunes.win.length * 8) {
        timer = setTimeout(onFinish, 800);
        return;
      }
      playStep(track);
      nextAt += beat;
      step++;
    }
    timer = setTimeout(schedule, 70);
  }
  function stop() {
    clearTimeout(timer);
    for (const source of sources) source.stop();
    sources.clear();
  }
  function change(name, id) {
    if (sequence === name && owner === id) return;
    const next = name.split('/')[0];

    stop();
    if (id !== owner || (next && next !== lastTrack)) step = 0;
    if (next) lastTrack = next;
    owner = id;
    sequence = name;
    if (name) {
      nextAt = context.currentTime + 0.025;
      schedule();
    }
  }
  function volume(value, fast = false) {
    output.gain.setTargetAtTime(value, context.currentTime, fast ? 0.014 : 0.07);
  }
  return { change, volume };
}
