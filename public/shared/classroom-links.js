import qrcode from 'qrcode-generator';

export function lessonLink(origin, kind, id) {
  const url = new URL(kind === 'race' ? '/race' : '/student', origin);
  url.searchParams.set(kind === 'race' ? 'race' : 'class', id);
  return url.href;
}

let previewOrigin;
export async function classroomOrigin(origin) {
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)) return origin;
  previewOrigin ??= fetch('/__preview/join-origin')
    .then((r) => (r.ok ? r.json() : null))
    .then((r) => r?.origin || origin)
    .catch(() => origin);
  return previewOrigin;
}
export function renderClassroomLink(image, link, origin, kind, id) {
  image.hidden = !id;
  link.hidden = !id;
  if (!id) {
    image.removeAttribute('src');
    link.removeAttribute('href');
    return;
  }
  const href = lessonLink(origin, kind, id);
  if (link.href === href && image.dataset.classroom === id) return;
  const code = qrcode(0, 'M');
  code.addData(href);
  code.make();
  image.src =
    'data:image/svg+xml;charset=utf-8,' +
    encodeURIComponent(code.createSvgTag({ cellSize: 5, margin: 20, scalable: true }));
  image.dataset.classroom = id;
  link.href = href;
}
