// One music player per teacher document. Restore position across room changes.
(() => {
  if (new URLSearchParams(location.search).get('embedded') === '1') return;
  const prefs = 'aomiyalingo.settings.v1';
  const session = 'nebuta.shw.';
  const load = (k) => {
    try {
      return sessionStorage.getItem(session + k);
    } catch {
      return null;
    }
  };
  const save = (k, v) => {
    try {
      sessionStorage.setItem(session + k, String(v));
    } catch {}
  };
  const audio = new Audio();
  if (!audio.canPlayType('audio/mp4')) return;
  audio.id = 'nebuta-track';
  audio.preload = 'none';
  audio.src = '/music/shw-nebuta.m4a';
  document.body.append(audio);
  {
    const voices = new Set();
    let paused = load('paused') === 'true',
      starting = false,
      volume = 20;
    try {
      const v = JSON.parse(localStorage.getItem(prefs))?.musicVolume;
      if (Number.isFinite(v)) volume = v;
    } catch {}
    const update = () => window.dispatchEvent(new Event('nebuta-state'));
    const levels = () => {
      audio.volume = Math.min(1, Math.max(0, volume / 100)) * (voices.size ? 0.14 : 1);
    };
    let channel;
    try {
      channel = new BroadcastChannel('nebuta-shw');
      channel.onmessage = () => {
        if (!audio.paused) {
          paused = true;
          save('paused', true);
          audio.pause();
        }
      };
    } catch {}
    function play() {
      if (paused || !volume || starting || !audio.paused) return;
      if (audio.error) audio.load();
      starting = true;
      audio
        .play()
        .catch(() => {})
        .finally(() => {
          starting = false;
          update();
        });
    }
    function change(value) {
      volume = Number(value);
      try {
        const state = JSON.parse(localStorage.getItem(prefs)) || {};
        state.musicVolume = volume;
        localStorage.setItem(prefs, JSON.stringify(state));
      } catch {}
      levels();
      if (!volume) audio.pause();
      else play();
      update();
    }
    audio.loop = true;
    levels();
    const resume = Number(load('position'));
    if (resume > 0 && resume < 336)
      audio.addEventListener(
        'loadedmetadata',
        () => {
          audio.currentTime = resume;
        },
        { once: true },
      );
    audio.addEventListener('playing', () => {
      channel?.postMessage('playing');
      update();
    });
    for (const e of ['pause', 'error', 'timeupdate', 'loadedmetadata'])
      audio.addEventListener(e, update);
    const bookmark = () => {
      if (audio.readyState) save('position', audio.currentTime);
    };
    audio.addEventListener('timeupdate', bookmark);
    window.addEventListener('pagehide', bookmark);
    window.addEventListener('pageshow', play);
    window.nebutaPlayer = {
      audio,
      play,
      change,
      get volume() {
        return volume;
      },
      toggle() {
        paused = !audio.paused;
        save('paused', paused);
        if (paused) audio.pause();
        else play();
        update();
      },
      voice(key, on) {
        if (on) voices.add(key);
        else voices.delete(key);
        levels();
      },
    };
  }
  const host = window;
  const player = host.nebutaPlayer;
  if (!player) return;
  const track = player.audio;
  const gallery = !!document.querySelector('#lantern-demo');

  const owners = new Set(),
    channel = {};
  const duck = (owner, on) => {
    if (on) owners.add(owner);
    else owners.delete(owner);
    player.voice(channel, owners.size > 0);
  };
  window.aomiVoiceActivity = duck;
  for (const e of ['play', 'pause', 'ended', 'error', 'emptied'])
    document.addEventListener(
      e,
      (ev) => {
        if (ev.target instanceof HTMLMediaElement && ev.target !== track)
          duck(ev.target, e === 'play');
      },
      true,
    );
  for (const e of ['pointerdown', 'click', 'keydown'])
    document.addEventListener(
      e,
      (event) => {
        if (
          event.isTrusted &&
          !event.target.closest?.(
            '.sound-toggle,#music-play-toggle,#music-volume,#track-menu input',
          )
        )
          player.play();
      },
      true,
    );
  const $ = (q) => document.querySelector(q);
  const jp = () => document.documentElement.lang !== 'en';
  const menu = document.createElement('div');
  menu.className = 'sound-dock';
  menu.translate = false;
  menu.innerHTML =
    '<button type="button" class="sound-toggle" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V6l11-3v12M9 10l11-3"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="17" cy="15" rx="3" ry="2.5"/></svg><span></span></button><button class="track-choose" type="button" aria-expanded="false" aria-controls="track-menu" aria-label="音楽の音量"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 8 5 5 5-5"/></svg></button>';

  const popup = document.createElement('div');
  popup.id = 'track-menu';
  popup.hidden = true;
  popup.translate = false;
  popup.innerHTML =
    '<b>ねぶた囃子</b><div class="track-line"><span>笛・太鼓・鉦</span><span class="track-time"></span></div><label><span>音量</span><input type="range" min="0" max="100" step="5"></label><small>SHW「ねぶた囃子風」 · <a href="https://shw.in/sozai/" target="_blank" rel="noopener">SHW ↗</a></small>';
  menu.append(popup);
  const open = menu.querySelector('.track-choose'),
    control = menu.querySelector('.sound-toggle'),
    slider = popup.querySelector('input');
  const settings = $('#music-volume'),
    button = $('#music-play-toggle'),
    status = $('#music-status');
  {
    const hook = $('.app-header #settings-open');
    if (hook) hook.before(menu);
    else if (gallery) $('#gallery-sound').append(menu);
    else $('.mast')?.append(menu);
  }
  function setOpen(yes) {
    popup.hidden = !yes;
    open.setAttribute('aria-expanded', String(yes));
  }
  open.onclick = () => setOpen(popup.hidden);
  for (const event of ['pointerdown', 'click', 'focusin'])
    document.addEventListener(
      event,
      (e) => {
        if (!popup.hidden && !menu.contains(e.target)) setOpen(false);
      },
      true,
    );
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !popup.hidden) {
      setOpen(false);
      open.focus();
    }
  });
  const setVolume = (value) => {
    if (settings) {
      settings.value = value;
      settings.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      if (window.appSettings) window.appSettings.values.musicVolume = Number(value);
      player.change(value);
    }
  };
  slider.oninput = () => setVolume(slider.value);
  function toggle() {
    setOpen(false);
    if (!player.volume) {
      setVolume(20);
      if (!track.paused) return;
    }
    player.toggle();
  }
  control.onclick = toggle;
  if (button) button.onclick = toggle;
  const stamp = () =>
    Math.floor(track.currentTime / 60) +
    ':' +
    String(Math.floor(track.currentTime % 60)).padStart(2, '0');
  const time = popup.querySelector('.track-time');
  const hint = $('#gallery-time');
  function reflect() {
    const playing = !track.paused;
    const t = stamp() + ' / 5:36';
    if (time.textContent !== t) time.textContent = t;
    if (hint && hint.textContent !== t) hint.textContent = t;
    const label = playing ? (jp() ? '一時停止' : 'Pause') : jp() ? '再生' : 'Play';
    const state = [playing, jp(), player.volume, !!track.error].join();
    if (state === menu.dataset.state) return;
    menu.dataset.state = state;
    control.setAttribute('aria-pressed', String(playing));
    control.setAttribute('aria-label', label + ' · ねぶた囃子風');
    control.querySelector('span').textContent = playing ? label : jp() ? 'お囃子' : 'Music';
    open.setAttribute('aria-label', jp() ? '音楽の音量' : 'Music volume');
    popup.querySelector('b').textContent = jp() ? 'ねぶた囃子' : 'Nebuta music';
    popup.querySelector('.track-line span').textContent = jp()
      ? '笛・太鼓・鉦'
      : 'Flute, drums & gongs';
    popup.querySelector('label span').textContent = jp() ? '音量' : 'Volume';
    slider.value = player.volume;
    if (button) {
      button.textContent = jp() ? '音楽を' + label : label + ' music';
      button.setAttribute('aria-pressed', String(playing));
    }
    if (status)
      status.textContent = track.error
        ? jp()
          ? '再生できません。もう一度お試しください。'
          : 'Could not play. Try again.'
        : playing
          ? 'SHW · ねぶた囃子風 ↻'
          : !player.volume
            ? '0%'
            : jp()
              ? '再生ボタンで音楽が始まります。'
              : 'Press Play to start music.';
  }
  window.addEventListener('aomiyalingo-settings', () => {
    if (settings && Number(settings.value) !== player.volume) player.change(settings.value);
  });
  if (document.documentElement)
    new MutationObserver(reflect).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['lang'],
    });
  function attach() {
    host.addEventListener('nebuta-state', reflect);

    reflect();
    player.play();
  }
  window.addEventListener('pageshow', attach);
  window.addEventListener('pagehide', () => {
    host.removeEventListener('nebuta-state', reflect);
    owners.clear();
    player.voice(channel, false);
  });
  attach();
})();
