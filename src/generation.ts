import { getProfile } from './competition';
import { findingKey, scanText } from './privacy';
import { researchFieldLabels, type Draft, type Kind, type Project, type Research, type Section } from './research';

/**
 * Groundwork for a server that writes draft sections with a language model (PRD 7). No server is
 * configured yet: the provider, sign-in for invited teachers and the monthly cost cap are still to be
 * decided, and the model key will live only on that server. This module fixes what the app would send
 * and how it checks what comes back, so the contract does not depend on the provider.
 */

/** Only these inputs may leave the browser; the project name, backups and comments never do. */
const sentInputs: (keyof Research)[] = ['subject', 'grade', 'count', 'baseline', 'goal', 'unit', 'period'];

export type GenerationRequest = {
  version: 1;
  profileId: string;
  profileRevision: string;
  kind: Kind;
  sections: string[];
  inputs: Partial<Research>;
  /** Lessons and metrics as summaries; observations stay out unless the teacher wrote them without identifying details. */
  lessons: { planned: string; status: string; activity: string; observation: string }[];
  metrics: { label: string; unit: string; before: string; after: string; n: string; comparable: boolean }[];
};

export type GenerationBlock = { field: string; match: string; type: string };

/**
 * The anonymised request for some sections, or the reasons it may not be sent. Any certain identifying
 * detail, and any caution the teacher has not marked as not identifying, blocks the request.
 */
export function generationRequest(
  project: Project,
  kind: Kind,
  sections: string[],
): { request: GenerationRequest } | { blocked: GenerationBlock[] } {
  const inputs = Object.fromEntries(sentInputs.map(key => [key, (project.inputs[key] ?? '').trim()])) as Partial<Research>;
  const lessons = project.evidence.lessons.map(lesson => ({
    planned: lesson.planned,
    status: lesson.status,
    activity: lesson.activity.trim(),
    observation: lesson.observation.trim(),
  }));
  const metrics = project.evidence.metrics
    .filter(metric => metric.label.trim())
    .map(metric => ({
      label: metric.label.trim(),
      unit: metric.unit.trim(),
      before: metric.before,
      after: metric.after,
      n: metric.beforeN === metric.afterN ? metric.beforeN : '',
      comparable: metric.sameGroup && metric.beforeN === metric.afterN,
    }));
  const blocked: GenerationBlock[] = [];
  const check = (field: string, text: string) => {
    for (const item of scanText(text)) {
      if (item.level === 'caution' && project.ignoredFindings.includes(findingKey(item))) continue;
      blocked.push({ field, match: item.match, type: item.type });
    }
  };
  for (const key of sentInputs) check(researchFieldLabels[key], inputs[key] ?? '');
  lessons.forEach((lesson, index) => {
    check(`실행 기록 ${index + 1}`, lesson.activity);
    check(`실행 기록 ${index + 1} 관찰`, lesson.observation);
  });
  metrics.forEach((metric, index) => check(`지표 ${index + 1}`, metric.label));
  if (blocked.length) return { blocked };
  return {
    request: {
      version: 1,
      profileId: project.profileId,
      profileRevision: getProfile(project.profileId).revision,
      kind,
      sections,
      inputs,
      lessons,
      metrics,
    },
  };
}

const shortText = (value: unknown, max = 4000): value is string => typeof value === 'string' && value.length <= max;

/**
 * Checks a server's answer and puts the new sections into the draft. Unknown sections, malformed text
 * and sections the teacher edited are left as they are.
 */
export function applyGenerated(draft: Draft, kind: Kind, response: unknown): { draft: Draft; applied: string[]; skipped: string[] } {
  const items =
    response && typeof response === 'object' && Array.isArray((response as { sections?: unknown }).sections)
      ? (response as { sections: unknown[] }).sections
      : null;
  if (!items) throw new Error('생성 결과의 형식을 확인할 수 없습니다.');
  const applied: string[] = [];
  const skipped: string[] = [];
  const next: Section[] = draft[kind].map(section => {
    const item = items.find(entry => entry && typeof entry === 'object' && (entry as { id?: unknown }).id === section.id) as
      { paragraphs?: unknown } | undefined;
    if (!item) return section;
    const paragraphs = item.paragraphs;
    if (
      !Array.isArray(paragraphs) ||
      !paragraphs.length ||
      paragraphs.length > 50 ||
      !paragraphs.every(text => shortText(text) && text.trim())
    ) {
      skipped.push(section.id);
      return section;
    }
    if (section.edited) {
      skipped.push(section.id);
      return section;
    }
    applied.push(section.id);
    // Generated text is a starting point like the template text; the table stays the one built from records.
    return { ...section, paragraphs: paragraphs.map(text => (text as string).trim()) };
  });
  return { draft: { ...draft, [kind]: next }, applied, skipped };
}
