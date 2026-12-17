import JSZip from 'jszip';
import { documentLines, textLines, type PlanLine } from './planImport';

/** The text of a plan in an HWPX or DOCX file, read in the browser. Other formats get a hint instead. */
export async function readPlanFile(name: string, data: ArrayBuffer | Uint8Array): Promise<PlanLine[]> {
  const extension = name.toLowerCase().split('.').pop();
  if (extension === 'hwp')
    throw new Error(
      'HWP 파일은 브라우저에서 읽을 수 없습니다. 한글에서 [파일]→[다른 이름으로 저장하기]로 파일 형식을 HWPX로 바꿔 저장한 뒤 불러오거나, 본문을 복사해 붙여넣어 주세요.',
    );
  if (extension === 'pdf')
    throw new Error('PDF는 글자 배치가 흐트러져 바로 읽지 않습니다. PDF 뷰어에서 본문을 복사해 아래 칸에 붙여넣어 주세요.');
  if (extension === 'txt') return textLines(new TextDecoder().decode(data));
  if (extension !== 'hwpx' && extension !== 'docx') throw new Error('HWPX, DOCX 또는 TXT 파일을 골라 주세요.');
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new Error('파일을 열 수 없습니다. 한글이나 워드에서 다시 저장해 주세요.');
  }
  if (extension === 'docx') {
    const body = zip.file('word/document.xml');
    if (!body) throw new Error('워드 문서의 본문을 찾지 못했습니다.');
    return documentLines(await body.async('string'), 'docx');
  }
  const sections = zip
    .file(/^Contents\/section\d+\.xml$/)
    .sort((a, b) => Number(a.name.match(/\d+/)![0]) - Number(b.name.match(/\d+/)![0]));
  if (!sections.length) throw new Error('한글 문서의 본문을 찾지 못했습니다.');
  const lines: PlanLine[] = [];
  for (const section of sections) lines.push(...documentLines(await section.async('string'), 'hwpx'));
  return lines;
}
