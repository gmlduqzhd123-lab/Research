import { expect, test } from '@playwright/test';
import JSZip from 'jszip';
import { download, goToStep, makeExampleDraft, readDocx, readHwpx, startContest, storedProjects } from './helpers';

// Made-up scores of twelve students; one student has no after score.
const scores = ['사전\t사후', '2\t4', '3\t5', '4\t5', '2\t3', '3\t6', '3\t4', '2\t4', '4\t5', '3\t5', '2\t3', '3\t4', '4\t6', '3\t'].join(
  '\n',
);

test('붙여넣은 점수로 검정 결과만 남기고, 켜면 사전·사후 그래프를 보고서에 넣는다', async ({ page }) => {
  await startContest(page, '전국현장교육연구대회');
  await makeExampleDraft(page);
  await goToStep(page, /실행·근거/);
  await page.getByRole('button', { name: '+ 기록 추가' }).click();
  await page.locator('#lesson-0-date').fill('2026-11-18');
  await page.locator('#lesson-0-activity').fill('가상 근거 비교 활동');
  await page.locator('#lesson-0-observation').fill('근거를 들어 설명을 고친 모둠이 늘었다.');
  await page.getByRole('button', { name: '+ 지표 추가' }).click();
  await page.locator('#metric-0-label').fill('가상 설명 점수');
  await page.locator('#metric-0-unit').fill('점');

  await page.getByText('학생별 점수로 검정하기').click();
  await page.locator('#metric-0-scores').fill('1\t2\n가\t3');
  await expect(page.getByText('두 점수로 읽지 못한 줄이 있습니다: 2번째 줄 ‘가 3’')).toBeVisible();
  await page.locator('#metric-0-scores').fill(scores);
  await expect(page.locator('#metric-0-scores-preview')).toContainText(
    '12명(한쪽 점수 없는 1명 제외) · 사전 M 2.92, SD 0.79 · 사후 M 4.50, SD 1.00 · 대응표본 t검정 t(11) = ',
  );
  await page.locator('#metric-0-scores-apply').click();
  // Only the aggregate stays; the pasted scores are gone.
  await expect(page.locator('#metric-0-scores')).toHaveValue('');
  await expect(page.locator('#metric-0-before')).toHaveValue('2.92');
  await expect(page.locator('#metric-0-after')).toHaveValue('4.5');
  await expect(page.locator('#metric-0-beforeN')).toHaveValue('12');
  await expect(page.locator('#metric-0-afterN')).toHaveValue('12');
  await expect(page.locator('#metric-0-missing')).toHaveValue('사전·사후 중 한쪽 점수가 없는 1명은 두 시점 모두에서 제외');
  await expect(page.locator('#metric-0-stats')).toContainText('보고서에 넣는 검정 결과: 12명');
  await expect.poll(() => storedProjects(page)).toContain('"beforeSd":0.7');
  expect(await storedProjects(page)).not.toMatch(/2\\t4|3\\t5/);

  // Changing the aggregate by hand drops the test until it is computed again.
  await page.locator('#metric-0-after').fill('4.6');
  await expect(page.locator('#metric-0-stats')).toContainText('검정 결과를 보고서에서 뺐습니다');
  await page.locator('#metric-0-after').fill('4.5');
  await expect(page.locator('#metric-0-stats')).toContainText('보고서에 넣는 검정 결과');

  await page.locator('#metric-charts').check();
  await page.locator('#apply-evidence').click();
  await expect(page.locator('#evidence-confirmation')).toBeVisible();

  await goToStep(page, /점검·출력/);
  await page.getByRole('button', { name: /보고서 미리보기$/ }).click();
  const preview = page.getByRole('dialog', { name: /보고서 미리보기/ });
  await expect(preview.locator('.paper-figure img')).toHaveCount(1);
  await expect(preview.locator('.paper-figure figcaption')).toHaveText('[그림 1] 가상 설명 점수 사전·사후 비교(점)');
  await expect(preview).toContainText(
    '대응표본 t검정 결과 가상 설명 점수의 사전(M = 2.92, SD = 0.79)과 사후(M = 4.50, SD = 1.00) 차이는 유의수준 .05에서 통계적으로 유의하였고',
  );
  await page.keyboard.press('Escape');
  await expect(preview).toBeHidden();

  const hwpx = await download(page, () => page.getByRole('button', { name: '현장교육연구보고서 다운로드' }).click());
  await expect(page.getByText('사전·사후 그래프 1개를 넣었습니다', { exact: false })).toBeVisible();
  const report = await readHwpx(page, hwpx);
  expect(report.body).toContain('└ 가상 설명 점수 대응표본 t검정 | M = 2.92, SD = 0.79 | M = 4.50, SD = 1.00 | t(11) = ');
  expect(report.body).toContain('[그림 1] 가상 설명 점수 사전·사후 비교(점)');
  expect(report.body).toContain('막대그래프로 함께 제시했다([그림 1])');
  const zip = await JSZip.loadAsync(hwpx);
  expect(Object.keys(zip.files).filter(name => name.startsWith('BinData/'))).toEqual(['BinData/BIN0001.jpg']);
  const chart = await zip.file('BinData/BIN0001.jpg')!.async('nodebuffer');
  expect(chart.subarray(0, 2).toString('hex')).toBe('ffd8');
  expect(chart.length).toBeGreaterThan(10_000);
  expect(report.section.match(/<hp:pic /g)).toHaveLength(1);

  const docx = await download(page, () => page.getByRole('button', { name: '현장교육연구보고서 DOCX' }).click());
  const word = await JSZip.loadAsync(docx);
  expect(Object.keys(word.files).filter(name => name.startsWith('word/media/') && name.endsWith('.jpeg'))).toHaveLength(1);
  expect(await readDocx(page, docx)).toContain('[그림 1] 가상 설명 점수 사전·사후 비교(점)');
});

