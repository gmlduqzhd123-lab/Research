import { getProfile, profile, type ContestProfile, type ProfileId } from './competition';
import type { PeerReview } from './review';

export type Research = {
  title: string;
  subject: string;
  grade: string;
  count: string;
  baseline: string;
  goal: string;
  unit: string;
  period: string;
};

export type LessonStatus = 'done' | 'changed' | 'skipped';
/** One lesson as it actually ran, linked to the planned lesson it carries out. */
export type Lesson = {
  id: string; date: string; activity: string; observation: string; planned: string; status: LessonStatus; note: string;
  /** Students who actually took part, when it differs from the class or is worth recording. */
  participants?: string;
  /** Where the anonymised student work is kept, e.g. “부록 3 활동지”. */
  artifact?: string;
};
export type Metric = {
  id: string;
  label: string;
  unit: string;
  before: string;
  beforeN: string;
  after: string;
  afterN: string;
  sameGroup: boolean;
  /** How absent or excluded students were handled. */
  missing: string;
  /** Measurement dates as YYYY-MM-DD. */
  beforeDate?: string;
  afterDate?: string;
};
export type Evidence = { lessons: Lesson[]; metrics: Metric[] };
export type Kind = 'plan' | 'report';
export type DataTable = { title: string; headers: [string, string, string, string]; rows: [string, string, string, string][] };
export type Section = {
  id: string; title: string; paragraphs: string[]; table?: DataTable; missing?: boolean; edited?: boolean;
  /** Fingerprint of the automatic text and table an edited section started from. */
  basis?: string;
  /** The newer automatic text, kept when the evidence behind an edited section changed; the teacher re-checks it. */
  review?: string[];
};
export type Draft = {
  inputs: Research; evidence: Evidence; plan: Section[]; report: Section[];
  /** Summary items the teacher wrote, aligned with the contest's summary headings; `null` keeps the automatic text. */
  summary?: (string | null)[];
};
export type DraftVersion = { id: string; savedAt: string; reason: string; draft: Draft };
export type Project = {
  version: 2;
  profileId: ProfileId;
  /** The contest profile revision this project's draft follows. */
  profileRevision: string;
  inputs: Research;
  evidence: Evidence;
  draft: Draft | null;
  /** Earlier drafts, newest first. */
  history: DraftVersion[];
  /** Caution-level identity findings the teacher marked as not identifying, as `type|match`. */
  ignoredFindings: string[];
  /** The teacher's own name for the project; empty means one is made from the inputs. */
  name: string;
  /** Colleagues' comments loaded from review files, newest first. */
  reviews?: PeerReview[];
  /** When the teacher reached each step; kept in this browser and the backup only, never sent anywhere. */
  stats?: ProjectStats;
};
export type ProjectStats = { startedAt?: string; firstDraftAt?: string; exported?: Partial<Record<Kind, string>> };
export const historyLimit = 10;
export const metricLimit = 5;

export const kindLabels: Record<Kind, string> = { plan: '연구계획서', report: '연구보고서' };
export const blankResearch: Research = { title: '', subject: '', grade: '', count: '', baseline: '', goal: '', unit: '', period: '' };
export const blankMetric: Metric = { id: 'metric', label: '', unit: '', before: '', beforeN: '', after: '', afterN: '', sameGroup: false, missing: '' };
export const blankLesson: Lesson = { id: 'lesson', date: '', activity: '', observation: '', planned: '', status: 'done', note: '' };
export const blankEvidence: Evidence = { lessons: [], metrics: [] };
export const newId = () => globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;
export const newProject = (profileId: ProfileId): Project => ({
  version: 2, profileId, profileRevision: getProfile(profileId).revision, inputs: blankResearch, evidence: blankEvidence, draft: null, history: [], ignoredFindings: [], name: '',
});
export const lessonStatusLabels: Record<LessonStatus, string> = { done: '계획대로 실행', changed: '바꿔서 실행', skipped: '실행하지 못함' };
export const blankProject = newProject(profile.id);

export const exampleResearch: Research = {
  title: '실험 증거를 연결하는 과학 설명 수업 연구',
  subject: '과학',
  grade: '5',
  count: '24',
  baseline: '가상 학급에서는 관찰 결과를 기록하지만, 어떤 기록이 자신의 설명을 뒷받침하는지 말하는 데 어려움이 있다.',
  goal: '관찰 증거를 선택하고 증거와 주장을 연결하는 과학 설명력을 기른다.',
  unit: '관찰 결과를 활용한 과학적 설명',
  period: '4차시 운영 예정',
};

export const contestExamples: Partial<Record<ProfileId, Research>> = {
  'digital-national-20-2026': { ...exampleResearch, title: '디지털 공동기록으로 과학 설명 고치기', unit: '실험 결과와 디지털 협업 기록', goal: '공동기록에서 증거를 찾아 자신의 설명을 수정하고 수정 이유를 밝힌다.' },
  'materials-national-57-2026': { ...exampleResearch, subject: '수학', title: '분수 크기를 비교하는 조립형 활동판', baseline: '가상 학급 학생들은 분수를 기호로 비교할 수 있지만 그림으로 그 이유를 설명하기 어렵다.', unit: '분수의 크기 비교', goal: '두 분수의 크기를 조립형 활동판으로 나타내고 비교의 근거를 설명한다.' },
  'character-national-2026': { ...exampleResearch, subject: '도덕', title: '존중을 실천하는 학급 대화', baseline: '가상 학급 모둠 대화에서 친구의 의견을 끝까지 듣지 않고 자신의 의견을 반복하는 모습이 관찰되었다.', unit: '존중과 협력', goal: '친구의 말을 요약하고 서로의 제안을 존중하는 표현으로 답한다.' },
  'field-national-70-2026': { ...exampleResearch, subject: '국어', title: '근거에 응답하는 독서 대화로 읽기 참여 높이기', baseline: '가상 학급에서 읽기 토론에 참여하는 학생이 일부에 집중되고 근거를 제시하는 발언이 적다.', unit: '읽기 토의', goal: '학생마다 글 속 근거를 들어 말하고 친구 설명에 질문으로 응답한다.' },
};

