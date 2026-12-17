/**
 * Paired comparison of pre- and post-test scores of the same students. The scores are read once to
 * compute these figures and are not kept: the project stores only the summary below.
 */
export type PairedStats = {
  /** Students with both scores. */
  n: number;
  /** Rows left out because one of the two scores was missing. */
  excluded: number;
  beforeMean: number;
  beforeSd: number;
  afterMean: number;
  afterSd: number;
  diffMean: number;
  diffSd: number;
  /** Paired t statistic and its degrees of freedom; null when every student changed by the same amount. */
  t: number | null;
  df: number;
  /** Two-sided p value of the paired t-test, or null with t. */
  p: number | null;
  /** Effect size d for paired scores: mean change over the standard deviation of the changes. */
  d: number | null;
  /** The Wilcoxon signed-rank test of the same pairs, for small or skewed groups. */
  wilcoxon?: SignedRank;
  /** The test the report uses; absent means the paired t-test. */
  method?: 'wilcoxon';
};

export type SignedRank = {
  beforeMedian: number;
  afterMedian: number;
  /** Students whose score changed; unchanged pairs drop out of the ranks. */
  changed: number;
  /** Standardized statistic as SPSS reports it (from the smaller rank sum, so zero or below); null when nobody changed. */
  z: number | null;
  /** Two-sided p: exact over the signs of the ranks for up to 50 changed students, else the normal approximation. */
  p: number | null;
  /** Effect size r = |z| / √n. */
  r: number | null;
};

const round = (value: number, digits = 4) => Number(value.toFixed(digits));

/**
 * Reads pasted score pairs: one student a line, the pre-test then the post-test score, split by a tab
 * (spreadsheet columns), comma or spaces. A line with one score counts as excluded; a header line or a
 * line that is not two numbers is an error, so nothing is guessed.
 */
export function readScorePairs(text: string) {
  const pairs: [number, number][] = [];
  const errors: string[] = [];
  let excluded = 0;
  // Line numbers count blank lines too, as the teacher sees them in the box.
  const lines = text
    .split(/\r?\n/)
    .map((line, index) => ({ line: line.trim(), index }))
    .filter(item => item.line);
  lines.forEach(({ line, index }, order) => {
    const cells = line.split(/\t|,|\s+/).map(cell => cell.trim());
    const numbers = cells.filter(Boolean);
    const isNumber = (cell: string) => /^-?\d+(\.\d+)?$/.test(cell);
    if (order === 0 && numbers.some(cell => !isNumber(cell))) return; // A header row from a spreadsheet.
    if (numbers.length === 2 && numbers.every(isNumber)) {
      pairs.push([Number(numbers[0]), Number(numbers[1])]);
      return;
    }
    // A tab-separated row with one empty cell is a student who missed one of the tests.
    if (numbers.length === 1 && isNumber(numbers[0])) {
      excluded += 1;
      return;
    }
    errors.push(`${index + 1}번째 줄 ‘${line.slice(0, 20)}’`);
  });
  return { pairs, excluded, errors };
}

const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const sd = (values: readonly number[]) => {
  const m = mean(values);
  return Math.sqrt(values.reduce((sum, value) => sum + (value - m) ** 2, 0) / (values.length - 1));
};

/** ln Γ(x), Lanczos approximation (good to about 15 digits for x > 0). */
function logGamma(x: number): number {
  const g = 7;
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
  x -= 1;
  let a = c[0];
  const t = x + g + 0.5;
  for (let i = 1; i < g + 2; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

/** Continued fraction of the incomplete beta function (modified Lentz). */
function betaFraction(a: number, b: number, x: number) {
  const tiny = 1e-300;
  let c = 1;
  let d = 1 - ((a + b) * x) / (a + 1);
  if (Math.abs(d) < tiny) d = tiny;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((a + m2 - 1) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < tiny) d = tiny;
    c = 1 + aa / c;
    if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + m2 + 1));
    d = 1 + aa * d;
    if (Math.abs(d) < tiny) d = tiny;
    c = 1 + aa / c;
    if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < 1e-14) break;
  }
  return h;
}

/** Regularized incomplete beta I_x(a, b). */
export function incompleteBeta(x: number, a: number, b: number) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const front = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (front * betaFraction(a, b, x)) / a : 1 - (front * betaFraction(b, a, 1 - x)) / b;
}

/** Two-sided p value of Student's t with `df` degrees of freedom. */
export function tTwoSided(t: number, df: number) {
  return incompleteBeta(df / (df + t * t), df / 2, 0.5);
}

