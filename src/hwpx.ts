import JSZip from 'jszip';
import template from './studio.hwpx?inline';
import digitalTemplate from './digital.hwpx?inline';
import kftaTemplate from './kfta.hwpx?inline';
import { researchTitle, type DataTable, type Draft, type Kind } from './research';
import { documentLabels, getProfile, profile as defaultProfile, type ProfileId } from './competition';

const paragraphNs = 'http://www.hancom.co.kr/hwpml/2011/paragraph';
const mimeType = 'application/hwp+zip';

function xml(text: string): XMLDocument {
  const document = new DOMParser().parseFromString(text, 'application/xml');
  if (document.getElementsByTagName('parsererror').length) throw new Error('한글 서식의 XML을 읽을 수 없습니다.');
  return document;
}

const elements = (parent: Element | XMLDocument, tag: string) => [...parent.getElementsByTagNameNS(paragraphNs, tag)];
const allowedXmlText = (text: string) => text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '');
const textIn = (paragraph: Element, marker: string) => elements(paragraph, 't').find(node => node.textContent === marker);

export async function makeHwpx(draft: Draft, kind: Kind, id: ProfileId = defaultProfile.id): Promise<Blob> {
  const profile = getProfile(id);
  const kindLabels = documentLabels(profile);
  const reportLayout = kind === 'report' ? profile.layout : undefined;
  const form = { digital: digitalTemplate, kfta: kftaTemplate }[reportLayout ?? 'digital'];
  const selected = reportLayout ? form : template;
  const payload = selected.slice(selected.indexOf(',') + 1);
  const zip = await JSZip.loadAsync(payload, { base64: true });
  const source = xml(await zip.file('Contents/section0.xml')!.async('string'));
  const root = source.documentElement;
  const originals = [...root.children];
  const normalParagraphs = originals.filter(node => node.localName === 'p');
  const tableSeed = normalParagraphs.find(node => elements(node, 'tbl').length);
  if (!tableSeed) throw new Error('한글 서식에서 표를 찾을 수 없습니다.');

  let nextId = 100000;
  const mintIds = (node: Element) => {
    if (node.localName === 'p' && node.getAttribute('id') !== '0') node.setAttribute('id', String(nextId++));
    for (const paragraph of elements(node, 'p')) paragraph.setAttribute('id', String(nextId++));
    for (const table of elements(node, 'tbl')) table.setAttribute('id', String(nextId++));
  };

  const p = (marker: string, value: string) => {
    const proto = normalParagraphs.find(node => textIn(node, marker));
    if (!proto) throw new Error('한글 서식의 문단 정의가 빠져 있습니다.');
    const node = proto.cloneNode(true) as Element;
    textIn(node, marker)!.textContent = allowedXmlText(value);
    mintIds(node);
    return node;
  };

  const replaceTable = (data: DataTable) => {
    const node = tableSeed.cloneNode(true) as Element;
    const table = elements(node, 'tbl')[0];
    const prototypes = [...table.children].filter(child => child.localName === 'tr');
    const rows = [data.headers, ...data.rows];
    table.setAttribute('rowCnt', String(rows.length));
    table.setAttribute('repeatHeader', '1');
    for (const original of prototypes) original.remove();
    let height = 0;
    rows.forEach((cells, rowIndex) => {
      const prototypeIndex = rowIndex === 0 ? 0 : 1;
      const newRow = prototypes[prototypeIndex].cloneNode(true) as Element;
      elements(newRow, 'tc').forEach((cell, colIndex) => {
        const cellText = textIn(cell, `STUDIO_CELL_${prototypeIndex}_${colIndex}`);
        if (!cellText) throw new Error('한글 표의 셀 서식을 읽을 수 없습니다.');
        cellText.textContent = allowedXmlText(cells[colIndex]);
        elements(cell, 'cellAddr')[0].setAttribute('rowAddr', String(rowIndex));
        const size = elements(cell, 'cellSz')[0];
        size.setAttribute('height', '1600');
        if (rowIndex === 0) cell.setAttribute('header', '1');
      });
      height += 1600;
      table.append(newRow);
    });
    const tableSize = [...table.children].find(child => child.localName === 'sz');
    tableSize?.setAttribute('height', String(height));
    mintIds(node);
    return node;
  };

  const title = researchTitle(draft.inputs);
  const sections = draft[kind];
  const notice = profile.submissionStatus;
  const meta = `${profile.edition} / 초등 ${draft.inputs.grade}학년 / ${draft.inputs.subject.trim()} / ${draft.inputs.count ? `${draft.inputs.count}명` : '인원 미정'}`;
  const lines = [kindLabels[kind], title, meta, notice];

  const sectionStart = normalParagraphs.find(node => elements(node, 'secPr').length);
  const kindHeading = p('STUDIO_KIND', reportLayout ? `${profile.title} ${kindLabels[kind]}` : kindLabels[kind]);
  if (sectionStart && !elements(kindHeading, 'secPr').length) {
    kindHeading.prepend(...[...sectionStart.children].map(node => node.cloneNode(true)));
    mintIds(kindHeading);
  }
  for (const node of originals) node.remove();
  root.append(kindHeading, p('STUDIO_TITLE', title), p('STUDIO_META', meta), p('STUDIO_NOTICE', notice));

  const appendLine = (marker: string, value: string, newPage = false) => {
    const node = p(marker, value);
    if (newPage) node.setAttribute('pageBreak', '1');
    root.append(node);
    lines.push(value);
  };
  const sectionLabel = (index: number) => {
    if (reportLayout === 'digital') return index < 5 ? `${['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ'][index]}. ${sections[index].title}` : sections[index].title;
    return `${index + 1}. ${sections[index].title}`;
  };

  const summaryLabel = kind === 'report' ? profile.documents?.summaryLabel : undefined;
  if (summaryLabel) {
    if (reportLayout === 'digital') appendLine('STUDIO_META', `출품분과 · 디지털 교수·학습 / 적용교과 · ${draft.inputs.subject.trim()} / 연구대상 · 초등 ${draft.inputs.grade}학년`);
    if (reportLayout === 'kfta') appendLine('STUDIO_META', `출품 ${id === 'materials-national-57-2026' ? '분야' : '분과'} · ${draft.inputs.subject.trim()} (공식 분류명 확인)`);
    if (reportLayout === 'kfta') appendLine('STUDIO_NOTICE', '공식 겉표지에 기명 정보 기입');
    if (id === 'materials-national-57-2026') appendLine('STUDIO_NOTICE', '고유번호 확인 · 작품 사진 삽입');
    appendLine('STUDIO_HEADING', summaryLabel, true);
    appendLine('STUDIO_META', title);
    const summaryHeadings = profile.documents?.summaryHeadings ?? (id === 'materials-national-57-2026'
      ? ['제작목적', '적용대상 및 교과', '자료의 구성내용', '자료의 사용방법 및 교육적 효과']
      : reportLayout === 'digital'
        ? ['연구 배경 및 목적', '연구 방법', '연구 내용', '연구 결과', '결론 및 일반화']
        : ['연구의 필요성 및 목적', '연구 대상 및 기간', '실행 내용', '검증 방법 및 결과', '결론 및 제언']);
    const bodyStart = draft.report[0].paragraphs[1] ?? draft.inputs.goal;
    const reportedResult = draft.report[3].paragraphs[0];
    const summaryValues = id === 'materials-national-57-2026'
      ? [bodyStart, draft.report[1].paragraphs[0], '주자료·보조자료별 자료명과 수량 입력 필요', `${draft.report[2].paragraphs[0]} ${reportedResult}`]
      : [bodyStart, draft.report[1].paragraphs[0], draft.report[2].paragraphs[0], reportedResult, draft.report[4].paragraphs[0]];
    for (const [index, heading] of summaryHeadings.entries()) {
      appendLine(reportLayout === 'digital' ? 'STUDIO_HEADING' : 'STUDIO_SUBHEAD', `${index + 1}. ${heading}`);
      const sentence = (summaryValues[index] ?? '').replace(/\s+/g, ' ').trim();
      appendLine('STUDIO_BODY', sentence.length > 175 ? `${sentence.slice(0, 172)}…` : sentence || '연구 내용 입력 필요');
    }
  }
  appendLine('STUDIO_TOC_HEADER', '차례', Boolean(summaryLabel));
  for (const [index] of sections.entries()) {
    appendLine('STUDIO_TOC_LINE', sectionLabel(index));
  }
  appendLine('STUDIO_TOC_HEADER', profile.review.title);
  for (const item of profile.review.criteria) {
    appendLine('STUDIO_TOC_LINE', `${item.title}${item.points ? `(${item.points}점)` : ''} · ${item[kind]}`);
  }
  appendLine('STUDIO_META', profile.review.citation);
  if (profile.exportChecks) {
    appendLine('STUDIO_TOC_HEADER', '본선 제출 준비');
    for (const check of profile.exportChecks) appendLine('STUDIO_TOC_LINE', check);
  }
  if (profile.documents) appendLine('STUDIO_NOTICE', profile.documents.notes);
  sections.forEach((section, index) => {
    if (index === 0 && reportLayout === 'digital') appendLine('STUDIO_TITLE', title, true);
    appendLine('STUDIO_HEADING', sectionLabel(index), index === 0 && reportLayout !== 'digital');
    if (section.missing) root.append(p('STUDIO_NOTICE', '보완 필요'));
    if (section.edited) root.append(p('STUDIO_NOTICE', '교사 편집 문안 · 근거 직접 확인'));
    for (const line of section.paragraphs) {
      for (const part of line.split('\n')) root.append(p('STUDIO_BODY', part || ' '));
      lines.push(line);
    }
    if (section.table) {
      root.append(p('STUDIO_SUBHEAD', section.table.title));
      root.append(replaceTable(section.table));
      lines.push(section.table.title, ...section.table.rows.map(cells => cells.join('\t')));
    }
  });

  const serializer = new XMLSerializer();
  zip.file('mimetype', mimeType, { createFolders: false, compression: 'STORE' });
  zip.file('Contents/section0.xml', serializer.serializeToString(source), { createFolders: false });
  zip.file('Preview/PrvText.txt', allowedXmlText(lines.join('\r\n')), { createFolders: false });
  const manifest = zip.file('Contents/content.hpf');
  if (manifest) {
    const metaDoc = xml(await manifest.async('string'));
    const titles = [...metaDoc.getElementsByTagName('*')].filter(node => node.localName === 'title');
    if (titles[0]) titles[0].textContent = allowedXmlText(title);
    zip.file('Contents/content.hpf', serializer.serializeToString(metaDoc), { createFolders: false });
  }
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType });
}

export function downloadFile(content: Blob, filename: string) {
  const objectUrl = URL.createObjectURL(content);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
}
