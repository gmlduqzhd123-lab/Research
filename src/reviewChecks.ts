/** The automatic checks shown before export, per review criterion. */
import { planPhrases } from './wording';
import { type Kind, type Draft, tidy } from './model';
import { recordedLessons, lessonComplete } from './lessons';
import { metricsComparable } from './metrics';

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
        if (!found.some(item => item.sectionId === section.id && item.match === match))
          found.push({ sectionId: section.id, title: section.title, match });
      }
    }
  }
  return found;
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

/** Plan and report sections that each review criterion points to. */
export const criterionSections: Record<string, readonly [string, string]> = {
  practice: ['schedule', 'practice'],
  method: ['measure', 'results'],
  originality: ['question', 'overview'],
  sources: ['design', 'appendix'],
  transfer: ['expected', 'conclusion'],
  purpose: ['question', 'overview'],
  production: ['design', 'method'],
  content: ['design', 'method'],
  theme: ['question', 'overview'],
};

export type CriterionLike = { id: string; reportSection?: string };

export function criterionTargets(item: CriterionLike) {
  const sections = criterionSections[item.id];
  return { plan: sections?.[0], report: item.reportSection ?? sections?.[1] };
}

export function criteriaForSection<T extends CriterionLike>(criteria: readonly T[], kind: Kind, sectionId: string) {
  return criteria.filter(item => criterionTargets(item)[kind] === sectionId);
}

export const reviewDone = (status: string) => status === '기록 입력됨' || status === '비교 조건 입력됨';

export type ReviewExtras = {
  identityFindings?: number;
  planPhrases?: number;
  summaryIssue?: boolean;
  dateIssues?: number;
  recheck?: number;
  aiPending?: boolean;
  legacy?: number;
  /** Sections holding AI text the teacher has not checked. */
  aiText?: number;
};

export function reviewSummary(criteria: readonly CriterionLike[], draft: Draft, extras: ReviewExtras = {}) {
  const {
    identityFindings = 0,
    planPhrases: planPhrasesFound = 0,
    summaryIssue = false,
    dateIssues = 0,
    recheck = 0,
    aiPending = false,
    legacy = 0,
    aiText = 0,
  } = extras;
  const statuses: Record<string, string> = commonReviewStatuses(draft);
  // The identity check stays manual unless the automatic scan found something to fix.
  const list = [
    ...criteria.map(item => statuses[item.id] ?? '직접 확인'),
    identityFindings ? '보완 필요' : '직접 확인',
    ...(planPhrasesFound ? ['보완 필요'] : []),
    ...(summaryIssue ? ['보완 필요'] : []),
    ...(dateIssues ? ['보완 필요'] : []),
    ...(recheck ? ['보완 필요'] : []),
    ...(legacy ? ['보완 필요'] : []),
    ...(aiText ? ['보완 필요'] : []),
    ...(aiPending ? ['직접 확인'] : []),
  ];
  return {
    attention: list.filter(status => status === '보완 필요').length,
    manual: list.filter(status => status === '직접 확인').length,
    done: list.filter(reviewDone).length,
  };
}
