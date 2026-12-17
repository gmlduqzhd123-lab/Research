import type { ContestProfile } from './competition';
import { scanText } from './identity';
import { exportablePhotos } from './photos';
import { localToday, metricStats, pageEstimate, plannedLessons, reportCharts, type Kind, type Project } from './research';

/**
 * What the teacher did with Claude's suggestions, newest last. Only actions and section titles are
 * kept, never the text, so the record can stand in a backup or a usage file.
 */
export type AiLogEntry = { at: string; action: 'applied' | 'confirmed' | 'discarded'; target: string };
export const aiLogLimit = 200;
export const aiActions: AiLogEntry['action'][] = ['applied', 'confirmed', 'discarded'];

export function logAi(project: Project, entries: readonly Omit<AiLogEntry, 'at'>[], at = new Date().toISOString()): Project {
  if (!entries.length) return project;
  return { ...project, aiLog: [...(project.aiLog ?? []), ...entries.map(entry => ({ ...entry, at }))].slice(-aiLogLimit) };
}

/** The section as the log names it, e.g. “보고서 · 실제 수업 운영”. */
export const aiTarget = (labels: Record<Kind, string>, kind: Kind, title: string) => `${labels[kind]} · ${title}`;

/**
 * Counts for the AI use statement. A section counts once however often suggestions came in; its last
 * action says whether the teacher kept and checked it or put it back.
 */
export function aiUse(log: readonly AiLogEntry[] = []) {
  const last = new Map<string, AiLogEntry['action']>();
  let captions = 0;
  for (const entry of log) {
    const caption = /^사진 설명 (\d+)건$/.exec(entry.target);
    if (caption) {
      if (entry.action === 'applied') captions += Number(caption[1]);
      continue;
    }
    if (/^검토 의견 \d+건$/.test(entry.target)) continue;
    last.set(entry.target, entry.action);
  }
  const of = (action: AiLogEntry['action']) => [...last].filter(([, value]) => value === action).map(([target]) => target);
  return {
    confirmed: of('confirmed'),
    pending: of('applied'),
    discarded: of('discarded'),
    captions,
    first: log[0]?.at.slice(0, 10) ?? '',
    last: log.at(-1)?.at.slice(0, 10) ?? '',
  };
}

/** “보고서의 ‘실제 수업 운영’·‘결론’ 절”: targets grouped by document, in the order first met. */
function sectionList(targets: readonly string[]) {
  const groups = new Map<string, string[]>();
  for (const target of targets) {
    const [doc, ...rest] = target.split(' · ');
    groups.set(doc, [...(groups.get(doc) ?? []), rest.join(' · ')]);
  }
  return [...groups].map(([doc, titles]) => `${doc}의 ${titles.map(title => `‘${title}’`).join('·')} 절`).join(', ');
}

/**
 * A plain statement of how generative AI was used, from the log only: the sections the teacher kept
 * after checking them and the photo captions taken. The teacher adapts it to the contest's wording.
 */
export function aiStatement(log: readonly AiLogEntry[] = []) {
  const use = aiUse(log);
  const parts = [
    use.confirmed.length ? `${sectionList(use.confirmed)} 문장 다듬기` : '',
    use.captions ? `수업 사진 설명 ${use.captions}건` : '',
  ].filter(Boolean);
  if (!parts.length) return '';
  const period = `${use.first}${use.last !== use.first ? `~${use.last}` : ''}`;
  return `연구 주제 설정, 수업 실행, 자료 수집과 분석은 연구자가 직접 수행했다. 생성형 AI(Claude)는 ${parts.join('와 ')}에 참고로 활용했으며(${period}), 반영한 문장은 연구자가 실행 기록·집계와 대조해 확인하고 고쳐 썼다.`;
}

/** One manual item of the final check: done outside the app, so the teacher ticks it. */
export type FinalCheck = { id: string; label: string; note?: string; official?: boolean };

/**
 * The last things to do before sending the files, which the app cannot see: the page count in 한글,
 * the official forms, file details, consent forms and the contest's own submission rules.
 */
