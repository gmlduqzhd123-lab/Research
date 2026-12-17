import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  blankEvidence,
  blankMetric,
  blankProject,
  blankReference,
  contestExamples,
  exampleEvidence,
  exampleResearch,
  levelCounts,
  levelsMismatch,
  localDraftProvider,
  plannedLessons,
  updateReport,
  validateResearch,
  type Evidence,
} from '../src/research';
import { lessonModel, lessonModels, toolIds } from '../src/content';
import { getProfile, profiles, type ProfileId } from '../src/competition';
import { scanProject } from '../src/privacy';
import { parseBackup } from '../src/storage';

const section = (sections: { id: string }[], id: string) => sections.find(item => item.id === id)!;

test('practice tasks shape the lesson plan and its planned lessons', () => {
  const legacy = localDraftProvider.generate(exampleResearch, blankEvidence);
  assert.deepEqual(plannedLessons(legacy.plan), ['1차시 출발점 확인', '2차시 근거 찾기', '3차시 비교와 수정', '4차시 전이와 성찰']);

  const three = localDraftProvider.generate({ ...exampleResearch, tasks: '3', perTask: '2' }, blankEvidence);
  const rows = (section(three.plan, 'schedule') as (typeof three.plan)[number]).table!.rows;
  assert.equal(rows.length, 8);
  assert.deepEqual(
    rows.map(cells => cells[0]),
    ['사전', '1-가', '1-나', '2-가', '2-나', '3-가', '3-나', '사후'],
  );
  assert.equal(rows[1][1], '근거 고르기');
  assert.match(three.plan[3].paragraphs[0], /실천 과제 3개를 과제마다 2차시씩 운영하고.*모두 8차시/);
  assert.ok(plannedLessons(three.plan).includes('2-가 설명 비교하기'));

  const one = localDraftProvider.generate({ ...exampleResearch, tasks: '1', perTask: '1' }, blankEvidence);
  assert.deepEqual(
    one.plan[3].table!.rows.map(cells => cells[1]),
    ['출발점 확인', '증거 기반 설명 수업', '사후 확인'],
  );
  const two = localDraftProvider.generate({ ...exampleResearch, tasks: '2', perTask: '3' }, blankEvidence);
  assert.equal(two.plan[3].table!.rows.length, 8);
  assert.deepEqual(validateResearch({ ...exampleResearch, tasks: '4' }).tasks !== undefined, true);
});

test('lesson models change the activities, question and model description', () => {
  const modeling = localDraftProvider.generate({ ...exampleResearch, model: 'modeling' }, blankEvidence);
  assert.match(modeling.plan[1].paragraphs[1], /^연구 질문: 모델링 수업을 적용한 과학 수업은/);
  assert.match(modeling.plan[3].table!.rows[1][2], /그림 모형/);
  assert.ok(modeling.plan[2].paragraphs.some(text => text.startsWith('수업 모형: 모델링 수업.')));
  assert.equal(lessonModel('과학', 'unknown').id, 'evidence');
  assert.equal(lessonModel('천문학').id, 'general');
  const club = localDraftProvider.generate({ ...exampleResearch, subject: '창의적 체험활동' }, blankEvidence);
  assert.match(club.plan[1].paragraphs[1], /자치·동아리 프로젝트를 적용한/);
  for (const [subject, models] of Object.entries(lessonModels)) {
    assert.equal(new Set(models.map(item => item.id)).size, models.length, subject);
    for (const item of models) assert.match(item.summary, /게 한다\.$/, `${subject} ${item.id}`);
  }
});

test('the measurement plan carries a starting tool and the grade band note', () => {
  for (const tool of toolIds) {
    const draft = localDraftProvider.generate({ ...exampleResearch, tool }, blankEvidence);
    const measure = section(draft.plan, 'measure') as (typeof draft.plan)[number];
    assert.ok(measure.table && measure.table.rows.length === 3, tool);
    assert.match(measure.paragraphs[0], /^검사 도구: /);
  }
  const lower = localDraftProvider.generate({ ...exampleResearch, grade: '2' }, blankEvidence);
  assert.ok(lower.plan[2].paragraphs.some(text => text.startsWith('1~2학년군')));
  const withTerms = localDraftProvider.generate(
    {
      ...exampleResearch,
      standards: '[6과01-01] 가상 성취기준 문장',
      terms: '근거 기반 설명: 관찰 기록을 들어 주장을 말하는 것\n모형: 현상을 나타낸 그림',
    },
    blankEvidence,
  );
  assert.ok(withTerms.plan[2].paragraphs.includes('관련 성취기준: [6과01-01] 가상 성취기준 문장'));
  assert.ok(
    withTerms.plan[2].paragraphs.includes(
      '이 연구에서 쓰는 용어의 뜻은 다음과 같다. ‘근거 기반 설명’: 관찰 기록을 들어 주장을 말하는 것; ‘모형’: 현상을 나타낸 그림.',
    ),
  );
});

test('generated body text no longer carries the contest writing notes', () => {
  for (const item of profiles) {
    const profile = getProfile(item.id as ProfileId);
    if (!profile.documents) continue;
    const draft = localDraftProvider.generate(exampleResearch, exampleEvidence(profile.id as ProfileId), profile.id as ProfileId);
    const text = [...draft.plan, ...draft.report].flatMap(item => item.paragraphs).join('\n');
    for (const note of [profile.documents.designGuide, profile.documents.actionGuide, profile.documents.evidenceGuide])
      assert.ok(!text.includes(note), `${profile.id}: ${note}`);
  }
});

