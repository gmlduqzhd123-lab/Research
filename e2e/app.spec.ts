import { expect, test } from '@playwright/test';
import { unlockedState } from './unlocked';
import {
  contestCard,
  download,
  goToStep,
  makeExampleDraft,
  readDocx,
  readHwpx,
  recordEvidence,
  startContest,
  storedProjects,
} from './helpers';

const contests = [
  { id: 'jeonnam', title: '수업혁신사례연구대회', plan: '연구계획서', report: '연구보고서', practice: '실제 수업 운영' },
  { id: 'digital', title: '디지털교육연구대회', plan: '연구계획서', report: '연구보고서', practice: '연구 내용' },
  { id: 'materials', title: '전국교육자료전', plan: '교육자료 제작계획서', report: '교육자료설명서', practice: '자료의 사용 방법' },
  {
    id: 'character',
    title: '인성교육실천사례연구발표대회',
    plan: '인성교육 연구계획서',
    report: '인성교육 연구보고서',
    practice: '인성교육 실천 과정',
  },
  {
    id: 'field',
    title: '전국현장교육연구대회',
    plan: '현장교육 연구계획서',
    report: '현장교육연구보고서',
    practice: '문제 해결과 수업 실천',
  },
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
    const report = await readHwpx(
      page,
      await download(page, () => page.getByRole('button', { name: `${contest.report} 다운로드` }).click()),
    );
    expect(report.preview).toContain(contest.practice);
    expect(report.preview).toContain('가상 근거 비교 활동');
    expect(report.section).toContain('가상 설명 점수');
    // The full text of each document, in order, so any change to the exported content shows up in review.
    expect(plan.preview).toMatchSnapshot(`${contest.id}-plan.txt`);
    expect(report.preview).toMatchSnapshot(`${contest.id}-report.txt`);
    expect(plan.body).toMatchSnapshot(`${contest.id}-plan-body.txt`);
    expect(report.body).toMatchSnapshot(`${contest.id}-report-body.txt`);
    // The Word file carries the same paragraphs and tables in the same order as the HWPX file.
    const planDocx = await readDocx(page, await download(page, () => page.getByRole('button', { name: `${contest.plan} DOCX` }).click()));
    const reportDocx = await readDocx(
      page,
      await download(page, () => page.getByRole('button', { name: `${contest.report} DOCX` }).click()),
    );
    // The HWPX forms keep their header and page-number text inside the first paragraph; the Word file has them in its footer.
    const withoutHeader = (body: string) => body.replace(/^(?:연구대회 작업실 · |쪽 )/, '');
    expect(planDocx).toBe(withoutHeader(plan.body));
    expect(reportDocx).toBe(withoutHeader(report.body));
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
    await page.locator('.preview-row button').last().click();
    const previewOverflow = await page.locator('.print-preview').evaluate(node => node.scrollWidth - node.clientWidth);
    expect(previewOverflow, '미리보기').toBeLessThanOrEqual(0);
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

test('계획 차시와 연결해 기록하고, 이전 버전으로 복원한다', async ({ page }) => {
  await startContest(page, '수업혁신사례연구대회');
  await makeExampleDraft(page);
  await goToStep(page, /실행·근거/);
  await expect(page.locator('.plan-coverage')).toContainText('1차시 출발점 확인');
  await page.getByRole('button', { name: '+ 기록 추가' }).click();
  await expect(page.locator('#lesson-0-planned')).toHaveValue('1차시 출발점 확인');
  await page.locator('#lesson-0-status').selectOption('skipped');
  await page.locator('#lesson-0-note').fill('학교 행사로 취소');
  await page.locator('#apply-evidence').click();
  await page.getByRole('button', { name: '실천 과정 보기' }).click();
  await expect(page.locator('.editor-pane table')).toContainText('실행하지 못함: 학교 행사로 취소');

  await page.getByRole('button', { name: /버전 기록 1/ }).click();
  await expect(page.locator('.version-list li')).toHaveCount(1);
  await expect(page.locator('.version-list li')).toContainText('실행 기록 반영 전');
  await page.locator('.version-list').getByRole('button', { name: '복원' }).click();
  await page.locator('dialog').getByRole('button', { name: '복원' }).click();
  await expect(page.getByText('선택한 버전으로 초안을 되돌렸습니다.')).toBeVisible();
  await page
    .locator('nav[aria-label$="목차"]')
    .getByRole('button', { name: /실제 수업 운영/ })
    .click();
  await expect(page.locator('.editor-pane table')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /버전 기록 2/ })).toBeVisible();
});

test('예전 기준으로 만든 프로젝트를 불러오면 기준 갱신을 안내하고 다시 만든다', async ({ page }) => {
  await startContest(page, '디지털교육연구대회');
  await makeExampleDraft(page);
  await page.getByRole('button', { name: /^프로젝트/ }).click();
  const backup = JSON.parse((await download(page, () => page.getByRole('button', { name: '백업 다운로드' }).click())).toString('utf8'));
  await page.getByRole('button', { name: /^프로젝트/ }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'old.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...backup, profileRevision: '2026-01-01' })),
  });
  await page.locator('dialog').getByRole('button', { name: '불러오기' }).click();
  await expect(page.locator('.revision-note')).toContainText('이 대회의 기준이 갱신되었습니다');
  await page.getByRole('button', { name: '새 기준으로 초안 다시 만들기' }).click();
  await expect(page.locator('.revision-note')).toHaveCount(0);
  await expect(page.getByText('새 기준으로 초안을 다시 만들었습니다', { exact: false })).toBeVisible();
});

