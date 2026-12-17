import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import JSZip from 'jszip';
import { download, goToStep, makeExampleDraft, recordEvidence, startContest } from './helpers';

async function check(page: Page, name: string, include?: string) {
  const builder = new AxeBuilder({ page });
  // An open dropdown covers part of the page behind it, which was checked on its own just before.
  if (include) builder.include(include);
  const results = await builder.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  // Minor findings are left out; moderate ones such as content outside landmarks count.
  const serious = results.violations.filter(item => item.impact !== 'minor');
  expect(
    serious.map(
      item =>
        `${item.id}: ${item.nodes
          .slice(0, 3)
          .map(node => node.target.join(' '))
          .join(', ')}`,
    ),
    name,
  ).toEqual([]);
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

test('표 고치기, 표 재확인, 차시 연결 대화상자, 자료전 입력에도 중간 이상 접근성 위반이 없다', async ({ page }) => {
  await startContest(page, '수업혁신사례연구대회');
  await page.getByRole('button', { name: '실행 기록까지 채운 예시' }).click();
  await page.getByRole('button', { name: /초안 만들기/ }).click();
  await page.getByRole('button', { name: '연구보고서' }).click();
  await page.locator('nav[aria-label$="목차"]').getByRole('button', { name: /^4/ }).click();
  await page.getByRole('button', { name: '표 고치기' }).click();
  await check(page, '표 고치기');
  await page.locator('#table-cell-0-1').fill('교사가 고친 값');
  await page.getByRole('button', { name: '표 저장' }).click();
  await goToStep(page, /실행·근거/);
  await page.locator('#metric-0-after').fill('3.5');
  await page.locator('#apply-evidence').click();
  await goToStep(page, /초안 편집/);
  await expect(page.locator('#table-recheck-box')).toBeVisible();
  await check(page, '표 재확인');
  await goToStep(page, /연구 정보/);
  await page.getByText('수업 설계: 수업 모형·실천 과제·검사 도구').click();
  await page.getByLabel('실천 과제 수').selectOption('3');
  await page.getByRole('button', { name: /초안 만들기/ }).click();
  await expect(page.locator('dialog')).toContainText('새 차시에 연결');
  await check(page, '차시 연결 대화상자', 'dialog');
  await page.locator('dialog').getByRole('button', { name: '그대로 두기' }).click();
  await goToStep(page, /실행·근거/);
  await expect(page.locator('#stale-lessons')).toBeVisible();
  await check(page, '계획에 없는 차시 안내');
  await page.getByRole('button', { name: '대회 변경' }).click();
  await page.locator('.contest-card', { hasText: '전국교육자료전' }).filter({ hasText: '2027' }).click();
  await page.getByRole('button', { name: '예시 불러오기' }).click();
  await page.getByText('수업 설계: 수업 모형·실천 과제·검사 도구').click();
  await check(page, '자료전 수업 설계 입력');
});

test('수업 사진, 얼굴 가리기, 계획서 불러오기에도 중간 이상 접근성 위반이 없고 좁은 화면에서 넘치지 않는다', async ({ page }) => {
  await startContest(page, '전국현장교육연구대회');
  await page.locator('#open-plan-import').click();
  await page
    .locator('#plan-paste')
    .fill('연구 주제: 그림책 토의 수업\nⅠ. 연구의 필요성\n친구의 마음을 짐작하는 질문에 짧게 답한다.\nⅡ. 연구 방법\n변화를 살필 것이다.');
  await page.locator('#plan-paste-read').click();
  await expect(page.locator('#plan-future')).toBeVisible();
  await check(page, '계획서 불러오기', 'dialog');
  await page.locator('dialog.plan-import').getByRole('button', { name: '닫기' }).click();
  await makeExampleDraft(page);
  await goToStep(page, /실행·근거/);
  const picture = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 600;
    canvas.getContext('2d')!.fillRect(100, 100, 200, 200);
    return canvas.toDataURL('image/jpeg').split(',')[1];
  });
  await page
    .locator('input[aria-label="수업 사진 파일"]')
    .setInputFiles({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(picture, 'base64') });
  await expect(page.locator('.photo-card img')).toHaveCount(1);
  await check(page, '수업 사진');
  await page.locator('#photo-0-mask').click();
  await page.locator('#add-mask').click();
  await check(page, '얼굴 가리기', 'dialog');
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog.photo-editor')).toBeHidden();
  await page.setViewportSize({ width: 375, height: 800 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('Claude 작업 칸, AI 제안 확인 대화상자, AI 표시 편집기에도 중간 이상 접근성 위반이 없고 좁은 화면에서 넘치지 않는다', async ({
  page,
}) => {
  await page.addInitScript(() => {
    delete (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker;
  });
  await startContest(page, '전국현장교육연구대회');
  await makeExampleDraft(page);
  await goToStep(page, /점검·출력/);
  await page.locator('.ai-other > summary').click();
  await check(page, 'Claude 작업 칸');
  const bytes = await download(page, async () => {
    await page.locator('#ai-export').click();
    await page.getByRole('dialog').getByRole('button', { name: 'ZIP 내려받기' }).click();
  });
  const zip = await JSZip.loadAsync(bytes);
  const request = JSON.parse(await zip.file(/project\.json$/)[0].async('string'));
  const practice = request.documents.report.find((item: { id: string }) => item.id === 'practice');
  const suggestions = {
    kind: 'research-studio-ai-suggestions',
    version: 1,
    requestId: request.id,
    profileId: request.profileId,
    createdAt: '2026-12-15T10:00:00Z',
    sections: [
      {
        kind: 'report',
        id: 'practice',
        base: practice.base,
        paragraphs: ['네 차시 동안 학생들은 모둠별로 의견을 나누었다. 참여 학생은 37명이었다.'],
        reason: '관찰을 과거형으로 정리',
      },
    ],
    notes: [{ kind: 'report', sectionId: 'results', text: '사후 검사 인원을 확인해 주세요.' }],
  };
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#ai-pick').click();
  await (
    await chooser
  ).setFiles({ name: 'ai-suggestions.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(suggestions)) });
  await expect(page.locator('dialog.ai-review')).toBeVisible();
  await check(page, 'AI 제안 확인', 'dialog');
  await page.locator('#ai-review-apply').click();
  await expect(page.locator('#ai-box')).toBeVisible();
  await check(page, 'AI 표시 편집기');
  await page.setViewportSize({ width: 375, height: 800 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await goToStep(page, /점검·출력/);
  await check(page, 'Claude 작업 칸(좁은 화면)');
});

test.describe('비밀번호 화면', () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test('비밀번호 화면과 오류 안내에 중간 이상 접근성 위반이 없다', async ({ page }) => {
    await page.goto('./');
    await check(page, '비밀번호 화면');
    await page.getByRole('button', { name: '들어가기' }).click();
    await check(page, '비밀번호 오류');
  });
});
