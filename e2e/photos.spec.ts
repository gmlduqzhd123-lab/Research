import { expect, test, type Page } from '@playwright/test';
import JSZip from 'jszip';
import { download, goToStep, makeExampleDraft, readDocx, readHwpx, startContest } from './helpers';
import { gpsMarker, withExif } from './photo';
import { unlockedState } from './unlocked';

/** A plain drawn picture (no people) with a camera-style EXIF block: taken on `day`, with a location. */
async function cameraPhoto(page: Page, day: string, hue: number) {
  const data = await page.evaluate(async h => {
    const canvas = document.createElement('canvas');
    canvas.width = 1600;
    canvas.height = 1200;
    const g = canvas.getContext('2d')!;
    g.fillStyle = `hsl(${h} 60% 70%)`;
    g.fillRect(0, 0, 1600, 1200);
    g.fillStyle = '#334';
    for (let i = 0; i < 6; i += 1) g.fillRect(150 + i * 220, 500, 120, 300);
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
  }, hue);
  return Buffer.from(withExif(new Uint8Array(Buffer.from(data, 'base64')), day));
}

/** The stored image bytes of every photo, by photo id. */
const storedImages = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<Record<string, number[]>>((resolve, reject) => {
        const open = indexedDB.open('research-studio-photos');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const store = open.result.transaction('photos', 'readonly').objectStore('photos');
          const keys = store.getAllKeys();
          const values = store.getAll();
          values.onsuccess = async () => {
            const out: Record<string, number[]> = {};
            for (const [i, value] of values.result.entries())
              out[String(keys.result[i])] = [...new Uint8Array(await (value.blob as Blob).arrayBuffer())];
            open.result.close();
            resolve(out);
          };
        };
      }),
  );