test('버전 1 백업도 불러와 기록을 이어 쓴다', async ({ page }) => {
  await startContest(page, '수업혁신사례연구대회');
  const v1 = {
    version: 1,
    profileId: 'elementary-jeonnam-2026-draft-v1',
    inputs: {
      title: '',
      subject: '과학',
      grade: '5',
      count: '24',
      baseline: '가상 학급의 관찰 기록 설명이 어렵다.',
      goal: '증거와 주장을 연결해 설명한다.',
      unit: '',
      period: '',
    },
    evidence: {
      lessons: [{ id: 'old', date: '2026-05-01', activity: '예전 기록 활동', observation: '예전 관찰' }],
      metric: { label: '예전 점수', unit: '점', before: '2', beforeN: '20', after: '3', afterN: '20', sameGroup: true },
    },
    draft: null,
  };
  await page.getByRole('button', { name: /^프로젝트/ }).click();
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'v1.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(v1)) });
  await expect(page.getByText('연구 프로젝트를 불러왔습니다.')).toBeVisible();
  await goToStep(page, /실행·근거/);
  await expect(page.locator('#lesson-0-activity')).toHaveValue('예전 기록 활동');
  await expect(page.locator('#metric-0-label')).toHaveValue('예전 점수');
});

test('문서를 미리 보고 인쇄 화면에는 본문만 남긴다', async ({ page }) => {
  await startContest(page, '전국현장교육연구대회');
  await makeExampleDraft(page);
  await goToStep(page, /점검·출력/);
  await page.getByRole('button', { name: /보고서 미리보기$/ }).click();
  const preview = page.getByRole('dialog', { name: /보고서 미리보기/ });
  await expect(preview).toBeVisible();
  await expect(preview.locator('.paper h1')).not.toBeEmpty();
  // Same make-up as the HWPX report: summary page, contents and review criteria, then the body.
  await expect(preview.locator('.paper-heading').first()).toHaveText('연구보고서 요약서');
  await expect(preview.locator('.paper-toc-header').first()).toHaveText('차례');
  await expect(preview.locator('.paper-heading', { hasText: /^1\. / })).toHaveCount(1);
  expect(await preview.locator('.page-break').count()).toBeGreaterThanOrEqual(3);
  await expect(page).toHaveTitle(/보고서$/);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.top-bar')).toBeHidden();
  await expect(page.locator('.print-toolbar')).toBeHidden();
  await expect(preview.locator('.paper')).toBeVisible();
  const pdf = await page.pdf({ format: 'A4' });
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  await page.emulateMedia({ media: 'screen' });
  await page.keyboard.press('Escape');
  await expect(preview).toHaveCount(0);
  await expect(page).not.toHaveTitle(/보고서$/);
});

test('지운 기록을 되돌리고, 차시 현황은 완성한 기록만 완료로 센다', async ({ page }) => {
  await startContest(page, '수업혁신사례연구대회');
  await makeExampleDraft(page);
  await goToStep(page, /실행·근거/);
  await page.getByRole('button', { name: '+ 기록 추가' }).click();
  await expect(page.locator('.plan-coverage')).toContainText('작성 중 · 1차시 출발점 확인');
  await page.locator('#lesson-0-date').fill('2026-05-01');
  await page.locator('#lesson-0-activity').fill('출발점 과제');
  await page.locator('#lesson-0-observation').fill('근거 없이 답한 모둠이 많았다.');
  await expect(page.locator('.plan-coverage .ok-chip')).toHaveText('✓ 1차시 출발점 확인');
  await page.getByRole('button', { name: '기록 1 삭제' }).click();
  await expect(page.locator('#lesson-0-activity')).toHaveCount(0);
  await expect(page.locator('.undo-toast')).toContainText('기록 1을 삭제했습니다.');
  await expect(page.locator('.undo-toast').getByRole('button', { name: '되돌리기' })).toBeFocused();
  await page.locator('.undo-toast').getByRole('button', { name: '되돌리기' }).click();
  await expect(page.locator('#lesson-0-activity')).toHaveValue('출발점 과제');
  await expect(page.locator('.undo-toast')).toBeEmpty();
  await page.getByRole('button', { name: '+ 지표 추가' }).click();
  await page.locator('#metric-0-label').fill('설명 점수');
  await page.getByRole('button', { name: '지표 1 삭제' }).click();
  await page.locator('#lesson-0-activity').fill('출발점 과제 2');
  await expect(page.locator('.undo-toast')).toBeEmpty();
  await expect(page.locator('#metric-0-label')).toHaveCount(0);
});

