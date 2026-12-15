/**
 * A light access gate for a static site: it keeps casual visitors out, but anyone who reads the
 * page's code can get past it, so it guards nothing secret. The password is kept only as a hash.
 */
export const accessPreference = 'research-studio-access';
const salt = 'research-studio-gate-v1:';

/** FNV-1a, written out so the gate works the same in every browser and in the single-file copy. */
export function accessHash(value: string) {
  const text = salt + value;
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return hash.toString(16).padStart(8, '0');
}

/** Hash of the current password. Changing the password locks every browser again. */
export const accessKey = 'f2097541';
