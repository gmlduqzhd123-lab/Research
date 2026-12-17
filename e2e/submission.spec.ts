import { expect, test } from '@playwright/test';
import { download, goToStep, makeExampleDraft, startContest, storedProjects } from './helpers';

test('연구 일정에 마감일과 할 일을 보여 주고, 최종 점검 표시와 사용 기록 파일은 본문 없이 남긴다', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-16T09:00:00+09:00'));
  await startContest(page, '전국현장교육연구대회');
  await makeExampleDraft(page);
  await goToStep(page, /실행·근거/);

  const schedule = page.locator('.schedule-card');
  await expect(schedule.locator('#schedule-next')).toContainText('대회 공문에서 제출 마감일을 확인해 적기');
  await expect(schedule.locator('#schedule-next')).toContainText('1차시 출발점 확인 실행 기록 남기기');
  await schedule.locator('#schedule-deadline').fill('2026-11-30');
  await expect(schedule.locator('#schedule-dday')).toHaveText('D-14');
  await expect(schedule.locator('#schedule-next')).not.toContainText('제출 마감일');

  await page.getByRole('button', { name: '+ 기록 추가' }).click();
  await page.locator('#lesson-0-date').fill('2026-11-10');
  await page.locator('#lesson-0-activity').fill('가상 근거 비교 활동');
  await page.getByRole('button', { name: '+ 지표 추가' }).click();
  await page.locator('#metric-0-label').fill('가상 설명 점수');
  await page.locator('#metric-0-before').fill('2.1');
  await page.locator('#metric-0-beforeDate').fill('2026-11-02');
  await expect(schedule.locator('#schedule-list li')).toHaveText([
    /11\. 2\.측정사전 측정 · 가상 설명 점수/,
    /11\. 10\.수업1차시 출발점 확인 · 가상 근거 비교 활동/,
    /11\. 30\.마감제출 마감\(직접 입력\)/,
  ]);
  await expect(schedule).toContainText('계획 차시 4개 중 1개 기록');
  await expect(schedule.locator('#schedule-next')).toContainText('‘가상 설명 점수’ 사후 측정 결과 입력하기');

  await goToStep(page, /점검·출력/);
  // The export step opens on the automatic checks; the teacher's own to-do list is the second tab.
  await expect(page.getByRole('tab', { name: /자동 점검/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.final-check')).toBeHidden();
  await expect(page.locator('.review-summary')).toContainText('제출 전 할 일 0/');
  await page.getByRole('tab', { name: /제출 전 할 일/ }).click();
  const check = page.locator('.final-check');
  await expect(check.locator('#final-progress')).toContainText('0/');
  await expect(check.locator('#final-progress')).toContainText('D-14');
  await expect(check).toContainText('입력한 마감일 2026. 11. 30.');
  await check.getByLabel(/한글에서 최종 쪽수를 확인했습니다/).check();
  await check.getByLabel(/문서 정보\]의 작성자/).check();
  await expect(check.locator('#final-progress')).toContainText('2/');
  await expect.poll(() => storedProjects(page)).toContain('"checks":["pages","author"]');
  await expect.poll(() => storedProjects(page)).toContain('"deadline":"2026-11-30"');
  await expect(page.getByRole('tab', { name: /제출 전 할 일/ })).toContainText('2/');
  await page.reload();
  await goToStep(page, /점검·출력/);
  await page.getByRole('tab', { name: /제출 전 할 일/ }).click();
  await expect(page.getByLabel(/한글에서 최종 쪽수를 확인했습니다/)).toBeChecked();

  // The usage file: counts and days only; a comment with a phone number is refused.
  await page.locator('#usage-feedback-text').fill('010-1234-5678로 연락 주세요');
  await page.locator('#usage-download').click();
  await expect(page.locator('.usage-feedback')).toContainText('식별 정보로 보이는 표현');
  await page.locator('#usage-feedback-text').fill('실행 기록을 휴대폰으로 적기 편하면 좋겠어요.');
  const file = JSON.parse((await download(page, () => page.locator('#usage-download').click())).toString('utf8'));
  expect(file.format).toBe('research-studio-usage');
  expect(file.counts).toMatchObject({ lessons: 1, metrics: 1, finalChecks: 2 });
  expect(file.deadlineSet).toBe(true);
  expect(file.feedback).toBe('실행 기록을 휴대폰으로 적기 편하면 좋겠어요.');
  const text = JSON.stringify(file);
  for (const secret of ['가상 근거 비교 활동', '가상 설명 점수', '2026-11-30']) expect(text).not.toContain(secret);
});
