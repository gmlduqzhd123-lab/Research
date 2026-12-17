import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  acceptReview,
  automaticSection,
  blankLesson,
  blankProject,
  blankReference,
  exampleEvidence,
  exampleResearch,
  legacySections,
  localDraftProvider,
  plannedLessons,
  regenerate,
  relinkLessons,
  reviewSummary,
  sectionsToRecheck,
  tableBasis,
  unlinkedLessons,
  type Draft,
  type Evidence,
  type Lesson,
} from '../src/research';
import { defaultTool, toolId, toolTable, lessonModel } from '../src/content';
import { getProfile, isMaterialsContest, profiles, type ProfileId } from '../src/competition';
import { documentOutline } from '../src/documentOutline';
import { parseBackup } from '../src/storage';

const lesson = (planned: string): Lesson => ({ ...blankLesson, id: planned, planned, activity: '활동' });
const section = (draft: Draft, kind: 'plan' | 'report', id: string) => draft[kind].find(item => item.id === id)!;

test('lessons follow a changed plan by place, and stray links are listed', () => {
  const from = ['1차시 출발점 확인', '2차시 근거 찾기', '3차시 비교와 수정', '4차시 전이와 성찰'];
  const same = relinkLessons([lesson(from[1]), lesson(''), lesson('계획 외')], from, [
    '1차시 출발',
    '2차시 근거 고르기',
    '3차시 비교',
    '4차시 성찰',
  ]);
  assert.deepEqual(
    same.lessons.map(item => item.planned),
    ['2차시 근거 고르기', '', '계획 외'],
  );
  assert.deepEqual(same.moves, [{ from: from[1], to: '2차시 근거 고르기' }]);

  const longer = [
    '사전 출발점 확인',
    '1-가 근거 고르기',
    '1-나 근거 고르기',
    '2-가 비교',
    '2-나 비교',
    '3-가 성찰',
    '3-나 성찰',
    '사후 사후 확인',
  ];
  const moved = relinkLessons(from.map(lesson), from, longer);
  assert.equal(moved.lessons[0].planned, longer[0]);
  assert.equal(moved.lessons[3].planned, longer[7]);
  assert.equal(moved.moves.length, 4);
  // A lesson already in the new plan stays where it is.
  assert.equal(relinkLessons([lesson(longer[2])], from, longer).moves.length, 0);

  assert.deepEqual(
    unlinkedLessons([lesson(from[0]), lesson(''), lesson(longer[1])], longer).map(item => item.planned),
    [from[0]],
  );
});

test('relinked lessons keep the report tied to the new plan', () => {
  const evidence: Evidence = { ...exampleEvidence('elementary-jeonnam-2026-draft-v1') };
  const before = localDraftProvider.generate(exampleResearch, evidence);
  const inputs = { ...exampleResearch, tasks: '2', perTask: '1' };
  const fresh = regenerate(inputs, evidence, 'elementary-jeonnam-2026-draft-v1', before);
  const { lessons, moves } = relinkLessons(evidence.lessons, plannedLessons(before.plan), plannedLessons(fresh.plan));
  assert.ok(moves.length > 0);
  const relinked = regenerate(inputs, { ...evidence, lessons }, 'elementary-jeonnam-2026-draft-v1', before);
  assert.deepEqual(unlinkedLessons(lessons, plannedLessons(relinked.plan)), []);
  const rows = section(relinked, 'report', 'practice')
    .table!.rows.map(cells => cells[0])
    .join(' ');
  for (const name of new Set(lessons.map(item => item.planned).filter(Boolean))) assert.ok(rows.includes(name.split(' ')[0]), name);
});

test('a teacher table survives regeneration and asks for a check when its evidence changes', () => {
  const id = 'elementary-jeonnam-2026-draft-v1';
  const evidence = exampleEvidence(id);
  const draft = localDraftProvider.generate(exampleResearch, evidence, id);
  const results = section(draft, 'report', 'results');
  const mine = { ...results.table!, rows: results.table!.rows.map(cells => [...cells]) as NonNullable<typeof results.table>['rows'] };
  mine.rows[0][1] = '교사가 고친 값';
  const edited: Draft = {
    ...draft,
    report: draft.report.map(item =>
      item.id === 'results' ? { ...item, table: mine, tableEdited: true, tableBasis: tableBasis(results.table) } : item,
    ),
  };

  // Same evidence: the teacher's table stays, nothing to recheck.
  const same = regenerate(exampleResearch, evidence, id, edited);
  assert.equal(section(same, 'report', 'results').table!.rows[0][1], '교사가 고친 값');
  assert.equal(section(same, 'report', 'results').tableReview, undefined);
  assert.deepEqual(sectionsToRecheck(same), []);

  // New counts: the table is kept, the new automatic table waits for the teacher.
  const changed = { ...evidence, metrics: evidence.metrics.map((metric, i) => (i === 0 ? { ...metric, after: '20' } : metric)) };
  const next = regenerate(exampleResearch, changed, id, edited);
  const kept = section(next, 'report', 'results');
  assert.equal(kept.table!.rows[0][1], '교사가 고친 값');
  assert.ok(kept.tableReview && kept.tableReview.rows.length > 0);
  assert.deepEqual(
    sectionsToRecheck(next).map(item => item.id),
    ['results'],
  );
  assert.equal(reviewSummary(getProfile(id).review.criteria, next, { recheck: 1 }).attention > 0, true);

  const accepted = acceptReview(kept);
  assert.equal(accepted.tableReview, undefined);
  assert.equal(accepted.tableBasis, tableBasis(kept.tableReview));
  const settled = regenerate(exampleResearch, changed, id, {
    ...next,
    report: next.report.map(item => (item.id === 'results' ? accepted : item)),
  });
  assert.equal(section(settled, 'report', 'results').tableReview, undefined);

  // The export says the table was changed by hand.
  const lines = documentOutline(next, 'report', id)
    .blocks.filter(block => block.type === 'line')
    .map(block => block.text);
  assert.ok(lines.some(text => text.startsWith('교사 수정 표 · 근거가 바뀜')));
  // The automatic version of the section is still at hand.
  assert.notEqual(automaticSection(next, 'report', 'results', id)!.table!.rows[0][1], '교사가 고친 값');
});

