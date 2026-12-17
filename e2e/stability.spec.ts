import { expect, test } from '@playwright/test';
import { download, goToStep, makeExampleDraft, startContest } from './helpers';

test.describe('화면 파일을 불러오지 못할 때', () => {
  // Requests must reach the test's route, not the service worker's cache.
  test.use({ serviceWorkers: 'block' });

  test('빈 화면 대신 복구 화면을 보여 주고, 저장된 작업을 백업으로 내려받는다', async ({ page }) => {
    await startContest(page, '전국현장교육연구대회');
    await makeExampleDraft(page);
    // A new version replaced the export screen's file while this page was open.
    await page.route(/\/assets\/ExportPanel-[^/]+\.js$/, route => route.abort());
    await goToStep(page, /점검·출력/);
    const panel = page.getByRole('alert').filter({ hasText: '점검·출력 화면을 열지 못했습니다' });
    await expect(panel).toBeVisible();
    await expect(panel).toContainText('새 버전으로 바뀌어');
    await expect(panel.getByRole('button', { name: '새로 고침' })).toBeVisible();
    // The rest of the app still works.
    await expect(page.locator('nav.steps')).toBeVisible();
    const file = JSON.parse((await download(page, () => panel.locator('#error-backup').click())).toString('utf8'));
    expect(
      file.projects.some((item: { profileId: string; draft: unknown }) => item.profileId === 'field-national-70-2026' && item.draft),
    ).toBe(true);
    await expect(panel).toContainText('저장된 프로젝트 1개를 백업 파일로 내려받았습니다');
    // Another step opens normally.
    await goToStep(page, /초안 편집/);
    await expect(page.locator('#document-content')).toBeVisible();
  });
});

test('처음 화면 안내는 한 번 닫으면 다시 나오지 않고, 요강을 확인한 대회가 앞에 온다', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#contest-picker')).toBeVisible();
  const statuses = await page.locator('.contest-card .contest-card-chips > span:first-child').allTextContents();
  const firstUnconfirmed = statuses.findIndex(text => text !== '요강 확인됨');
  expect(firstUnconfirmed).toBeGreaterThan(0);
  expect(statuses.slice(firstUnconfirmed)).not.toContain('요강 확인됨');
  const guide = page.locator('#first-guide');
  await expect(guide).toContainText('처음 오셨나요?');
  await guide.getByRole('button', { name: '알겠어요' }).click();
  await expect(guide).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#contest-picker')).toBeVisible();
  await expect(page.locator('#first-guide')).toHaveCount(0);
});

test('점검·출력의 두 탭은 화살표 키로 옮겨 다닌다', async ({ page }) => {
  await startContest(page, '전국현장교육연구대회');
  await makeExampleDraft(page);
  await goToStep(page, /점검·출력/);
  const review = page.getByRole('tab', { name: /자동 점검/ });
  await review.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: /제출 전 할 일/ })).toBeFocused();
  await expect(page.getByRole('tabpanel', { name: /제출 전 할 일/ })).toBeVisible();
  await expect(page.locator('#review-list')).toBeHidden();
  // ‘확인 항목 보기’ in the summary brings the automatic checks back.
  await page.getByRole('link', { name: '확인 항목 보기' }).click();
  await expect(review).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#review-heading')).toBeFocused();
});