test('인원이 적거나 점수가 치우치면 Wilcoxon 부호순위 검정을 골라 보고서 문장을 바꾼다', async ({ page }) => {
  await startContest(page, '전국현장교육연구대회');
  await makeExampleDraft(page);
  await goToStep(page, /실행·근거/);
  await page.getByRole('button', { name: '+ 지표 추가' }).click();
  await page.locator('#metric-0-label').fill('가상 설명 점수');
  await page.locator('#metric-0-unit').fill('점');
  await page.getByText('학생별 점수로 검정하기').click();
  await page.locator('#metric-0-scores').fill(scores);
  await expect(page.locator('#metric-0-scores-preview')).toContainText('대응표본 t검정');
  await page.getByLabel('Wilcoxon 부호순위 검정').check();
  await expect(page.locator('#metric-0-scores-preview')).toContainText('사전 Mdn 3.00 · 사후 Mdn 4.50 · Wilcoxon 부호순위 검정 Z = ');
  await page.locator('#metric-0-scores-apply').click();
  await expect(page.locator('#metric-0-stats')).toContainText('Wilcoxon 부호순위 검정 Z = ');
  await expect.poll(() => storedProjects(page)).toContain('"method":"wilcoxon"');
  await page.locator('#apply-evidence').click();
  await expect(page.locator('#evidence-confirmation')).toBeVisible();
  await goToStep(page, /점검·출력/);
  await page.getByRole('button', { name: /보고서 미리보기$/ }).click();
  const preview = page.getByRole('dialog', { name: /보고서 미리보기/ });
  await expect(preview).toContainText(
    '정규분포를 가정하기 어려워 Wilcoxon 부호순위 검정을 한 결과 가상 설명 점수의 사전(Mdn = 3.00)과 사후(Mdn = 4.50) 차이는 유의수준 .05에서 통계적으로 유의하였고',
  );
  await expect(preview).not.toContainText('대응표본 t검정 결과 가상 설명 점수');
});
