import { renderClassroomLink, classroomOrigin } from './shared/classroom-links.js';
import { createAudioPreparation } from './shared/audio-preparation.js';
window.aomiAudioPreparation = createAudioPreparation();
window.aomiPreparedAudioURL = (url) => window.aomiAudioPreparation.resolve(url);
window.aomiClassroomLink = (image, link, origin, kind, id) => {
  renderClassroomLink(image, link, origin, kind, id);
  if (id)
    classroomOrigin(origin).then((resolved) => {
      if (resolved !== origin && !image.hidden && image.dataset.classroom === id)
        renderClassroomLink(image, link, resolved, kind, id);
    });
};
import { createRequest } from './shared/request.js';
import { createRuntimeStatus } from './shared/runtime-status.js';
import { createConnectionNotice } from './shared/connection-notice.js';
window.aomiRuntimeStatus = createRuntimeStatus({ online: navigator.onLine });
const banner = document.createElement('div');
banner.className = 'connection-banner';
banner.setAttribute('role', 'status');
banner.hidden = true;
document.body.append(banner);
const updateNotice = createConnectionNotice({ banner });
function connection(ok) {
  window.aomiRuntimeStatus.connection(ok);
  updateNotice(ok);
}
window.addEventListener('offline', () => {
  window.aomiRuntimeStatus.online(false);
  window.aomiAudioPreparation.resume();
  connection(false);
});
window.addEventListener('online', () => {
  window.aomiRuntimeStatus.online(true);
  window.aomiAudioPreparation.resume();
  window.dispatchEvent(new CustomEvent('aomi-reconnect'));
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) window.aomiAudioPreparation.resume();
});
window.addEventListener('pageshow', () => window.aomiAudioPreparation.resume());
window.aomiNetwork = { request: createRequest({ onConnection: connection }), connection };

// Measure the actual action footer so large text and iPad rotation cannot cover answers.
const footers = [...document.querySelectorAll('.bottom-bar, .feedback, .race-submit-row')];
if (footers.length && typeof ResizeObserver === 'function') {
  const observer = new ResizeObserver(() =>
    document.documentElement.style.setProperty(
      '--action-height',
      Math.max(...footers.map((footer) => footer.offsetHeight)) + 'px',
    ),
  );
  footers.forEach((footer) => observer.observe(footer));
}
