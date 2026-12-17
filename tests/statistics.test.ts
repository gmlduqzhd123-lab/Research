import assert from 'node:assert/strict';
import { test } from 'node:test';
import JSZip from 'jszip';
import { effectLabel, fixed, pairedTest, pText, readScorePairs, signedRankTest, tTwoSided } from '../src/statistics';
import {
  blankEvidence,
  blankMetric,
  exampleEvidence,
  exampleResearch,
  localDraftProvider,
  meanText,
  metricStats,
  pageEstimate,
  reportCharts,
  reportEvidence,
  statsSentence,
  type Evidence,
  type Metric,
} from '../src/research';
import { documentOutline } from '../src/documentOutline';
import { getProfile } from '../src/competition';
import { makeDocx } from '../src/docx';
import { parseBackup } from '../src/storage';

const close = (actual: number | null, expected: number, digits = 4) =>
  assert.ok(actual !== null && Math.abs(actual - expected) < 10 ** -digits, `${actual} ≠ ${expected}`);

test('two-sided t probabilities match published tables', () => {
  close(tTwoSided(2, 10), 0.0734);
  close(tTwoSided(2.262157, 9), 0.05);
  close(tTwoSided(1, 1), 0.5);
  close(tTwoSided(0.5, 100), 0.6182);
  close(tTwoSided(-2, 10), 0.0734);
  assert.equal(tTwoSided(0, 5), 1);
});

test('reads pasted score columns with a header, commas or tabs, and names the lines it cannot use', () => {
  const read = readScorePairs('사전\t사후\n2\t3\n3,4\n4 4\n5\n\n가 6\n');
  assert.deepEqual(read.pairs, [
    [2, 3],
    [3, 4],
    [4, 4],
  ]);
  assert.equal(read.excluded, 1, 'a line with one score is a missing measurement');
  assert.deepEqual(read.errors, ['7번째 줄 ‘가 6’']);
  assert.deepEqual(readScorePairs('').pairs, []);
});

test('the paired t-test gives the textbook statistics and holds back what cannot be computed', () => {
  const stats = pairedTest(
    [
      [2, 4],
      [3, 5],
      [4, 5],
      [2, 3],
      [3, 6],
    ],
    1,
  )!;
  assert.equal(stats.n, 5);
  assert.equal(stats.excluded, 1);
  assert.equal(stats.df, 4);
  close(stats.beforeMean, 2.8);
  close(stats.afterMean, 4.6);
  close(stats.diffMean, 1.8);
  close(stats.afterSd, 1.1402);
  close(stats.diffSd, 0.8367);
  close(stats.t, 4.8107);
  close(stats.p, 0.0086);
  close(stats.d, 2.1514);
  assert.equal(pairedTest([[1, 2]], 0), null);
  const flat = pairedTest(
    [
      [1, 2],
      [3, 4],
      [5, 6],
    ],
    0,
  )!;
  assert.equal(flat.t, null);
  assert.equal(flat.p, null);
  assert.equal(flat.d, null);
  assert.equal(pText(0.0004), 'p < .001');
  assert.equal(pText(0.0145), 'p = .015');
  assert.equal(fixed(1.8468), '1.85');
  assert.deepEqual([0.9, 0.6, 0.3, 0.1].map(effectLabel), ['큰', '중간', '작은', '매우 작은']);
});

const tested = (pairs: [number, number][], patch: Partial<Metric> = {}): Metric => {
  const stats = pairedTest(pairs, 0)!;
  return {
    ...blankMetric,
    id: 'm',
    label: '설명 점수',
    unit: '점',
    before: meanText(stats.beforeMean),
    after: meanText(stats.afterMean),
    beforeN: String(stats.n),
    afterN: String(stats.n),
    sameGroup: true,
    missing: '결측 없음',
    stats,
    ...patch,
  };
};
const pairs: [number, number][] = [
  [2, 4],
  [3, 5],
  [4, 5],
  [2, 3],
  [3, 6],
  [3, 4],
  [2, 4],
  [4, 5],
  [3, 5],
  [2, 3],
  [3, 4],
  [4, 6],
];

