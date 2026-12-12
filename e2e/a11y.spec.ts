import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { goToStep, makeExampleDraft, recordEvidence, startContest } from './helpers';

async function check(page: Page, name: string) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  // Minor findings are left out; moderate ones such as content outside landmarks count.
  const serious = results.violations.filter(item => item.impact !== 'minor');
  expect(serious.map(item => `${item.id}: ${item.nodes.slice(0, 3).map(node => node.target.join(' ')).join(', ')}`), name).toEqual([]);
}

test('주요 화면에 중간 이상 접근성 위반이 없다', async ({ page }) => {
  await page.goto('./');
  await check(page, '대회 선택');
  await startContest(page, '수업혁신사례연구대회');
  await check(page, '연구 정보');
  await makeExampleDraft(page);
  await check(page, '초안 편집');
  await page.getByRole('button', { name: /^프로젝트/ }).click();
  await check(page, '프로젝트 메뉴');
  await page.keyboard.press('Escape');
  await recordEvidence(page);
  await page.getByRole('button', { name: '+ 기록 추가' }).click();
  await page.getByRole('button', { name: '기록 2 삭제' }).click();
  await check(page, '실행·근거');
  await goToStep(page, /초안 편집/);
  await page.getByRole('button', { name: /버전 기록 1/ }).click();
  await page.locator('.version-list').getByRole('button', { name: '비교' }).click();
  await check(page, '버전 비교');
  await goToStep(page, /점검·출력/);
  await check(page, '점검·출력');
  await page.locator('.preview-row button').last().click();
  await check(page, '인쇄 미리보기');
});

test('요약서 편집기와 입력 경고에도 중간 이상 접근성 위반이 없다', async ({ page }) => {
  await startContest(page, '전국현장교육연구대회');
  await makeExampleDraft(page);
  await page.getByRole('button', { name: '요약서', exact: true }).click();
  await page.locator('#summary-0').fill('교사가 고친 요약 문장.');
  await check(page, '요약서 편집');
  await recordEvidence(page);
  await page.getByLabel('사전 유효 인원').first().fill('52');
  await page.getByRole('button', { name: '+ 기록 추가' }).click();
  await page.locator('#lesson-1-date').fill('2099-03-02');
  await page.locator('#lesson-1-activity').fill('가상 활동');
  await check(page, '인원·날짜 경고');
});
