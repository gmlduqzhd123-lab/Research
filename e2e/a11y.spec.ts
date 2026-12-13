import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { download, goToStep, makeExampleDraft, recordEvidence, startContest } from './helpers';

async function check(page: Page, name: string, include?: string) {
  const builder = new AxeBuilder({ page });
  // An open dropdown covers part of the page behind it, which was checked on its own just before.
  if (include) builder.include(include);
  const results = await builder.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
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
  await check(page, '프로젝트 메뉴', '.menu-container');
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
  await goToStep(page, /점검·출력/);
  const request = await download(page, () => page.getByRole('button', { name: '검토 요청 파일 내려받기' }).click());
  await page.getByRole('button', { name: /^프로젝트/ }).click();
  await page.locator('input[type=file]').setInputFiles({ name: 'request.json', mimeType: 'application/json', buffer: request });
  await page.locator('#comment-report-results').fill('의견');
  await check(page, '동료 검토 화면');
});

test('수업 설계 입력, 작성 도움말, 참고문헌·수준별 인원 입력에도 중간 이상 접근성 위반이 없다', async ({ page }) => {
  await startContest(page, '디지털교육연구대회');
  await page.getByRole('button', { name: '실행 기록까지 채운 예시' }).click();
  await page.getByText('수업 설계: 수업 모형·실천 과제·검사 도구').click();
  await page.getByLabel('실천 과제 수').selectOption('2');
  await check(page, '수업 설계 입력');
  await page.getByRole('button', { name: /초안 만들기/ }).click();
  await page.getByText('작성 도움말').click();
  await check(page, '작성 도움말');
  await goToStep(page, /실행·근거/);
  await page.getByRole('button', { name: '+ 문헌 추가' }).click();
  await page.locator('#metric-0-levelsBefore-0').fill('7');
  await check(page, '참고문헌·수준별 인원');
});