test('the report states the test, its effect size and the caution a small or non-significant result needs', () => {
  const metric = tested(pairs);
  const results = reportEvidence({ ...blankEvidence, metrics: [metric] }).find(section => section.id === 'results')!;
  const text = results.paragraphs.join(' ');
  assert.match(
    text,
    /대응표본 t검정 결과 설명 점수의 사전\(M = 2\.92, SD = 0\.79\)과 사후\(M = 4\.50, SD = 1\.00\) 차이는 유의수준 \.05에서 통계적으로 유의하였고\(t\(11\) = \d+\.\d\d, p < \.001\), 효과 크기 d = \d+\.\d\d로 큰 편이다\./,
  );
  assert.ok(results.table!.rows.some(row => row[0] === '└ 설명 점수 대응표본 t검정' && /^t\(11\) = .+, p < \.001, d = /.test(row[3])));

  const small = statsSentence(
    '설명 점수',
    pairedTest(
      [
        [2, 3],
        [3, 3],
        [4, 6],
      ],
      0,
    )!,
  );
  assert.match(small, /유의하지 않았다\(t\(2\) = .+\)\. 이 지표의 변화는 경향으로만 해석한다\. 다만 유효 인원이 3명으로 적어/);
  assert.match(
    statsSentence(
      '설명 점수',
      pairedTest(
        [
          [1, 2],
          [3, 4],
        ],
        0,
      )!,
    ),
    /같은 폭으로 달라져 대응표본 t검정을 하지 않았다/,
  );

  const draft = localDraftProvider.generate(
    { ...exampleResearch, count: '12' },
    {
      ...exampleEvidence('field-national-70-2026'),
      metrics: [
        tested([
          [2, 3],
          [3, 3],
          [4, 5],
          [3, 3],
        ]),
      ],
    },
    'field-national-70-2026',
  );
  assert.match(
    draft.report.find(section => section.id === 'conclusion')!.paragraphs.join(' '),
    /통계적으로 유의하지 않은 지표\(설명 점수\)는 효과가 있었다고 단정하지 않고/,
  );
});

test('editing the aggregate by hand drops the stale test from the report', () => {
  const metric = tested(pairs);
  assert.ok(metricStats(metric));
  assert.equal(metricStats({ ...metric, after: '4.6' }), null);
  assert.equal(metricStats({ ...metric, afterN: '11' }), null);
  assert.equal(metricStats({ ...metric, sameGroup: false }), null);
  const text = reportEvidence({ ...blankEvidence, metrics: [{ ...metric, after: '4.6' }] })
    .find(section => section.id === 'results')!
    .paragraphs.join(' ');
  assert.doesNotMatch(text, /t검정/);
});

test('backups keep the test results and reject malformed ones', () => {
  const evidence = { ...blankEvidence, charts: true, metrics: [tested(pairs)] };
  const project = {
    version: 2,
    profileId: 'field-national-70-2026',
    profileRevision: 'x',
    inputs: exampleResearch,
    evidence,
    draft: null,
    history: [],
    ignoredFindings: [],
    name: '',
  };
  const restored = parseBackup(JSON.stringify(project));
  assert.deepEqual(restored.evidence.metrics[0].stats, evidence.metrics[0].stats);
  assert.equal(restored.evidence.charts, true);
  const ranked = { ...evidence.metrics[0], stats: { ...evidence.metrics[0].stats!, method: 'wilcoxon' as const } };
  assert.equal(
    parseBackup(JSON.stringify({ ...project, evidence: { ...evidence, metrics: [ranked] } })).evidence.metrics[0].stats?.method,
    'wilcoxon',
  );
  const wilcoxon = evidence.metrics[0].stats!.wilcoxon!;
  for (const bad of [
    { n: 'x' },
    { p: '0.01' },
    { extra: 1 },
    { t: 'x' },
    { beforeSd: null },
    { method: 'sign' },
    { method: 'wilcoxon', wilcoxon: undefined },
    { wilcoxon: { ...wilcoxon, z: '1' } },
    { wilcoxon: { ...wilcoxon, extra: 1 } },
  ]) {
    assert.throws(() =>
      parseBackup(
        JSON.stringify({
          ...project,
          evidence: { ...evidence, metrics: [{ ...evidence.metrics[0], stats: { ...evidence.metrics[0].stats, ...bad } }] },
        }),
      ),
    );
  }
  assert.throws(() => parseBackup(JSON.stringify({ ...project, evidence: { ...evidence, charts: 'yes' } })));
});

test('charts group comparable metrics by unit only when the teacher turns them on', () => {
  const base: Evidence = {
    ...blankEvidence,
    metrics: [
      tested(pairs),
      {
        ...blankMetric,
        id: 'b',
        label: '근거 제시 비율',
        unit: '%',
        before: '40',
        after: '70',
        beforeN: '12',
        afterN: '12',
        sameGroup: true,
      },
      { ...blankMetric, id: 'c', label: '토의 참여', unit: '점', before: '3', after: '4', beforeN: '12', afterN: '12', sameGroup: true },
      { ...blankMetric, id: 'd', label: '미비교', unit: '점', before: '3', after: '4', beforeN: '12', afterN: '11', sameGroup: true },
    ],
  };
  assert.deepEqual(reportCharts(base), []);
  const charts = reportCharts({ ...base, charts: true });
  assert.deepEqual(
    charts.map(chart => [chart.id, chart.unit, chart.bars.map(bar => bar.label)]),
    [
      ['chart-1', '점', ['설명 점수', '토의 참여']],
      ['chart-2', '%', ['근거 제시 비율']],
    ],
  );
  assert.equal(charts[0].title, '설명 점수, 토의 참여 사전·사후 비교(점)');
  assert.ok(charts[0].bars[0].sd, 'a tested metric carries its standard deviations');
  assert.equal(charts[0].bars[1].sd, undefined);
});

