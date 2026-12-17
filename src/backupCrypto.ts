/**
 * Optional password lock for backup files. The browser's own WebCrypto does the work: a key is derived
 * from the password with PBKDF2 (SHA-256) and the backup text is sealed with AES-GCM, which also
 * detects a wrong password or a damaged file. Nothing leaves the device, and a lost password cannot be
 * recovered: the file stays sealed.
 */
export const lockedBackupKind = 'research-studio-locked-backup';
export const passwordMinLength = 8;
const iterations = 600_000;

type LockedBackup = {
  kind: typeof lockedBackupKind;
  version: 1;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  cipher: 'AES-GCM';
  salt: string;
  iv: string;
  data: string;
};

const encoder = new TextEncoder();

function toBase64(bytes: Uint8Array) {
  let text = '';
  for (let index = 0; index < bytes.length; index += 0x8000) text += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return btoa(text);
}

function fromBase64(text: string) {
  const raw = atob(text);
  const bytes = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
  return bytes;
}

async function deriveKey(password: string, salt: Uint8Array, rounds: number) {
  const base = await crypto.subtle.importKey('raw', encoder.encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: rounds },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Seals a backup's text with the password; the result is itself JSON, so it still opens as a .json file. */
export async function lockBackup(text: string, password: string) {
  if (password.length < passwordMinLength) throw new Error(`비밀번호는 ${passwordMinLength}자 이상이어야 합니다.`);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, iterations);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, encoder.encode(text)));
  const file: LockedBackup = {
    kind: lockedBackupKind,
    version: 1,
    kdf: 'PBKDF2-SHA256',
    iterations,
    cipher: 'AES-GCM',
    salt: toBase64(salt),
    iv: toBase64(iv),
    data: toBase64(sealed),
  };
  return JSON.stringify(file);
}

/** The sealed backup in a file's text, or null when the file is an ordinary backup or something else. */
export function readLockedBackup(text: string): LockedBackup | null {
  if (!text.includes(lockedBackupKind)) return null;
  try {
    const value = JSON.parse(text) as Partial<LockedBackup>;
    if (value?.kind !== lockedBackupKind || value.version !== 1) return null;
    if (typeof value.salt !== 'string' || typeof value.iv !== 'string' || typeof value.data !== 'string') return null;
    if (typeof value.iterations !== 'number' || value.iterations < 100_000 || value.iterations > 10_000_000) return null;
    return value as LockedBackup;
  } catch {
    return null;
  }
}

/** The backup's text, or an error when the password is wrong or the file was changed. */
export async function unlockBackup(file: LockedBackup, password: string) {
  try {
    const key = await deriveKey(password, fromBase64(file.salt), file.iterations);
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(file.iv) as BufferSource },
      key,
      fromBase64(file.data) as BufferSource,
    );
    return new TextDecoder().decode(plain);
  } catch {
    throw new Error('비밀번호가 맞지 않거나 파일이 바뀌었습니다. 잠글 때 쓴 비밀번호를 다시 확인해 주세요.');
  }
}