/** The paired t-test of score pairs; at least two students are needed. */
export function pairedTest(pairs: readonly (readonly [number, number])[], excluded = 0): PairedStats | null {
  if (pairs.length < 2) return null;
  const before = pairs.map(pair => pair[0]);
  const after = pairs.map(pair => pair[1]);
  const diffs = pairs.map(pair => pair[1] - pair[0]);
  const diffMean = mean(diffs);
  const diffSd = sd(diffs);
  const df = pairs.length - 1;
  const t = diffSd > 0 ? diffMean / (diffSd / Math.sqrt(pairs.length)) : null;
  return {
    n: pairs.length,
    excluded,
    beforeMean: round(mean(before)),
    beforeSd: round(sd(before)),
    afterMean: round(mean(after)),
    afterSd: round(sd(after)),
    diffMean: round(diffMean),
    diffSd: round(diffSd),
    t: t === null ? null : round(t),
    df,
    p: t === null ? null : round(tTwoSided(t, df), 6),
    d: diffSd > 0 ? round(diffMean / diffSd) : null,
    wilcoxon: signedRankTest(pairs),
  };
}

function median(values: readonly number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** Standard normal two-sided p, from the complementary error function (Abramowitz–Stegun 7.1.26). */
export function normalTwoSided(z: number) {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erfc = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-x * x);
  return Math.min(1, erfc);
}

/** The Wilcoxon signed-rank test: ranks of the absolute changes, ties sharing their mean rank. */
export function signedRankTest(pairs: readonly (readonly [number, number])[]): SignedRank {
  const diffs = pairs.map(pair => pair[1] - pair[0]).filter(diff => diff !== 0);
  const order = diffs.map((diff, index) => ({ size: Math.abs(diff), index })).sort((a, b) => a.size - b.size);
  // Doubled ranks stay whole numbers when tied ranks average to a half.
  const doubled = new Array<number>(diffs.length);
  const ties: number[] = [];
  for (let start = 0; start < order.length;) {
    let end = start;
    while (end + 1 < order.length && order[end + 1].size === order[start].size) end += 1;
    for (let k = start; k <= end; k += 1) doubled[order[k].index] = start + end + 2;
    ties.push(end - start + 1);
    start = end + 1;
  }
  const n = diffs.length;
  const base = {
    beforeMedian: round(median(pairs.map(pair => pair[0]))),
    afterMedian: round(median(pairs.map(pair => pair[1]))),
    changed: n,
  };
  if (!n) return { ...base, z: null, p: null, r: null };
  const plus2 = diffs.reduce((sum, diff, index) => sum + (diff > 0 ? doubled[index] : 0), 0);
  const total2 = n * (n + 1);
  const smaller = Math.min(plus2, total2 - plus2) / 2;
  const variance = (n * (n + 1) * (2 * n + 1)) / 24 - ties.reduce((sum, t) => sum + t ** 3 - t, 0) / 48;
  const z = variance > 0 ? (smaller - (n * (n + 1)) / 4) / Math.sqrt(variance) : null;
  let p: number | null = z === null ? null : normalTwoSided(z);
  if (n <= 50) {
    // Every sign pattern of the ranks is equally likely when nothing changed on average.
    let chance = new Float64Array(total2 + 1);
    chance[0] = 1;
    for (const rank of doubled) {
      const next = new Float64Array(total2 + 1);
      for (let sum = 0; sum <= total2; sum += 1) {
        if (!chance[sum]) continue;
        next[sum] += chance[sum] / 2;
        next[sum + rank] += chance[sum] / 2;
      }
      chance = next;
    }
    let tail = 0;
    for (let sum = 0; sum <= Math.min(plus2, total2 - plus2); sum += 1) tail += chance[sum];
    p = Math.min(1, 2 * tail);
  }
  return {
    ...base,
    z: z === null ? null : round(z),
    p: p === null ? null : round(p, 6),
    r: z === null ? null : round(Math.abs(z) / Math.sqrt(pairs.length)),
  };
}

/** Figures as reports write them: two decimals, p without the leading zero. */
export const fixed = (value: number, digits = 2) => {
  const text = value.toFixed(digits);
  return text === `-${(0).toFixed(digits)}` ? (0).toFixed(digits) : text;
};
export function pText(p: number) {
  if (p < 0.001) return 'p < .001';
  return `p = ${p.toFixed(3).replace(/^0/, '')}`;
}

/** Cohen's conventional size of an effect, which a report should name with care. */
export function effectLabel(d: number) {
  const size = Math.abs(d);
  return size >= 0.8 ? '큰' : size >= 0.5 ? '중간' : size >= 0.2 ? '작은' : '매우 작은';
}

/** Below this many students a test says little, and the report says so. */
export const smallSample = 10;
