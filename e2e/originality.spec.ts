import { expect, test } from '@playwright/test';
import { goToStep, makeExampleDraft, startContest, storedProjects } from './helpers';

test('고쳐 쓴 정도를 편집기와 점검에서 보여 주고, 직접 고치면 올라간다', async ({ page }) => {
  await startContest(page, '전국현장교육연구대회');
  await makeExampleDraft(page);
  const meter = page.locator('#rewrite-meter');
  await expect(meter).toContainText('자동 문안에서 고쳐 쓴 문장 0%');
  await expect(meter).toHaveClass(/low/);

  await goToStep(page, /점검·출력/);
  const check = page.locator('#rewrite-check');
  await expect(check).toContainText('두 문서 본문의 0%가 앱의 자동 문안과 다른 문장입니다.');
  await expect(check.locator('.review-heading .warn-chip')).toContainText('다듬기 권장');
  const before = await check.locator('.finding-list li').count();

  // Opening a section from the list and rewriting it takes it off the list.
  const first = check.locator('.finding-list li').first();
  await first.getByRole('button', { name: '열기' }).click();
  await page
    .locator('#document-content')
    .fill(
      '가상 3모둠은 지도에서 찾은 근거를 서로 비교하며 반박하였다. 교사는 근거가 약한 주장에 질문을 던져 다시 생각하게 하였다. 학생들은 두 번째 시도에서 자료의 출처를 함께 밝혔다.',
    );
  await expect(meter).toContainText('자동 문안에서 고쳐 쓴 문장 100%');
  await expect(meter).not.toHaveClass(/low/);
  await goToStep(page, /점검·출력/);
  await expect(page.locator('#rewrite-check .finding-list li')).toHaveCount(before - 1);
});

test('모의 심사 점수와 메모는 프로젝트에 남고 문서에는 들어가지 않는다', async ({ page }) => {
  await startContest(page, '전국교육자료전');
  await makeExampleDraft(page);
  await goToStep(page, /점검·출력/);
  const mock = page.locator('.mock-review');
  await expect(mock).toContainText('배점은 공고의 심사 기준을 따릅니다.');
  await mock.locator('#mock-0-score').fill('18');
  await mock.locator('#mock-1-score').fill('99');
  // A score above the criterion's points is held at its points.
  await expect(mock.locator('#mock-1-score')).toHaveValue('20');
  await mock.locator('#mock-1-score').fill('9');
  await mock.locator('#mock-1-note').fill('가상 메모: 창의적 요소의 근거가 약하다');
  await expect(mock.locator('#mock-total')).toHaveText('2/5개 기준 · 27/40점');
  await expect(mock.locator('#mock-weakest')).toContainText('가장 약한 기준은 ‘창의성’(9/20점)');
  await expect.poll(() => storedProjects(page)).toContain('가상 메모: 창의적 요소의 근거가 약하다');
  await page.reload();
  await goToStep(page, /점검·출력/);
  await expect(page.locator('#mock-1-note')).toHaveValue('가상 메모: 창의적 요소의 근거가 약하다');
  await page
    .getByRole('button', { name: /설명서 미리보기$|보고서 미리보기$/ })
    .first()
    .click();
  await expect(page.getByRole('dialog')).not.toContainText('가상 메모');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '모의 심사 지우기' }).click();
  await expect(page.locator('#mock-total')).toHaveCount(0);
  await expect.poll(() => storedProjects(page)).not.toContain('selfReview');
});

test('검사 도구 기록지를 학급 인원만큼 번호 칸으로 인쇄한다', async ({ page }) => {
  await startContest(page, '전국현장교육연구대회');
  await makeExampleDraft(page);
  await goToStep(page, /실행·근거/);
  await page.locator('#open-tool-sheet').click();
  const sheet = page.getByRole('dialog', { name: /검사 도구 기록지/ });
  await expect(sheet.locator('.sheet-head h1')).toHaveText('수행 평가 루브릭 기록지');
  await expect(sheet.locator('.sheet-criteria tbody tr')).toHaveCount(3);
  // The example class has 24 students.
  await expect(sheet.locator('.sheet-grid tbody tr')).toHaveCount(24);
  await expect(sheet.locator('.sheet-legend')).toContainText('잘함 ○');
  await expect(page).toHaveTitle('수행 평가 루브릭 기록지');
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(page.locator('#open-tool-sheet')).toBeFocused();
});