export const strategies: Record<string, [string, string, string]> = {
  과학: ['관찰·실험 기록에서 설명에 쓸 근거를 한 가지 고른다.', '같은 기록에 대한 설명을 모둠에서 비교한다.', '새로운 관찰 자료로 주장과 근거를 연결한다.'],
  국어: ['텍스트에서 자신의 해석을 뒷받침하는 표현을 찾는다.', '서로 다른 해석과 근거를 비교하고 질문을 남긴다.', '새 글에 자신의 해석과 근거를 연결한다.'],
  수학: ['문제의 조건을 표·식·그림 중 하나로 표현한다.', '서로 다른 풀이의 근거와 적용 조건을 비교한다.', '조건을 바꾼 문제에 전략을 다시 적용한다.'],
  사회: ['지역이나 사회 현상에 대한 자료를 비교한다.', '모둠별 해석을 질문과 근거로 점검한다.', '새 자료를 읽고 자신의 판단과 근거를 정리한다.'],
  영어: ['짧은 말이나 글에서 표현의 쓰임을 확인한다.', '짝과 대화하며 표현을 고르고 서로 의견을 준다.', '바뀐 상황에서 같은 표현을 써 보고 이유를 말한다.'],
  체육: ['핵심 동작이나 팀 활동의 수행 기준을 확인한다.', '짝의 수행을 안전하게 관찰하고 구체적인 피드백을 주고받는다.', '새 상황에 동작을 적용하고 수행 과정을 성찰한다.'],
  음악: ['악곡의 박자·가락·셈여림 같은 특징을 듣고 느낌과 그 근거를 말한다.', '모둠에서 표현 방법을 비교하고 서로의 연주나 노래를 들은 뒤 의견을 나눈다.', '새 악곡이나 상황에 같은 표현 요소를 적용해 연주하고 과정을 성찰한다.'],
  미술: ['작품이나 주변 대상을 관찰하고 조형 요소와 원리를 찾아 기록한다.', '아이디어 스케치를 모둠에서 비교하고 서로의 표현 의도를 질문한다.', '수정한 계획으로 작품을 완성하고 표현 과정과 의도를 설명한다.'],
  도덕: ['생활 장면에서 가치·덕목과 관련된 행동을 찾아 그 이유를 말한다.', '서로 다른 판단과 근거를 모둠 대화로 비교하고 존중하는 표현을 연습한다.', '새로운 생활 상황에 실천 계획을 세워 적용하고 실천 과정을 성찰한다.'],
  실과: ['생활 속 문제를 확인하고 필요한 기능·재료·안전 수칙을 정리한다.', '실습 계획을 모둠에서 비교하고 안전과 효율을 함께 점검한다.', '실습 결과를 생활에 적용해 보고 개선할 점을 기록한다.'],
  통합교과: ['주제와 관련된 경험을 떠올리고 놀이·활동 속에서 궁금한 점을 찾는다.', '친구와 함께 놀이·표현 방법을 비교하고 서로의 생각을 나눈다.', '배운 것을 생활 장면에 적용해 보고 느낀 점을 그림이나 말로 표현한다.'],
};

function tidy(text: string) {
  return text.trim().replace(/\s+/g, ' ');
}

export function researchTitle(research: Research) {
  return tidy(research.title) || `초등 ${research.grade || '학년 미정'}${research.grade ? '학년' : ''} ${tidy(research.subject) || '교과'} 수업 실천 연구`;
}

export function validateResearch(research: Research) {
  const missing: Partial<Record<keyof Research, string>> = {};
  if (!tidy(research.subject)) missing.subject = '교과 또는 영역을 입력해 주세요.';
  if (!/^[1-6]$/.test(research.grade)) missing.grade = '초등 학년을 선택해 주세요.';
  if (research.count && !/^[1-9]\d{0,2}$/.test(research.count)) missing.count = '1~999명 또는 빈칸으로 입력해 주세요.';
  if (tidy(research.baseline).length < 5) missing.baseline = '학생이 보인 어려움이나 관찰한 점을 5자 이상 적어 주세요.';
  if (tidy(research.goal).length < 5) missing.goal = '바꾸고 싶은 학습 행동이나 역량을 5자 이상 적어 주세요.';
  return missing;
}

const row = (id: string, title: string, paragraphs: string[], table?: DataTable, missing = false): Section => ({ id, title, paragraphs, table, missing });
const logHeaders: DataTable['headers'] = ['기록', '실행일', '수업 활동', '관찰 내용'];

function inputDescriptions(research: Research) {
  return {
    context: `초등 ${research.grade}학년 · ${tidy(research.subject)} · ${research.count ? `${research.count}명` : '인원 미정'}`,
    unit: tidy(research.unit) || '단원 확정 필요',
    period: tidy(research.period) || '연구 기간 확정 필요',
  };
}

function plannedActivities(research: Research): DataTable {
  const [select, compare, transfer] = strategies[tidy(research.subject)] ?? [
    '목표와 연결된 과제에서 답과 판단 근거를 기록한다.',
    '모둠에서 답과 전략을 비교하고 수정할 점을 정한다.',
    '새로운 과제에서 같은 기준을 적용한 뒤 수행을 성찰한다.',
  ];
  return {
    title: '수업 실천 계획', headers: ['순서', '실천 과제', '학습 활동', '수집할 자료'],
    rows: [
      ['1차시', '출발점 확인', '목표에 연결되는 수행 과제를 제시하고 학생의 처음 반응을 확인한다.', '사전 과제 응답'],
      ['2차시', '근거 찾기', select, '개별 활동 기록'],
      ['3차시', '비교와 수정', compare, '초안과 수정 기록'],
      ['4차시', '전이와 성찰', transfer, '사후 수행과 성찰 기록'],
    ],
  };
}

function finiteValue(value: string) {
  return /^-?\d+(?:\.\d+)?$/.test(value) && Number.isFinite(Number(value));
}

