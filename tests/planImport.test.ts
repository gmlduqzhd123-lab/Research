import assert from 'node:assert/strict';
import { test } from 'node:test';
import JSZip from 'jszip';
import { documentLines, findingPatch, futurePhrases, readPlan, textLines } from '../src/planImport';
import { readPlanFile } from '../src/planFile';
import { makeDocx } from '../src/docx';
import { exampleEvidence, exampleResearch, localDraftProvider } from '../src/research';

// A plan as teachers often write it: Roman chapters, lettered parts, a cover table and references.
const plan = [
  '2026학년도 현장교육연구 계획서',
  '연구 주제: 그림책 토의 수업을 통한 초등학생의 공감 능력 신장',
  '연구 대상\t초등학교 4학년 1개 반 22명\t연구 기간\t2026. 3. ~ 2026. 11.',
  '적용 단원: 4. 마음을 나누는 대화',
  'Ⅰ. 연구의 필요성',
  '가. 교육과정의 요구',
  '2022 개정 교육과정은 타인의 감정을 이해하고 존중하는 태도를 강조한다.',
  '나. 학생 실태',
  '우리 반 학생들은 친구의 마음을 짐작하는 질문에 짧게 답하는 경우가 많았다.',
  'Ⅱ. 연구의 목적',
  '그림책 토의 수업으로 학생의 공감 표현을 늘린다.',
  'Ⅲ. 용어의 정의',
  '1) 그림책 토의: 그림책을 읽고 인물의 마음을 근거와 함께 나누는 활동',
  'Ⅳ. 이론적 배경',
  '공감은 인지적 공감과 정서적 공감으로 나뉜다.',
  'Ⅴ. 연구 방법',
  '1. 연구 대상',
  '초등학교 4학년 22명을 대상으로 한다.',
  '2. 연구 절차',
  '사전 검사 후 그림책 토의 수업을 8차시 운영하고, 사후 검사로 변화를 살필 것이다.',
  '관련 성취기준은 [4국01-02] 회의에서 의견을 적극적으로 교환한다.',
  'Ⅵ. 기대 효과',
  '학생들의 공감 표현이 늘어날 것으로 기대된다.',
  '참고문헌',
  '교육부(2022). 초등학교 교육과정. 교육부 고시 제2022-33호.',
  '김공감 (2023). 그림책을 활용한 공감 교육. 초등교육연구, 36(2), 45-67.',
].join('\n');

test('reads the fields of a pasted plan and says where each came from', () => {
  const reading = readPlan(textLines(plan));
  const found = Object.fromEntries(reading.findings.map(item => [item.key, item]));
  assert.equal(found.title.value, '그림책 토의 수업을 통한 초등학생의 공감 능력 신장');
  assert.equal(found.grade.value, '4');
  assert.equal(found.count.value, '22');
  assert.equal(found.period.value, '2026. 3. ~ 2026. 11.');
  assert.equal(found.unit.value, '4. 마음을 나누는 대화');
  // The parts of a chapter stay in it; the next chapter ends it.
  assert.equal(
    found.baseline.value,
    '교육과정의 요구\n2022 개정 교육과정은 타인의 감정을 이해하고 존중하는 태도를 강조한다.\n학생 실태\n우리 반 학생들은 친구의 마음을 짐작하는 질문에 짧게 답하는 경우가 많았다.',
  );
  assert.equal(found.baseline.source, '‘연구의 필요성’ 아래 4문단');
  assert.equal(found.goal.value, '그림책 토의 수업으로 학생의 공감 표현을 늘린다.');
  assert.match(found.terms.value, /^그림책 토의: 그림책을 읽고/);
  assert.match(found.method.value, /^연구 대상\n초등학교 4학년 22명을 대상으로 한다\.\n연구 절차\n사전 검사 후/);
  assert.doesNotMatch(found.method.value, /기대/);
  assert.equal(found.standards.value, '[4국01-02] 회의에서 의견을 적극적으로 교환한다.');
  assert.equal(found.subject, undefined);
  assert.deepEqual(reading.references?.items, [
    { author: '교육부', year: '2022', title: '초등학교 교육과정', source: '교육부 고시 제2022-33호', note: '' },
    { author: '김공감', year: '2023', title: '그림책을 활용한 공감 교육', source: '초등교육연구, 36(2), 45-67', note: '' },
  ]);
  assert.deepEqual(futurePhrases(found.method.value), ['살필 것이다']);
  assert.deepEqual(Object.keys(findingPatch(reading.findings)).sort(), [
    'baseline',
    'count',
    'goal',
    'grade',
    'method',
    'period',
    'standards',
    'terms',
    'title',
    'unit',
  ]);
});

