import { researchFieldLabels, type Draft, type Evidence, type Kind, type Research } from './research';
import { scanText, type FindingLevel } from './identity';

export { scanText, type FindingLevel };

export type Finding = {
  type: string;
  level: FindingLevel;
  match: string;
  where: string;
  /** Where the teacher can fix the text. */
  target: { step: 'setup' } | { step: 'evidence' } | { step: 'draft'; kind: Kind; sectionId: string };
};

/** Identifies a finding for the teacher's ‘not identifying’ mark; the same wording anywhere shares it. */
export const findingKey = (finding: Pick<Finding, 'type' | 'match'>) => `${finding.type}|${finding.match}`;

const scannedInputs: (keyof Research)[] = ['title', 'subject', 'baseline', 'goal', 'unit', 'period', 'standards', 'terms', 'method'];

/** Looks for identifying details in every text the teacher can export. Matches are hints, not verdicts. */
export function scanProject(inputs: Research, evidence: Evidence, draft: Draft | null, labels: Record<Kind, string>): Finding[] {
  const findings: Finding[] = [];
  const seen = new Set<string>();
  const add = (text: string, where: string, target: Finding['target']) => {
    for (const item of scanText(text)) {
      const key = `${item.type}|${item.match}|${where}`;
      if (seen.has(key)) continue;
      seen.add(key);
      findings.push({ ...item, where, target });
    }
  };
  for (const key of scannedInputs) add(inputs[key] ?? '', `연구 정보 · ${researchFieldLabels[key]}`, { step: 'setup' });
  evidence.lessons.forEach((lesson, index) =>
    add([lesson.activity, lesson.observation, lesson.note].join('\n'), `실행 기록 ${index + 1}`, { step: 'evidence' }),
  );
  evidence.metrics.forEach((metric, index) =>
    add([metric.label, metric.missing].join('\n'), `사전·사후 집계 ${index + 1}`, { step: 'evidence' }),
  );
  (evidence.references ?? []).forEach((reference, index) =>
    add([reference.title, reference.source, reference.note].join('\n'), `참고문헌 ${index + 1}`, { step: 'evidence' }),
  );
  (evidence.photos ?? []).forEach((photo, index) => add(photo.caption, `수업 사진 ${index + 1} 설명`, { step: 'evidence' }));
  if (draft) {
    for (const kind of ['plan', 'report'] as const) {
      draft[kind].forEach((section, index) => {
        const tableText = section.table ? [section.table.title, ...section.table.rows.flat()].join('\n') : '';
        add([section.title, ...section.paragraphs, tableText].join('\n'), `${labels[kind]} · ${index + 1}. ${section.title}`, {
          step: 'draft',
          kind,
          sectionId: section.id,
        });
      });
    }
  }
  return findings.sort((a, b) => (a.level === b.level ? 0 : a.level === 'high' ? -1 : 1));
}