test('주의 항목은 식별 정보 아님으로 표시하고, 보고서의 계획 표현과 분량을 점검한다', async ({ page }) => {
  await startContest(page, '전국현장교육연구대회');
  await makeExampleDraft(page);
  await page.locator('#document-content').fill('광주 지역 학급에서 관찰했다.');
  await page.getByRole('button', { name: '연구보고서' }).click();
  await page.locator('nav[aria-label$="목차"]').getByRole('button', { name: /^5/ }).click();
  await page.locator('#document-content').fill('다음 학기에도 적용할 예정이다.');
  await expect(page.locator('#section-count')).toContainText('/ 50쪽 이내');
  await goToStep(page, /점검·출력/);
  await expect(page.locator('.page-estimate')).toContainText('연구보고서 분량 추정 약');
  const wording = page.locator('#wording-check');
  await expect(wording).toContainText('보완 필요');
  await expect(wording.locator('mark')).toHaveText('예정이다');
  const identity = page.locator('#identity-check');
  await expect(identity.locator('.finding-list li')).toHaveCount(1);
  await identity.getByRole('button', { name: '‘광주’ 식별 정보 아님으로 표시' }).click();
  await expect(identity.locator('.finding-list li')).toHaveCount(0);
  await expect(identity).toContainText('식별 정보 아님’으로 표시한 표현 1건');
  // The save label may still show the previous save, so wait for the mark itself to be stored.
  await expect.poll(() => storedProjects(page)).toContain('지역명|광주');
  await page.reload();
  await goToStep(page, /점검·출력/);
  await expect(page.locator('#identity-check .finding-list li')).toHaveCount(0);
  await page.locator('#identity-check').getByRole('button', { name: '다시 점검' }).click();
  await expect(page.locator('#identity-check .finding-list li')).toHaveCount(1);
});

test('버전 기록에서 바뀐 문단을 나란히 비교한다', async ({ page }) => {
  await startContest(page, '디지털교육연구대회');
  await makeExampleDraft(page);
  await recordEvidence(page);
  await page.getByRole('button', { name: '실천 과정 보기' }).click();
  await page.getByRole('button', { name: /버전 기록 1/ }).click();
  await page.locator('.version-list').getByRole('button', { name: '비교' }).click();
  const compare = page.locator('.version-compare');
  await expect(compare.locator('h3').first()).toContainText('연구보고서');
  await expect(compare.locator('.diff-added').first()).toBeVisible();
  await page.locator('.version-list').getByRole('button', { name: '비교 닫기' }).click();
  await expect(compare).toHaveCount(0);
});

test('한 대회에서 프로젝트를 여러 개 만들고, 이름을 바꾸고, 복제하고, 지운다', async ({ page }) => {
  const menu = () => page.getByRole('button', { name: /^프로젝트/ }).click();
  const list = page.getByRole('group', { name: '전국교육자료전 프로젝트' });
  await startContest(page, '전국교육자료전');
  await makeExampleDraft(page);
  await menu();
  await page.getByLabel('프로젝트 이름').fill('분수 자료');
  await page.getByRole('button', { name: '+ 새 프로젝트' }).click();
  await expect(page.getByText('새 프로젝트를 만들었습니다')).toBeVisible();
  await expect(page.getByLabel('교과·영역')).toHaveValue('');
  await page.getByLabel('교과·영역').fill('사회');
  await expect(page.locator('.contest-project')).toContainText('2개 중 하나');
  await expect.poll(() => storedProjects(page)).toContain('"subject":"사회"');

  await page.reload();
  await expect(page.getByLabel('교과·영역')).toHaveValue('사회');
  await menu();
  await expect(list.getByRole('button')).toHaveCount(2);
  await list.getByRole('button', { name: /분수 자료/ }).click();
  await expect(page.getByText('‘분수 자료’ 프로젝트를 열었습니다.')).toBeVisible();
  await expect(page.locator('#document-content')).toBeVisible();

  await menu();
  await page.getByRole('button', { name: '지금 프로젝트 복제' }).click();
  await expect(page.locator('.contest-project')).toContainText('분수 자료 복사본');
  await expect(page.locator('.contest-project')).toContainText('3개 중 하나');
  await expect(page.locator('#document-content')).toBeVisible();

  await menu();
  await page.getByRole('button', { name: '프로젝트 삭제' }).click();
  await page.locator('dialog').getByRole('button', { name: '삭제' }).click();
  await expect(page.getByText('프로젝트를 삭제했습니다.')).toBeVisible();
  await menu();
  await expect(list.getByRole('button')).toHaveCount(2);
  await expect(list).not.toContainText('복사본');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: '대회 변경' }).click();
  await expect(contestCard(page, '전국교육자료전')).toContainText('프로젝트 2개');
});

test('요약서를 앱에서 고치면 한글 파일과 미리보기에 그대로 들어가고, 초안을 다시 만들어도 남는다', async ({ page }) => {
  await startContest(page, '전국현장교육연구대회');
  await makeExampleDraft(page);
  await page.getByRole('button', { name: '요약서', exact: true }).click();
  await expect(page.locator('#editor-section')).toHaveText('연구보고서 요약서');
  await expect(page.locator('.summary-meta').first()).toContainText('양식 3 요약서 A4 단면 1쪽, 도표 금지');
  await expect(page.locator('.summary-item')).toHaveCount(5);
  await page.locator('#summary-2').fill('네 차시 동안 근거 찾기와 질문 응답을 번갈아 운영했다.');
  await expect(page.locator('.summary-item').nth(2)).toContainText('직접 편집');

  await goToStep(page, /연구 정보/);
  await page.getByRole('button', { name: /초안 (다시 )?만들기/ }).click();
  await page.getByRole('button', { name: '요약서', exact: true }).click();
  await expect(page.locator('#summary-2')).toHaveValue('네 차시 동안 근거 찾기와 질문 응답을 번갈아 운영했다.');

  await goToStep(page, /점검·출력/);
  await expect(page.locator('#summary-check')).toContainText('요약서 확인');
  const report = await readHwpx(
    page,
    await download(page, () => page.getByRole('button', { name: '현장교육연구보고서 다운로드' }).click()),
  );
  expect(report.preview).toContain('3. 실행 내용\r\n네 차시 동안 근거 찾기와 질문 응답을 번갈아 운영했다.');
  await page.locator('.preview-row button').last().click();
  await expect(page.locator('.paper')).toContainText('네 차시 동안 근거 찾기와 질문 응답을 번갈아 운영했다.');
  await page.keyboard.press('Escape');

  await page.locator('#summary-check').getByRole('button', { name: '요약서 열기' }).click();
  await page.locator('.summary-item').nth(2).getByRole('button', { name: '자동 문안으로 되돌리기' }).click();
  await expect(page.locator('#summary-2')).toHaveValue(/등록한 실행 기록|실제 실행 내용 입력 필요/);
});

