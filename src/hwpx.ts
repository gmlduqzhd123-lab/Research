import JSZip from 'jszip';
import template from './studio.hwpx?inline';
import digitalTemplate from './digital.hwpx?inline';
import kftaTemplate from './kfta.hwpx?inline';
import type { DataTable, Draft, Kind } from './research';
import { documentLabels, getProfile, profile as defaultProfile, type ProfileId } from './competition';
import { documentOutline } from './documentOutline';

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

  const { title, blocks } = documentOutline(draft, kind, id);
  const lines: string[] = [];
  const sectionStart = normalParagraphs.find(node => elements(node, 'secPr').length);
  for (const node of originals) node.remove();
  blocks.forEach((block, index) => {
    if (block.type === 'table') {
      root.append(p('STUDIO_SUBHEAD', block.table.title));
      root.append(replaceTable(block.table));
      lines.push(block.table.title, ...block.table.rows.map(cells => cells.join('\t')));
      return;
    }
    const node = p(block.marker, block.text);
    // The first paragraph carries the page setup of the template.
    if (index === 0 && sectionStart && !elements(node, 'secPr').length) {
      node.prepend(...[...sectionStart.children].map(child => child.cloneNode(true)));
      mintIds(node);
    }
    if (block.pageBreak) node.setAttribute('pageBreak', '1');
    root.append(node);
    if (block.preview !== false) lines.push(block.preview ?? block.text);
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
    // The form's document properties held placeholder text; nothing about the teacher or school goes in them.
    const now = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const properties: Record<string, string> = {
      creator: '', keyword: '', subject: `${profile.title} ${documentLabels(profile)[kind]}`, description: '연구대회 작업실에서 만든 검토용 초안',
      CreatedDate: now, ModifiedDate: now, date: now,
    };
    for (const node of [...metaDoc.getElementsByTagName('*')].filter(item => item.localName === 'meta')) {
      const name = node.getAttribute('name') ?? '';
      if (name in properties) node.setAttribute('content', allowedXmlText(properties[name]));
    }
    zip.file('Contents/content.hpf', serializer.serializeToString(metaDoc), { createFolders: false });
  }
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType });
}
