/** Page estimates and the contest summary sheet. */
import { getProfile, isMaterialsContest, type ContestProfile, type ProfileId } from './competition';
import { exportablePhotos, figureLines } from './photos';
import { type Section, type Draft, researchTitle } from './model';
import { chartLines, reportCharts } from './metrics';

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
  return Math.max(0.1, Math.round((total / pageModel.linesPerPage) * 10) / 10);
}

/** Estimated pages against the contest's page limit, when the official guide gives one. */
export function pageEstimate(profile: Pick<ContestProfile, 'pageLimit'>, draft: Draft) {
  const limit = profile.pageLimit;
  if (!limit) return null;
  const sections = draft[limit.kind].filter(section => limit.appendix || section.id !== 'appendix');
  // Photos go only in the report, each with its caption.
  const figures =
    limit.kind === 'report'
      ? exportablePhotos(draft.evidence).reduce((sum, photo) => sum + figureLines(photo), 0) +
        reportCharts(draft.evidence, draft.inputs.count).length * chartLines
      : 0;
  return { ...limit, estimate: Math.round((estimatePages(sections) + figures / pageModel.linesPerPage) * 10) / 10 };
}

export const materialsSummary = ['제작목적', '적용대상 및 교과', '자료의 구성내용', '자료의 사용방법 및 교육적 효과'] as const;

export const digitalSummary = ['연구 배경 및 목적', '연구 방법', '연구 내용', '연구 결과', '결론 및 일반화'] as const;

export const kftaSummary = ['연구의 필요성 및 목적', '연구 대상 및 기간', '실행 내용', '검증 방법 및 결과', '결론 및 제언'] as const;

/** Summary headings for contests whose report carries a summary page, otherwise null. */
export function summaryHeadings(profileId: ProfileId): readonly string[] | null {
  const contest = getProfile(profileId);
  if (!contest.documents?.summaryLabel) return null;
  return (
    contest.documents.summaryHeadings ??
    (isMaterialsContest(profileId) ? materialsSummary : contest.layout === 'digital' ? digitalSummary : kftaSummary)
  );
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
  const values = isMaterialsContest(profileId)
    ? [
        bodyStart,
        draft.report[1].paragraphs[0],
        '주자료·보조자료별 자료명과 수량 입력 필요',
        `${draft.report[2].paragraphs[0]} ${reportedResult}`,
      ]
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
  const estimate = estimatePages([
    { id: 'summary', title: '요약서', paragraphs: [researchTitle(draft.inputs)] },
    ...items.map((item, index) => ({ id: `s${index}`, title: item.heading, paragraphs: item.text.split('\n') })),
  ]);
  const pending = items.filter(item => !item.text.trim() || /입력 필요|확정 필요/.test(item.text)).map(item => item.heading);
  return { items, limit, estimate, pending, over: Boolean(limit && estimate > limit.pages) };
}
