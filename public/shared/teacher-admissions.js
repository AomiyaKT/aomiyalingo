import { selectSavedRoster, lastLesson } from './lesson-setup.js';
import { translateUI } from './i18n.js';

export function createTeacherAdmissions({ setup, panel, mode, request, onRestore, refreshRoom }) {
  const editor = setup?.querySelector('details');
  if (!editor || !panel?.querySelector('[data-admission-list]'))
    return { selected: () => '', show() {} };
  const select = setup.querySelector('select');
  const name = setup.querySelector('input');
  const numbers = setup.querySelector('textarea');
  const save = setup.querySelector('button');
  const setupStatus = setup.querySelector('[role=status]');
  const list = panel.querySelector('[data-admission-list]');
  const status = panel.querySelector('[role=status]');
  const summary = panel.querySelector('summary');
  let previous = lastLesson(mode)?.rosterId;
  if (previous) select.setCustomValidity('名簿を読み込んでいます');
  let rosters = [];
  let room = null;
  let loading = false;
  let writing = false;
  let labelSignature = '';
  let lastLoad = 0;
  let loaded = false;
  let pending;

  function selectRosters(selected) {
    const options = [new Option('名簿を使わない', '')];
    for (const roster of rosters) {
      const option = new Option(roster.name + ' · ' + roster.labels.length + '人', roster.id);
      option.translate = false;
      options.push(option);
    }
    select.replaceChildren(...options);
    if (rosters.some((roster) => roster.id === selected)) select.value = selected;
  }
  function editSelection() {
    const roster = rosters.find((item) => item.id === select.value);
    name.value = roster?.name || '';
    numbers.value = roster?.labels.join(', ') || '';
    save.textContent = roster ? 'この名簿を更新' : '名簿を保存';
  }
  async function loadRosters() {
    if (loaded) return;
    if (pending) {
      await pending.catch(() => {});
      return;
    }
    pending = request('/api/teacher/rosters');
    try {
      rosters = (await pending).rosters;
      selectRosters(select.value);
      if (previous) {
        select.setCustomValidity('');
        selectSavedRoster(select, previous);
        previous = null;
        editSelection();
      }
      loaded = true;
      setupStatus.textContent = '';
    } catch (error) {
      setupStatus.textContent = error.message;
    } finally {
      pending = null;
    }
  }
  editor.addEventListener('toggle', loadRosters);
  select.addEventListener('focus', loadRosters);
  select.addEventListener('change', editSelection);
  save.onclick = async () => {
    if (save.disabled) return;
    save.disabled = true;
    try {
      await loadRosters();
      const roster = await request('/api/teacher/rosters', {
        id: select.value || undefined,
        name: name.value,
        labels: numbers.value
          .trim()
          .split(/[\s,、，]+/)
          .filter(Boolean),
      });
      rosters = [...rosters.filter((item) => item.id !== roster.id), roster];
      selectRosters(roster.id);
      select.setCustomValidity('');
      editSelection();
      setupStatus.textContent = '名簿を保存しました。';
    } catch (error) {
      setupStatus.textContent = error.message;
    } finally {
      save.disabled = false;
    }
  };

  function button(text, action) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'home-button';
    el.textContent = text;
    el.onclick = action;
    return el;
  }
  async function decide(selectedRoom, data, endpoint = '/api/teacher/admissions') {
    if (writing || room?.id !== selectedRoom.id) return;
    writing = true;
    for (const button of list.querySelectorAll('button')) button.disabled = true;
    status.textContent = '';
    try {
      const outcome = await request(endpoint, { mode, roomId: selectedRoom.id, ...data });
      if (room?.id === selectedRoom.id) {
        if (endpoint.endsWith('/restore-player')) onRestore?.(outcome);
        else refreshRoom?.();
        status.textContent = endpoint.endsWith('/restore-player')
          ? '生徒の参加を戻しました。'
          : '参加申請を更新しました。';
      }
    } catch (error) {
      if (room?.id === selectedRoom.id) status.textContent = error.message;
    } finally {
      writing = false;
      for (const button of list.querySelectorAll('button')) button.disabled = false;
      lastLoad = 0;
      refresh();
    }
  }
  function row(text) {
    const div = document.createElement('div');
    div.className = 'admission-row';
    const heading = document.createElement('strong');
    heading.textContent = text;
    div.append(heading);
    return div;
  }
  function render(data, selectedRoom) {
    const signature = JSON.stringify([
      selectedRoom.id,
      selectedRoom.station,
      selectedRoom.status,
      data,
    ]);
    if (signature === labelSignature) return;
    labelSignature = signature;
    const count = data.requests.filter((entry) => entry.status === 'pending').length;
    summary.textContent = count
      ? '参加申請・端末変更（未処理 ' + count + '件）'
      : '参加申請・端末変更';
    const nodes = [];
    for (const entry of data.requests) {
      const div = row(
        '出席番号 ' +
          entry.label +
          ' · ' +
          (entry.status === 'approved'
            ? '許可済み'
            : entry.participantId
              ? '端末変更'
              : '参加希望'),
      );
      const decideEntry = (action) =>
        decide(selectedRoom, {
          id: entry.id,
          action,
          station: selectedRoom.station,
        });
      if (entry.status === 'pending') {
        if (selectedRoom.status !== 'intermission' || entry.participantId)
          div.append(button('今すぐ許可', () => decideEntry('approve')));
        if (
          mode === 'race' &&
          !entry.participantId &&
          selectedRoom.stations > selectedRoom.station + 1 &&
          ['running', 'paused', 'countdown', 'intermission'].includes(selectedRoom.status)
        )
          div.append(button('次のコースから許可', () => decideEntry('next')));
      }
      div.append(
        button(entry.status === 'approved' ? '許可を取り消す' : '見送る', () =>
          decideEntry('deny'),
        ),
      );
      nodes.push(div);
    }
    if (data.removed.length) {
      const heading = document.createElement('h3');
      heading.textContent = '参加を解除した生徒';
      nodes.push(heading);
      for (const student of data.removed) {
        const div = row('出席番号 ' + student.label);
        div.append(
          button('参加を戻す', () => {
            if (
              !confirm(
                translateUI(
                  '出席番号 {{0}} の参加を戻しますか？'.replace('{{0}}', student.label),
                  document.documentElement.lang,
                ),
              )
            )
              return;
            return decide(
              selectedRoom,
              {
                raceId: selectedRoom.id,
                playerId: student.id,
                removedAt: student.removedAt,
                confirm: true,
              },
              '/api/teacher/race/restore-player',
            );
          }),
        );
        nodes.push(div);
      }
    }
    if (!nodes.length) {
      const empty = document.createElement('p');
      empty.textContent = '参加申請はありません。';
      nodes.push(empty);
    }
    list.replaceChildren(...nodes);
  }
  async function refresh() {
    if (!room || loading || writing || Date.now() - lastLoad < 2500) return;
    const selectedRoom = room;
    loading = true;
    lastLoad = Date.now();
    try {
      const response = await request(
        '/api/teacher/admissions?' + new URLSearchParams({ mode, roomId: selectedRoom.id }),
      );
      if (selectedRoom.id === room?.id && !writing) render(response, room);
    } catch (error) {
      if (selectedRoom.id === room?.id) status.textContent = error.message;
    } finally {
      loading = false;
    }
  }
  return {
    selected: () => select.value,
    show(nextRoom) {
      const next =
        nextRoom && (mode === 'race' ? nextRoom.status !== 'finished' : !!nextRoom.active)
          ? nextRoom
          : null;
      if (room?.id !== next?.id) {
        status.textContent = '';
        list.replaceChildren();
        labelSignature = '';
        summary.textContent = '参加申請・端末変更';
        lastLoad = 0;
      }
      room = next;
      panel.hidden = !room;
      if (!loaded) loadRosters();
      if (room && !document.hidden) refresh();
    },
  };
}