function sampleSize(value: string) {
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
  const countsFit = !counted || !sizesReady || [[metric.before, metric.beforeN], [metric.after, metric.afterN]].every(([value, n]) => /^\d+$/.test(value) && Number(value) <= Number(n));
  const comparable = hasLabel && validValues && countsFit && sizesReady && !overClass && Number(metric.beforeN) === Number(metric.afterN) && metric.sameGroup;
  const difference = comparable ? Number((Number(metric.after) - Number(metric.before)).toFixed(4)) : null;
  const share = (value: string, n: string) => counted && validValues && countsFit && sampleSize(n) ? Number((Number(value) / Number(n) * 100).toFixed(1)) : null;
  const shares = { before: share(metric.before, metric.beforeN), after: share(metric.after, metric.afterN) };
  return { validValues, sizesReady, hasLabel, overClass, countsFit, comparable, difference, shares };
}

/** Today in the teacher's time zone as YYYY-MM-DD, the format of a date input. */
export function localToday(now = new Date()) {
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/** `fix` needs correcting before submission; `note` may be intended and only asks the teacher to look. */
export type LessonDateIssue = { lessonId: string; index: number; level: 'fix' | 'note'; message: string };

/**
 * Date problems a reviewer would notice in the lesson log: a lesson recorded as run after today,
 * a lesson run “as planned” before an earlier planned lesson, and the same planned lesson chosen twice.
 */
export function lessonDateIssues(lessons: readonly Lesson[], planned: readonly string[], today = localToday(), classSize = ''): LessonDateIssue[] {
  const issues: LessonDateIssue[] = [];
  const dated = (lesson: Lesson) => /^\d{4}-\d{2}-\d{2}$/.test(lesson.date);
  lessons.forEach((lesson, index) => {
    const add = (message: string, level: LessonDateIssue['level'] = 'fix') => issues.push({ lessonId: lesson.id, index, level, message });
    if (lesson.status !== 'skipped' && dated(lesson) && lesson.date > today) add('실행일이 오늘 이후입니다. 실제로 수업한 날짜인지 확인해 주세요.');
    const order = planned.indexOf(lesson.planned);
    if (lesson.status === 'done' && order >= 0 && dated(lesson)) {
      // Only lessons marked as run as planned; a changed lesson already explains its new order.
      const earlier = lessons.find(other => other !== lesson && other.status !== 'skipped' && dated(other) && planned.indexOf(other.planned) >= 0
        && planned.indexOf(other.planned) < order && other.date > lesson.date);
      if (earlier) add(`계획 순서로는 ${earlier.planned} 뒤인데 실행일이 더 이릅니다. 순서를 바꿨다면 실행 상태를 ‘바꿔서 실행’으로 고르고 이유를 적어 주세요.`);
    }
    const joined = tidy(lesson.participants ?? '');
    if (joined && sampleSize(tidy(classSize)) && /^\d{1,3}$/.test(joined) && Number(joined) > Number(tidy(classSize))) add(`참여 인원(${joined}명)이 연구 대상 인원(${tidy(classSize)}명)보다 많습니다.`);
    if (lesson.planned) {
      const others = lessons.map((other, i) => other !== lesson && other.planned === lesson.planned ? i + 1 : 0).filter(Boolean);
      if (others.length) add(`같은 계획 차시(${lesson.planned})를 기록 ${others.join(', ')}에서도 골랐습니다. 나눠 운영했다면 그대로 두어도 됩니다.`, 'note');
    }
  });
  return issues;
}

/** Planned lessons from the plan's schedule table, e.g. “2차시 근거 찾기”. */
export function plannedLessons(plan: Section[]) {
  const schedule = plan.find(section => section.id === 'schedule')?.table;
  return schedule ? schedule.rows.map(([order, task]) => `${/^\d+$/.test(order) ? `${order}단계` : order} ${task}`.trim()) : [];
}

const recordedLessons = (evidence: Evidence) => evidence.lessons.filter(lesson => tidy(lesson.activity) || (lesson.status === 'skipped' && Boolean(tidy(lesson.note) || lesson.planned)));

function lessonActivity(lesson: Lesson) {
  const note = tidy(lesson.note) || '이유 미입력';
  if (lesson.status === 'skipped') return `실행하지 못함: ${note}${tidy(lesson.activity) ? ` (계획 활동: ${tidy(lesson.activity)})` : ''}`;
  if (lesson.status === 'changed') return `${tidy(lesson.activity)} (변경: ${note})`;
  return tidy(lesson.activity);
}

const formatDate = (day: string) => day.replace(/^(\d{4})-(\d{2})-(\d{2})$/, (_, y, m, d) => `${y}. ${Number(m)}. ${Number(d)}.`);
const signed = (value: number) => `${value > 0 ? '+' : ''}${value}`;
const unitSuffix = (metric: Metric) => tidy(metric.unit) === '%' ? '%p' : tidy(metric.unit);
const validDay = (day = '') => /^\d{4}-\d{2}-\d{2}$/.test(day);
/** A before or after cell: value, valid count, share for counts of students, and the measurement date. */
function metricCell(value: string, n: string, share: number | null, day?: string) {
  const size = sampleSize(n) ? `${n}명${share !== null ? ` 중 ${share}%` : ''}` : '인원 미입력';
  return `${value} (${size}${validDay(day) ? `, ${formatDate(day!)} 측정` : ''})`;
}

export function reportEvidence(evidence: Evidence, profileId: ProfileId = profile.id, planned: readonly string[] = [], classSize = ''): Section[] {
  const lessons = recordedLessons(evidence);
  const count = (status: LessonStatus) => lessons.filter(lesson => lesson.status === status).length;
  const unrecorded = planned.filter(item => !lessons.some(lesson => lesson.planned === item));
  const coverage = planned.length ? (unrecorded.length ? ` 기록이 없는 계획 차시: ${unrecorded.join(', ')}.` : ' 계획한 차시마다 실행 기록이 있다.') : '';
  const days = lessons.filter(lesson => lesson.status !== 'skipped' && /^\d{4}-\d{2}-\d{2}$/.test(lesson.date)).map(lesson => lesson.date).sort();
  const period = days.length ? ` 실제 운영 기간(실행일 기준): ${formatDate(days[0])}${days.length > 1 && days.at(-1) !== days[0] ? `~${formatDate(days.at(-1)!)}` : ''}` : '';
  const logs = lessons.length ? row('practice', '실제 수업 운영', [
    `등록한 실행 기록 ${lessons.length}건을 정리했다(계획대로 ${count('done')}건, 바꿔서 실행 ${count('changed')}건, 실행하지 못함 ${count('skipped')}건).${period}${coverage}`,
  ], {
    title: '계획 대비 수업 실행 기록', headers: ['계획 차시', '실행일', '실제 활동', '관찰 내용'],
    rows: lessons.map(lesson => [
      lesson.planned || '계획 외 활동',
      `${lesson.date || '일자 확인 필요'}${/^\d{1,3}$/.test(tidy(lesson.participants ?? '')) && lesson.status !== 'skipped' ? ` · 참여 ${tidy(lesson.participants!)}명` : ''}`,
      lessonActivity(lesson),
      `${tidy(lesson.observation) || (lesson.status === 'skipped' ? '해당 없음' : '관찰 미입력')}${tidy(lesson.artifact ?? '') ? ` (산출물: ${tidy(lesson.artifact!)})` : ''}`,
    ]),
  }) : row('practice', '실제 수업 운영', ['실제 실행 내용 입력 필요: 수업 날짜, 활동, 관찰을 등록한다.'], undefined, true);

  const measured = evidence.metrics.map(metric => ({ metric, stats: summarizeMetric(metric, classSize) })).filter(item => item.stats.hasLabel && item.stats.validValues);
  const comparable = measured.filter(item => item.stats.comparable);
  const allComparable = measured.length > 0 && comparable.length === measured.length;
  let resultText = '';
  if (comparable.length === 1 && measured.length === 1) {
    resultText = `같은 학생의 집계값 변화(사후 − 사전)는 ${signed(comparable[0].stats.difference!)}${unitSuffix(comparable[0].metric)}이다.`;
  } else if (comparable.length) {
    resultText = `같은 학생을 같은 기준으로 비교한 지표 ${comparable.length}개의 변화(사후 − 사전)를 표로 정리했다.`;
  }
  const overClass = measured.filter(item => item.stats.overClass).map(item => tidy(item.metric.label));
  if (overClass.length) resultText += `${resultText ? ' ' : ''}유효 인원 확인 필요: ${overClass.join(', ')} 지표의 유효 인원이 연구 대상 인원(${tidy(classSize)}명)보다 많다.`;
  const pending = measured.filter(item => !item.stats.comparable && !item.stats.overClass).map(item => tidy(item.metric.label));
  if (pending.length) resultText += `${resultText ? ' ' : ''}비교 조건 확인 필요: ${pending.join(', ')} 지표는 동일한 학생과 측정 기준인지 확인하고 사전·사후 유효 인원을 입력한다. 변화에 관한 해석은 보류한다.`;
  if (comparable.length) resultText += ' 연구 효과 해석에는 실제 기록과 검증 방법의 검토가 필요하다.';
  const missingRules = measured.filter(item => tidy(item.metric.missing)).map(item => `${tidy(item.metric.label)} — ${tidy(item.metric.missing)}`);
  const noMissingRule = measured.filter(item => !tidy(item.metric.missing)).map(item => tidy(item.metric.label));
  if (missingRules.length) resultText += ` 결측·제외 기준: ${missingRules.join('; ')}.`;
  if (noMissingRule.length && measured.length) resultText += ` 결측·제외 기준 미입력: ${noMissingRule.join(', ')}.`;

  const results = measured.length ? row('results', '검증과 결과', [resultText], {
    title: measured.length === 1 ? tidy(measured[0].metric.label) : '사전·사후 집계',
    headers: ['지표(단위)', '사전 값 (유효 인원)', '사후 값 (유효 인원)', '변화(사후 − 사전)'],
    rows: measured.map(({ metric, stats }) => [
      `${tidy(metric.label)} (${tidy(metric.unit)})`,
      metricCell(metric.before, metric.beforeN, stats.shares.before, metric.beforeDate),
      metricCell(metric.after, metric.afterN, stats.shares.after, metric.afterDate),
      stats.difference === null ? '비교 조건 확인 필요' : `${signed(stats.difference)}${unitSuffix(metric)}${stats.shares.before !== null && stats.shares.after !== null ? ` (${signed(Number((stats.shares.after - stats.shares.before).toFixed(1)))}%p)` : ''}`,
    ]),
  }, !allComparable) : row('results', '검증과 결과', ['사후 자료 입력 필요: 지표명, 비교할 사전·사후 집계와 유효 인원을 등록한다.'], undefined, true);

  const conclusion = row('conclusion', '결론과 제언', allComparable && lessons.length ? [
    '등록한 수업 기록과 사전·사후 집계를 함께 검토한다. 변화에 대한 연구자의 해석, 관찰이 뒷받침하는 범위, 연구의 한계와 다음 수업 개선 방향을 확인해 작성한다.',
  ] : ['결론 작성 전 확인: 실행·결과의 근거를 보완한 뒤 해석과 적용 범위를 작성한다.'], undefined, !allComparable || !lessons.length);
  const documents = getProfile(profileId).documents;
  const sections = [logs, results, conclusion];
  return documents ? sections.map((section, i) => ({
    ...section,
    title: documents.report[i + 2],
    paragraphs: [section.paragraphs[0], ...(i === 0 ? [documents.actionGuide] : i === 1 ? [documents.evidenceGuide] : [])],
  })) : sections;
}

export interface DraftProvider {
  generate(inputs: Research, evidence: Evidence, profileId?: ProfileId): Draft;
}

export const localDraftProvider: DraftProvider = {
  generate(inputs, evidence, profileId = profile.id) {
    if (Object.keys(validateResearch(inputs)).length) throw new Error('연구 기본 정보를 확인해 주세요.');
    const details = inputDescriptions(inputs);
    const design = [
      `대상과 교과: ${details.context}. 단원: ${details.unit}. 운영 기간: ${details.period}.`,
      `관찰한 출발점: ${tidy(inputs.baseline)}`,
      `개선 목표: ${tidy(inputs.goal)}`,
    ];
    // The report is written after the lessons, so the planned period is labelled as the plan.
    const reportContext = `대상과 교과: ${details.context}. 단원: ${details.unit}. 운영 기간(계획): ${details.period}.`;
    const question = `어떤 ${tidy(inputs.subject)} 수업 전략이 위 개선 목표와 관련된 학생 수행의 변화를 돕는가?`;
    const activities = plannedActivities(inputs);
    const plan = [
      row('need', '연구의 필요성', [design[1], '수업에서 나타난 어려움을 구체적인 학습 행동으로 파악하고 차시별 수행과 성찰을 모아 살핀다.']),
      row('question', '연구 목적과 질문', [design[2], `연구 질문: ${question}`]),
      row('design', '연구 대상과 설계', [design[0], '학생 실태 진단 → 실천 과제 운영 → 검증과 성찰 순으로 진행할 계획이다.']),
      row('schedule', '수업 실천 과제와 일정', ['아래 차시는 운영안이다. 학급과 단원에 맞게 순서와 일정을 조정한다.'], activities),
      row('measure', '검증 계획', ['시작과 종료 시점에 같은 기준을 적용한 과제를 실시한다. 과제 결과와 관찰 기록을 짝지어 변화가 나타난 행동을 확인한다.', '유효 인원과 결측 여부를 기록하고 학생 이름 대신 익명으로 요약한다.']),
      row('expected', '예상 효과', ['실천 과제에 참여하면서 개선 목표와 관련한 학생 수행이 나아질 것으로 예상한다. 변화의 크기와 적용 범위는 수업 후 증거를 확인해 서술한다.']),
    ];
    const report = [
      row('overview', '연구 배경과 목적', [design[1], design[2], `연구 질문: ${question}`]),
      row('method', '연구 설계와 방법', [reportContext, '계획 단계에서 정한 과제와 실제로 운영한 내용을 연결한다. 같은 측정 기준을 적용했는지 확인하고 변경한 활동은 운영 기록에 남긴다.']),
      ...reportEvidence(evidence, profileId, plannedLessons(plan), inputs.count),
      row('appendix', '참고 자료와 부록', ['실제 사용한 문헌과 자료에 저자, 자료명, 발행일과 접근 정보를 입력한다. 익명화한 수업 자료와 검사 도구의 위치를 덧붙인다.'], undefined, true),
    ];
    const documents = getProfile(profileId).documents;
    if (documents) {
      plan.forEach((section, i) => { section.title = documents.plan[i]; });
      report.forEach((section, i) => { section.title = documents.report[i]; });
      plan[2].paragraphs.push(documents.designGuide);
      plan[4].paragraphs.push(documents.evidenceGuide);
      report[1].paragraphs.push(documents.designGuide);
      if (profileId === 'materials-national-57-2026') {
        plan[3].paragraphs = ['재료 조달, 시제품 검토, 수업 적용과 개선 순서로 진행한다. 아래 표의 세부 내용은 실제 일정에 맞춰 채운다.'];
        plan[3].table = {
          title: '교육자료 제작 계획', headers: ['단계', '제작 과제', '확인 항목', '남길 자료'],
          rows: [
            ['1', '설계', '주자료·보조자료·규격', '설계도'],
            ['2', '제작', '재료·수량·비용', '제작 과정 사진'],
            ['3', '현장 적용', '수업 단계와 사용 방법', '관찰 기록'],
            ['4', '개선·보급', '수정 이유와 보급 조건', '비용 및 사용 안내'],
          ],
        };
      }
    }
    return { inputs, evidence, plan, report };
  },
};

/** A short fingerprint of a section's automatic content: its paragraphs and table. */
export function sectionBasis(section: Pick<Section, 'paragraphs' | 'table'>) {
  const text = JSON.stringify([section.paragraphs, section.table?.rows ?? null, section.table?.title ?? null]);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return `${hash.toString(16).padStart(8, '0')}-${text.length}`;
}

/**
 * Keeps the teacher's edited paragraphs in newly generated sections. When the automatic content an
 * edit started from has changed (other inputs, lessons or numbers), the newer automatic text is kept
 * as `review` so the teacher can check figures and interpretation against it.
 */
export function carryEdits(next: Section[], current: Section[]) {
  return next.map(section => {
    const previous = current.find(item => item.id === section.id);
    if (!previous?.edited) return section;
    const now = sectionBasis(section);
    // Edits saved before fingerprints existed have no basis; the current automatic content becomes it.
    const basis = previous.basis ?? now;
    const carried: Section = { ...section, paragraphs: previous.paragraphs, edited: true, basis };
    if (basis !== now) carried.review = section.paragraphs;
    return carried;
  });
}

/** Marks an edited section as checked against the newer automatic text, keeping the teacher's text. */
export function acceptReview(section: Section): Section {
  if (!section.review) return section;
  const { review, ...rest } = section;
  return { ...rest, basis: sectionBasis({ paragraphs: review, table: section.table }) };
}

/** Edited sections whose evidence changed after the edit, in document order. */
export function sectionsToRecheck(draft: Draft) {
  return (['plan', 'report'] as const).flatMap(kind => draft[kind].filter(section => section.edited && section.review).map(section => ({ kind, id: section.id, title: section.title })));
}

export function updateReport(draft: Draft, evidence: Evidence, profileId: ProfileId = profile.id): Draft {
  const updates = reportEvidence(evidence, profileId, plannedLessons(draft.plan), draft.inputs.count);
  const reconciled = carryEdits(updates, draft.report);
  return { ...draft, evidence, report: draft.report.map(section => reconciled.find(next => next.id === section.id) ?? section) };
}

export function changedFields(saved: Draft | null, inputs: Research, evidence: Evidence) {
  return {
    inputs: Boolean(saved && JSON.stringify(saved.inputs) !== JSON.stringify(inputs)),
    evidence: Boolean(saved && JSON.stringify(saved.evidence) !== JSON.stringify(evidence)),
  };
}

export function exportBlocker(kind: Kind, changes: ReturnType<typeof changedFields>) {
  if (changes.inputs) return 'inputs';
  if (kind === 'report' && changes.evidence) return 'evidence';
  return null;
}

export const lessonComplete = (lesson: Lesson) => Boolean(lesson.date)
  && (lesson.status === 'skipped' ? Boolean(tidy(lesson.note)) : Boolean(tidy(lesson.observation)))
  && (lesson.status !== 'changed' || Boolean(tidy(lesson.note)));

/** Per planned lesson: a finished record, a record still being written, or none. */
export function plannedStatus(evidence: Evidence, planned: readonly string[]): Record<string, 'complete' | 'draft' | 'none'> {
  return Object.fromEntries(planned.map(item => {
    const linked = evidence.lessons.filter(lesson => lesson.planned === item);
    return [item, linked.some(lessonComplete) ? 'complete' : linked.length ? 'draft' : 'none'];
  }));
}

const planPhrases = /[가-힣]*(?:예정이다|예정임|예정\.|할 계획이다|할 것이다|하겠다|기대된다|예상된다|것으로 예상한다)/g;

/**
 * Report sentences that still read like a plan. The planned period the teacher typed is skipped
 * because the report labels it as the plan.
 */
export function planWording(draft: Draft) {
  const period = tidy(draft.inputs.period);
  const found: { sectionId: string; title: string; match: string }[] = [];
  for (const section of draft.report) {
    for (const paragraph of section.paragraphs) {
      const text = period ? paragraph.split(period).join(' ') : paragraph;
      for (const match of text.match(planPhrases) ?? []) {
        if (!found.some(item => item.sectionId === section.id && item.match === match)) found.push({ sectionId: section.id, title: section.title, match });
      }
    }
  }
  return found;
}

export function metricsComparable(evidence: Evidence, classSize = '') {
  const labelled = evidence.metrics.filter(metric => tidy(metric.label));
  return labelled.length > 0 && labelled.every(metric => summarizeMetric(metric, classSize).comparable);
}

export function commonReviewStatuses(draft: Draft) {
  const lessons = recordedLessons(draft.evidence);
  let practice = '보완 필요';
  if (lessons.length && lessons.every(lessonComplete)) practice = '기록 입력됨';
  return {
    practice,
    method: metricsComparable(draft.evidence, draft.inputs.count) ? '비교 조건 입력됨' : '보완 필요',
    originality: '직접 확인',
    sources: '직접 확인',
  };
}

export const evidenceIds = new Set(['practice', 'results', 'conclusion']);

export const defaultChapters = {
  plan: ['연구의 필요성', '연구 목적과 질문', '연구 대상과 설계', '수업 실천 과제와 일정', '검증 계획', '예상 효과'],
  report: ['연구 배경과 목적', '연구 설계와 방법', '실제 수업 운영', '검증과 결과', '결론과 제언', '참고 자료와 부록'],
} as const;

export function chapterTitles(profileId: ProfileId): Record<Kind, readonly string[]> {
  const documents = getProfile(profileId).documents;
  return { plan: documents?.plan ?? defaultChapters.plan, report: documents?.report ?? defaultChapters.report };
}

/** True when the teacher typed any lesson or measurement value. The unit alone does not count. */
export function evidenceEntered(evidence: Evidence) {
  return evidence.lessons.some(lesson => Boolean(tidy(lesson.date) || tidy(lesson.activity) || tidy(lesson.observation) || tidy(lesson.note) || lesson.planned))
    || evidence.metrics.some(metric => [metric.label, metric.before, metric.beforeN, metric.after, metric.afterN, metric.missing].some(value => Boolean(tidy(value))) || metric.sameGroup);
}

/** Keeps the current draft in the version history before it is replaced. */
export function withVersion(project: Project, reason: string, savedAt = new Date().toISOString()): Project {
  if (!project.draft) return project;
  return { ...project, history: [{ id: newId(), savedAt, reason, draft: project.draft }, ...project.history].slice(0, historyLimit) };
}

/** Replaces the draft, keeping the old one in history only when the content actually changes. */
export function replaceDraft(project: Project, next: Draft, reason: string, savedAt?: string): Project {
  if (project.draft && JSON.stringify(project.draft) === JSON.stringify(next)) return project;
  return { ...withVersion(project, reason, savedAt), draft: next };
}

/** Section titles whose text or table differ between two drafts. */
export function changedSections(from: Draft, to: Draft) {
  const changed: { kind: Kind; id: string; title: string }[] = [];
  for (const kind of ['plan', 'report'] as const) {
    to[kind].forEach(section => {
      const before = from[kind].find(item => item.id === section.id);
      if (!before || JSON.stringify([before.paragraphs, before.table]) !== JSON.stringify([section.paragraphs, section.table])) changed.push({ kind, id: section.id, title: section.title });
    });
  }
  // Only the teacher's summary text is stored; the automatic text follows the report sections above.
  if (JSON.stringify(from.summary ?? []) !== JSON.stringify(to.summary ?? [])) changed.push({ kind: 'report', id: 'summary', title: '요약서' });
  return changed;
}

export const revisionChanged = (project: Project) => project.profileRevision !== getProfile(project.profileId).revision;

/** Plan and report sections that each review criterion points to. */
export const criterionSections: Record<string, readonly [string, string]> = {
  practice: ['schedule', 'practice'], method: ['measure', 'results'],
  originality: ['question', 'overview'], sources: ['design', 'appendix'],
  transfer: ['expected', 'conclusion'], purpose: ['question', 'overview'],
  production: ['design', 'method'], content: ['design', 'method'],
  theme: ['question', 'overview'],
};

type CriterionLike = { id: string; reportSection?: string };
export function criterionTargets(item: CriterionLike) {
  const sections = criterionSections[item.id];
  return { plan: sections?.[0], report: item.reportSection ?? sections?.[1] };
}

export function criteriaForSection<T extends CriterionLike>(criteria: readonly T[], kind: Kind, sectionId: string) {
  return criteria.filter(item => criterionTargets(item)[kind] === sectionId);
}

export const reviewDone = (status: string) => status === '기록 입력됨' || status === '비교 조건 입력됨';

export type ReviewExtras = { identityFindings?: number; planPhrases?: number; summaryIssue?: boolean; dateIssues?: number; recheck?: number; aiPending?: boolean };

export function reviewSummary(criteria: readonly CriterionLike[], draft: Draft, extras: ReviewExtras = {}) {
  const { identityFindings = 0, planPhrases: planPhrasesFound = 0, summaryIssue = false, dateIssues = 0, recheck = 0, aiPending = false } = extras;
  const statuses: Record<string, string> = commonReviewStatuses(draft);
  // The identity check stays manual unless the automatic scan found something to fix.
  const list = [...criteria.map(item => statuses[item.id] ?? '직접 확인'), identityFindings ? '보완 필요' : '직접 확인', ...(planPhrasesFound ? ['보완 필요'] : []), ...(summaryIssue ? ['보완 필요'] : []), ...(dateIssues ? ['보완 필요'] : []), ...(recheck ? ['보완 필요'] : []), ...(aiPending ? ['직접 확인'] : [])];
  return {
    attention: list.filter(status => status === '보완 필요').length,
    manual: list.filter(status => status === '직접 확인').length,
    done: list.filter(reviewDone).length,
  };
}

type SectionLinks = { inputs: readonly (keyof Research)[]; lessons?: boolean; metric?: boolean; basis: 'plan' | 'inputs' | 'evidence' | 'teacher' };
const contextFields = ['subject', 'grade', 'count', 'unit', 'period'] as const;
export const sectionLinks: Record<Kind, Record<string, SectionLinks>> = {
  plan: {
    need: { inputs: ['baseline'], basis: 'plan' },
    question: { inputs: ['goal'], basis: 'plan' },
    design: { inputs: contextFields, basis: 'plan' },
    schedule: { inputs: ['subject', 'unit', 'period'], basis: 'plan' },
    measure: { inputs: ['goal'], basis: 'plan' },
    expected: { inputs: ['goal'], basis: 'plan' },
  },
  report: {
    overview: { inputs: ['baseline', 'goal'], basis: 'inputs' },
    method: { inputs: contextFields, basis: 'inputs' },
    practice: { inputs: [], lessons: true, basis: 'evidence' },
    results: { inputs: [], metric: true, basis: 'evidence' },
    conclusion: { inputs: [], lessons: true, metric: true, basis: 'evidence' },
    appendix: { inputs: [], basis: 'teacher' },
  },
};

export const missingGuides: Record<string, string> = {
  practice: '실행 기록에 실행일, 수업 활동, 관찰 내용을 입력한 뒤 보고서에 반영합니다.',
  results: '측정 지표, 단위, 사전·사후 값과 유효 인원을 입력하고 같은 학생을 비교했는지 확인합니다.',
  conclusion: '실행 기록과 비교 가능한 사전·사후 집계가 모두 있어야 결론 문안을 만듭니다.',
  appendix: '실제 사용한 문헌과 자료의 출처, 익명화한 수업 자료의 위치를 직접 적습니다.',
};

export const researchFieldLabels: Record<keyof Research, string> = {
  title: '연구 제목', subject: '교과·영역', grade: '학년', count: '인원', baseline: '학생 실태', goal: '개선 목표', unit: '단원', period: '운영 기간',
};

export const textLength = (paragraphs: readonly string[]) => paragraphs.join('').replace(/\s/g, '').length;

/**
 * Rough A4 page count for the text the app holds: 11pt body at 140% line spacing gives about
 * 42 Korean characters a line and 45 lines a page. Headings, paragraph breaks and table rows add lines.
 */
export const pageModel = { charsPerLine: 42, linesPerPage: 45, cellChars: 9 };

export function estimatePages(sections: readonly Section[]) {
  const lines = (text: string, width: number) => Math.max(1, Math.ceil(text.replace(/\s+/g, ' ').trim().length / width));
  let total = 0;
  for (const section of sections) {
    total += 2;
    for (const paragraph of section.paragraphs) if (paragraph.trim()) total += lines(paragraph, pageModel.charsPerLine);
    if (section.table) {
      total += 2.5;
      for (const row of section.table.rows) total += 1.2 * Math.max(...row.map(cell => lines(cell, pageModel.cellChars)));
    }
  }
  return Math.max(0.1, Math.round(total / pageModel.linesPerPage * 10) / 10);
}

/** Paragraph-level comparison of the sections that differ between an older draft and the current one. */
export function sectionDiffs(from: Draft, to: Draft) {
  const text = (section?: Section) => section ? [...section.paragraphs.filter(item => item.trim()), ...(section.table ? [`[표] ${section.table.title} · ${section.table.rows.length}행`, ...section.table.rows.map(cells => cells.join(' | '))] : [])] : [];
  return changedSections(from, to).map(change => {
    const summaryText = (draft: Draft) => (draft.summary ?? []).map((item, index) => item === null ? `${index + 1}. (자동 문안)` : `${index + 1}. ${item}`);
    const before = change.id === 'summary' ? summaryText(from) : text(from[change.kind].find(item => item.id === change.id));
    const after = change.id === 'summary' ? summaryText(to) : text(to[change.kind].find(item => item.id === change.id));
    return { ...change, before: before.map(line => ({ line, changed: !after.includes(line) })), after: after.map(line => ({ line, changed: !before.includes(line) })) };
  });
}

/** Estimated pages against the contest's page limit, when the official guide gives one. */
export function pageEstimate(profile: Pick<ContestProfile, 'pageLimit'>, draft: Draft) {
  const limit = profile.pageLimit;
  if (!limit) return null;
  const sections = draft[limit.kind].filter(section => limit.appendix || section.id !== 'appendix');
  return { ...limit, estimate: estimatePages(sections) };
}

/** What the project list calls a project. */
export function projectName(project: Pick<Project, 'name' | 'inputs'>) {
  if (tidy(project.name)) return tidy(project.name);
  if (tidy(project.inputs.title)) return tidy(project.inputs.title);
  return tidy(project.inputs.subject) ? `${project.inputs.grade ? `${project.inputs.grade}학년 ` : ''}${tidy(project.inputs.subject)} 연구` : '새 프로젝트';
}

const materialsSummary = ['제작목적', '적용대상 및 교과', '자료의 구성내용', '자료의 사용방법 및 교육적 효과'] as const;
const digitalSummary = ['연구 배경 및 목적', '연구 방법', '연구 내용', '연구 결과', '결론 및 일반화'] as const;
const kftaSummary = ['연구의 필요성 및 목적', '연구 대상 및 기간', '실행 내용', '검증 방법 및 결과', '결론 및 제언'] as const;

/** Summary headings for contests whose report carries a summary page, otherwise null. */
export function summaryHeadings(profileId: ProfileId): readonly string[] | null {
  const contest = getProfile(profileId);
  if (!contest.documents?.summaryLabel) return null;
  return contest.documents.summaryHeadings ?? (profileId === 'materials-national-57-2026' ? materialsSummary : contest.layout === 'digital' ? digitalSummary : kftaSummary);
}

export const summaryItemChars = 175;

/** Shortens text to whole sentences that fit; a single long sentence is cut with an ellipsis. */
export function clipSentences(text: string, limit = summaryItemChars) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= limit) return clean;
  const sentences = clean.split(/(?<=[.!?])\s+/);
  let kept = '';
  for (const sentence of sentences) {
    const next = kept ? `${kept} ${sentence}` : sentence;
    if (next.length > limit) break;
    kept = next;
  }
  return kept || `${clean.slice(0, limit - 3)}…`;
}