test('수업 사진을 날짜로 기록에 묶고, 가린 뒤 확인한 사진만 보고서에 넣는다', async ({ page, browser }) => {
  // Everything happens in this browser: no request leaves the app's own address.
  const outside: string[] = [];
  page.on('request', request => {
    if (!/^(http|blob:http):\/\/127\.0\.0\.1:4173\/|^data:/.test(request.url())) outside.push(request.url());
  });
  await startContest(page, '전국현장교육연구대회');
  await makeExampleDraft(page);
  await goToStep(page, /실행·근거/);
  await page.locator('input[aria-label="수업 사진 파일"]').setInputFiles([
    { name: '20261118_1.jpg', mimeType: 'image/jpeg', buffer: await cameraPhoto(page, '2026-11-18', 20) },
    { name: '20261118_2.jpg', mimeType: 'image/jpeg', buffer: await cameraPhoto(page, '2026-11-18', 140) },
    { name: '20261120.jpg', mimeType: 'image/jpeg', buffer: await cameraPhoto(page, '2026-11-20', 220) },
  ]);
  await expect(page.locator('#photo-message')).toContainText('사진 3장을 저장했습니다');
  await expect(page.locator('#photo-message')).toContainText('새 실행 기록 2건');
  await expect(page.locator('.photo-card img')).toHaveCount(3);
  // The first planned lessons get records on the photo days.
  await expect(page.locator('#lesson-0-date')).toHaveValue('2026-11-18');
  await expect(page.locator('#lesson-1-date')).toHaveValue('2026-11-20');
  await expect(page.locator('#lesson-0-planned')).toHaveValue('1차시 출발점 확인');
  await expect(page.locator('.lesson-photos').first()).toHaveText('사진 2장');
  await expect(page.locator('#photo-0-lesson option:checked')).toHaveText(/기록 1 · 1차시 출발점 확인/);

  // Stored photos are smaller JPEGs with no EXIF block and no location.
  const images = Object.values(await storedImages(page));
  expect(images).toHaveLength(3);
  for (const bytes of images) {
    const text = Buffer.from(bytes).toString('latin1');
    expect(text.startsWith('\xff\xd8')).toBe(true);
    expect(text).not.toContain('Exif');
    expect(text).not.toContain(gpsMarker);
  }
  const size = await page
    .locator('.photo-card img')
    .first()
    .evaluate(image => [(image as HTMLImageElement).naturalWidth, (image as HTMLImageElement).naturalHeight]);
  expect(size).toEqual([1280, 960]);

  // Cover an area by dragging on the photo, then by the keyboard.
  await page.locator('#photo-0-mask').click();
  const editor = page.locator('dialog.photo-editor');
  await expect(editor).toBeVisible();
  await expect(page.locator('#photo-editor-status')).toContainText('끌어 지정');
  const canvas = editor.locator('canvas');
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.45, { steps: 4 });
  await page.mouse.up();
  await page.locator('#add-mask').click();
  await expect(canvas).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowDown');
  await expect(editor.getByRole('button', { name: '영역 2 빼기' })).toBeVisible();
  const before = await canvas.evaluate(node => (node as HTMLCanvasElement).toDataURL());
  await page.locator('#apply-mask').click();
  await expect(page.locator('#photo-editor-status')).toContainText('2곳을 모자이크로 가렸습니다');
  expect(await canvas.evaluate(node => (node as HTMLCanvasElement).toDataURL())).not.toBe(before);
  await page.locator('#save-mask').click();
  await expect(editor).toBeHidden();
  await expect(page.locator('.photo-card').first()).toContainText('가린 곳 2');
  await expect(page.locator('#photo-0-mask')).toBeFocused();
  await expect(page.locator('#photo-message')).toHaveText(
    '사진 1의 2곳을 가려 저장했습니다. 남은 얼굴·이름표가 없는지 보고 ‘확인’에 표시해 주세요.',
  );

  // Without consent and checks nothing goes into the report.
  await page.locator('#photo-0-caption').fill('모둠별로 증거 카드를 고르는 장면');
  await page.locator('#photo-2-caption').fill('발표 자료를 고치는 장면');
  await page.locator('#photo-0-checked').check();
  await page.locator('#photo-2-checked').check();
  await expect(page.locator('#photo-status')).toContainText('보고서에 넣을 사진 0장 · 확인이 필요한 사진 1장 · 초상권 동의 확인 전');
  await page.locator('#photo-consent').check();
  await expect(page.locator('#photo-status')).toHaveText('보고서에 넣을 사진 2장 · 확인이 필요한 사진 1장');
  await page.locator('#lesson-0-activity').fill('증거 카드 고르기');
  await page.locator('#lesson-0-observation').fill('근거를 고른 이유를 말하는 모둠이 늘었다.');
  await page.locator('#lesson-1-activity').fill('설명 고치기');
  await page.locator('#lesson-1-observation').fill('친구 의견을 듣고 설명을 고쳤다.');
  await page.locator('#apply-evidence').click();
  await expect(page.locator('#evidence-confirmation')).toBeVisible();

  await goToStep(page, /점검·출력/);
  const hwpx = await download(page, () => page.getByRole('button', { name: '현장교육연구보고서 다운로드' }).click());
  await expect(page.getByText('수업 사진 2장을 넣었습니다', { exact: false })).toBeVisible();
  const report = await readHwpx(page, hwpx);
  const zip = await JSZip.loadAsync(hwpx);
  expect(
    Object.keys(zip.files)
      .filter(name => name.startsWith('BinData/'))
      .sort(),
  ).toEqual(['BinData/BIN0001.jpg', 'BinData/BIN0002.jpg']);
  expect(await zip.file('Contents/content.hpf')!.async('string')).toMatch(
    /id="BIN0002" href="BinData\/BIN0002\.jpg" media-type="image\/jpeg" isEmbeded="1"/,
  );
  expect(report.section.match(/<hp:pic /g)).toHaveLength(2);
  expect(report.section).toContain('binaryItemIDRef="BIN0001"');
  expect(report.body).toContain('[그림 1] 1차시 출발점 확인(2026. 11. 18.) · 모둠별로 증거 카드를 고르는 장면');
  expect(report.body).toContain('[그림 2] 2차시 근거 찾기(2026. 11. 20.) · 발표 자료를 고치는 장면');
  expect(report.body).toContain('수업 장면 사진 2장을 차시 순서로 실었다([그림 1]~[그림 2])');
  // The picture shown first is the covered one, exactly as stored.
  const stored = await storedImages(page);
  const first = await zip.file('BinData/BIN0001.jpg')!.async('nodebuffer');
  expect(Object.values(stored).some(bytes => Buffer.from(bytes).equals(first))).toBe(true);

  const docx = await download(page, () => page.getByRole('button', { name: '현장교육연구보고서 DOCX' }).click());
  const word = await JSZip.loadAsync(docx);
  expect(Object.keys(word.files).filter(name => name.startsWith('word/media/') && name.endsWith('.jpeg'))).toHaveLength(2);
  expect(await readDocx(page, docx)).toContain('[그림 2] 2차시 근거 찾기(2026. 11. 20.) · 발표 자료를 고치는 장면');

  // The print preview shows the same photos.
  await page.locator('.preview-row button').last().click();
  const figures = page.locator('.paper-figure img');
  await expect(figures).toHaveCount(2);
  await expect.poll(() => figures.first().evaluate(image => (image as HTMLImageElement).naturalWidth)).toBe(1280);
  await page.getByRole('dialog').getByRole('button', { name: '닫기' }).click();

  // A backup carries the photos to another browser.
  const backup = await download(page, () => page.getByRole('button', { name: '백업 내려받기' }).first().click());
  const saved = JSON.parse(backup.toString('utf8'));
  expect(Object.keys(saved.photoFiles)).toHaveLength(3);
  const other = await browser.newPage({ storageState: unlockedState('http://127.0.0.1:4173') });
  await startContest(other, '전국현장교육연구대회');
  await other.getByRole('button', { name: /^프로젝트/ }).click();
  await other
    .locator('input[type="file"][accept="application/json,.json"]')
    .setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: backup });
  await expect(other.getByText('수업 사진 3장도 함께 불러왔습니다')).toBeVisible();
  await goToStep(other, /실행·근거/);
  await expect(other.locator('.photo-card img')).toHaveCount(3);
  await expect(other.locator('.photo-card').first()).toContainText('가린 곳 2');
  await other.close();
  expect(outside).toEqual([]);
});

