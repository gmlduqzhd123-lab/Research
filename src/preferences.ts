import type { ProfileId } from './competition';
import { defaultSlot, slotBelongsTo } from './storage';

export const profilePreference = 'research-studio-active-profile';
export const activeProjectPreference = (id: ProfileId) => `research-studio-active-project-${id}`;
// The first project of each contest keeps the backup date key earlier versions used.
export const backupPreference = (id: ProfileId, slot: string) => slot === defaultSlot(id) ? `research-studio-backup-${id}` : `research-studio-backup-${slot}`;
// A full backup covers every project, so its date also counts for each project's reminder.
export const allBackupPreference = 'research-studio-backup-all';

export function readPreference(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}

export function writePreference(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* Keep the value for this visit. */ }
}

export function readSlot(id: ProfileId) {
  const saved = readPreference(activeProjectPreference(id));
  return saved && slotBelongsTo(saved, id) ? saved : defaultSlot(id);
}

export function formatBackup(value: string | null) {
  if (!value) return '없음';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '없음';
  const time = date.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
  return date.toDateString() === new Date().toDateString() ? `오늘 ${time}` : `${date.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' })} ${time}`;
}
