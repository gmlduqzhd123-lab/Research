import { expect, test } from '@playwright/test';
import { goToStep, makeExampleDraft, startContest } from './helpers';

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