test('charts follow the results table, are numbered after the photos and add to the page estimate', async () => {
  const evidence = { ...exampleEvidence('field-national-70-2026'), metrics: [tested(pairs)] };
  const research = { ...exampleResearch, count: '12' };
  const plain = localDraftProvider.generate(research, evidence, 'field-national-70-2026');
  const draft = localDraftProvider.generate(research, { ...evidence, charts: true }, 'field-national-70-2026');
  const results = draft.report.find(section => section.id === 'results')!;
  assert.match(results.paragraphs.join(' '), /막대그래프로 함께 제시했다\(\[그림 1\]\)/);
  const blocks = documentOutline(draft, 'report', 'field-national-70-2026').blocks;
  const table = blocks.findIndex(block => block.type === 'table' && block.table.title === results.table!.title);
  const figure = blocks[table + 1];
  assert.equal(figure.type, 'image');
  assert.equal(figure.type === 'image' && figure.id, 'chart-1');
  assert.equal(figure.type === 'image' && figure.caption, '[그림 1] 설명 점수 사전·사후 비교(점)');
  assert.equal(
    documentOutline(draft, 'plan', 'field-national-70-2026').blocks.some(block => block.type === 'image'),
    false,
  );
  const profile = getProfile('field-national-70-2026');
  assert.ok(pageEstimate(profile, draft)!.estimate > pageEstimate(profile, plain)!.estimate);

  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
  const docx = await JSZip.loadAsync(
    await (await makeDocx(draft, 'report', 'field-national-70-2026', new Map([['chart-1', jpeg]]))).arrayBuffer(),
  );
  assert.ok(docx.file('word/media/photo1.jpeg'));
  assert.match(await docx.file('word/document.xml')!.async('string'), /\[그림 1\] 설명 점수 사전·사후 비교\(점\)/);
});

const zipPairs = (before: number[], after: number[]) => before.map((value, index) => [value, after[index]] as [number, number]);

test('the Wilcoxon signed-rank test matches SciPy: exact p, tied ranks and Z from the smaller rank sum', () => {
  // Reference values from scipy.stats.wilcoxon (exact p) and the tie-corrected normal Z.
  const allUp = signedRankTest(zipPairs([10, 20, 30, 40, 50, 60, 70, 80], [11, 22, 33, 44, 55, 66, 77, 88]));
  assert.deepEqual([allUp.changed, allUp.z, allUp.p, allUp.beforeMedian, allUp.afterMedian], [8, -2.5205, 0.007813, 45, 49.5]);
  const tied = signedRankTest(zipPairs([3, 4, 2, 5, 3, 4, 3, 2, 4, 3, 5, 2], [4, 5, 4, 5, 3, 5, 4, 4, 4, 5, 4, 3]));
  assert.deepEqual([tied.changed, tied.z, tied.p], [9, -2.3321, 0.027344]);
  assert.equal(tied.r, Number((2.3321 / Math.sqrt(12)).toFixed(4)));
  const mixed = signedRankTest(zipPairs([70, 82, 65, 90, 75, 60, 88, 72, 68, 80], [75, 85, 60, 92, 80, 66, 85, 79, 74, 83]));
  assert.deepEqual([mixed.z, mixed.p], [-1.8968, 0.0625]);
  const still = signedRankTest(zipPairs([3, 4], [3, 4]));
  assert.deepEqual([still.changed, still.z, still.p, still.r], [0, null, null, null]);
});

test('a metric tested with Wilcoxon reports medians, Z, p and r instead of t', () => {
  const stats = pairedTest(zipPairs([70, 82, 65, 90, 75, 60, 88, 72, 68, 80], [75, 85, 60, 92, 80, 66, 85, 79, 74, 83]))!;
  const sentence = statsSentence('가상 점수', { ...stats, method: 'wilcoxon' });
  assert.match(sentence, /Wilcoxon 부호순위 검정/);
  assert.match(sentence, /사전\(Mdn = 73\.50\)과 사후\(Mdn = 79\.50\)/);
  assert.match(sentence, /Z = -1\.90, p = \.063/);
  assert.match(sentence, /유의하지 않았다/);
  assert.doesNotMatch(sentence, /t\(/);
  assert.match(statsSentence('가상 점수', stats), /대응표본 t검정/);
});
