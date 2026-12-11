import { expect, test } from '@playwright/test';
import { download, goToStep, makeExampleDraft, readHwpx, recordEvidence, startContest } from './helpers';

const contests = [
  { title: '수업혁신사례연구대회', plan: '연구계획서', report: '연구보고서', practice: '실제 수업 운영' },
  { title: '디지털교육연구대회', plan: '연구계획서', report: '연구보고서', practice: '연구 내용' },
  { title: '전국교육자료전', plan: '교육자료 제작계획서', report: '교육자료설명서', practice: '자료의 사용 방법' },
  { title: '인성교육실천사례연구발표대회', plan: '인성교육 연구계획서', report: '인성교육 연구보고서', practice: '인성교육 실천 과정' },
  { title: '전국현장교육연구대회', plan: '현장교육 연구계획서', report: '현장교육연구보고서', practice: '문제 해결과 수업 실천' },
];

for (const contest of contests) {
  test(`${contest.title}: 초안부터 기록 반영, HWPX 출력까지`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await startContest(page, contest.title);
    await makeExampleDraft(page);
    await expect(page.locator('.intro h1')).toHaveText(`${contest.plan}·${contest.report} 초안`);
    await recordEvidence(page);

    await goToStep(page, /점검·출력/);
    await expect(page.locator('.review-summary')).toContainText('보완 필요');
    const plan = await readHwpx(page, await download(page, () => page.getByRole('button', { name: `${contest.plan} 다운로드` }).click()));
    expect(plan.preview).toContain(contest.plan);
    const report = await readHwpx(page, await download(page, () => page.getByRole('button', { name: `${contest.report} 다운로드` }).click()));
    expect(report.preview).toContain(contest.practice);
    expect(report.preview).toContain('가상 근거 비교 활동');
    expect(report.section).toContain('가상 설명 점수');
    expect(errors).toEqual([]);
  });
}

test('백업을 내려받고 프로젝트를 지운 뒤 다시 불러온다', async ({ page }) => {
  await startContest(page, '디지털교육연구대회');
  await makeExampleDraft(page);
  await page.locator('#document-content').fill('백업 확인용 교사 문장');
  await expect(page.locator('.save-state.header-save')).toContainText('저장됨');

  await page.getByRole('button', { name: /^프로젝트/ }).click();
  const backup = await download(page, () => page.getByRole('button', { name: '백업 다운로드' }).click());
  expect(JSON.parse(backup.toString('utf8')).profileId).toBe('digital-national-20-2026');

  await page.getByRole('button', { name: /^프로젝트/ }).click();
  await page.getByRole('button', { name: '프로젝트 삭제' }).click();
  await page.locator('dialog').getByRole('button', { name: '삭제' }).click();
  await expect(page.getByText('프로젝트를 초기화했습니다.')).toBeVisible();
  await expect(page.locator('nav.steps button.locked')).toHaveCount(2);

  await page.getByRole('button', { name: /^프로젝트/ }).click();
  await page.locator('input[type=file]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: backup });
  await expect(page.getByText('연구 프로젝트를 불러왔습니다.')).toBeVisible();
  await expect(page.locator('#document-content')).toHaveValue('백업 확인용 교사 문장');
});

test('식별 정보를 찾아 해당 절로 안내한다', async ({ page }) => {
  await startContest(page, '수업혁신사례연구대회');
  await makeExampleDraft(page);
  await page.locator('#document-content').fill('가람초등학교 학생들의 연락처 010-1234-5678은 지운다.');
  await goToStep(page, /점검·출력/);
  const identity = page.locator('#identity-check');
  await expect(identity).toContainText('보완 필요');
  await expect(identity.locator('.finding-list li')).toHaveCount(2);
  await identity.locator('.finding-list li').first().getByRole('button', { name: '열기' }).click();
  await expect(page.locator('#editor-section')).toHaveText('1. 연구의 필요성');
});

test('다른 탭에서 저장하면 최신 내용을 불러올 수 있다', async ({ page, context }) => {
  await startContest(page, '수업혁신사례연구대회');
  await makeExampleDraft(page);
  await expect(page.locator('.save-state.header-save')).toContainText('저장됨');
  const other = await context.newPage();
  await other.goto('./');
  await other.locator('#document-content').fill('다른 탭에서 고친 문장');
  await expect(other.locator('.save-state.header-save')).toContainText('저장됨');
  await page.getByRole('button', { name: '최신 내용 불러오기' }).click();
  await expect(page.locator('#document-content')).toHaveValue('다른 탭에서 고친 문장');
});

test.describe('휴대폰 화면', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('가로로 넘치지 않고 단계와 저장 상태가 보인다', async ({ page }) => {
    await startContest(page, '전국교육자료전');
    await makeExampleDraft(page);
    await expect(page.locator('.bar-save')).toBeVisible();
    await expect(page.locator('#current-section')).toBeVisible();
    for (const step of [/초안 편집/, /실행·근거/, /점검·출력/]) {
      await goToStep(page, step);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, String(step)).toBeLessThanOrEqual(0);
    }
  });
});

test('서비스 워커가 화면 파일을 미리 저장해 오프라인에서도 열린다', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  const caches = await page.evaluate(async () => {
    const names = (await window.caches.keys()).filter(name => name.startsWith('research-room-v'));
    const cache = await window.caches.open(names[0]);
    return { names, files: (await cache.keys()).map(request => new URL(request.url).pathname) };
  });
  expect(caches.names).toHaveLength(1);
  expect(caches.files.some(file => /\/assets\/hwpx-.*\.js$/.test(file))).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.contest-name strong')).toBeVisible();
  await context.setOffline(false);
});
