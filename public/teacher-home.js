import { lastLesson } from './shared/lesson-setup.js';
('use strict');
(() => {
  const q = (s) => document.querySelector(s);
  const destinations = {
    practice: '/teacher',
    race: '/race-teacher',
  };
  function showChooser() {
    q('#teacher-access').hidden = true;
    q('#mode-chooser').hidden = false;
    q('#teacher-account-settings').hidden = false;
    q('#teacher-logout').hidden = false;
    const next = new URLSearchParams(location.search).get('next');
    if (Object.hasOwn(destinations, next)) return location.replace(destinations[next]);
    const lesson = lastLesson();
    if (lesson) {
      const link = q('#repeat-lesson');
      link.href = destinations[lesson.surface] + '?reuse=1';
      link.hidden = false;
      link.querySelector('small').textContent = lesson.caption;
    }
    q('#chooser-title').focus();
    interactionEffects.enter(q('#mode-chooser'));
  }
  q('#teacher-form').onsubmit = async (event) => {
    event.preventDefault();
    q('#teacher-submit').disabled = true;
    q('#teacher-error').hidden = true;
    try {
      await aomiNetwork.request('/api/teacher/login', { password: q('#teacher-password').value });
      q('#teacher-password').value = '';
      showChooser();
      interactionEffects.sound('welcome');
    } catch (error) {
      q('#teacher-error').textContent = error.message;
      q('#teacher-error').hidden = false;
    } finally {
      q('#teacher-submit').disabled = false;
    }
  };
  q('#teacher-logout').onclick = async () => {
    const button = q('#teacher-logout');
    button.disabled = true;
    try {
      await aomiNetwork.request('/api/teacher/logout', {});
      location.replace('/');
    } catch (error) {
      q('#teacher-logout-error').hidden = false;
      q('#teacher-logout-error').textContent = error.message;
    } finally {
      button.disabled = false;
    }
  };
  aomiNetwork
    .request('/api/teacher/session')
    .then(showChooser)
    .catch((error) => {
      if (error.status !== 401) {
        q('#teacher-error').textContent = error.message;
        q('#teacher-error').hidden = false;
      }
    });
})();