export function finalChecks(profile: ContestProfile, project: Project): FinalCheck[] {
  const draft = project.draft;
  const pages = draft ? pageEstimate(profile, draft) : null;
  const photos = draft ? exportablePhotos(draft.evidence).length : 0;
  const tested =
    project.evidence.metrics.some(metric => metricStats(metric)) ||
    (draft ? reportCharts(draft.evidence, draft.inputs.count).length > 0 : false);
  const checks: FinalCheck[] = [
    {
      id: 'pages',
      label: '한글에서 최종 쪽수를 확인했습니다.',
      note: pages ? `${pages.basis} · 앱 추정 약 ${pages.estimate}쪽` : '대회가 정한 분량 기준을 공문에서 확인해 주세요.',
    },
    ...(profile.exportChecks ?? []).map(item => ({ id: `official:${item.slice(0, 60)}`, label: item, official: true })),
    { id: 'author', label: '한글 [파일] → [문서 정보]의 작성자·회사 이름을 지웠습니다.' },
    { id: 'identity', label: '한글에서 넣은 그림·첨부 자료·머리말에 학교명·학생 이름·얼굴이 없습니다.' },
    {
      id: 'numbers',
      label: '보고서의 숫자를 원자료와 대조했습니다.',
      note: tested
        ? '집계·검정 결과·그래프가 원래 점수표와 맞는지 확인해 주세요.'
        : '표의 집계와 유효 인원이 원래 기록과 맞는지 확인해 주세요.',
    },
    ...(photos
      ? [
          {
            id: 'consent',
            label: '사진에 나온 학생의 초상권·사진 사용 동의서를 학교 절차대로 보관했습니다.',
            note: `보고서에 넣은 사진 ${photos}장`,
          },
        ]
      : []),
    {
      id: 'ai',
      label: '생성형 AI 활용 여부를 대회 조건에 맞게 밝혔습니다.',
      note: project.aiLog?.length
        ? '아래 ‘AI 활용 기록’의 문장을 참고해 대회가 정한 곳에 적어 주세요.'
        : 'AI를 쓰지 않았다면 대회가 요구하는 확인서만 챙기면 됩니다.',
    },
    {
      id: 'rules',
      label: '제출 기한·제출처·파일 이름 규칙을 공문에서 확인했습니다.',
      note: project.deadline ? `입력한 마감일 ${formatDay(project.deadline)}` : undefined,
    },
    { id: 'keep', label: '제출한 최종 한글 파일과 앱 백업(JSON)을 함께 보관했습니다.' },
  ];
  return checks;
}

export const checkLimit = 40;

/** Ticked items that still exist; an official item whose wording changed comes back unticked. */
export function finalProgress(checks: readonly FinalCheck[], done: readonly string[] = []) {
  const ticked = checks.filter(item => done.includes(item.id)).length;
  return { ticked, total: checks.length, complete: ticked === checks.length };
}

const formatDay = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return `${y}. ${m}. ${d}.`;
};
const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86_400_000;
export const isDay = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

export type ScheduleItem = { date: string; label: string; kind: 'lesson' | 'skipped' | 'measure' | 'deadline'; past: boolean };

/**
 * The research year at a glance: recorded lessons and measurement days in date order, the deadline the
 * teacher entered, and the next few things to do. No official date is assumed; dates come from the
 * teacher's own records.
 */
export function researchSchedule(project: Project, today = localToday()) {
  const planned = project.draft ? plannedLessons(project.draft.plan) : [];
  const lessons = project.evidence.lessons;
  const items: ScheduleItem[] = [];
  for (const lesson of lessons) {
    if (!isDay(lesson.date)) continue;
    const what = lesson.planned || lesson.activity.trim() || '수업';
    items.push({
      date: lesson.date,
      label:
        lesson.status === 'skipped'
          ? `${what} · 실행하지 못함`
          : `${what}${lesson.planned && lesson.activity.trim() ? ` · ${lesson.activity.trim()}` : ''}`,
      kind: lesson.status === 'skipped' ? 'skipped' : 'lesson',
      past: lesson.date <= today,
    });
  }
  for (const metric of project.evidence.metrics) {
    const label = metric.label.trim() || '지표';
    if (isDay(metric.beforeDate))
      items.push({ date: metric.beforeDate, label: `사전 측정 · ${label}`, kind: 'measure', past: metric.beforeDate <= today });
    if (isDay(metric.afterDate))
      items.push({ date: metric.afterDate, label: `사후 측정 · ${label}`, kind: 'measure', past: metric.afterDate <= today });
  }
  const deadline = isDay(project.deadline) ? project.deadline : '';
  if (deadline) items.push({ date: deadline, label: '제출 마감(직접 입력)', kind: 'deadline', past: deadline < today });
  items.sort((a, b) => a.date.localeCompare(b.date) || (a.kind === 'deadline' ? 1 : 0) - (b.kind === 'deadline' ? 1 : 0));

  const recorded = planned.filter(item => lessons.some(lesson => lesson.planned === item));
  const unrecorded = planned.filter(item => !recorded.includes(item));
  const next: string[] = [];
  if (!project.draft) next.push('연구 정보를 넣고 초안을 만들어 차시 계획을 세우기');
  if (unrecorded.length)
    next.push(`${unrecorded[0]} 실행 기록 남기기${unrecorded.length > 1 ? ` (남은 계획 차시 ${unrecorded.length}개)` : ''}`);
  const metrics = project.evidence.metrics.filter(metric => metric.label.trim());
  if (project.draft && !metrics.length) next.push('사전·사후로 비교할 지표를 등록하고 사전 측정하기');
  const noAfter = metrics.find(metric => metric.before.trim() && !metric.after.trim());
  if (noAfter) next.push(`‘${noAfter.label.trim()}’ 사후 측정 결과 입력하기`);
  if (!deadline) next.push('대회 공문에서 제출 마감일을 확인해 적기');
  if (project.draft && !project.stats?.exported?.report) next.push('보고서를 내려받아 한글에서 마무리하기');
  const daysLeft = deadline ? dayNumber(deadline) - dayNumber(today) : null;
  return { items, next: next.slice(0, 4), deadline, daysLeft, planned: planned.length, recorded: recorded.length };
}

