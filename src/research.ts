import { planPhrases, sectionBasis } from './wording';
import { getProfile, isMaterialsContest, profile, type ProfileId } from './competition';
import { exportablePhotos } from './photos';
import { fixed, pText } from './statistics';
import {
  defaultTool,
  gradeBandNote,
  lessonModel,
  lessonModels,
  toolId,
  toolLabels,
  toolSentence,
  toolTable,
  type LessonModel,
} from './content';
import {
  type Research,
  type LessonStatus,
  type Metric,
  type Reference,
  type Evidence,
  type Kind,
  type DataTable,
  type Section,
  type Draft,
  type Project,
  type ProjectStats,
  historyLimit,
  blankMetric,
  blankLesson,
  blankEvidence,
  newId,
  tidy,
  row,
  tableBasis,
} from './model';
import { exampleResearch, contestExamples, exampleObservations, materialsObservations } from './examples';
import { sampleSize, summarizeMetric, reportCharts, metricStats, statsSentence, levelCounts } from './metrics';
import { plannedLessons, recordedLessons, lessonActivity } from './lessons';

// The project model and its checks live in their own modules; this one makes the drafts and re-exports them.
export * from './model';
export * from './metrics';
export * from './lessons';
export * from './examples';
export * from './reviewChecks';
export * from './pages';
export { planPhrases, sectionBasis };

/**
 * A complete fictional record for the example project: a lesson for each planned lesson and one
 * comparable measure, so the report's practice, results and conclusion sections can be seen filled.
 */
export function exampleEvidence(profileId: ProfileId): Evidence {
  const inputs = contestExamples[profileId] ?? exampleResearch;
  const plan = localDraftProvider.generate(inputs, blankEvidence, profileId).plan;
  const planned = plannedLessons(plan);
  const schedule = plan.find(section => section.id === 'schedule')?.table?.rows ?? [];
  const lessons = planned.map((name, i) => ({
    ...blankLesson,
    id: `example-lesson-${i + 1}`,
    date: `2026-09-${String(7 + i * 7).padStart(2, '0')}`,
    planned: name,
    activity: isMaterialsContest(profileId) ? `${schedule[i]?.[1] ?? name}: ${schedule[i]?.[2] ?? ''} 확인` : (schedule[i]?.[2] ?? name),
    observation: (isMaterialsContest(profileId) ? materialsObservations : exampleObservations)[Math.min(i, 3)],
    participants: isMaterialsContest(profileId) && i < 2 ? '' : i === 1 ? '23' : inputs.count,
    artifact: i === 0 ? '' : `부록 ${i} 활동지(익명)`,
  }));
  return {
    lessons,
    metrics: [
      {
        ...blankMetric,
        id: 'example-metric-1',
        label: '루브릭 상 수준 학생',
        unit: '명',
        before: '6',
        beforeN: inputs.count,
        after: '15',
        afterN: inputs.count,
        sameGroup: true,
        missing: '결석한 1명은 사전·사후 과제에 모두 참여해 제외하지 않음',
        beforeDate: '2026-09-07',
        afterDate: '2026-10-05',
        levelsBefore: '6/10/8',
        levelsAfter: '15/6/3',
      },
    ],
  };
}

/** The first model's steps for each subject, as earlier versions exposed them. */
export const strategies: Record<string, readonly [string, string, string]> = Object.fromEntries(
  Object.entries(lessonModels).map(([subject, models]) => [subject, models[0].steps]),
);

/** Whether a Korean word ends in a final consonant, for choosing 을/를 and 으로/로. */
function hasFinal(word: string) {
  const code =
    word
      .trim()
      .replace(/\([^)]*\)$/, '')
      .trim()
      .slice(-1)
      .charCodeAt(0) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 !== 0;
}
const objectJosa = (word: string) => (hasFinal(word) ? '을' : '를');
function instrumentalJosa(word: string) {
  const code =
    word
      .trim()
      .replace(/\([^)]*\)$/, '')
      .trim()
      .slice(-1)
      .charCodeAt(0) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 !== 0 && code % 28 !== 8 ? '으로' : '로';
}

export function validateResearch(research: Research) {
  const missing: Partial<Record<keyof Research, string>> = {};
  if (!tidy(research.subject)) missing.subject = '교과 또는 영역을 입력해 주세요.';
  if (!/^[1-6]$/.test(research.grade)) missing.grade = '초등 학년을 선택해 주세요.';
  if (research.count && !/^[1-9]\d{0,2}$/.test(research.count)) missing.count = '1~999명 또는 빈칸으로 입력해 주세요.';
  if (tidy(research.baseline).length < 5) missing.baseline = '학생이 보인 어려움이나 관찰한 점을 5자 이상 적어 주세요.';
  if (tidy(research.goal).length < 5) missing.goal = '바꾸고 싶은 학습 행동이나 역량을 5자 이상 적어 주세요.';
  if (research.tasks && !/^[1-3]$/.test(research.tasks)) missing.tasks = '실천 과제는 1~3개로 골라 주세요.';
  if (research.perTask && !/^[1-4]$/.test(research.perTask)) missing.perTask = '과제별 차시는 1~4차시로 골라 주세요.';
  return missing;
}