test('모든 대회의 프로젝트를 한 파일로 백업해 다른 브라우저에서 한 번에 되살린다', async ({ page, browser }) => {
  await startContest(page, '디지털교육연구대회');
  await makeExampleDraft(page);
  await page.locator('#document-content').fill('디지털 대회 교사 문장');
  await expect(page.locator('.save-state.header-save')).toContainText('저장됨');
  await page.getByRole('button', { name: '대회 변경' }).click();
  await contestCard(page, '전국현장교육연구대회').click();
  await expect(page.locator('.contest-name strong')).toHaveText('전국현장교육연구대회');
  await page.getByRole('button', { name: '예시 불러오기' }).click();
  await expect(page.locator('.save-state.header-save')).toContainText('저장됨');

  await page.getByRole('button', { name: /^프로젝트/ }).click();
  const file = await download(page, () => page.getByRole('button', { name: '모든 대회 한 파일로 백업' }).click());
  const backup = JSON.parse(file.toString('utf8'));
  expect(backup.kind).toBe('research-studio-all-projects');
  expect(backup.projects.map((item: { profileId: string }) => item.profileId).sort()).toEqual([
    'digital-national-20-2026',
    'field-national-70-2026',
  ]);
  await expect(page.getByText('대회 2개의 프로젝트 2개를 한 파일로 내려받았습니다.', { exact: false })).toBeVisible();

  // Another browser with nothing saved takes every project at once.
  const other = await browser.newPage({ storageState: unlockedState('http://127.0.0.1:4173') });
  await startContest(other, '전국현장교육연구대회');
  await other.getByRole('button', { name: /^프로젝트/ }).click();
  await other.locator('input[type=file]').setInputFiles({ name: 'all.json', mimeType: 'application/json', buffer: file });
  await other.locator('dialog').getByRole('button', { name: '불러오기' }).click();
  await expect(other.getByText('전체 백업에서 프로젝트 2개를 추가했습니다.', { exact: false })).toBeVisible();
  await expect(other.getByLabel('교과·영역')).not.toHaveValue('');
  await other.getByRole('button', { name: '대회 변경' }).click();
  await expect(contestCard(other, '디지털교육연구대회')).toContainText('초안 있음');
  await contestCard(other, '디지털교육연구대회').click();
  await expect(other.locator('#document-content')).toHaveValue('디지털 대회 교사 문장');

  // Loading the same file again adds nothing.
  await other.getByRole('button', { name: /^프로젝트/ }).click();
  await other.locator('input[type=file]').setInputFiles({ name: 'all.json', mimeType: 'application/json', buffer: file });
  await expect(other.getByText('전체 백업에서 새로 추가할 프로젝트가 없습니다.', { exact: false })).toBeVisible();
  await other.close();
});

test('전체 백업을 비밀번호로 잠그면 파일에 내용이 보이지 않고, 맞는 비밀번호로만 되살린다', async ({ page, browser }) => {
  await startContest(page, '전국현장교육연구대회');
  await makeExampleDraft(page);
  await page.locator('#document-content').fill('잠근 백업에 든 가상 교사 문장');
  await expect(page.locator('.save-state.header-save')).toContainText('저장됨');
  await page.getByRole('button', { name: /^프로젝트/ }).click();
  await page.getByRole('button', { name: '비밀번호로 잠근 전체 백업' }).click();
  const lock = page.getByRole('dialog', { name: '비밀번호로 잠근 전체 백업' });
  await lock.getByLabel('비밀번호', { exact: true }).fill('가상비밀번호12');
  await lock.getByLabel('비밀번호 확인').fill('가상비밀번호34');
  await lock.getByRole('button', { name: '잠가서 내려받기' }).click();
  await expect(lock).toContainText('두 비밀번호가 다릅니다.');
  await lock.getByLabel('비밀번호 확인').fill('가상비밀번호12');
  const file = await download(page, () => lock.getByRole('button', { name: '잠가서 내려받기' }).click());
  const text = file.toString('utf8');
  expect(JSON.parse(text).kind).toBe('research-studio-locked-backup');
  for (const secret of ['잠근 백업에 든 가상 교사 문장', 'field-national-70-2026', 'projects']) expect(text).not.toContain(secret);
  await expect(page.getByText('한 파일로 비밀번호로 잠가 내려받았습니다.', { exact: false })).toBeVisible();

  const other = await browser.newPage({ storageState: unlockedState('http://127.0.0.1:4173') });
  await startContest(other, '전국현장교육연구대회');
  await other.getByRole('button', { name: /^프로젝트/ }).click();
  await other.locator('input[type=file]').setInputFiles({ name: 'locked.json', mimeType: 'application/json', buffer: file });
  const open = other.getByRole('dialog', { name: '잠긴 백업 열기' });
  await open.getByLabel('비밀번호', { exact: true }).fill('틀린비밀번호');
  await open.getByRole('button', { name: '열기' }).click();
  await expect(other.locator('.announcements')).toContainText('비밀번호가 맞지 않거나 파일이 바뀌었습니다.');
  await other.getByRole('button', { name: /^프로젝트/ }).click();
  await other.locator('input[type=file]').setInputFiles({ name: 'locked.json', mimeType: 'application/json', buffer: file });
  await open.getByLabel('비밀번호', { exact: true }).fill('가상비밀번호12');
  await open.getByRole('button', { name: '열기' }).click();
  await other.locator('dialog').getByRole('button', { name: '불러오기' }).click();
  await expect(other.getByText('전체 백업에서 프로젝트 1개를', { exact: false })).toBeVisible();
  await expect(other.locator('nav.steps')).toBeVisible();
  await goToStep(other, /초안 편집/);
  await expect(other.locator('#document-content')).toHaveValue('잠근 백업에 든 가상 교사 문장');
  await other.close();
});

