import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backupReminderDue } from '../src/preferences';
import { isChunkError } from '../src/ErrorBoundary';

const now = Date.parse('2026-12-17T09:00:00Z');
const daysAgo = (days: number) => new Date(now - days * 86_400_000).toISOString();

test('the backup reminder waits until there is work to lose and stays closed for a week', () => {
  const base = { hasDraft: true, persisted: false, lastBackup: null, dismissedAt: null, now };
  assert.equal(backupReminderDue({ ...base, firstDraftAt: daysAgo(1) }), false, 'not on the first days');
  assert.equal(backupReminderDue({ ...base, firstDraftAt: daysAgo(3) }), true);
  assert.equal(backupReminderDue({ ...base, firstDraftAt: daysAgo(1), exported: true }), true, 'an exported document is worth keeping');
  assert.equal(backupReminderDue({ ...base, firstDraftAt: daysAgo(5), lastBackup: daysAgo(2) }), false);
  assert.equal(backupReminderDue({ ...base, firstDraftAt: daysAgo(30), lastBackup: daysAgo(8) }), true);
  assert.equal(backupReminderDue({ ...base, firstDraftAt: daysAgo(30), dismissedAt: daysAgo(6) }), false);
  assert.equal(backupReminderDue({ ...base, firstDraftAt: daysAgo(30), dismissedAt: daysAgo(7) }), true);
  assert.equal(backupReminderDue({ ...base, firstDraftAt: daysAgo(30), persisted: true }), false);
  assert.equal(backupReminderDue({ ...base, firstDraftAt: daysAgo(30), hasDraft: false }), false);
  assert.equal(backupReminderDue({ ...base }), false, 'no draft time recorded yet');
});

test('screen files missing after a new version are told apart from other errors', () => {
  assert.equal(isChunkError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/ExportPanel-1.js')), true);
  assert.equal(isChunkError(new TypeError('Importing a module script failed.')), true);
  assert.equal(isChunkError(new TypeError("Cannot read properties of undefined (reading 'map')")), false);
});
