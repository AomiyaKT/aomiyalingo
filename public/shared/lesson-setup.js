import { curriculumValue, curriculumSelection } from './curriculum.js';
import { setTextIfChanged } from './dom.js';

const label = { practice: '単語練習', race: '単語レース' };
const storageKey = 'aomiyalingo.lesson.v1';

// Save only the successful setup. Session keys, teacher credentials and results
// never belong to a preset. Private browsing can disable storage entirely.
export function rememberLesson(mode, settings) {
  try {
    const previous = readLessons();
    localStorage.setItem(storageKey, JSON.stringify({ ...previous, last: mode, [mode]: settings }));
  } catch {}
}

function readLessons() {
  try {
    return JSON.parse(localStorage.getItem(storageKey)) || {};
  } catch {
    return {};
  }
}

export function lastLesson(mode) {
  const lessons = readLessons();
  mode ||= lessons.last;
  if (!Object.hasOwn(label, mode)) return null;
  const values = lessons[mode];
  if (!values) return null;
  const material = curriculumValue(values.grade, values.unit);
  const entry = curriculumSelection(material);
  if (entry.grade !== values.grade || entry.unit !== values.unit) return null;
  return { ...values, material, surface: mode, caption: label[mode] + ' · ' + entry.label };
}

export function repeatRequested() {
  if (!globalThis.location?.search) return false;
  const params = new URLSearchParams(location.search);
  if (params.get('reuse') !== '1') return false;
  // The shortcut opens setup once. A later reload must show the active classroom.
  params.delete('reuse');
  const query = params.toString();
  history.replaceState(
    history.state,
    '',
    location.pathname + (query ? '?' + query : '') + location.hash,
  );
  return true;
}

// A removed roster must never silently switch a restricted lesson to open entry.
export function selectSavedRoster(select, rosterId) {
  if (!rosterId) return;
  const exists = [...select.options].some((option) => option.value === rosterId);
  if (exists) {
    select.value = rosterId;
    return;
  }
  const missing = new Option('前回の名簿が見つかりません。選び直してください', '');
  missing.disabled = true;
  select.prepend(missing);
  select.selectedIndex = 0;
  select.setCustomValidity(missing.textContent);
  select.addEventListener(
    'change',
    () => {
      select.setCustomValidity('');
      missing.remove();
    },
    { once: true },
  );
}

// The modal takes over only the public, live parts of the board. Moving these
// elements keeps the original timers, sprites and progress renderers running.
// A placeholder returns each element to its exact place after Escape or exit.
export function installProjection(mode, { button, before, image, panels = [] }) {
  if (!button && !before?.before) return () => {};
  if (!button) {
    button = document.createElement('button');
    button.type = 'button';
    button.className = 'home-button';
    button.innerHTML =
      '<svg class="coast-icon" aria-hidden="true"><use href="#i-screen"/></svg> 大きく映す';
    before.before(button);
  }
  button.classList.add('lesson-project');
  button.hidden = true;
  button.setAttribute('aria-haspopup', 'dialog');
  let current, view;
  function refresh() {
    if (!view) return;
    if (!current || current.id !== view.id) {
      view.dialog.close();
      return;
    }
    const { status, count, detail, accepting, action } = current;
    const target = action && document.getElementById(action);
    view.action.hidden = !target;
    if (target) {
      setTextIfChanged(view.action, target.textContent);
      view.action.disabled = target.disabled || !!current.blocked;
    }
    setTextIfChanged(view.status, status);
    setTextIfChanged(view.count, count + '人');
    setTextIfChanged(view.detail, detail);
    view.detail.hidden = !detail;
    view.join.hidden = !accepting || !image?.src;
    if (!view.join.hidden && view.qr.src !== image.src) view.qr.src = image.src;
    view.dialog.classList.toggle('with-qr', !view.join.hidden);
  }
  button.onclick = () => {
    if (!current || view) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'lesson-projection lesson-' + mode;
    dialog.setAttribute('aria-label', label[mode] + ' · テレビ表示');
    dialog.innerHTML = `
      <div class="lesson-bar">
        <strong></strong><button type="button" class="lesson-action" hidden></button><button type="button" class="lesson-exit" autofocus>先生の画面に戻る</button>
      </div>
      <div class="lesson-body">
        <div class="lesson-join"><img alt="生徒参加用QRコード"><b>読み取って参加</b></div>
        <div class="lesson-main">
          <div class="lesson-info">
            <div><span>参加人数</span><b></b></div>
            <div><strong></strong><span></span></div>
          </div>
          <div class="lesson-live"></div>
        </div>
      </div>`;
    const find = (selector) => dialog.querySelector(selector);
    find('.lesson-bar strong').textContent = label[mode];
    find('.lesson-exit').onclick = () => dialog.close();
    view = {
      dialog,
      id: current.id,
      status: find('.lesson-info strong'),
      count: find('.lesson-info b'),
      detail: find('.lesson-info div + div span'),
      action: find('.lesson-action'),
      qr: find('img'),
      join: find('.lesson-join'),
    };
    view.action.onclick = () => {
      if (!current?.action || current.blocked) return;
      const original = document.getElementById(current.action);
      if (!original.hidden && !original.disabled) original.click();
    };
    const slots = panels.filter(Boolean).map((node) => {
      const slot = document.createComment('projection');
      node.replaceWith(slot);
      find('.lesson-live').append(node);
      return () => slot.replaceWith(node);
    });
    const mediaObserver = new MutationObserver(refresh);
    if (image) mediaObserver.observe(image, { attributes: true, attributeFilter: ['src'] });
    dialog.onclose = () => {
      mediaObserver.disconnect();
      for (const restore of slots) restore();
      dialog.remove();
      button.setAttribute('aria-pressed', 'false');
      view = null;
    };
    refresh();
    document.body.append(dialog);
    dialog.showModal();
    button.setAttribute('aria-pressed', 'true');
  };
  return (next) => {
    current = next;
    button.hidden = !next;
    refresh();
  };
}
