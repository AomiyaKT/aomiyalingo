import { UPDATE_REPOSITORY, releaseVersion } from './update-policy.js';

const REPOSITORY_VERSION =
  'https://raw.githubusercontent.com/AomiyaKT/aomiyalingo/main/public/shared/release.js';

export async function boundedText(response, limit) {
  if (Number(response.headers.get('content-length')) > limit) throw Error('UPDATE_TOO_LARGE');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = '',
    size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw Error('UPDATE_TOO_LARGE');
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

// Read a single public literal as text. Never evaluate code from the repository.
export async function readRepositoryVersion(fetch, options) {
  const response = await fetch(REPOSITORY_VERSION, options);
  if (!response.ok) {
    await response.body?.cancel();
    throw Error('UPDATE_UNAVAILABLE');
  }
  const source = await boundedText(response, 8192);
  const version = releaseVersion(
    source.match(/^export const APP_VERSION = ['"]([^'"\r\n]+)['"];?\s*$/m)?.[1],
  );
  if (!version) throw Error('UPDATE_INVALID');
  return {
    version,
    title: 'Release ' + version,
    notes: '',
    url: UPDATE_REPOSITORY,
    source: 'repository',
    publishedAt: null,
  };
}