test('얼굴 자동 찾기는 이 기기에서 프로그램을 불러와 실행하고, 미리 저장하지 않는다', async ({ page, request }) => {
  const outside: string[] = [];
  const loaded: string[] = [];
  page.on('request', item => {
    // The detector runs its worker from a blob: address made in the page.
    if (!/^(http:\/\/127\.0\.0\.1:4173\/|blob:http:\/\/127\.0\.0\.1:4173\/|data:)/.test(item.url())) outside.push(item.url());
    if (item.url().includes('/vendor/')) loaded.push(new URL(item.url()).pathname);
  });
  // The detector's usage log goes out on a one-minute timer, so the test moves the clock past it.
  await page.clock.install();
  await page.addInitScript(() => {
    const blocked: string[] = [];
    (window as unknown as { blockedRequests: string[] }).blockedRequests = blocked;
    document.addEventListener('securitypolicyviolation', event => blocked.push(event.blockedURI));
  });
  await startContest(page, '전국현장교육연구대회');
  await makeExampleDraft(page);
  await goToStep(page, /실행·근거/);
  await page
    .locator('input[aria-label="수업 사진 파일"]')
    .setInputFiles({ name: 'room.jpg', mimeType: 'image/jpeg', buffer: await cameraPhoto(page, '2026-11-18', 90) });
  await page.locator('#photo-0-mask').click();
  expect(loaded).toEqual([]);
  await page.locator('#find-faces').click();
  // The drawn picture has no people, so nothing is found and the teacher is asked to look.
  await expect(page.locator('#photo-editor-status')).toHaveText(/자동으로 찾은 얼굴이 없습니다|얼굴로 보이는 곳/, { timeout: 60_000 });
  expect(loaded.sort()).toEqual([
    '/vendor/face-detector/blaze_face_full_range.tflite',
    '/vendor/mediapipe/vision_wasm_internal.js',
    '/vendor/mediapipe/vision_wasm_internal.wasm',
  ]);
  // MediaPipe tries to send its usage counts after a minute; the page's connect policy stops it.
  await page.clock.runFor(61_000);
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { blockedRequests: string[] }).blockedRequests.join(' ')))
    .toContain('odml.pa.googleapis.com');
  expect(outside).toEqual([]);
  // The service worker precaches the app, not the 15 MB detector.
  const worker = await (await request.get('sw.js')).text();
  expect(worker).not.toContain('vendor/');
  expect(worker).not.toContain('.wasm');
});

