import assert from 'node:assert/strict';
import test from 'node:test';
import { lockBackup, readLockedBackup, unlockBackup } from '../src/backupCrypto';

const backup = JSON.stringify({ kind: 'research-studio-full-backup', version: 1, projects: [{ inputs: { title: '가상 연구 제목' } }] });

test('잠근 백업은 내용을 드러내지 않고, 같은 비밀번호로만 열린다', async () => {
  const sealed = await lockBackup(backup, '가상비밀번호123');
  assert.ok(!sealed.includes('가상 연구 제목'));
  const file = readLockedBackup(sealed);
  assert.ok(file);
  assert.equal(await unlockBackup(file, '가상비밀번호123'), backup);
  await assert.rejects(unlockBackup(file, '다른비밀번호123'), /비밀번호가 맞지 않거나/);
  // A changed byte is caught by AES-GCM, not opened as garbage.
  const tampered = { ...file, data: (file.data[0] === 'A' ? 'B' : 'A') + file.data.slice(1) };
  await assert.rejects(unlockBackup(tampered, '가상비밀번호123'), /비밀번호가 맞지 않거나/);
});

test('같은 내용도 잠글 때마다 다른 파일이 되고, 일반 백업은 잠긴 백업으로 읽지 않는다', async () => {
  assert.notEqual(await lockBackup(backup, '가상비밀번호123'), await lockBackup(backup, '가상비밀번호123'));
  assert.equal(readLockedBackup(backup), null);
  assert.equal(readLockedBackup('{"kind":"research-studio-locked-backup","version":1,"iterations":10}'), null);
  await assert.rejects(lockBackup(backup, '짧음'), /8자 이상/);
});
