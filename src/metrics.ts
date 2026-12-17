/** Pre/post measures: summaries, tests, charts and level counts for the report. */
import { effectLabel, fixed, pText, smallSample, type PairedStats, type SignedRank } from './statistics';
import { type Metric, type Evidence, tidy } from './model';

export function finiteValue(value: string) {
  return /^-?\d+(?:\.\d+)?$/.test(value) && Number.isFinite(Number(value));
}

export function sampleSize(value: string) {
  return /^[1-9]\d{0,2}$/.test(value);
}

/**
 * Whether a metric's before and after values can be compared. `classSize` is the participant count
 * from the research inputs; a valid count larger than it means the numbers belong to another group.
 */
export function summarizeMetric(metric: Metric, classSize = '') {
  const values = [metric.before, metric.after];
  const percent = tidy(metric.unit) === '%';
  const validValues = values.every(value => finiteValue(value) && (!percent || (Number(value) >= 0 && Number(value) <= 100)));
  const sizesReady = sampleSize(metric.beforeN) && sampleSize(metric.afterN);
  const hasLabel = Boolean(tidy(metric.label) && tidy(metric.unit));
  const limit = sampleSize(tidy(classSize)) ? Number(tidy(classSize)) : null;
  const overClass = limit !== null && [metric.beforeN, metric.afterN].some(value => sampleSize(value) && Number(value) > limit);
  // A count of students (unit 명) is also shown as a share of the valid count.
  const counted = tidy(metric.unit) === '명';
  const countsFit =
    !counted ||
    !sizesReady ||
    [
      [metric.before, metric.beforeN],
      [metric.after, metric.afterN],
    ].every(([value, n]) => /^\d+$/.test(value) && Number(value) <= Number(n));
  const comparable =
    hasLabel &&
    validValues &&
    countsFit &&
    sizesReady &&
    !overClass &&
    Number(metric.beforeN) === Number(metric.afterN) &&
    metric.sameGroup;
  const difference = comparable ? Number((Number(metric.after) - Number(metric.before)).toFixed(4)) : null;
  const share = (value: string, n: string) =>
    counted && validValues && countsFit && sampleSize(n) ? Number(((Number(value) / Number(n)) * 100).toFixed(1)) : null;
  const shares = { before: share(metric.before, metric.beforeN), after: share(metric.after, metric.afterN) };
  return { validValues, sizesReady, hasLabel, overClass, countsFit, comparable, difference, shares };
}

/** A bar chart of the report: the comparable metrics that share one unit, before and after. */
export type ChartSpec = {
  id: string;
  unit: string;
  title: string;
  bars: { label: string; before: number; after: number; sd?: [number, number] }[];
};

/** Printed size of a chart in millimetres, and the body lines it takes with its caption. */
export const chartSize = { width: 120, height: 70 } as const;

export const chartLines = chartSize.height / 5.3 + 2;

export const chartGroups = 3;

export const chartBars = 4;

/**
 * The charts the report holds when the teacher turned them on: only metrics compared on the same
 * students, grouped by unit so one axis fits, at most three charts of four metrics.
 */
export function reportCharts(evidence: Evidence, classSize = ''): ChartSpec[] {
  if (!evidence.charts) return [];
  const groups = new Map<string, Metric[]>();
  for (const metric of evidence.metrics) {
    if (!summarizeMetric(metric, classSize).comparable) continue;
    const unit = tidy(metric.unit);
    groups.set(unit, [...(groups.get(unit) ?? []), metric]);
  }
  return [...groups].slice(0, chartGroups).map(([unit, metrics], index) => {
    const bars = metrics.slice(0, chartBars).map(metric => {
      const stats = metricStats(metric);
      return {
        label: tidy(metric.label),
        before: Number(metric.before),
        after: Number(metric.after),
        ...(stats ? { sd: [stats.beforeSd, stats.afterSd] as [number, number] } : {}),
      };
    });
    return {
      id: `chart-${index + 1}`,
      unit,
      bars,
      title: `${bars.length === 1 ? bars[0].label : bars.map(bar => bar.label).join(', ')} 사전·사후 비교(${unit})`,
    };
  });
}

/** A mean as the aggregate fields hold it. */
export const meanText = (value: number) => String(Number(value.toFixed(2)));

/**
 * The paired test, while the aggregate still matches the scores it came from. Editing the means or
 * counts by hand afterwards makes it stale, and the report then leaves the test out.
 */