test('학급 인원보다 많은 유효 인원과 어긋난 수업 날짜를 바로 알려 준다', async ({ page }) => {
  await startContest(page, '디지털교육연구대회');
  await makeExampleDraft(page);
  await recordEvidence(page);
  await page.getByLabel('사전 유효 인원').first().fill('52');
  await page.getByLabel('사후 유효 인원').first().fill('52');
  await expect(page.locator('#metric-0-over')).toContainText('연구 기본 정보의 인원(24명)보다 많습니다');

  await page.getByRole('button', { name: '+ 기록 추가' }).click();
  await page.locator('#lesson-1-planned').selectOption({ index: 1 });
  await page.locator('#lesson-1-date').fill('2099-03-02');
  await page.locator('#lesson-1-activity').fill('가상 활동');
  await expect(page.locator('#lesson-1-issues')).toContainText('실행일이 오늘 이후입니다');
  await page.locator('#apply-evidence').click();
  await expect(page.locator('#evidence-confirmation')).toBeVisible();

  await goToStep(page, /점검·출력/);
  await expect(page.locator('#date-check')).toContainText('보완 필요');
  await expect(page.locator('#date-check')).toContainText('기록 2');
  await page.locator('.preview-row button').last().click();
  await expect(page.locator('.paper')).toContainText(
    '유효 인원 확인 필요: 가상 설명 점수 지표의 유효 인원이 연구 대상 인원(24명)보다 많다.',
  );
});

test('고친 절의 근거가 바뀌면 재확인을 요청하고, 참여 인원·산출물·측정일을 보고서에 넣는다', async ({ page }) => {
  await startContest(page, '디지털교육연구대회');
  await makeExampleDraft(page);
  await page.getByRole('button', { name: '연구보고서' }).click();
  await page.locator('nav[aria-label$="목차"]').getByRole('button', { name: /^4/ }).click();
  await page.locator('#document-content').fill('설명 점수가 크게 올랐다.');
  await recordEvidence(page);
  await page.locator('#lesson-0-participants').fill('23');
  await page.locator('#lesson-0-artifact').fill('부록 3 활동지');
  await page.locator('#metric-0-beforeDate').fill('2026-11-02');
  await page.locator('#metric-0-afterDate').fill('2026-11-27');
  await page.locator('#apply-evidence').click();
  await expect(page.locator('#evidence-confirmation')).toBeVisible();

  await goToStep(page, /점검·출력/);
  await expect(page.locator('#recheck-check')).toContainText('보완 필요');
  await expect(page.locator('#ai-check')).toContainText('조건 확인됨');
  await page.locator('#recheck-check').getByRole('button', { name: '열기' }).click();
  const box = page.locator('#recheck-box');
  await expect(box).toContainText('설명 점수가 크게 올랐다.');
  await expect(box).toContainText('+0.9점');
  await expect(page.locator('nav[aria-label$="목차"] button .outline-recheck')).toHaveCount(1);
  await box.getByRole('button', { name: '확인했음 · 고친 문장 유지' }).click();
  await expect(box).toHaveCount(0);
  await expect(page.locator('#document-content')).toHaveValue('설명 점수가 크게 올랐다.');

  await goToStep(page, /점검·출력/);
  await expect(page.locator('#recheck-check')).toContainText('자동 점검 통과');
  const report = await readHwpx(page, await download(page, () => page.getByRole('button', { name: /보고서 다운로드/ }).click()));
  expect(report.preview).toContain('참여 23명');
  expect(report.preview).toContain('(산출물: 부록 3 활동지)');
  expect(report.preview).toContain('2026. 11. 27. 측정');
});