/** Automatic summary text drawn from the report, one item per heading. */
export function autoSummary(draft: Draft, profileId: ProfileId) {
  const headings = summaryHeadings(profileId) ?? [];
  const bodyStart = draft.report[0].paragraphs[1] ?? draft.inputs.goal;
  const reportedResult = draft.report[3].paragraphs[0];
  const values = profileId === 'materials-national-57-2026'
    ? [bodyStart, draft.report[1].paragraphs[0], '주자료·보조자료별 자료명과 수량 입력 필요', `${draft.report[2].paragraphs[0]} ${reportedResult}`]
    : [bodyStart, draft.report[1].paragraphs[0], draft.report[2].paragraphs[0], reportedResult, draft.report[4].paragraphs[0]];
  return headings.map((_, index) => clipSentences(values[index] ?? '') || '연구 내용 입력 필요');
}

/** The summary as it will be exported: the teacher's text where written, the automatic text elsewhere. */
export function summaryItems(draft: Draft, profileId: ProfileId) {
  const headings = summaryHeadings(profileId);
  if (!headings) return null;
  const auto = autoSummary(draft, profileId);
  return headings.map((heading, index) => {
    const written = draft.summary?.[index];
    return { heading, text: typeof written === 'string' ? written : auto[index], edited: typeof written === 'string' };
  });
}