function inputDescriptions(research: Research) {
  return {
    context: `초등 ${research.grade}학년 · ${tidy(research.subject)} · ${research.count ? `${research.count}명` : '인원 미정'}`,
    unit: tidy(research.unit) || '단원 확정 필요',
    period: tidy(research.period) || '연구 기간 확정 필요',
  };
}

const taskLetters = '가나다라';

/** The practice tasks of a structured plan: the model's three tasks, merged when fewer are chosen. */
function practiceTasks(chosen: LessonModel, count: number) {
  const { steps, tasks, data } = chosen;
  if (count >= 3) return tasks.map((name, i) => ({ name, activity: steps[i], data: data[i] }));
  if (count === 2)
    return [
      { name: tasks[0], activity: steps[0], data: data[0] },
      { name: tasks[2], activity: `${steps[1]} ${steps[2]}`, data: data[2] },
    ];
  return [{ name: chosen.name, activity: steps.join(' '), data: data[2] }];
}

/** Practice tasks and lessons per task, or null for the four-lesson plan. */
export function planShape(research: Research) {
  if (!research.tasks || !/^[1-3]$/.test(research.tasks)) return null;
  const perTask = research.perTask && /^[1-4]$/.test(research.perTask) ? Number(research.perTask) : 2;
  return { tasks: Number(research.tasks), perTask };
}

function plannedActivities(research: Research): DataTable {
  const chosen = lessonModel(tidy(research.subject), research.model);
  const [select, compare, transfer] = chosen.steps;
  const shape = planShape(research);
  if (!shape)
    return {
      title: '수업 실천 계획',
      headers: ['순서', '실천 과제', '학습 활동', '수집할 자료'],
      rows: [
        ['1차시', '출발점 확인', '목표에 연결되는 수행 과제를 제시하고 학생의 처음 반응을 확인한다.', '사전 과제 응답'],
        ['2차시', '근거 찾기', select, '개별 활동 기록'],
        ['3차시', '비교와 수정', compare, '초안과 수정 기록'],
        ['4차시', '전이와 성찰', transfer, '사후 수행과 성찰 기록'],
      ],
    };
  const rows: DataTable['rows'] = [
    ['사전', '출발점 확인', '목표에 연결되는 수행 과제를 제시하고 학생의 처음 반응을 확인한다.', '사전 과제 응답'],
  ];
  practiceTasks(chosen, shape.tasks).forEach((task, i) => {
    for (let j = 0; j < shape.perTask; j += 1) {
      const last = j === shape.perTask - 1;
      const activity =
        j === 0
          ? task.activity
          : last
            ? '과제 활동을 마무리하고 수행 기록과 돌아보기를 남긴다.'
            : '앞 차시 기록을 바탕으로 같은 활동을 다른 자료에 적용하고 고친다.';
      rows.push([`${i + 1}-${taskLetters[j]}`, task.name, activity, j === 0 ? task.data : last ? '과제 산출물과 돌아보기' : '활동 기록']);
    }
  });
  rows.push(['사후', '사후 확인', '사전과 같은 기준의 수행 과제를 다시 실시하고 활동 전체를 돌아본다.', '사후 과제 응답']);
  return { title: '수업 실천 계획', headers: ['순서', '실천 과제', '학습 활동', '수집할 자료'], rows };
}

/** `용어: 뜻` lines the teacher wrote, as a sentence for the design or method section. */
function termsParagraph(research: Research) {
  const lines = (research.terms ?? '')
    .split('\n')
    .map(line => tidy(line))
    .filter(Boolean)
    .map(line =>
      line
        .replace(/[.。]$/, '')
        .replace(/^([^:：]+)[:：]\s*(.+)$/, (_, term: string, meaning: string) => `‘${tidy(term)}’: ${tidy(meaning)}`),
    );
  return lines.length ? `이 연구에서 쓰는 용어의 뜻은 다음과 같다. ${lines.join('; ')}.` : '';
}

const authorYear = (reference: Reference) => `${tidy(reference.author) || '저자 미입력'}, ${tidy(reference.year) || '연도 미입력'}`;
const usedReferences = (evidence: Evidence) =>
  (evidence.references ?? []).filter(reference => tidy(reference.title) || tidy(reference.author));

/** Ideas the teacher took from cited works, each with its citation. */
function backgroundParagraphs(evidence: Evidence) {
  const notes = usedReferences(evidence).filter(reference => tidy(reference.note));
  return notes.length
    ? [`이론적 배경: ${notes.map(reference => `${tidy(reference.note).replace(/[.。]$/, '')}(${authorYear(reference)})`).join('. ')}.`]
    : [];
}

/** The reference list, sorted by author as Korean reference lists usually are. */
function referenceTable(evidence: Evidence): DataTable | undefined {
  const list = usedReferences(evidence)
    .slice()
    .sort((a, b) => tidy(a.author).localeCompare(tidy(b.author), 'ko') || tidy(a.year).localeCompare(tidy(b.year)));
  return list.length
    ? {
        title: '참고문헌',
        headers: ['번호', '저자(연도)', '자료명', '발행처·접근 정보'],
        rows: list.map((reference, i) => [
          String(i + 1),
          `${tidy(reference.author) || '저자 미입력'} (${tidy(reference.year) || '연도 미입력'})`,
          tidy(reference.title) || '자료명 미입력',
          tidy(reference.source) || '발행처 미입력',
        ]),
      }
    : undefined;
}