/** “D-12”, “오늘 마감”, “마감 3일 지남”. */
export const dDay = (days: number) => (days > 0 ? `D-${days}` : days === 0 ? '오늘 마감' : `마감 ${-days}일 지남`);

export const feedbackLimit = 1000;

/**
 * An anonymous usage file the teacher may send to the app's maker: counts, days and steps reached,
 * never the research text, names or scores. The teacher's own comment is added only if written,
 * and only when it shows no identifying details.
 */
export function usageReport(profile: ContestProfile, project: Project, feedback: string, now = new Date().toISOString()) {
  const comment = feedback.trim().slice(0, feedbackLimit);
  const found = scanText(comment).filter(item => item.level === 'high' || item.type !== '지역명');
  if (found.length)
    throw new Error(
      `의견에 식별 정보로 보이는 표현이 있습니다(${found
        .slice(0, 3)
        .map(item => item.match)
        .join(', ')}). 지우고 다시 내려받아 주세요.`,
    );
  const draft = project.draft;
  const stats = project.stats ?? {};
  const day = (value?: string) => value?.slice(0, 10) ?? null;
  const minutes =
    stats.startedAt && stats.firstDraftAt
      ? Math.max(0, Math.round((Date.parse(stats.firstDraftAt) - Date.parse(stats.startedAt)) / 60_000))
      : null;
  const sections = draft ? [...draft.plan, ...draft.report] : [];
  const checks = finalChecks(profile, project);
  const ai = aiUse(project.aiLog);
  const pages = draft ? pageEstimate(profile, draft) : null;
  return {
    format: 'research-studio-usage',
    version: 1,
    createdOn: now.slice(0, 10),
    contest: profile.id,
    steps: {
      startedOn: day(stats.startedAt),
      firstDraftOn: day(stats.firstDraftAt),
      planExportedOn: day(stats.exported?.plan),
      reportExportedOn: day(stats.exported?.report),
      minutesToFirstDraft: minutes,
    },
    counts: {
      plannedLessons: draft ? plannedLessons(draft.plan).length : 0,
      lessons: project.evidence.lessons.length,
      metrics: project.evidence.metrics.length,
      testedMetrics: project.evidence.metrics.filter(metric => metricStats(metric)).length,
      charts: draft ? reportCharts(draft.evidence, draft.inputs.count).length : 0,
      photos: draft ? exportablePhotos(draft.evidence).length : 0,
      references: project.evidence.references?.length ?? 0,
      versions: project.history.length,
      editedSections: sections.filter(section => section.edited).length,
      sections: sections.length,
      peerReviews: project.reviews?.length ?? 0,
      aiSectionsConfirmed: ai.confirmed.length,
      aiSectionsPending: ai.pending.length,
      aiSectionsDiscarded: ai.discarded.length,
      finalChecks: finalProgress(checks, project.checks).ticked,
      finalCheckItems: checks.length,
    },
    reportPages: pages ? { estimate: pages.estimate, limit: pages.pages } : null,
    deadlineSet: Boolean(project.deadline),
    feedback: comment,
  };
}
