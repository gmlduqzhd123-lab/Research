import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scanProject, scanText } from '../src/privacy';
import { blankEvidence, blankLesson, contestExamples, exampleResearch, localDraftProvider, strategies } from '../src/research';
import { documentLabels, getProfile, profiles } from '../src/competition';

const types = (text: string) => scanText(text).map(item => `${item.type}:${item.match}`);

test('finds contact details, school names and resident number patterns', () => {
  assert.deepEqual(types('보호자 연락처 010-1234-5678로 안내'), ['전화번호:010-1234-5678']);
  assert.deepEqual(types('담당 061 260 0376'), ['전화번호:061 260 0376']);
  assert.deepEqual(types('teacher.kim@example.com'), ['이메일:teacher.kim@example.com']);
  assert.deepEqual(types('가람초등학교 5학년'), ['학교명:가람초등학교']);
  assert.deepEqual(types('번호 120304-3123456'), ['주민등록번호 형식:120304-3123456']);
});

test('flags region and name-like phrases only as cautions', () => {
  const found = scanText('전남 지역의 김하늘 학생이 발표했다.');
  assert.deepEqual(
    found.map(item => [item.type, item.level, item.match]),
    [
      ['지역명', 'caution', '전남'],
      ['이름으로 보이는 표현', 'caution', '김하늘 학생'],
    ],
  );
  assert.deepEqual(types('모든 학생이 참여했고 일부 학생은 결석했다. 5학년 학생 24명, 1차시와 2차시'), []);
  assert.deepEqual(types('초등학교 5학년 대상'), []);
  assert.deepEqual(types('경기 규칙을 지키고 세종대왕 업적을 조사'), []);
});

test('generated example drafts contain no identifying details for any contest', () => {
  for (const profile of profiles) {
    const inputs = contestExamples[profile.id] ?? exampleResearch;
    const draft = localDraftProvider.generate(inputs, blankEvidence, profile.id);
    assert.deepEqual(scanProject(inputs, blankEvidence, draft, documentLabels(getProfile(profile.id))), [], profile.id);
  }
});

test('points each finding at the place to fix it', () => {
  const draft = localDraftProvider.generate(exampleResearch, blankEvidence);
  draft.report[2] = { ...draft.report[2], paragraphs: ['가람초등학교 학생들이 참여했다.'] };
  const evidence = { ...blankEvidence, lessons: [{ ...blankLesson, activity: '연락 010-1111-2222' }] };
  const found = scanProject(exampleResearch, evidence, draft, { plan: '연구계획서', report: '연구보고서' });
  assert.deepEqual(
    found.map(item => [item.match, item.where, item.target.step]),
    [
      ['010-1111-2222', '실행 기록 1', 'evidence'],
      ['가람초등학교', '연구보고서 · 3. 실제 수업 운영', 'draft'],
    ],
  );
});

test('every subject offered in the form has its own lesson strategy', () => {
  for (const subject of ['국어', '수학', '과학', '사회', '영어', '체육', '음악', '미술', '도덕', '실과', '통합교과']) {
    assert.equal(strategies[subject]?.length, 3, subject);
  }
  const draft = localDraftProvider.generate({ ...exampleResearch, subject: '도덕' }, blankEvidence);
  assert.equal(draft.plan[3].table?.rows[1][2], strategies['도덕'][0]);
});

test('flags city, county and district names without catching ordinary words', () => {
  assert.deepEqual(types('순천에서 운영했다'), ['지역명:순천']);
  assert.deepEqual(types('진도군 소재 학교, 강남구 공개 수업, 순천시 교육청'), ['지역명:진도군', '지역명:강남구', '지역명:순천시']);
  assert.deepEqual(types('목표 달성을 위해 고양이 그림을 보고 진도를 나갔다. 인성 함양과 서구 문화, 원주율, 경주에서 1등'), []);
  assert.deepEqual(types('여수 지역 학생'), ['지역명:여수']);
});