test('level counts add a distribution row only when they add up to the valid count', () => {
  assert.deepEqual(levelCounts('6/10/8', '24'), [6, 10, 8]);
  assert.equal(levelCounts('6/10/7', '24'), null);
  assert.equal(levelsMismatch('6/10/7', '24'), true);
  assert.equal(levelsMismatch('', '24'), false);
  const metric = {
    ...blankMetric,
    id: 'm',
    label: '상 수준 학생',
    unit: '명',
    before: '6',
    beforeN: '24',
    after: '15',
    afterN: '24',
    sameGroup: true,
    missing: '없음',
    levelsBefore: '6/10/8',
    levelsAfter: '15/6/3',
  };
  const draft = localDraftProvider.generate(exampleResearch, { ...blankEvidence, metrics: [metric] });
  const results = section(draft.report, 'results') as (typeof draft.report)[number];
  assert.deepEqual(results.table!.rows[1], [
    '└ 상 수준 학생 수준 분포',
    '상 6명 · 중 10명 · 하 8명',
    '상 15명 · 중 6명 · 하 3명',
    '상 +9명 · 중 -4명 · 하 -5명',
  ]);
  assert.match(results.paragraphs[0], /상 수준은 6명에서 15명으로, 하 수준은 8명에서 3명으로/);
  const mismatched = localDraftProvider.generate(exampleResearch, { ...blankEvidence, metrics: [{ ...metric, levelsAfter: '15/6/2' }] });
  assert.equal((section(mismatched.report, 'results') as (typeof draft.report)[number]).table!.rows.length, 1);
});

test('cited works fill the background and a sorted reference list, and follow evidence updates', () => {
  const evidence: Evidence = {
    ...blankEvidence,
    references: [
      {
        ...blankReference,
        id: 'r2',
        author: '홍가상',
        year: '2024',
        title: '가상 문헌 둘',
        source: '가상 출판사',
        note: '설명을 고치는 과정이 개념 이해를 돕는다는 관점',
      },
      { ...blankReference, id: 'r1', author: '가나다', year: '2023', title: '가상 문헌 하나', source: '가상 학회지 1(1)', note: '' },
    ],
  };
  const draft = localDraftProvider.generate(exampleResearch, evidence);
  assert.ok(draft.report[0].paragraphs.includes('이론적 배경: 설명을 고치는 과정이 개념 이해를 돕는다는 관점(홍가상, 2024).'));
  const appendix = section(draft.report, 'appendix') as (typeof draft.report)[number];
  assert.equal(appendix.missing, false);
  assert.deepEqual(
    appendix.table!.rows.map(cells => cells[1]),
    ['가나다 (2023)', '홍가상 (2024)'],
  );

  const plain = localDraftProvider.generate(exampleResearch, blankEvidence);
  assert.equal((section(plain.report, 'appendix') as (typeof draft.report)[number]).missing, true);
  const updated = updateReport(plain, evidence);
  assert.equal(updated.report[5].missing, false);
  assert.equal(updated.report[1], plain.report[1]);
});

test('the full example fills every report section without identifying details', () => {
  for (const profile of profiles) {
    const id = profile.id as ProfileId;
    const inputs = contestExamples[id] ?? exampleResearch;
    const evidence = exampleEvidence(id);
    const draft = localDraftProvider.generate(inputs, evidence, id);
    const planned = plannedLessons(draft.plan);
    assert.deepEqual(
      evidence.lessons.map(lesson => lesson.planned),
      planned,
      id,
    );
    for (const sectionId of ['practice', 'results', 'conclusion'])
      assert.equal(
        section(draft.report, sectionId) && (section(draft.report, sectionId) as (typeof draft.report)[number]).missing,
        false,
        `${id} ${sectionId}`,
      );
    assert.match(
      (section(draft.report, 'conclusion') as (typeof draft.report)[number]).paragraphs[0],
      /루브릭 상 수준 학생은 사전 6명에서 사후 15명으로 \+9명 달라졌다/,
    );
    assert.deepEqual(scanProject(inputs, evidence, draft, { plan: '계획서', report: '보고서' }), [], id);
  }
});

test('backups keep the new inputs, levels and references and reject malformed ones', () => {
  const inputs = {
    ...exampleResearch,
    model: 'modeling',
    tasks: '2',
    perTask: '3',
    tool: 'survey',
    standards: '가상 성취기준',
    terms: '용어: 뜻',
  };
  const evidence = {
    ...exampleEvidence('elementary-jeonnam-2026-draft-v1'),
    references: [{ ...blankReference, id: 'r', author: '가상', year: '2025', title: '가상 문헌', source: '', note: '' }],
  };
  const draft = localDraftProvider.generate(inputs, evidence);
  const project = { ...blankProject, inputs, evidence, draft };
  const restored = parseBackup(JSON.stringify(project));
  assert.equal(restored.inputs.tasks, '2');
  assert.equal(restored.evidence.metrics[0].levelsAfter, '15/6/3');
  assert.equal(restored.evidence.references?.[0].title, '가상 문헌');
  assert.throws(() => parseBackup(JSON.stringify({ ...project, evidence: { ...evidence, references: [{ id: 'r' }] } })));
  assert.throws(() => parseBackup(JSON.stringify({ ...project, inputs: { ...inputs, tasks: 3 } })));
});

test('the access gate accepts only the set password and keeps no plain copy of it', async () => {
  const { accessHash, accessKey } = await import('../src/access');
  assert.equal(accessHash('ys0204'), accessKey);
  for (const wrong of ['', '0204', 'YS0204', 'Ys0204', 'ys020', 'ys02040']) assert.notEqual(accessHash(wrong), accessKey);
  const { readFile } = await import('node:fs/promises');
  assert.ok(!(await readFile(new URL('../src/access.ts', import.meta.url), 'utf8')).includes('ys0204'));
});