test('drafts made by an earlier version are found and renewed unless the teacher edited them', () => {
  const id = 'field-national-70-2026';
  const draft = localDraftProvider.generate(exampleResearch, exampleEvidence(id), id);
  assert.deepEqual(legacySections(draft, id), []);
  const guide = getProfile(id).documents!.designGuide;
  const old: Draft = {
    ...draft,
    plan: draft.plan.map(item => (item.id === 'design' ? { ...item, paragraphs: [...item.paragraphs, guide] } : item)),
    report: draft.report.map(item =>
      item.id === 'practice' ? { ...item, paragraphs: ['아래 차시는 운영안이다.', ...item.paragraphs], edited: true, basis: 'x' } : item,
    ),
  };
  const found = legacySections(old, id);
  assert.deepEqual(
    found.map(item => [item.kind, item.id, item.edited]),
    [
      ['plan', 'design', false],
      ['report', 'practice', true],
    ],
  );
  assert.equal(reviewSummary(getProfile(id).review.criteria, old, { legacy: found.length }).attention > 0, true);
  const renewed = regenerate(old.inputs, old.evidence, id, old);
  assert.deepEqual(
    legacySections(renewed, id).map(item => item.id),
    ['practice'],
  );
});

test('the materials contest uses its own making stages and a usage observation tool', () => {
  for (const id of ['materials-national-57-2026', 'materials-national-58-2027'] as const) {
    assert.ok(isMaterialsContest(id));
    assert.equal(defaultTool(id), 'usage');
    const draft = localDraftProvider.generate({ ...exampleResearch, tasks: '3' }, exampleEvidence(id), id);
    assert.deepEqual(
      section(draft, 'plan', 'schedule').table!.rows.map(cells => cells[1]),
      ['설계', '제작', '현장 적용', '개선·보급'],
    );
    assert.ok(!draft.plan.flatMap(item => item.paragraphs).some(text => text.includes('실천 과제 3개')));
    assert.equal(section(draft, 'plan', 'measure').table!.title, '자료 사용 관찰표(초안)');
  }
  assert.equal(defaultTool('field-national-71-2027'), 'rubric');
  assert.equal(toolId('', 'usage'), 'usage');
  assert.equal(toolId('survey', 'usage'), 'survey');
});

test('rubric descriptors name each practice task', () => {
  const model = lessonModel('국어', '');
  const table = toolTable('rubric', model, '국어');
  for (const [task, good, , low] of table.rows) {
    assert.ok(good.includes(`‘${task}’`), good);
    assert.ok(low.includes(`‘${task}’`), low);
  }
});

test('2027 KFTA editions keep the checked rules and leave the 2026 projects alone', () => {
  const ids = profiles.map(item => item.id);
  for (const id of ['field-national-70-2026', 'field-national-71-2027', 'materials-national-57-2026', 'materials-national-58-2027'])
    assert.ok(ids.includes(id as ProfileId), id);
  const field = getProfile('field-national-71-2027');
  assert.equal(field.edition, '2027년도 제71회 · 전국 본선');
  assert.deepEqual(
    field.review.criteria.map(item => item.points),
    [50, 25, 15, 10],
  );
  assert.equal(field.pageLimit?.pages, 50);
  assert.equal(field.summaryLimit?.figures, false);
  assert.match(field.documents!.designGuide, /교사가 행복한 학교, 함께 성장하는 교육공동체/);
  assert.ok(field.sources.every(source => source.type !== 'reference'));
  const materials = getProfile('materials-national-58-2027');
  assert.deepEqual(
    materials.review.criteria.map(item => item.points),
    [20, 20, 20, 20, 20],
  );
  assert.equal(materials.pageLimit?.pages, 30);
  assert.match(getProfile('field-national-70-2026').documents!.designGuide, /제70회/);
});

test('backups keep edited tables and reference kinds, and reject malformed ones', () => {
  const id = 'elementary-jeonnam-2026-draft-v1';
  const evidence = {
    ...exampleEvidence(id),
    references: [{ ...blankReference, id: 'r', author: '가상', title: '가상 문헌', kind: 'journal' as const }],
  };
  const draft = localDraftProvider.generate(exampleResearch, evidence, id);
  const table = section(draft, 'report', 'results').table!;
  const edited = {
    ...draft,
    report: draft.report.map(item =>
      item.id === 'results' ? { ...item, tableEdited: true, tableBasis: tableBasis(table), tableReview: table, reviewBasis: 'abc' } : item,
    ),
  };
  const project = { ...blankProject, inputs: exampleResearch, evidence, draft: edited };
  const restored = parseBackup(JSON.stringify(project));
  assert.equal(restored.evidence.references?.[0].kind, 'journal');
  assert.equal(section(restored.draft!, 'report', 'results').tableEdited, true);
  assert.throws(() =>
    parseBackup(JSON.stringify({ ...project, evidence: { ...evidence, references: [{ ...evidence.references[0], kind: 'blog' }] } })),
  );
  assert.throws(() =>
    parseBackup(JSON.stringify({ ...project, draft: { ...edited, report: edited.report.map(item => ({ ...item, tableEdited: 'yes' })) } })),
  );
});
