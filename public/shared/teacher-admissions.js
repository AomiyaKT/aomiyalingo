import { translateUI } from './i18n.js';

export function createTeacherAdmissions({ panel, mode, request, onRestore, refreshRoom }) {
  const list = panel?.querySelector('[data-admission-list]');
  if (!list) return { show() {} };
  const status = panel.querySelector('[role=status]');
  const summary = panel.querySelector('summary');
  let room = null;
  let loading = false;
  let writing = false;
  let labelSignature = '';
  let lastLoad = 0;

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
      if (room && !document.hidden) refresh();
    },
  };
}
