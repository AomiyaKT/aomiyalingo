(() => {
  if (document.querySelector('#lantern-demo')) return;
  const $ = (q) => document.querySelector(q);
  const lang = () => document.documentElement.lang === 'en';
  const glyph = (name, paths) =>
    '<svg class="night-icon ' +
    name +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    paths +
    '</svg>';
  const lock = glyph(
    'lock',
    '<rect x="4.5" y="10" width="15" height="11" rx="3"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v2"/>',
  );
  const eye = glyph(
    'eye',
    '<path d="M2 12q10-15 20 0-10 15-20 0Z"/><circle cx="12" cy="12" r="3"/><path class="slash" d="m3 3 18 18"/>',
  );
  const access = $('.teacher-home #teacher-access');
  if (access) {
    const field = $('#teacher-password');

    const group = document.createElement('div');
    group.className = 'password-box';
    field.replaceWith(group);
    group.innerHTML =
      lock + '<button type="button" class="reveal" aria-pressed="false">' + eye + '</button>';
    const reveal = group.lastElementChild;
    group.insertBefore(field, reveal);
    reveal.onclick = () => {
      field.type = field.type === 'password' ? 'text' : 'password';
      reveal.setAttribute('aria-pressed', String(field.type === 'text'));
      field.focus();
    };
    const heading = document.createElement('div');
    heading.className = 'festival-title';
    heading.translate = false;
    heading.innerHTML = '<span>青森ねぶた祭</span><i></i>AOMORI NEBUTA';
    $('.login-art').prepend(heading);
    $('.login-art h2').textContent = '灯りのものがたり';
    const motto = document.createElement('p');
    motto.className = 'motto';
    motto.textContent = '学ぶたび、青森の夜が輝く。';
    $('.login-art').append(motto);
    document.title = 'Aomiyalingo・灯りのものがたり';
    const entryHead = document.createElement('div');
    entryHead.className = 'gate-title';
    const title = $('.login-fields h1');
    title.before(entryHead);
    entryHead.append(title, $('.login-fields>p'));
    const spirit = document.createElement('span');
    spirit.className = 'gate-spirit';
    entryHead.append(spirit);
    const revealLabel = () =>
      reveal.setAttribute('aria-label', lang() ? 'Show password' : 'パスワードを表示');
    revealLabel();
    new MutationObserver(revealLabel).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['lang'],
    });
  }
  const mascot = $('.lesson-mascot img'),
    feedback = $('#feedback');
  if (mascot && feedback && $('#question-text') && $('#audio-play') && $('#answers')) {
    let streak = 0,
      last = 'think';
    const frame = mascot.parentNode;
    const word = $('#question-text');
    const fitWord = () => {
      const longest = Math.max(
        6,
        ...word.textContent
          .trim()
          .split(/\s+/)
          .map((w) => w.length),
      );
      word.style.setProperty('--word-size', Math.min(8, 54 / longest) + 'vw');
    };
    new MutationObserver(fitWord).observe(word, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    fitWord();
    const change = () => {
      const state = feedback.hidden
        ? 'think'
        : feedback.classList.contains('wrong')
          ? 'encourage'
          : 'cheer';
      if (state === last) return;
      last = state;
      if (state === 'cheer') streak++;
      else if (state === 'encourage') streak = 0;
      frame.classList.toggle('lit-streak', streak >= 2);
      frame.dataset.pose = state;
      mascot.src = '/art/light-' + state + '.webp';
    };
    $('#course-continue')?.addEventListener('click', () => {
      streak = 0;
      frame.classList.remove('lit-streak');
    });
    const rig = document.createElement('span');
    rig.className = 'lamp-rig';
    frame.dataset.pose = 'think';
    frame.append(rig);
    rig.append(mascot);
    rig.insertAdjacentHTML(
      'beforeend',
      '<svg viewBox="0 0 627 627" aria-hidden="true"><g class="lids" fill="#fff1ba" stroke="#29171a" stroke-width="8" stroke-linecap="round"><ellipse cx="298" cy="282" rx="45" ry="34" stroke="none" transform="rotate(-20 298 282)"/><ellipse cx="421" cy="252" rx="35" ry="37" stroke="none" transform="rotate(-20 421 252)"/><path d="M270 280q32 18 59 -10M399 252q25 18 48 -10" fill="none"/></g><g class="speaking"><ellipse cx="382" cy="325" rx="15" ry="20" fill="#ffedb3"/><path d="M368 323q11 22 28 -6" stroke="#621c13" stroke-width="5" fill="none" stroke-linecap="round"/></g></svg>',
    );
    for (let i = 0; i < 8; i++) {
      const flake = document.createElement('i');
      flake.style.setProperty('--turn', i * 45 + 'deg');
      rig.append(flake);
    }
    const talk = () => {
      const speaking = $('#audio-play').classList.contains('is-playing');
      rig.classList.toggle('talking', speaking);
      window.aomiVoiceActivity?.(rig, speaking);
    };
    new MutationObserver(talk).observe($('#audio-play'), {
      attributes: true,
      attributeFilter: ['class'],
    });
    const look = (e) => {
      const a = e.target.closest('.answer');
      if (a)
        rig.style.setProperty(
          '--look',
          a.getBoundingClientRect().left < innerWidth / 2 ? '5deg' : '10deg',
        );
    };
    $('#answers').addEventListener('pointerover', look);
    $('#answers').addEventListener('focusin', look);
    $('#answers').addEventListener('pointerleave', () => rig.style.removeProperty('--look'));
    new MutationObserver(change).observe(feedback, {
      attributes: true,
      attributeFilter: ['class', 'hidden'],
    });
  }
  // Add a small welcome illustration to the actual attendance sheet.
  const join = $('#join-dialog');
  if (join) {
    const img = new Image();
    img.className = 'entry-lamp';
    img.alt = '';
    img.src = '/art/light-welcome.webp';
    join.prepend(img);
  }
  const pack = $('.teacher-home .app-header #settings-open');
  if (pack) {
    const gallery = document.createElement('a');
    gallery.href = '/artwork.html';
    gallery.rel = 'noopener';
    gallery.className = 'art-link';
    gallery.textContent = 'ねぶた画廊';
    pack.before(gallery);
  }
  const body = $('.login-art img');
  if (body) {
    const puppet = document.createElement('div');
    puppet.className = 'nebuta-player';
    body.src = '/art/light-welcome.webp';
    $('.gate-spirit').append(puppet);
    puppet.append(body);
    puppet.insertAdjacentHTML(
      'beforeend',
      '<svg viewBox="0 0 627 627" aria-hidden="true"><g class="lids"><path fill="#fff2c2" d="M256 280Q263 223 319 257L326 299Q260 321 256 280M373 307L387 257Q439 241 439 292Q438 325 373 307"/><path stroke="#351711" stroke-width="8" fill="none" stroke-linecap="round" d="M267 277q27 22 48 0M382 281q21 23 47 5"/></g></svg>',
    );
    puppet.ariaHidden = 'true';
    const replay = () => {
      if (puppet.classList.contains('greeting')) return;
      if (
        document.documentElement.classList.contains('reduce-motion') ||
        matchMedia('(prefers-reduced-motion: reduce)').matches
      )
        return;
      puppet.classList.add('greeting');
      body.src = '/art/light-cheer.webp';
      setTimeout(() => {
        body.src = '/art/light-welcome.webp';
        puppet.classList.remove('greeting');
      }, 1000);
    };
    puppet.addEventListener('pointerenter', replay);
    puppet.addEventListener('click', replay);
    const sky = document.createElement('div');
    sky.className = 'night-sparks';
    sky.ariaHidden = 'true';
    for (let i = 0; i < 15; i++) {
      const dust = document.createElement('i');
      dust.style.cssText =
        'left:' +
        (4 + ((i * 29) % 92)) +
        '%;bottom:' +
        (8 + ((i * 37) % 50)) +
        '%;animation-delay:-' +
        i * 1.9 +
        's;animation-duration:' +
        (9 + (i % 6)) +
        's';
      sky.append(dust);
    }
    access.prepend(sky);
  }
  const banner = $('.home-unit') || $('.race-track-panel');
  if (banner) {
    const glow = document.createElement('div');
    glow.className = 'sky-glow';
    glow.setAttribute('aria-hidden', 'true');
    banner.append(glow);
  }
  const pic = $('.race-student #race-wait>img');
  if (pic) {
    const present = () => {
      const state = document.body.dataset.racePhase;
      pic.src =
        '/art/light-' +
        (state === 'finished' ? 'cheer' : state === 'ready' ? 'welcome' : 'encourage') +
        '.webp';
    };
    new MutationObserver(present).observe(document.body, {
      attributes: true,
      attributeFilter: ['data-race-phase'],
    });
    present();
  }
  const gallery = $('.art-link');
  if (gallery) gallery.setAttribute('aria-label', 'ねぶた画廊');
})();
// Lantern trail, shared with the self-contained art book.
(() => {
  const $ = (q) => document.querySelector(q);
  const make = (tag, cls) => Object.assign(document.createElement(tag), { className: cls });
  const art = $('#lantern-demo');
  const en = () => document.documentElement.lang === 'en';

  const observe = (el, fn, opts) => {
    if (el) {
      new MutationObserver(fn).observe(el, opts);
      fn();
    }
  };
  function fireworks() {
    const sky = make('div', 'hanabi');
    sky.ariaHidden = 'true';
    for (let n = 0; n < 3; n++) {
      const flower = make('span', 'burst');
      for (let i = 0; i < 28; i++) {
        const ray = make('i', '');
        ray.style.setProperty('--angle', (i * 360) / 28 + 'deg');
        flower.append(ray);
      }
      sky.append(flower);
    }
    return sky;
  }
  function map(path) {
    const nodes = [...path.querySelectorAll(':scope > .path-node')];
    if (!nodes.length) return;
    const count = nodes.length,
      lit = nodes.filter((a) => a.classList.contains('finished')).length;
    const frame = make('div', 'lantern-map');
    frame.translate = false;
    const label = make('div', 'trail-caption');
    label.innerHTML =
      '<span>' +
      (en() ? 'Lantern trail' : '灯りの道') +
      '</span><b>' +
      lit +
      ' / ' +
      count +
      '</b>';
    const route = make('div', 'lantern-route');
    frame.append(label, route);
    if (lit === count) {
      frame.classList.add('full-moon');
      frame.append(fireworks());
    }
    nodes.forEach((el, i) => {
      el.classList.add('chochin');
      if (i === lit) el.setAttribute('aria-current', 'step');
      el.setAttribute('role', 'img');
      el.title = el.getAttribute('aria-label') || String(i + 1);
      const text = make('b', '');
      text.textContent = i < lit ? '✓' : String(i + 1);
      el.replaceChildren(text);
      route.append(el);
    });
    path.replaceChildren(frame);
    const layout = () => {
      const compact = matchMedia('(max-width:740px)').matches;
      const cols = compact ? 4 : 3;
      const rows = Math.ceil(count / cols);
      frame.style.setProperty('--rows', rows);
      const points = nodes.map((node, i) => {
        const row = Math.floor(i / cols),
          across = Math.min(count - row * cols, cols);
        const x =
          50 +
          ((i % cols) - (across - 1) / 2) *
            (row % 2 ? -1 : 1) *
            (compact ? 20 : 23) *
            (1 - (0.18 * row) / rows);
        const y = 100 - ((row + 0.5) * 100) / rows;
        node.style.left = x + '%';
        node.style.top = y + '%';
        return [x, y];
      });
      let svg =
        '<svg class="cord" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" fill="none">';
      points.slice(1).forEach(([x, y], i) => {
        const [a, b] = points[i],
          bend = (Math.floor(i / cols) % 2 ? -1 : 1) * 13;
        const line =
          b === y
            ? 'Q' + (x + a) / 2 + ' ' + (y + 10 / rows) + ' ' + x + ' ' + y
            : 'C' + (a + bend) + ' ' + b + ' ' + (x + bend) + ' ' + y + ' ' + x + ' ' + y;
        svg +=
          '<path vector-effect="non-scaling-stroke" d="M' +
          a +
          ' ' +
          b +
          line +
          '" ' +
          (i < lit
            ? 'stroke="#ffbe65" stroke-width="2.5"'
            : 'stroke="#c3cbcd" stroke-dasharray="3 5" stroke-width="1.7"') +
          '/>';
      });
      route.querySelector('.cord')?.remove();
      route.insertAdjacentHTML('afterbegin', svg + '</svg>');
      if (path.clientHeight)
        path.scrollTop =
          lit === count ? 0 : route.offsetTop + nodes[lit].offsetTop - path.clientHeight * 0.64;
    };
    path._trail?.disconnect();
    path._trail = new ResizeObserver(layout);
    path._trail.observe(path);
    layout();
  }
  const path = $('#course-path');
  if (path) {
    path.classList.add('parade');
    observe(path, () => map(path), { childList: true });
  }
  function finish(box) {
    const finale = /今回の練習が終わりました|Practice complete/i.test(
      $('#complete-title').textContent,
    );
    box.classList.toggle('finale', finale);
    if (finale && !box.querySelector('.hanabi')) box.append(fireworks());
    if (!finale) box.querySelector('.hanabi')?.remove();
  }
  const complete = $('#lesson-complete');
  if (complete)
    observe($('#complete-title'), () => finish(complete), {
      childList: true,
      subtree: true,
      characterData: true,
    });
  const banner = $('.student-unit .exercise-tag');
  observe(
    banner,
    () => {
      const unit = Number(banner.textContent.match(/unit\s*(\d+)/i)?.[1]) || 1;
      banner.parentElement.dataset.float = (unit - 1) % 4;
    },
    { childList: true, characterData: true, subtree: true },
  );
  if (art) {
    const demo = $('#trial-path'),
      bar = $('#lamps'),
      show = $('#show-dance');
    function preview() {
      const lit = Number(bar.value),
        total = Number(bar.max);
      demo.replaceChildren();
      for (let i = 0; i < total; i++) {
        const el = make('span', 'path-node ' + (i < lit ? 'finished' : i === lit ? 'current' : ''));
        el.setAttribute(
          'aria-label',
          'レッスン ' + (i + 1) + (i < lit ? ' 完了' : i === lit ? ' 次のレッスン' : ''),
        );
        demo.append(el);
      }
      map(demo);
      $('#trial-count').textContent = lit + ' / ' + total;
      art.classList.remove('finale');
      void art.offsetWidth;
      art.classList.toggle('finale', lit === total);
      show.textContent = lit === total ? 'もう一度  ·  重播' : '全点灯  ·  看通关';
      $('#add-light').disabled = lit === total;
    }
    bar.oninput = preview;
    show.onclick = () => {
      bar.value = bar.max;
      preview();
    };
    $('#add-light').onclick = () => {
      bar.stepUp();
      preview();
    };
    $('#float-cycle').onclick = () => {
      art.dataset.float = (Number(art.dataset.float) + 1) % 4;
    };
    preview();
  }
})();
