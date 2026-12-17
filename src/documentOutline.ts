import { documentLabels, getProfile, isMaterialsContest, type ProfileId } from './competition';
import { chartSize, reportCharts, researchTitle, summaryItems, type DataTable, type Draft, type Kind } from './research';
import { exportablePhotos, figureCaption, figureSize } from './photos';

export type Marker =
  | 'STUDIO_KIND'
  | 'STUDIO_TITLE'
  | 'STUDIO_META'
  | 'STUDIO_NOTICE'
  | 'STUDIO_HEADING'
  | 'STUDIO_SUBHEAD'
  | 'STUDIO_BODY'
  | 'STUDIO_TOC_HEADER'
  | 'STUDIO_TOC_LINE'
  | 'STUDIO_FIGURE';

/**
 * One paragraph or table of an exported document. `preview` is the text the HWPX preview gets for
 * the paragraph: the paragraph's own text by default, `false` for none.
 */
export type Block =
  | { type: 'line'; marker: Marker; text: string; pageBreak?: boolean; preview?: string | false }
  | { type: 'table'; table: DataTable }
  /** A classroom photo, `width` and `height` in millimetres as printed, with its caption below. */
  | { type: 'image'; id: string; caption: string; width: number; height: number };

/**
 * The order and wording of everything in a plan or report: cover lines, the summary, the contents,
 * the review criteria and the body. The HWPX writer and the print preview both draw from this.
 */
export function documentOutline(draft: Draft, kind: Kind, id: ProfileId) {
  const profile = getProfile(id);
  const labels = documentLabels(profile);
  const layout = kind === 'report' ? profile.layout : undefined;
  const title = researchTitle(draft.inputs);
  const sections = draft[kind];
  const meta = `${profile.edition} / 초등 ${draft.inputs.grade}학년 / ${draft.inputs.subject.trim()} / ${draft.inputs.count ? `${draft.inputs.count}명` : '인원 미정'}`;
  const blocks: Block[] = [];
  const line = (marker: Marker, text: string, pageBreak = false, preview?: string | false) => {
    blocks.push({ type: 'line', marker, text, ...(pageBreak ? { pageBreak } : {}), ...(preview !== undefined ? { preview } : {}) });
  };
  const sectionLabel = (index: number) => {
    if (layout === 'digital') return index < 5 ? `${['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ'][index]}. ${sections[index].title}` : sections[index].title;
    return `${index + 1}. ${sections[index].title}`;
  };

  line('STUDIO_KIND', layout ? `${profile.title} ${labels[kind]}` : labels[kind], false, labels[kind]);
  line('STUDIO_TITLE', title);
  line('STUDIO_META', meta);
  line('STUDIO_NOTICE', profile.submissionStatus);

  const summaryLabel = kind === 'report' ? profile.documents?.summaryLabel : undefined;
  if (summaryLabel) {
    if (layout === 'digital')
      line(
        'STUDIO_META',
        `출품분과 · 디지털 교수·학습 / 적용교과 · ${draft.inputs.subject.trim()} / 연구대상 · 초등 ${draft.inputs.grade}학년`,
      );
    if (layout === 'kfta')
      line('STUDIO_META', `출품 ${isMaterialsContest(id) ? '분야' : '분과'} · ${draft.inputs.subject.trim()} (공식 분류명 확인)`);
    if (layout === 'kfta') line('STUDIO_NOTICE', '공식 겉표지에 기명 정보 기입');
    if (isMaterialsContest(id)) line('STUDIO_NOTICE', '고유번호 확인 · 작품 사진 삽입');
    line('STUDIO_HEADING', summaryLabel, true);
    line('STUDIO_META', title);
    // The same items the app shows in the summary editor: the teacher's text or the automatic text.
    for (const [index, item] of (summaryItems(draft, id) ?? []).entries()) {
      line(layout === 'digital' ? 'STUDIO_HEADING' : 'STUDIO_SUBHEAD', `${index + 1}. ${item.heading}`);
      const parts = item.text
        .split('\n')
        .map(part => part.trim())
        .filter(Boolean);
      for (const part of parts.length ? parts : ['연구 내용 입력 필요']) line('STUDIO_BODY', part);
    }
  }
  line('STUDIO_TOC_HEADER', '차례', Boolean(summaryLabel));
  sections.forEach((_, index) => line('STUDIO_TOC_LINE', sectionLabel(index)));
  line('STUDIO_TOC_HEADER', profile.review.title);
  for (const item of profile.review.criteria)
    line('STUDIO_TOC_LINE', `${item.title}${item.points ? `(${item.points}점)` : ''} · ${item[kind]}`);
  line('STUDIO_META', profile.review.citation);
  if (profile.exportChecks) {
    line('STUDIO_TOC_HEADER', '본선 제출 준비');
    for (const check of profile.exportChecks) line('STUDIO_TOC_LINE', check);
  }
  if (profile.documents) line('STUDIO_NOTICE', profile.documents.notes);

  sections.forEach((section, index) => {
    if (index === 0 && layout === 'digital') line('STUDIO_TITLE', title, true);
    line('STUDIO_HEADING', sectionLabel(index), index === 0 && layout !== 'digital');
    if (section.missing) line('STUDIO_NOTICE', '보완 필요', false, false);
    if (section.edited)
      line(
        'STUDIO_NOTICE',
        section.review ? '교사 편집 문안 · 근거가 바뀜, 숫자와 해석 재확인 필요' : '교사 편집 문안 · 근거 직접 확인',
        false,
        false,
      );
    for (const paragraph of section.paragraphs) {
      // A paragraph with line breaks becomes several paragraphs; the preview keeps it whole.
      paragraph.split('\n').forEach((part, i) => line('STUDIO_BODY', part || ' ', false, i === 0 ? paragraph : false));
    }
    if (section.table && section.tableEdited)
      line(
        'STUDIO_NOTICE',
        section.tableReview ? '교사 수정 표 · 근거가 바뀜, 숫자와 차시 재확인 필요' : '교사 수정 표 · 근거 직접 확인',
        false,
        false,
      );
    if (section.table) blocks.push({ type: 'table', table: section.table });
    // Photos follow the lesson log of the report, in lesson order.
    if (kind === 'report' && section.id === 'practice') {
      exportablePhotos(draft.evidence).forEach((photo, index) =>
        blocks.push({
          type: 'image',
          id: photo.id,
          caption: figureCaption(photo, index + 1, draft.evidence.lessons),
          ...figureSize(photo),
        }),
      );
    }
    // Charts follow the results table, numbered after the photos.
    if (kind === 'report' && section.id === 'results') {
      const photos = exportablePhotos(draft.evidence).length;
      reportCharts(draft.evidence, draft.inputs.count).forEach((chart, index) =>
        blocks.push({ type: 'image', id: chart.id, caption: `[그림 ${photos + index + 1}] ${chart.title}`, ...chartSize }),
      );
    }
  });
  return { title, blocks };
}