const levelNames = ['상', '중', '하'] as const;
const levelText = (counts: readonly number[]) => counts.map((count, i) => `${levelNames[i]} ${count}명`).join(' · ');

const formatDate = (day: string) => day.replace(/^(\d{4})-(\d{2})-(\d{2})$/, (_, y, m, d) => `${y}. ${Number(m)}. ${Number(d)}.`);
const signed = (value: number) => `${value > 0 ? '+' : ''}${value}`;
const unitSuffix = (metric: Metric) => (tidy(metric.unit) === '%' ? '%p' : tidy(metric.unit));
const validDay = (day = '') => /^\d{4}-\d{2}-\d{2}$/.test(day);
/** A before or after cell: value, valid count, share for counts of students, and the measurement date. */
function metricCell(value: string, n: string, share: number | null, day?: string) {
  const size = sampleSize(n) ? `${n}명${share !== null ? ` 중 ${share}%` : ''}` : '인원 미입력';
  return `${value} (${size}${validDay(day) ? `, ${formatDate(day!)} 측정` : ''})`;
}

export function reportEvidence(
  evidence: Evidence,
  profileId: ProfileId = profile.id,
  planned: readonly string[] = [],
  classSize = '',
): Section[] {
  const lessons = recordedLessons(evidence);
  const count = (status: LessonStatus) => lessons.filter(lesson => lesson.status === status).length;
  const unrecorded = planned.filter(item => !lessons.some(lesson => lesson.planned === item));
  const coverage = planned.length
    ? unrecorded.length
      ? ` 기록이 없는 계획 차시: ${unrecorded.join(', ')}.`
      : ' 계획한 차시마다 실행 기록이 있다.'
    : '';
  const days = lessons
    .filter(lesson => lesson.status !== 'skipped' && /^\d{4}-\d{2}-\d{2}$/.test(lesson.date))
    .map(lesson => lesson.date)
    .sort();
  const period = days.length
    ? ` 실제 운영 기간(실행일 기준): ${formatDate(days[0])}${days.length > 1 && days.at(-1) !== days[0] ? `~${formatDate(days.at(-1)!)}` : ''}`
    : '';
  const figures = exportablePhotos(evidence).length;
  const logs = lessons.length
    ? row(
        'practice',
        '실제 수업 운영',
        [
          `등록한 실행 기록 ${lessons.length}건을 정리했다(계획대로 ${count('done')}건, 바꿔서 실행 ${count('changed')}건, 실행하지 못함 ${count('skipped')}건).${period}${coverage}`,
          ...(figures
            ? [
                `수업 장면 사진 ${figures}장을 차시 순서로 실었다([그림 1]${figures > 1 ? `~[그림 ${figures}]` : ''}). 학생을 알아볼 수 있는 부분을 가리고 초상권 동의를 확인한 사진만 넣었다.`,
              ]
            : []),
        ],
        {
          title: '계획 대비 수업 실행 기록',
          headers: ['계획 차시', '실행일', '실제 활동', '관찰 내용'],
          rows: lessons.map(lesson => [
            lesson.planned || '계획 외 활동',
            `${lesson.date || '일자 확인 필요'}${/^\d{1,3}$/.test(tidy(lesson.participants ?? '')) && lesson.status !== 'skipped' ? ` · 참여 ${tidy(lesson.participants!)}명` : ''}`,
            lessonActivity(lesson),
            `${tidy(lesson.observation) || (lesson.status === 'skipped' ? '해당 없음' : '관찰 미입력')}${tidy(lesson.artifact ?? '') ? ` (산출물: ${tidy(lesson.artifact!)})` : ''}`,
          ]),
        },
      )
    : row('practice', '실제 수업 운영', ['실제 실행 내용 입력 필요: 수업 날짜, 활동, 관찰을 등록한다.'], undefined, true);

  const measured = evidence.metrics
    .map(metric => ({ metric, stats: summarizeMetric(metric, classSize) }))
    .filter(item => item.stats.hasLabel && item.stats.validValues);
  const comparable = measured.filter(item => item.stats.comparable);
  const allComparable = measured.length > 0 && comparable.length === measured.length;
  let resultText = '';
  if (comparable.length === 1 && measured.length === 1) {
    resultText = `같은 학생의 집계값 변화(사후 − 사전)는 ${signed(comparable[0].stats.difference!)}${unitSuffix(comparable[0].metric)}이다.`;
  } else if (comparable.length) {
    resultText = `같은 학생을 같은 기준으로 비교한 지표 ${comparable.length}개의 변화(사후 − 사전)를 표로 정리했다.`;
  }
  const overClass = measured.filter(item => item.stats.overClass).map(item => tidy(item.metric.label));
  if (overClass.length)
    resultText += `${resultText ? ' ' : ''}유효 인원 확인 필요: ${overClass.join(', ')} 지표의 유효 인원이 연구 대상 인원(${tidy(classSize)}명)보다 많다.`;
  const pending = measured.filter(item => !item.stats.comparable && !item.stats.overClass).map(item => tidy(item.metric.label));
  if (pending.length)
    resultText += `${resultText ? ' ' : ''}비교 조건 확인 필요: ${pending.join(', ')} 지표는 동일한 학생과 측정 기준인지 확인하고 사전·사후 유효 인원을 입력한다. 변화에 관한 해석은 보류한다.`;
  for (const { metric } of comparable) {
    const before = levelCounts(metric.levelsBefore, metric.beforeN);
    const after = levelCounts(metric.levelsAfter, metric.afterN);
    if (before && after)
      resultText += ` ${tidy(metric.label)}의 수준 분포에서 상 수준은 ${before[0]}명에서 ${after[0]}명으로, 하 수준은 ${before[2]}명에서 ${after[2]}명으로 바뀌었다.`;
  }
  for (const { metric } of comparable) {
    const stats = metricStats(metric);
    if (stats) resultText += ` ${statsSentence(tidy(metric.label), stats)}`;
  }
  if (comparable.length) resultText += ' 이 변화는 같은 학생의 사전·사후 비교이며, 표의 수치는 등록한 집계를 그대로 옮긴 것이다.';
  const charts = reportCharts(evidence, classSize);
  if (charts.length) {
    const first = figures + 1;
    const last = figures + charts.length;
    resultText += ` 사전·사후 평균을 단위별 막대그래프로 함께 제시했다([그림 ${first}]${last > first ? `~[그림 ${last}]` : ''}).`;
  }
  const missingRules = measured
    .filter(item => tidy(item.metric.missing))
    .map(item => `${tidy(item.metric.label)} — ${tidy(item.metric.missing)}`);
  const noMissingRule = measured.filter(item => !tidy(item.metric.missing)).map(item => tidy(item.metric.label));
  if (missingRules.length) resultText += ` 결측·제외 기준: ${missingRules.join('; ')}.`;
  if (noMissingRule.length && measured.length) resultText += ` 결측·제외 기준 미입력: ${noMissingRule.join(', ')}.`;

  const results = measured.length
    ? row(
        'results',
        '검증과 결과',
        [resultText],
        {
          title: measured.length === 1 ? tidy(measured[0].metric.label) : '사전·사후 집계',
          headers: ['지표(단위)', '사전 값 (유효 인원)', '사후 값 (유효 인원)', '변화(사후 − 사전)'],
          rows: measured.flatMap(({ metric, stats }) => {
            const rows: [string, string, string, string][] = [
              [
                `${tidy(metric.label)} (${tidy(metric.unit)})`,
                metricCell(metric.before, metric.beforeN, stats.shares.before, metric.beforeDate),
                metricCell(metric.after, metric.afterN, stats.shares.after, metric.afterDate),
                stats.difference === null
                  ? '비교 조건 확인 필요'
                  : `${signed(stats.difference)}${unitSuffix(metric)}${stats.shares.before !== null && stats.shares.after !== null ? ` (${signed(Number((stats.shares.after - stats.shares.before).toFixed(1)))}%p)` : ''}`,
              ],
            ];
            const before = levelCounts(metric.levelsBefore, metric.beforeN);
            const after = levelCounts(metric.levelsAfter, metric.afterN);
            if (before && after)
              rows.push([
                `└ ${tidy(metric.label)} 수준 분포`,
                levelText(before),
                levelText(after),
                stats.comparable
                  ? before.map((count, i) => `${levelNames[i]} ${signed(after[i] - count)}명`).join(' · ')
                  : '비교 조건 확인 필요',
              ]);
            const test = stats.comparable ? metricStats(metric) : null;
            if (test)
              rows.push([
                `└ ${tidy(metric.label)} 대응표본 t검정`,
                `M = ${fixed(test.beforeMean)}, SD = ${fixed(test.beforeSd)}`,
                `M = ${fixed(test.afterMean)}, SD = ${fixed(test.afterSd)}`,
                test.t === null || test.p === null || test.d === null
                  ? '검정 불가(변화 폭 동일)'
                  : `t(${test.df}) = ${fixed(test.t)}, ${pText(test.p)}, d = ${fixed(test.d)}`,
              ]);
            return rows;
          }),
        },
        !allComparable,
      )
    : row('results', '검증과 결과', ['사후 자료 입력 필요: 지표명, 비교할 사전·사후 집계와 유효 인원을 등록한다.'], undefined, true);

  const ran = lessons.filter(lesson => lesson.status !== 'skipped').length;
  const changes = comparable.map(({ metric, stats }) => {
    const after = `${tidy(metric.after)}${tidy(metric.unit)}`;
    return `${tidy(metric.label)}${hasFinal(tidy(metric.label)) ? '은' : '는'} 사전 ${tidy(metric.before)}${tidy(metric.unit)}에서 사후 ${after}${instrumentalJosa(after)} ${signed(stats.difference!)}${unitSuffix(metric)} 달라졌다(유효 인원 ${metric.afterN}명)`;
  });
  const size = sampleSize(tidy(classSize)) ? `한 학급 ${tidy(classSize)}명` : '한 학급';
  const notSignificant = comparable.filter(({ metric }) => (metricStats(metric)?.p ?? 0) >= 0.05).map(({ metric }) => tidy(metric.label));
  const conclusion = row(
    'conclusion',
    '결론과 제언',
    allComparable && lessons.length
      ? [
          `실천 과제를 운영한 ${ran}개 차시의 기록과 사전·사후 집계를 정리하면 다음과 같다. ${changes.join('. ')}.`,
          ...(notSignificant.length
            ? [`통계적으로 유의하지 않은 지표(${notSignificant.join(', ')})는 효과가 있었다고 단정하지 않고 변화 경향으로만 제시한다.`]
            : []),
          `이 결과는 ${size}의 같은 학생을 사전과 사후에 비교한 것이다. 변화에는 실천 과제 외에 학년 중 성장 같은 다른 요인도 함께 작용했을 수 있으므로, 다른 학급에 적용할 때는 출발점과 차시 수, 측정 도구를 맞춰 다시 확인한다.`,
        ]
      : ['결론 작성 전 확인: 실행·결과의 근거를 보완한 뒤 해석과 적용 범위를 작성한다.'],
    undefined,
    !allComparable || !lessons.length,
  );
  const documents = getProfile(profileId).documents;
  const sections = [logs, results, conclusion];
  return documents ? sections.map((section, i) => ({ ...section, title: documents.report[i + 2] })) : sections;
}