test('검토 요청 파일을 동료가 열어 의견을 쓰고, 작성자가 의견 파일을 불러와 절마다 확인한다', async ({ page, browser }) => {
  await startContest(page, '디지털교육연구대회');
  await makeExampleDraft(page);
  await goToStep(page, /점검·출력/);
  const request = await download(page, () => page.getByRole('button', { name: '검토 요청 파일 내려받기' }).click());
  expect(JSON.parse(request.toString('utf8')).kind).toBe('research-studio-review-request');

  const colleague = await browser.newPage({ storageState: unlockedState('http://127.0.0.1:4173') });
  await startContest(colleague, '전국현장교육연구대회');
  await colleague.getByRole('button', { name: /^프로젝트/ }).click();
  await colleague.locator('input[type=file]').setInputFiles({ name: 'request.json', mimeType: 'application/json', buffer: request });
  const review = colleague.getByRole('dialog', { name: /동료 검토/ });
  await expect(review).toContainText('디지털교육연구대회');
  await review.getByLabel('검토자 표시(선택)').fill('동학년 교사');
  await colleague.locator('#comment-report-results').fill('사후 검사 문항을 부록에 넣어 주세요.');
  const reply = await download(colleague, () => review.getByRole('button', { name: /의견 파일 내려받기/ }).click());
  await colleague.close();

  await page.getByRole('button', { name: /^프로젝트/ }).click();
  await page.locator('input[type=file]').setInputFiles({ name: 'reply.json', mimeType: 'application/json', buffer: reply });
  await expect(page.getByText('동학년 교사의 검토 의견 1건을 불러왔습니다.', { exact: false })).toBeVisible();
  await goToStep(page, /점검·출력/);
  await expect(page.locator('#peer-check')).toContainText('확인 전 1건');
  await page.locator('#peer-check').getByRole('button', { name: '열기' }).click();
  await expect(page.locator('#peer-comments')).toContainText('사후 검사 문항을 부록에 넣어 주세요.');
  await page.locator('#peer-comments').getByLabel('반영했거나 확인함').check();
  await expect(page.locator('#peer-comments')).toContainText('모두 반영');
  await goToStep(page, /점검·출력/);
  await expect(page.locator('#peer-check')).toContainText('모두 확인');
});

test('수업 모형·실천 과제·검사 도구를 고르면 계획서 일정표와 실행 기록의 계획 차시가 바뀐다', async ({ page }) => {
  await startContest(page, '디지털교육연구대회');
  await page.getByRole('button', { name: '예시 불러오기' }).click();
  await page.getByText('수업 설계: 수업 모형·실천 과제·검사 도구').click();
  await page.getByLabel('수업 모형').selectOption({ label: '모델링 수업' });
  await expect(page.locator('.field-note')).toContainText('그림 모형');
  await page.getByLabel('실천 과제 수').selectOption('3');
  await page.getByLabel('과제별 차시').selectOption('2');
  await page.getByLabel('검사 도구').selectOption('checklist');
  await page.getByRole('button', { name: /초안 만들기/ }).click();
  await expect(page.locator('#document-content')).toBeVisible();

  const outline = page.locator('nav[aria-label$="목차"]');
  await outline.getByRole('button', { name: /^4/ }).click();
  const workspace = page.locator('.draft-workspace');
  await expect(workspace.locator('table')).toContainText('1-가');
  await expect(workspace.locator('table')).toContainText('모형 비교와 수정');
  await expect(page.locator('#document-content')).toHaveValue(/모두 8차시/);
  await outline.getByRole('button', { name: /^5/ }).click();
  await expect(workspace.locator('table')).toContainText('관찰 체크리스트(초안)');
  await page.getByText('작성 도움말').click();
  await expect(page.locator('.writing-help')).toContainText('대회 요강에 따른 작성 주안점');
  await expect(page.locator('.writing-help')).toContainText('고쳐 쓰기 예');

  await goToStep(page, /실행·근거/);
  await page.getByRole('button', { name: '+ 기록 추가' }).click();
  await expect(page.locator('#lesson-0-planned option')).toContainText(['계획 외 활동', '사전 출발점 확인', '1-가 처음 모형 그리기']);
});

test('실행 기록까지 채운 예시와 참고문헌으로 보고서의 결과·결론·참고문헌까지 채운다', async ({ page }) => {
  await startContest(page, '수업혁신사례연구대회');
  await page.getByRole('button', { name: '실행 기록까지 채운 예시' }).click();
  await page.getByRole('button', { name: /초안 만들기/ }).click();
  await expect(page.locator('#document-content')).toBeVisible();
  await page.getByRole('button', { name: '연구보고서' }).click();
  const outline = page.locator('nav[aria-label$="목차"]');
  await expect(outline.locator('button .outline-dot')).toHaveCount(1);
  await outline.getByRole('button', { name: /^5/ }).click();
  await expect(page.locator('#document-content')).toHaveValue(/루브릭 상 수준 학생은 사전 6명에서 사후 15명으로/);

  await goToStep(page, /실행·근거/);
  await expect(page.locator('#metric-0-levelsAfter-2')).toHaveValue('3');
  await page.locator('#metric-0-levelsAfter-2').fill('4');
  await expect(page.locator('#metric-0-levels')).toContainText('합이 같은 시점의 유효 인원과 같아야');
  await page.locator('#metric-0-levelsAfter-2').fill('3');
  await page.getByRole('button', { name: '+ 문헌 추가' }).click();
  await page.locator('#reference-0-author').fill('홍가상');
  await page.locator('#reference-0-year').fill('2024');
  await page.locator('#reference-0-title').fill('가상 설명 수업 연구');
  await page.locator('#reference-0-source').fill('가상 학회지 3(2)');
  await page.locator('#reference-0-note').fill('학생이 설명을 고치며 개념을 정교하게 만든다는 관점');
  await page.locator('#apply-evidence').click();
  await expect(page.locator('#evidence-confirmation')).toBeVisible();

  await goToStep(page, /점검·출력/);
  const report = await readHwpx(page, await download(page, () => page.getByRole('button', { name: /보고서 다운로드/ }).click()));
  expect(report.preview).toContain('이론적 배경: 학생이 설명을 고치며 개념을 정교하게 만든다는 관점(홍가상, 2024).');
  expect(report.preview).toContain('홍가상 (2024)');
  expect(report.preview).toContain('상 6명 · 중 10명 · 하 8명');
  expect(report.preview).toContain('참여 23명');
});