export function metricStats(metric: Metric): PairedStats | null {
  const stats = metric.stats;
  if (!stats || !metric.sameGroup) return null;
  const same =
    tidy(metric.before) === meanText(stats.beforeMean) &&
    tidy(metric.after) === meanText(stats.afterMean) &&
    tidy(metric.beforeN) === String(stats.n) &&
    tidy(metric.afterN) === String(stats.n);
  return same ? stats : null;
}

/** The test as one sentence of a report, careful about small groups and non-significant changes. */
export function statsSentence(label: string, stats: PairedStats) {
  if (stats.method === 'wilcoxon' && stats.wilcoxon) return signedRankSentence(label, stats, stats.wilcoxon);
  const groups = `사전(M = ${fixed(stats.beforeMean)}, SD = ${fixed(stats.beforeSd)})과 사후(M = ${fixed(stats.afterMean)}, SD = ${fixed(stats.afterSd)})`;
  if (stats.t === null || stats.p === null || stats.d === null)
    return `${label}의 ${groups}는 모든 학생이 같은 폭으로 달라져 대응표본 t검정을 하지 않았다.`;
  const test = `t(${stats.df}) = ${fixed(stats.t)}, ${pText(stats.p)}`;
  const effect = `효과 크기 d = ${fixed(stats.d)}`;
  const small = stats.n < smallSample ? ` 다만 유효 인원이 ${stats.n}명으로 적어 결과를 일반화하기 어렵다.` : '';
  return stats.p < 0.05
    ? `대응표본 t검정 결과 ${label}의 ${groups} 차이는 유의수준 .05에서 통계적으로 유의하였고(${test}), ${effect}로 ${effectLabel(stats.d)} 편이다.${small}`
    : `대응표본 t검정 결과 ${label}의 ${groups} 차이는 유의수준 .05에서 통계적으로 유의하지 않았다(${test}, ${effect}). 이 지표의 변화는 경향으로만 해석한다.${small}`;
}

/** Students at 상/중/하 when the three counts add up to the valid count. */
export function levelCounts(value = '', n = '') {
  const match = /^(\d{1,3})\/(\d{1,3})\/(\d{1,3})$/.exec(tidy(value));
  if (!match) return null;
  const counts = match.slice(1).map(Number) as [number, number, number];
  return sampleSize(n) && counts[0] + counts[1] + counts[2] === Number(n) ? counts : null;
}

/** Whether a level entry is filled in but does not add up to its valid count. */
export const levelsMismatch = (value = '', n = '') => Boolean(tidy(value)) && !levelCounts(value, n);

export function metricsComparable(evidence: Evidence, classSize = '') {
  const labelled = evidence.metrics.filter(metric => tidy(metric.label));
  return labelled.length > 0 && labelled.every(metric => summarizeMetric(metric, classSize).comparable);
}

/** The Wilcoxon signed-rank result as a report sentence: medians, Z, p and r, with the same cautions. */
function signedRankSentence(label: string, stats: PairedStats, rank: SignedRank) {
  const groups = `사전(Mdn = ${fixed(rank.beforeMedian)})과 사후(Mdn = ${fixed(rank.afterMedian)})`;
  if (rank.z === null || rank.p === null || rank.r === null)
    return `${label}의 ${groups}는 점수가 달라진 학생이 없어 Wilcoxon 부호순위 검정을 하지 않았다.`;
  const test = `Z = ${fixed(rank.z)}, ${pText(rank.p)}`;
  const effect = `효과 크기 r = ${fixed(rank.r)}`;
  const small = stats.n < smallSample ? ` 다만 유효 인원이 ${stats.n}명으로 적어 결과를 일반화하기 어렵다.` : '';
  const size = rank.r >= 0.5 ? '큰' : rank.r >= 0.3 ? '중간' : rank.r >= 0.1 ? '작은' : '매우 작은';
  return rank.p < 0.05
    ? `정규분포를 가정하기 어려워 Wilcoxon 부호순위 검정을 한 결과 ${label}의 ${groups} 차이는 유의수준 .05에서 통계적으로 유의하였고(${test}), ${effect}로 ${size} 편이다.${small}`
    : `정규분포를 가정하기 어려워 Wilcoxon 부호순위 검정을 한 결과 ${label}의 ${groups} 차이는 유의수준 .05에서 통계적으로 유의하지 않았다(${test}, ${effect}). 이 지표의 변화는 경향으로만 해석한다.${small}`;
}