test('takes the subject from a labelled cell or the title, and long text is cut at a sentence', () => {
  const reading = readPlan(
    textLines(['교과\t과학\t학년\t5학년', '1. 연구의 필요성', '가'.repeat(850) + '다. ' + '나'.repeat(600) + '다.'].join('\n')),
  );
  const found = Object.fromEntries(reading.findings.map(item => [item.key, item.value]));
  assert.equal(found.subject, '과학');
  assert.equal(found.baseline, `${'가'.repeat(850)}다.`);
  assert.equal(readPlan(textLines('수학 놀이를 통한 수 감각 향상 연구')).findings.find(item => item.key === 'subject')?.value, '수학');
  assert.deepEqual(readPlan(textLines('메모')).findings, []);
  // The first plain line of the cover is taken as the title, after the document name.
  assert.equal(
    readPlan(textLines('연구계획서\n근거에 응답하는 독서 대화로 읽기 참여 높이기\n초등 5학년 / 국어 / 24명'))
      .findings.map(item => item.value)
      .join('|'),
    '근거에 응답하는 독서 대화로 읽기 참여 높이기|국어|5|24',
  );
});

test('reads paragraphs and table rows of HWPX and DOCX bodies, without running heads', () => {
  const hwpx =
    '<hs:sec xmlns:hs="s" xmlns:hp="p"><hp:p><hp:run><hp:ctrl><hp:header><hp:subList><hp:p><hp:run><hp:t>머리말</hp:t></hp:run></hp:p></hp:subList></hp:header></hp:ctrl><hp:t>1. 연구의 &amp; 필요성</hp:t></hp:run></hp:p>' +
    '<hp:p><hp:run><hp:t>앞 글</hp:t><hp:tbl><hp:tr><hp:tc><hp:subList><hp:p><hp:run><hp:t>대상</hp:t></hp:run></hp:p></hp:subList></hp:tc><hp:tc><hp:subList><hp:p><hp:run><hp:t>5학년</hp:t><hp:lineBreak/><hp:t>24명</hp:t></hp:run></hp:p></hp:subList></hp:tc></hp:tr></hp:tbl></hp:run></hp:p></hs:sec>';
  assert.deepEqual(documentLines(hwpx, 'hwpx'), [
    { text: '1. 연구의 & 필요성' },
    { text: '앞 글' },
    { text: '대상 | 5학년 24명', cells: ['대상', '5학년 24명'] },
  ]);
  const docx =
    '<w:document xmlns:w="w"><w:body><w:p><w:r><w:t>제목</w:t></w:r><w:r><w:tab/><w:t xml:space="preserve">줄 </w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>단원</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>3. 소리</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>';
  assert.deepEqual(documentLines(docx, 'docx'), [{ text: '제목 줄' }, { text: '단원 | 3. 소리', cells: ['단원', '3. 소리'] }]);
});

test('reads a plan the app exported as DOCX, and explains HWP and PDF files', async () => {
  const draft = localDraftProvider.generate(
    { ...exampleResearch, count: '24' },
    exampleEvidence('field-national-70-2026'),
    'field-national-70-2026',
  );
  const file = new Uint8Array(await (await makeDocx(draft, 'plan', 'field-national-70-2026')).arrayBuffer());
  const found = Object.fromEntries(readPlan(await readPlanFile('계획서.docx', file)).findings.map(item => [item.key, item.value]));
  assert.equal(found.title, exampleResearch.title);
  assert.equal(found.subject, '과학');
  assert.equal(found.grade, '5');
  assert.equal(found.count, '24');
  assert.match(found.baseline, new RegExp(exampleResearch.baseline.slice(0, 20)));
  await assert.rejects(readPlanFile('계획서.hwp', new Uint8Array(4)), /HWPX로 바꿔 저장/);
  await assert.rejects(readPlanFile('계획서.pdf', new Uint8Array(4)), /붙여넣어/);
  await assert.rejects(readPlanFile('계획서.hwpx', new Uint8Array(4)), /열 수 없습니다/);
  const empty = new JSZip();
  empty.file('mimetype', 'application/hwp+zip');
  await assert.rejects(readPlanFile('계획서.hwpx', await empty.generateAsync({ type: 'uint8array' })), /본문을 찾지 못했습니다/);
});