test('계획서 표를 직접 고치면 실행 기록의 계획 차시가 따라가고, 초안을 다시 만들어도 고친 표가 남는다', async ({ page }) => {
  await startContest(page, '수업혁신사례연구대회');
  await makeExampleDraft(page);
  await goToStep(page, /실행·근거/);
  await page.getByRole('button', { name: '+ 기록 추가' }).click();
  await page.locator('#lesson-0-planned').selectOption('2차시 근거 찾기');

  await goToStep(page, /초안 편집/);
  const outline = page.locator('nav[aria-label$="목차"]');
  await outline.getByRole('button', { name: /^4/ }).click();
  await page.getByRole('button', { name: '표 고치기' }).click();
  await page.locator('#table-cell-1-1').fill('근거 고르기 활동');
  await page.getByRole('button', { name: '+ 행 추가' }).click();
  await page.locator('#table-cell-4-0').fill('5차시');
  await page.locator('#table-cell-4-1').fill('발표와 나눔');
  await page.getByRole('button', { name: '5행 삭제' }).click();
  await page.getByRole('button', { name: '표 저장' }).click();
  const workspace = page.locator('.draft-workspace');
  await expect(workspace.locator('table')).toContainText('근거 고르기 활동');
  await expect(workspace.locator('.section-heading')).toContainText('표 직접 수정');

  await goToStep(page, /실행·근거/);
  await expect(page.locator('#lesson-0-planned')).toHaveValue('2차시 근거 고르기 활동');
  await expect(page.locator('#stale-lessons')).toHaveCount(0);

  await goToStep(page, /연구 정보/);
  await page.getByRole('button', { name: /초안 만들기/ }).click();
  await outline.getByRole('button', { name: /^4/ }).click();
  await expect(workspace.locator('table')).toContainText('근거 고르기 활동');

  await goToStep(page, /점검·출력/);
  const plan = await readHwpx(page, await download(page, () => page.getByRole('button', { name: '연구계획서 다운로드' }).click()));
  expect(plan.preview).toContain('근거 고르기 활동');

  await goToStep(page, /초안 편집/);
  await page.getByRole('button', { name: '자동 표로 되돌리기' }).click();
  await page.locator('dialog').getByRole('button', { name: '되돌리기' }).click();
  await expect(workspace.locator('table')).toContainText('근거 찾기');
  await expect(page.getByText('선택한 절을 자동 표로 되돌렸습니다.')).toBeVisible();
  await page.getByRole('button', { name: '실행 취소' }).click();
  await expect(workspace.locator('table')).toContainText('근거 고르기 활동');
});

test('계획을 바꿔 차시 이름이 달라지면 실행 기록을 새 차시에 연결할지 묻는다', async ({ page }) => {
  await startContest(page, '수업혁신사례연구대회');
  await makeExampleDraft(page);
  await goToStep(page, /실행·근거/);
  await page.getByRole('button', { name: '+ 기록 추가' }).click();
  await expect(page.locator('#lesson-0-planned')).toHaveValue('1차시 출발점 확인');
  await page.locator('#lesson-0-activity').fill('가상 출발점 확인 활동');

  await goToStep(page, /연구 정보/);
  await page.getByText('수업 설계: 수업 모형·실천 과제·검사 도구').click();
  await page.getByLabel('실천 과제 수').selectOption('2');
  await page.getByRole('button', { name: /초안 만들기/ }).click();
  const dialog = page.locator('dialog');
  await expect(dialog).toContainText('실행 기록의 계획 차시를 새 계획에 연결할까요?');
  await expect(dialog).toContainText('1차시 출발점 확인 → 사전 출발점 확인');
  await dialog.getByRole('button', { name: '새 차시에 연결' }).click();
  await expect(page.locator('.announcements')).toContainText('실행 기록 1개 차시를 새 계획에 연결했습니다.');
  await goToStep(page, /실행·근거/);
  await expect(page.locator('#lesson-0-planned')).toHaveValue('사전 출발점 확인');

  await goToStep(page, /연구 정보/);
  await page.getByLabel('실천 과제 수').selectOption('');
  await page.getByRole('button', { name: /초안 만들기/ }).click();
  await dialog.getByRole('button', { name: '그대로 두기' }).click();
  await expect(page.locator('#document-content')).toBeVisible();
  await goToStep(page, /실행·근거/);
  await expect(page.locator('#stale-lessons')).toContainText('기록 1의 계획 차시(사전 출발점 확인)가 지금 계획에 없습니다.');
});

test('이전 버전에서 만든 초안의 안내 문장을 찾아 새 문안으로 바꾼다', async ({ page }) => {
  await startContest(page, '전국현장교육연구대회');
  await makeExampleDraft(page);
  await expect(page.locator('#legacy-note')).toHaveCount(0);
  await page.getByRole('button', { name: /^프로젝트/ }).click();
  const backup = JSON.parse((await download(page, () => page.getByRole('button', { name: '백업 다운로드' }).click())).toString('utf8'));
  backup.draft.plan[3].paragraphs.push('아래 표의 세부 내용은 실제 일정에 맞춰 채운다.');
  await page.getByRole('button', { name: /^프로젝트/ }).click();
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
  await page.locator('dialog').getByRole('button', { name: '불러오기' }).click();
  await expect(page.locator('#legacy-note')).toContainText('현장교육 연구계획서 문제 해결과 중간 점검');

  await goToStep(page, /점검·출력/);
  await expect(page.locator('#legacy-check')).toContainText('이전 버전 안내 문장');
  await page.locator('#legacy-check').getByRole('button', { name: '새 문안으로 다시 만들기' }).click();
  await page.locator('dialog').getByRole('button', { name: '새 문안으로 다시 만들기' }).click();
  await expect(page.locator('.announcements')).toContainText('새 문안으로 다시 만들었습니다.');
  await expect(page.locator('#legacy-note')).toHaveCount(0);
  await goToStep(page, /점검·출력/);
  await expect(page.locator('#legacy-check')).toHaveCount(0);
});

