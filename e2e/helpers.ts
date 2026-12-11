import { expect, type Download, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';

export async function startContest(page: Page, title: string) {
  await page.goto('./');
  await expect(page.locator('#contest-picker')).toBeVisible();
  await page.locator('.contest-card', { hasText: title }).click();
  await expect(page.locator('.contest-name strong')).toHaveText(title);
}

export async function makeExampleDraft(page: Page) {
  await page.getByRole('button', { name: '예시 불러오기' }).click();
  await page.getByRole('button', { name: /초안 만들기/ }).click();
  await expect(page.locator('#document-content')).toBeVisible();
}

export async function goToStep(page: Page, label: RegExp) {
  await page.locator('nav.steps').getByRole('button', { name: label }).click();
}

export async function recordEvidence(page: Page) {
  await goToStep(page, /실행·근거/);
  await page.getByRole('button', { name: '+ 기록 추가' }).click();
  await page.locator('#lesson-0-date').fill('2026-11-18');
  await page.locator('#lesson-0-activity').fill('가상 근거 비교 활동');
  await page.locator('#lesson-0-observation').fill('근거를 들어 설명을 고친 모둠이 늘었다.');
  await page.getByRole('button', { name: '+ 지표 추가' }).click();
  await page.getByLabel('측정 지표').first().fill('가상 설명 점수');
  await page.getByLabel('단위').first().fill('점');
  await page.getByLabel('사전 값').first().fill('2.1');
  await page.getByLabel('사전 유효 인원').first().fill('24');
  await page.getByLabel('사후 값').first().fill('3.0');
  await page.getByLabel('사후 유효 인원').first().fill('24');
  await page.getByLabel(/같은 학생을 동일한 지표/).first().check();
  await page.locator('#apply-evidence').click();
  await expect(page.locator('#evidence-confirmation')).toBeVisible();
}

export async function download(page: Page, trigger: () => Promise<void>): Promise<Buffer> {
  const [file]: [Download, void] = await Promise.all([page.waitForEvent('download'), trigger()]);
  return readFile(await file.path());
}

/** Opens an exported HWPX and checks the package and that every XML part parses in the browser. */
export async function readHwpx(page: Page, bytes: Buffer) {
  const zip = await JSZip.loadAsync(bytes);
  expect(await zip.file('mimetype')?.async('string')).toBe('application/hwp+zip');
  const parts = Object.keys(zip.files).filter(name => name.endsWith('.xml') || name.endsWith('.hpf'));
  for (const name of parts) {
    const text = await zip.file(name)!.async('string');
    const parsed = await page.evaluate(source => new DOMParser().parseFromString(source, 'application/xml').getElementsByTagName('parsererror').length, text);
    expect(parsed, name).toBe(0);
  }
  return {
    section: await zip.file('Contents/section0.xml')!.async('string'),
    preview: await zip.file('Preview/PrvText.txt')!.async('string'),
  };
}