/** Page estimate and open items of the summary against the contest's summary limit. */
export function summaryCheck(draft: Draft, profileId: ProfileId) {
  const items = summaryItems(draft, profileId);
  if (!items) return null;
  const limit = getProfile(profileId).summaryLimit;
  const estimate = estimatePages([{ id: 'summary', title: '요약서', paragraphs: [researchTitle(draft.inputs)] }, ...items.map((item, index) => ({ id: `s${index}`, title: item.heading, paragraphs: item.text.split('\n') }))]);
  const pending = items.filter(item => !item.text.trim() || /입력 필요|확정 필요/.test(item.text)).map(item => item.heading);
  return { items, limit, estimate, pending, over: Boolean(limit && estimate > limit.pages) };
}

/** One line for a contest card: the furthest progress among its projects and how many there are. */
export function contestProgress(list: readonly { project: Project }[]) {
  const states = list.map(item => projectProgress(item.project)).filter(Boolean);
  const best = states.includes('초안 있음') ? '초안 있음' : states[0] ?? '';
  return best && states.length > 1 ? `${best} · 프로젝트 ${states.length}개` : best;
}

export function projectProgress(project: Project) {
  if (project.draft) return '초안 있음';
  return Object.values(project.inputs).some(value => value.trim()) || evidenceEntered(project.evidence) ? '작성 중' : '';
}