export interface DraftProvider {
  generate(inputs: Research, evidence: Evidence, profileId?: ProfileId): Draft;
}

export const localDraftProvider: DraftProvider = {
  generate(inputs, evidence, profileId = profile.id) {
    if (Object.keys(validateResearch(inputs)).length) throw new Error('연구 기본 정보를 확인해 주세요.');
    const details = inputDescriptions(inputs);
    const subject = tidy(inputs.subject);
    const chosen = lessonModel(subject, inputs.model);
    const tool = toolId(inputs.tool, defaultTool(profileId));
    // The materials contest plans its own four making stages, so practice tasks do not apply.
    const shape = isMaterialsContest(profileId) ? null : planShape(inputs);
    const activities = plannedActivities(inputs);
    const lessonTotal = activities.rows.length;
    const standards = tidy(inputs.standards ?? '');
    const terms = termsParagraph(inputs);
    // The teacher's own method text, kept paragraph by paragraph.
    const method = (inputs.method ?? '')
      .split('\n')
      .map(line => tidy(line))
      .filter(Boolean);
    const band = gradeBandNote(inputs.grade);
    const taskNames = shape ? activities.rows.filter(cells => /^\d-가$/.test(cells[0])).map(cells => cells[1]) : chosen.tasks;
    const flow = `${taskNames.map((name, i) => `${i + 1}) ${name}`).join(', ')}`;
    const design = [
      `대상과 교과: ${details.context}. 단원: ${details.unit}. 운영 기간: ${details.period}.`,
      `관찰한 출발점: ${tidy(inputs.baseline)}`,
      `개선 목표: ${tidy(inputs.goal)}`,
    ];
    // The report is written after the lessons, so the planned period is labelled as the plan.
    const reportContext = `대상과 교과: ${details.context}. 단원: ${details.unit}. 운영 기간(계획): ${details.period}.`;
    const question = `${chosen.name}${objectJosa(chosen.name)} 적용한 ${subject} 수업은 개선 목표와 관련된 학생 수행에 어떤 변화를 가져오는가?`;
    const subQuestions =
      '세부 질문: (1) 실천 과제를 운영하는 동안 학생의 수행과 참여는 어떻게 달라지는가? (2) 사전·사후에 같은 기준을 적용한 과제에서 어떤 차이가 나타나는가?';
    const modelText = `수업 모형: ${chosen.name}. ${chosen.summary.replace(/한다\.$/, '하는 수업이다.')} 실천 과제는 ${flow} 순으로 이어진다.`;
    const scheduleText = shape
      ? `실천 과제 ${shape.tasks}개를 과제마다 ${shape.perTask}차시씩 운영하고, 앞뒤에 사전·사후 확인을 두어 모두 ${lessonTotal}차시로 계획했다.`
      : `${chosen.name}의 단계에 따라 출발점 확인을 포함한 ${lessonTotal}차시로 계획했다.`;
    const plan = [
      row('need', '연구의 필요성', [
        design[1],
        `이 연구는 위 실태를 ${subject} 수업의 구체적인 학습 행동으로 보고, 차시별 수행과 돌아보기 기록을 모아 변화를 살피려 한다.`,
      ]),
      row('question', '연구 목적과 질문', [design[2], `연구 질문: ${question}`, subQuestions]),
      row('design', '연구 대상과 설계', [
        design[0],
        ...(standards ? [`관련 성취기준: ${standards}`] : []),
        modelText,
        ...method,
        ...(band ? [band] : []),
        '학생 실태 진단 → 실천 과제 운영 → 검증과 성찰 순으로 진행할 계획이다.',
        ...(terms ? [terms] : []),
      ]),
      row('schedule', '수업 실천 과제와 일정', [scheduleText], activities),
      row(
        'measure',
        '검증 계획',
        [`검사 도구: ${toolLabels[tool]}. ${toolSentence[tool]}`, '유효 인원과 결측 여부를 기록하고 학생 이름 대신 익명으로 요약한다.'],
        toolTable(tool, chosen, subject),
      ),
      row('expected', '예상 효과', [
        `실천 과제를 거치며 학생들이 다음 목표에 가까운 수행을 보일 것으로 기대한다. ${tidy(inputs.goal)}`,
        '위 내용은 계획 단계의 예상이다. 실제 변화의 크기와 적용 범위는 사후 자료로 확인해 보고서에 쓴다.',
      ]),
    ];
    const references = referenceTable(evidence);
    const report = [
      row('overview', '연구 배경과 목적', [design[1], design[2], `연구 질문: ${question}`, ...backgroundParagraphs(evidence)]),
      row('method', '연구 설계와 방법', [
        reportContext,
        ...(standards ? [`관련 성취기준: ${standards}`] : []),
        `${modelText} 계획과 달라진 활동이 있으면 실제 수업 운영 기록에 그 이유를 함께 적었다.`,
        ...method,
        tool === 'usage'
          ? '검사 도구: 현장 적용 차시마다 자료 사용 관찰표로 학생이 자료를 쓰는 장면을 기록하도록 설계했다.'
          : `검사 도구: 사전·사후에 같은 ${toolLabels[tool]}${instrumentalJosa(toolLabels[tool])} 수행을 비교하도록 설계했다.`,
        ...(terms ? [terms] : []),
      ]),
      ...reportEvidence(evidence, profileId, plannedLessons(plan), inputs.count),
      references
        ? row(
            'appendix',
            '참고 자료와 부록',
            [`본문에서 참고한 문헌은 다음과 같다. 검사 도구(${toolLabels[tool]})와 익명화한 수업 자료는 부록으로 붙인다.`],
            references,
          )
        : row(
            'appendix',
            '참고 자료와 부록',
            ['실제 사용한 문헌과 자료에 저자, 자료명, 발행일과 접근 정보를 입력한다. 익명화한 수업 자료와 검사 도구의 위치를 덧붙인다.'],
            undefined,
            true,
          ),
    ];
    const documents = getProfile(profileId).documents;
    if (documents) {
      plan.forEach((section, i) => {
        section.title = documents.plan[i];
      });
      report.forEach((section, i) => {
        section.title = documents.report[i];
      });
      if (isMaterialsContest(profileId)) {
        plan[3].paragraphs = ['설계, 제작, 현장 적용, 개선·보급의 네 단계로 진행할 계획이다. 단계마다 확인할 항목과 남길 자료를 정했다.'];
        plan[3].table = {
          title: '교육자료 제작 계획',
          headers: ['단계', '제작 과제', '확인 항목', '남길 자료'],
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

/**
 * Keeps the teacher's edited paragraphs in newly generated sections. When the automatic content an
 * edit started from has changed (other inputs, lessons or numbers), the newer automatic text is kept
 * as `review` so the teacher can check figures and interpretation against it.
 */
export function carryEdits(next: Section[], current: Section[]) {
  return next.map(section => {
    const previous = current.find(item => item.id === section.id);
    if (!previous?.edited && !previous?.tableEdited) return section;
    let carried: Section = section;
    if (previous.edited) {
      const now = sectionBasis(section);
      // Edits saved before fingerprints existed have no basis; the current automatic content becomes it.
      const basis = previous.basis ?? now;
      carried = { ...carried, paragraphs: previous.paragraphs, edited: true, basis, ...(previous.ai ? { ai: true } : {}) };
      if (basis !== now) {
        carried.review = section.paragraphs;
        carried.reviewBasis = now;
      }
    }
    if (previous.tableEdited && previous.table) {
      const now = tableBasis(section.table);
      const basis = previous.tableBasis ?? now;
      carried = { ...carried, table: previous.table, tableEdited: true, tableBasis: basis };
      // With no automatic table any more, an empty one tells the teacher the evidence behind it is gone.
      if (basis !== now) carried.tableReview = section.table ?? { ...previous.table, rows: [] };
    }
    return carried;
  });
}

/**
 * Makes the draft again from the inputs and evidence, keeping the teacher's edits. The report's
 * evidence sections follow the plan as kept, so a renamed lesson in an edited schedule stays linked.
 */
export function regenerate(inputs: Research, evidence: Evidence, profileId: ProfileId, previous: Draft | null): Draft {
  const automatic = automaticDraft(inputs, evidence, profileId, previous);
  if (!previous) return automatic;
  return {
    ...automatic,
    plan: carryEdits(automatic.plan, previous.plan),
    report: carryEdits(automatic.report, previous.report),
    ...(previous.summary ? { summary: previous.summary } : {}),
  };
}

/** The automatic draft, before the teacher's edits are carried; report evidence follows the plan as kept. */
export function automaticDraft(inputs: Research, evidence: Evidence, profileId: ProfileId, previous: Draft | null): Draft {
  const generated = localDraftProvider.generate(inputs, evidence, profileId);
  if (!previous) return generated;
  const fresh = reportEvidence(evidence, profileId, plannedLessons(carryEdits(generated.plan, previous.plan)), inputs.count);
  return { ...generated, report: generated.report.map(section => fresh.find(item => item.id === section.id) ?? section) };
}

/** The automatic version of one section of a draft. */
export const automaticSection = (draft: Draft, kind: Kind, id: string, profileId: ProfileId) =>
  automaticDraft(draft.inputs, draft.evidence, profileId, draft)[kind].find(section => section.id === id);

/** Writing instructions that earlier versions put in the body; drafts made then still carry them. */
const legacyPhrases = [
  '아래 차시는 운영안이다',
  '계획 단계에서 정한 과제와 실제로 운영한 내용을 연결한다',
  '등록한 수업 기록과 사전·사후 집계를 함께 검토한다',
  '연구 효과 해석에는 실제 기록과 검증 방법의 검토가 필요하다',
  '아래 표의 세부 내용은 실제 일정에 맞춰 채운다',
  '변화의 크기와 적용 범위는 수업 후 증거를 확인해 서술한다',
];

/** Sections that still hold an earlier version's writing instructions in the body. */
export function legacySections(draft: Draft, profileId: ProfileId) {
  const documents = getProfile(profileId).documents;
  const guides = documents ? [documents.designGuide, documents.actionGuide, documents.evidenceGuide] : [];
  return (['plan', 'report'] as const).flatMap(kind =>
    draft[kind]
      .filter(section =>
        section.paragraphs.some(paragraph => guides.includes(paragraph.trim()) || legacyPhrases.some(phrase => paragraph.includes(phrase))),
      )
      .map(section => ({ kind, id: section.id, title: section.title, edited: Boolean(section.edited) })),
  );
}

/** Marks an edited section as checked against the newer automatic text, keeping the teacher's text. */
export function acceptReview(section: Section): Section {
  if (!section.review && !section.tableReview) return section;
  const { review, tableReview, reviewBasis, ...rest } = section;
  const accepted: Section = { ...rest };
  // Reviews saved before `reviewBasis` existed came from an untouched table, which is still the section's.
  if (review) accepted.basis = reviewBasis ?? sectionBasis({ paragraphs: review, table: section.table });
  if (tableReview) accepted.tableBasis = tableReview.rows.length ? tableBasis(tableReview) : 'none';
  return accepted;
}

/** Sections holding AI text the teacher has not marked as checked, in document order. */
export function aiSections(draft: Draft, kind?: Kind) {
  return (kind ? [kind] : (['plan', 'report'] as const)).flatMap(item =>
    draft[item].filter(section => section.ai).map(section => ({ kind: item, id: section.id, title: section.title })),
  );
}

/**
 * The automatic content a first edit starts from, so later evidence changes can be flagged. A table
 * the teacher changed is not part of it.
 */
export function editBasis(draft: Draft, kind: Kind, item: Section, profileId: ProfileId) {
  if (!item.tableEdited) return sectionBasis(item);
  return sectionBasis({ paragraphs: item.paragraphs, table: automaticSection(draft, kind, item.id, profileId)?.table });
}

/** Edited sections whose evidence changed after the edit, in document order. */
export function sectionsToRecheck(draft: Draft) {
  return (['plan', 'report'] as const).flatMap(kind =>
    draft[kind]
      .filter(section => (section.edited && section.review) || (section.tableEdited && section.tableReview))
      .map(section => ({ kind, id: section.id, title: section.title })),
  );
}

export function updateReport(draft: Draft, evidence: Evidence, profileId: ProfileId = profile.id): Draft {
  const updates = reportEvidence(evidence, profileId, plannedLessons(draft.plan), draft.inputs.count);
  // The background and reference list follow the cited works, which are part of the evidence.
  try {
    const regenerated = localDraftProvider.generate(draft.inputs, evidence, profileId).report;
    updates.push(...regenerated.filter(section => section.id === 'overview' || section.id === 'appendix'));
  } catch {
    // Inputs saved with an older draft that no longer validate keep their background as it is.
  }
  const reconciled = carryEdits(updates, draft.report);
  return {
    ...draft,
    evidence,
    report: draft.report.map(section => {
      const next = reconciled.find(item => item.id === section.id);
      // An unchanged section keeps its object so callers can tell nothing moved.
      return next && JSON.stringify(next) !== JSON.stringify(section) ? next : section;
    }),
  };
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
  return (
    evidence.lessons.some(lesson =>
      Boolean(tidy(lesson.date) || tidy(lesson.activity) || tidy(lesson.observation) || tidy(lesson.note) || lesson.planned),
    ) ||
    Boolean(evidence.photos?.length) ||
    (evidence.references ?? []).some(reference =>
      [reference.author, reference.title, reference.note].some(value => Boolean(tidy(value))),
    ) ||
    evidence.metrics.some(
      metric =>
        [metric.label, metric.before, metric.beforeN, metric.after, metric.afterN, metric.missing].some(value => Boolean(tidy(value))) ||
        metric.sameGroup,
    )
  );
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
      if (!before || JSON.stringify([before.paragraphs, before.table]) !== JSON.stringify([section.paragraphs, section.table]))
        changed.push({ kind, id: section.id, title: section.title });
    });
  }
  // Only the teacher's summary text is stored; the automatic text follows the report sections above.
  if (JSON.stringify(from.summary ?? []) !== JSON.stringify(to.summary ?? []))
    changed.push({ kind: 'report', id: 'summary', title: '요약서' });
  return changed;
}

export const revisionChanged = (project: Project) => project.profileRevision !== getProfile(project.profileId).revision;

type SectionLinks = {
  inputs: readonly (keyof Research)[];
  lessons?: boolean;
  metric?: boolean;
  references?: boolean;
  basis: 'plan' | 'inputs' | 'evidence' | 'teacher';
};
const contextFields = ['subject', 'grade', 'count', 'unit', 'period'] as const;
export const sectionLinks: Record<Kind, Record<string, SectionLinks>> = {
  plan: {
    need: { inputs: ['baseline'], basis: 'plan' },
    question: { inputs: ['goal'], basis: 'plan' },
    design: { inputs: [...contextFields, 'model', 'standards', 'terms'], basis: 'plan' },
    schedule: { inputs: ['subject', 'model', 'tasks', 'perTask', 'unit', 'period'], basis: 'plan' },
    measure: { inputs: ['goal', 'tool'], basis: 'plan' },
    expected: { inputs: ['goal'], basis: 'plan' },
  },
  report: {
    overview: { inputs: ['baseline', 'goal'], references: true, basis: 'inputs' },
    method: { inputs: [...contextFields, 'model', 'tool', 'standards'], basis: 'inputs' },
    practice: { inputs: [], lessons: true, basis: 'evidence' },
    results: { inputs: [], metric: true, basis: 'evidence' },
    conclusion: { inputs: [], lessons: true, metric: true, basis: 'evidence' },
    appendix: { inputs: [], references: true, basis: 'teacher' },
  },
};

export const missingGuides: Record<string, string> = {
  practice: '실행 기록에 실행일, 수업 활동, 관찰 내용을 입력한 뒤 보고서에 반영합니다.',
  results: '측정 지표, 단위, 사전·사후 값과 유효 인원을 입력하고 같은 학생을 비교했는지 확인합니다.',
  conclusion: '실행 기록과 비교 가능한 사전·사후 집계가 모두 있어야 결론 문안을 만듭니다.',
  appendix: '실행·근거 입력의 참고문헌에 실제로 사용한 문헌을 적으면 목록을 만듭니다. 익명화한 수업 자료의 위치는 직접 덧붙입니다.',
};

export const researchFieldLabels: Record<keyof Research, string> = {
  title: '연구 제목',
  subject: '교과·영역',
  grade: '학년',
  count: '인원',
  baseline: '학생 실태',
  goal: '개선 목표',
  unit: '단원',
  period: '운영 기간',
  model: '수업 모형',
  tasks: '실천 과제 수',
  perTask: '과제별 차시',
  standards: '관련 성취기준',
  terms: '용어 정의',
  tool: '검사 도구',
  method: '연구 방법·절차',
};

/** An input as the teacher reads it: model and tool ids become their names. */
export function inputDisplay(inputs: Research, key: keyof Research) {
  const value = (inputs[key] ?? '').trim();
  if (key === 'grade') return value ? `초등 ${value}학년` : '';
  if (key === 'model') return lessonModel(inputs.subject, value).name;
  if (key === 'tool') return value ? toolLabels[toolId(value)] : '대회 기본 도구';
  if (key === 'tasks') return value ? `${value}개` : '기본 4차시 운영안';
  if (key === 'perTask') return planShape(inputs) ? `${planShape(inputs)!.perTask}차시` : '';
  return value;
}

/** Paragraph-level comparison of the sections that differ between an older draft and the current one. */
export function sectionDiffs(from: Draft, to: Draft) {
  const text = (section?: Section) =>
    section
      ? [
          ...section.paragraphs.filter(item => item.trim()),
          ...(section.table
            ? [`[표] ${section.table.title} · ${section.table.rows.length}행`, ...section.table.rows.map(cells => cells.join(' | '))]
            : []),
        ]
      : [];
  return changedSections(from, to).map(change => {
    const summaryText = (draft: Draft) =>
      (draft.summary ?? []).map((item, index) => (item === null ? `${index + 1}. (자동 문안)` : `${index + 1}. ${item}`));
    const before = change.id === 'summary' ? summaryText(from) : text(from[change.kind].find(item => item.id === change.id));
    const after = change.id === 'summary' ? summaryText(to) : text(to[change.kind].find(item => item.id === change.id));
    return {
      ...change,
      before: before.map(line => ({ line, changed: !after.includes(line) })),
      after: after.map(line => ({ line, changed: !before.includes(line) })),
    };
  });
}

/** What the project list calls a project. */
export function projectName(project: Pick<Project, 'name' | 'inputs'>) {
  if (tidy(project.name)) return tidy(project.name);
  if (tidy(project.inputs.title)) return tidy(project.inputs.title);
  return tidy(project.inputs.subject)
    ? `${project.inputs.grade ? `${project.inputs.grade}학년 ` : ''}${tidy(project.inputs.subject)} 연구`
    : '새 프로젝트';
}

/** One line for a contest card: the furthest progress among its projects and how many there are. */
export function contestProgress(list: readonly { project: Project }[]) {
  const states = list.map(item => projectProgress(item.project)).filter(Boolean);
  const best = states.includes('초안 있음') ? '초안 있음' : (states[0] ?? '');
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
  const minutes = stats.firstDraftAt
    ? Math.max(0, Math.round((Date.parse(stats.firstDraftAt) - Date.parse(stats.startedAt)) / 60_000))
    : null;
  const draft =
    minutes === null
      ? '첫 초안 전'
      : minutes < 1
        ? '첫 초안까지 1분 이내'
        : minutes < 120
          ? `첫 초안까지 ${minutes}분`
          : `첫 초안까지 ${Math.round(minutes / 60)}시간`;
  const exported = (['plan', 'report'] as const).filter(kind => stats.exported?.[kind]).map(kind => labels[kind]);
  return `${draft} · ${exported.length ? `${exported.join('·')} 출력함` : '아직 출력 전'}`;
}