test('작성한 계획서를 불러와 고른 항목만 넣고 계획 표현은 점검에서 표시한다', async ({ page, browser }) => {
  await startContest(page, '전국현장교육연구대회');
  await makeExampleDraft(page);
  await goToStep(page, /점검·출력/);
  const exported = await download(page, () => page.getByRole('button', { name: '현장교육 연구계획서 다운로드' }).click());

  // A fresh browser reads the exported HWPX.
  const other = await browser.newPage({ storageState: unlockedState('http://127.0.0.1:4173') });
  await startContest(other, '전국현장교육연구대회');
  await other.locator('#open-plan-import').click();
  const dialog = other.locator('dialog.plan-import');
  await expect(dialog).toBeVisible();
  await other
    .locator('input[aria-label="계획서 파일"]')
    .setInputFiles({ name: '계획서.hwpx', mimeType: 'application/octet-stream', buffer: exported });
  await expect(other.locator('#plan-import-status')).toContainText('항목을 찾았습니다');
  await expect(dialog.locator('.plan-finding').filter({ hasText: '교과·영역' })).toContainText('국어');
  await other.locator('#plan-import-apply').click();
  await expect(dialog).toBeHidden();
  await expect(other.getByLabel('교과·영역')).toHaveValue('국어');
  await expect(other.getByLabel('학년')).toHaveValue('5');
  await expect(other.getByLabel('인원')).toHaveValue('24');
  await expect(other.getByLabel('학생 실태')).toHaveValue(/근거를 제시하는 발언이 적다/);
  await expect(other.getByLabel('연구 제목')).toHaveValue('근거에 응답하는 독서 대화로 읽기 참여 높이기');

  // HWP files get a hint, and pasted text works too; a field already written is kept unless chosen.
  await other.locator('#open-plan-import').click();
  await other
    .locator('input[aria-label="계획서 파일"]')
    .setInputFiles({ name: '계획서.hwp', mimeType: 'application/octet-stream', buffer: Buffer.from('HWP Document File') });
  await expect(other.locator('#plan-import-status')).toContainText('HWPX로 바꿔 저장');
  await other
    .locator('#plan-paste')
    .fill(
      [
        'Ⅰ. 연구의 목적',
        '토의 수업으로 공감 표현을 늘린다.',
        'Ⅱ. 연구 방법',
        '사전 검사 후 그림책 토의 수업을 운영하고 변화를 살필 것이다.',
        '참고문헌',
        '김공감 (2023). 그림책을 활용한 공감 교육. 초등교육연구, 36(2), 45-67.',
      ].join('\n'),
    );
  await other.locator('#plan-paste-read').click();
  const goal = dialog.locator('.plan-finding').filter({ hasText: '개선 목표' });
  await expect(goal).toContainText('지금 입력한 내용을 바꿉니다');
  await expect(goal.getByRole('checkbox')).not.toBeChecked();
  // The method came from the first plan; replacing it is the teacher's choice.
  await expect(other.locator('#plan-future')).toBeHidden();
  await dialog.locator('.plan-finding').filter({ hasText: '연구 방법·절차' }).getByRole('checkbox').check();
  await expect(other.locator('#plan-future')).toContainText('1곳');
  await other.locator('#plan-import-apply').click();
  await expect(other.getByLabel('개선 목표')).not.toHaveValue('토의 수업으로 공감 표현을 늘린다.');
  await expect(other.getByLabel('연구 방법·절차')).toHaveValue('사전 검사 후 그림책 토의 수업을 운영하고 변화를 살필 것이다.');
  await expect(other.getByText(/참고문헌 1건을 넣었습니다/)).toBeVisible();

  await other.getByRole('button', { name: /초안 만들기/ }).click();
  await expect(other.locator('#document-content')).toBeVisible();
  await goToStep(other, /점검·출력/);
  await expect(other.locator('#wording-check')).toContainText('살필 것이다');
  await other.close();
});
