import type { ProfileId } from './competition';
import { defaultSlot, slotBelongsTo } from './storage';

export const profilePreference = 'research-studio-active-profile';
export const activeProjectPreference = (id: ProfileId) => `research-studio-active-project-${id}`;
// The first project of each contest keeps the backup date key earlier versions used.
export const backupPreference = (id: ProfileId, slot: string) =>
  slot === defaultSlot(id) ? `research-studio-backup-${id}` : `research-studio-backup-${slot}`;
// A full backup covers every project, so its date also counts for each project's reminder.
export const allBackupPreference = 'research-studio-backup-all';

export function readPreference(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writePreference(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Keep the value for this visit. */
  }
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
  return date.toDateString() === new Date().toDateString()
    ? `오늘 ${time}`
    : `${date.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' })} ${time}`;
}

/** When the teacher closed the one-time guide on the first screen. */
export const firstGuidePreference = 'research-studio-first-guide-seen';

/** When the teacher closed the backup reminder; it stays hidden for a week after. */
export const reminderDismissedPreference = 'research-studio-backup-reminder-closed';
const day = 24 * 60 * 60 * 1000;

/**
 * Whether to show the backup reminder. Not on the first days of a project, when there is little to
 * lose and the notice only crowds the screen: only once the first draft is three days old or a
 * document was exported, while the browser has not promised to keep the data, the last backup is a
 * week old, and the teacher has not closed the reminder in the past week.
 */
export function backupReminderDue({
  hasDraft,
  persisted,
  lastBackup,
  dismissedAt,
  firstDraftAt,
  exported,
  now = Date.now(),
}: {
  hasDraft: boolean;
  persisted: boolean | null;
  lastBackup: string | null;
  dismissedAt: string | null;
  firstDraftAt?: string;
  exported?: boolean;
  now?: number;
}) {
  if (!hasDraft || persisted === true) return false;
  const age = (value: string | null | undefined) => (value && !Number.isNaN(Date.parse(value)) ? now - Date.parse(value) : Infinity);
  const settled = exported || (firstDraftAt !== undefined && age(firstDraftAt) >= 3 * day);
  return settled && age(lastBackup) >= 7 * day && age(dismissedAt) >= 7 * day;
}