test('2027 전국교육자료전은 제작 단계 일정과 자료 사용 관찰표를 쓰고, 2027 현장교육연구대회는 새 대주제를 안내한다', async ({ page }) => {
  await startContest(page, '전국교육자료전', '2027');
  await expect(page.locator('.contest-edition')).toContainText('2027년도 제58회');
  await page.getByRole('button', { name: '예시 불러오기' }).click();
  await page.getByText('수업 설계: 수업 모형·실천 과제·검사 도구').click();
  await expect(page.getByLabel('실천 과제 수')).toHaveCount(0);
  await expect(page.locator('#materials-plan-note')).toBeVisible();
  await expect(page.getByLabel('검사 도구')).toHaveValue('usage');
  await page.locator('#contest-details summary').click();
  await expect(page.locator('#contest-details')).toContainText('2027년도 현장교육연구운동 추진요강');
  await expect(page.locator('#contest-details')).toContainText('전국 설명서 접수 2027. 7월 중');
  await page.getByRole('button', { name: /초안 만들기/ }).click();
  const outline = page.locator('nav[aria-label$="목차"]');
  await outline.getByRole('button', { name: /^5/ }).click();
  await expect(page.locator('.draft-workspace table')).toContainText('자료 사용 관찰표(초안)');
  await goToStep(page, /실행·근거/);
  await page.locator('#add-tool-metric').click();
  await expect(page.locator('#metric-0-label')).toHaveValue('스스로 자료를 사용한 학생');
  await expect(page.locator('#metric-0-beforeN')).toHaveValue('24');

  await page.getByRole('button', { name: '대회 변경' }).click();
  await contestCard(page, '전국현장교육연구대회', '2027').click();
  await expect(page.locator('.contest-edition')).toContainText('2027년도 제71회');
  await makeExampleDraft(page);
  await page.locator('nav[aria-label$="목차"]').getByRole('button', { name: /^3/ }).click();
  await page.getByText('작성 도움말').click();
  await expect(page.locator('.writing-help')).toContainText('교사가 행복한 학교, 함께 성장하는 교육공동체');
  await goToStep(page, /점검·출력/);
  const report = await readHwpx(
    page,
    await download(page, () => page.getByRole('button', { name: '현장교육연구보고서 다운로드' }).click()),
  );
  expect(report.preview).toContain('2027년도 제71회 · 전국 본선');
});

test('참고문헌을 지워도 되돌릴 수 있고, 자료 종류에 맞는 입력 예를 보여 준다', async ({ page }) => {
  await startContest(page, '디지털교육연구대회');
  await makeExampleDraft(page);
  await goToStep(page, /실행·근거/);
  await page.getByRole('button', { name: '+ 문헌 추가' }).click();
  await page.getByLabel('자료 종류').selectOption('thesis');
  await expect(page.locator('#reference-0-source')).toHaveAttribute('placeholder', /석사학위논문/);
  await page.locator('#reference-0-author').fill('홍가상');
  await page.getByRole('button', { name: '문헌 1 삭제' }).click();
  await expect(page.locator('.undo-toast')).toContainText('문헌 1을 삭제했습니다.');
  await page.locator('.undo-toast').getByRole('button', { name: '되돌리기' }).click();
  await expect(page.locator('#reference-0-author')).toHaveValue('홍가상');
  await expect(page.getByLabel('자료 종류')).toHaveValue('thesis');

  await page.locator('#add-tool-metric').click();
  await expect(page.locator('#metric-0-label')).toHaveValue('루브릭 상 수준 학생');
  await expect(page.locator('#metric-0-unit')).toHaveValue('명');
  await expect(page.locator('#metric-0-afterN')).toHaveValue('24');
});

test.describe('비밀번호', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('비밀번호를 넣어야 앱이 열리고, 엽쌤에게 문의하라고 안내한다', async ({ page }) => {
    await page.goto('./');
    await expect(page.locator('.access-card')).toContainText('비밀번호는 엽쌤에게 문의하세요.');
    await expect(page.locator('#contest-picker')).toHaveCount(0);
    await page.getByLabel('비밀번호').fill('0204');
    await page.getByRole('button', { name: '들어가기' }).click();
    await expect(page.getByRole('alert')).toContainText('비밀번호가 맞지 않습니다');
    await expect(page.locator('#contest-picker')).toHaveCount(0);
    await page.getByLabel('비밀번호').fill('ys0204');
    await page.keyboard.press('Enter');
    await expect(page.locator('#contest-picker')).toBeVisible();
    // The same browser opens straight away next time.
    await page.reload();
    await expect(page.locator('#contest-picker')).toBeVisible();
    await expect(page.locator('.access-card')).toHaveCount(0);
  });
});
