import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { goToStep, makeExampleDraft, recordEvidence, startContest } from './helpers';

async function check(page: Page, name: string) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const serious = results.violations.filter(item => item.impact === 'serious' || item.impact === 'critical');
  expect(serious.map(item => `${item.id}: ${item.nodes.slice(0, 3).map(node => node.target.join(' ')).join(', ')}`), name).toEqual([]);
}

test('주요 화면에 심각한 접근성 위반이 없다', async ({ page }) => {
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
