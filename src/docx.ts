import JSZip from 'jszip';
import { documentLabels, getProfile, profile as defaultProfile, type ProfileId } from './competition';
import { documentOutline, type Marker } from './documentOutline';
import type { DataTable, Draft, Kind } from './research';

const mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const w = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

/** Text safe inside XML: escaped and without characters XML 1.0 forbids. */
const text = (value: string) => value
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const styleOf: Record<Marker, string> = {
  STUDIO_KIND: 'StudioKind', STUDIO_TITLE: 'Title', STUDIO_META: 'StudioMeta', STUDIO_NOTICE: 'StudioNotice',
  STUDIO_HEADING: 'Heading1', STUDIO_SUBHEAD: 'Heading2', STUDIO_BODY: 'Normal', STUDIO_TOC_HEADER: 'Heading2', STUDIO_TOC_LINE: 'StudioTocLine',
};

function paragraph(style: string, value: string, pageBreak = false) {
  const properties = `<w:pPr><w:pStyle w:val="${style}"/>${pageBreak ? '<w:pageBreakBefore/>' : ''}</w:pPr>`;
  return `<w:p>${properties}<w:r><w:t xml:space="preserve">${text(value)}</w:t></w:r></w:p>`;
}

function cell(value: string, header: boolean) {
  const shading = header ? '<w:shd w:val="clear" w:color="auto" w:fill="E8EEF8"/>' : '';
  const runProperties = header ? '<w:rPr><w:b/></w:rPr>' : '';
  return `<w:tc><w:tcPr><w:tcW w:w="2254" w:type="dxa"/>${shading}</w:tcPr><w:p><w:pPr><w:pStyle w:val="StudioCell"/></w:pPr><w:r>${runProperties}<w:t xml:space="preserve">${text(value)}</w:t></w:r></w:p></w:tc>`;
}

function table(data: DataTable) {
  const border = '<w:top w:val="single" w:sz="4" w:color="7F8EA8"/><w:left w:val="single" w:sz="4" w:color="7F8EA8"/><w:bottom w:val="single" w:sz="4" w:color="7F8EA8"/><w:right w:val="single" w:sz="4" w:color="7F8EA8"/><w:insideH w:val="single" w:sz="4" w:color="7F8EA8"/><w:insideV w:val="single" w:sz="4" w:color="7F8EA8"/>';
  const rows = [
    `<w:tr><w:trPr><w:tblHeader/></w:trPr>${data.headers.map(value => cell(value, true)).join('')}</w:tr>`,
    ...data.rows.map(row => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${row.map(value => cell(value, false)).join('')}</w:tr>`),
  ];
  return paragraph('StudioCaption', data.title)
    + `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${border}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr>`
    + `<w:tblGrid>${'<w:gridCol w:w="2254"/>'.repeat(4)}</w:tblGrid>${rows.join('')}</w:tbl>`
    + paragraph('Normal', '');
}

const font = '<w:rFonts w:ascii="Malgun Gothic" w:hAnsi="Malgun Gothic" w:eastAsia="맑은 고딕" w:cs="Malgun Gothic"/>';
const style = (id: string, name: string, paragraphProps: string, runProps: string, type = 'paragraph') =>
  `<w:style w:type="${type}" w:styleId="${id}"><w:name w:val="${name}"/>${id === 'Normal' ? '' : '<w:basedOn w:val="Normal"/><w:next w:val="Normal"/>'}<w:qFormat/><w:pPr>${paragraphProps}</w:pPr><w:rPr>${runProps}</w:rPr></w:style>`;

const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="${w}"><w:docDefaults><w:rPrDefault><w:rPr>${font}<w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="ko-KR" w:eastAsia="ko-KR"/></w:rPr></w:rPrDefault>
<w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="336" w:lineRule="auto"/><w:wordWrap w:val="0"/></w:pPr></w:pPrDefault></w:docDefaults>
${style('Normal', 'Normal', '<w:jc w:val="both"/>', '')}
${style('Title', 'Title', '<w:spacing w:before="240" w:after="240"/><w:jc w:val="center"/>', '<w:b/><w:sz w:val="36"/><w:szCs w:val="36"/>')}
${style('Heading1', 'heading 1', '<w:keepNext/><w:spacing w:before="360" w:after="160"/><w:outlineLvl w:val="0"/>', '<w:b/><w:sz w:val="30"/><w:szCs w:val="30"/><w:color w:val="1F3A6E"/>')}
${style('Heading2', 'heading 2', '<w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="1"/>', '<w:b/><w:sz w:val="25"/><w:szCs w:val="25"/><w:color w:val="1F3A6E"/>')}
${style('StudioKind', '문서 종류', '<w:jc w:val="center"/>', '<w:sz w:val="24"/><w:color w:val="4F5B73"/>')}
${style('StudioMeta', '문서 정보', '<w:jc w:val="center"/>', '<w:sz w:val="20"/><w:color w:val="4F5B73"/>')}
${style('StudioNotice', '작성 안내', '<w:jc w:val="left"/>', '<w:sz w:val="20"/><w:color w:val="8A4B0F"/>')}
${style('StudioTocLine', '목차 항목', '<w:ind w:left="240"/><w:jc w:val="left"/>', '<w:sz w:val="20"/>')}
${style('StudioCaption', '표 제목', '<w:keepNext/><w:spacing w:before="120" w:after="60"/><w:jc w:val="left"/>', '<w:b/><w:sz w:val="20"/>')}
${style('StudioCell', '표 내용', '<w:spacing w:after="0" w:line="276" w:lineRule="auto"/><w:jc w:val="left"/>', '<w:sz w:val="19"/><w:szCs w:val="19"/>')}
</w:styles>`;

const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`;

const rootRelationships = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`;

const documentRelationships = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>`;

/**
 * An editable Word document with the same order and wording as the HWPX file, for teachers who edit in
 * Word or a contest that accepts DOCX. Document properties carry no author.
 */
export async function makeDocx(draft: Draft, kind: Kind, id: ProfileId = defaultProfile.id): Promise<Blob> {
  const profile = getProfile(id);
  const outline = documentOutline(draft, kind, id);
  const body = outline.blocks.map(block => block.type === 'table'
    ? table(block.table)
    : paragraph(styleOf[block.marker], block.text, block.pageBreak)).join('');
  // A4 with 20 mm side margins and 15 mm top and bottom margins.
  const section = '<w:sectPr><w:footerReference xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" w:type="default" r:id="rId2"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="850" w:right="1134" w:bottom="850" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>';
  const now = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const zip = new JSZip();
  zip.file('[Content_Types].xml', contentTypes);
  zip.file('_rels/.rels', rootRelationships);
  zip.file('word/_rels/document.xml.rels', documentRelationships);
  zip.file('word/styles.xml', styles);
  // A page number at the foot of every page, like the HWPX forms.
  zip.file('word/footer1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:ftr xmlns:w="${w}"><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r><w:r><w:t xml:space="preserve"> 쪽</w:t></w:r></w:p></w:ftr>`);
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document xmlns:w="${w}"><w:body>${body}${section}</w:body></w:document>`);
  zip.file('docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<dc:title>${text(outline.title)}</dc:title><dc:subject>${text(`${profile.title} ${documentLabels(profile)[kind]}`)}</dc:subject><dc:creator></dc:creator><cp:lastModifiedBy></cp:lastModifiedBy>
<dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`);
  zip.file('docProps/app.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>연구대회 작업실</Application></Properties>');
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType });
}