/** Records the first time a step was reached; later visits keep the first time. */
export function markStat(project: Project, step: 'startedAt' | 'firstDraftAt' | Kind, now = new Date().toISOString()): Project {
  const stats = project.stats ?? {};
  if (step === 'plan' || step === 'report') {
    if (stats.exported?.[step]) return project;
    return { ...project, stats: { ...stats, exported: { ...stats.exported, [step]: now } } };
  }
  if (stats[step]) return project;
  return { ...project, stats: { ...stats, [step]: now } };
}

/** One line on the teacher's own pace: time from the first input to the first draft and which documents were exported. */
export function statsSummary(stats: ProjectStats | undefined, labels: Record<Kind, string>) {
  if (!stats?.startedAt) return '';
  const minutes = stats.firstDraftAt ? Math.max(0, Math.round((Date.parse(stats.firstDraftAt) - Date.parse(stats.startedAt)) / 60_000)) : null;
  const draft = minutes === null ? '첫 초안 전' : minutes < 1 ? '첫 초안까지 1분 이내' : minutes < 120 ? `첫 초안까지 ${minutes}분` : `첫 초안까지 ${Math.round(minutes / 60)}시간`;
  const exported = (['plan', 'report'] as const).filter(kind => stats.exported?.[kind]).map(kind => labels[kind]);
  return `${draft} · ${exported.length ? `${exported.join('·')} 출력함` : '아직 출력 전'}`;
}

