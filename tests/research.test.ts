import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blankEvidence, blankMetric, blankProject, blankResearch, carryEdits, changedFields, chapterTitles, commonReviewStatuses, criteriaForSection, evidenceEntered, reviewSummary, sectionLinks, exampleResearch, exportBlocker, localDraftProvider, reportEvidence, summarizeMetric, updateReport, validateResearch } from '../src/research';
import { parseBackup } from '../src/storage';
import { documentLabels, getProfile, profiles } from '../src/competition';

test('requires the base research fields and permits an undecided participant count', () => {
  assert.deepEqual(Object.keys(validateResearch(blankResearch)), ['subject', 'grade', 'baseline', 'goal']);
  assert.deepEqual(validateResearch({ ...exampleResearch, count: '' }), {});
  assert.ok(validateResearch({ ...exampleResearch, count: '0' }).count);
});

test('generates a proposed lesson plan and flags missing report outcomes', () => {
  const draft = localDraftProvider.generate(exampleResearch, blankEvidence);
  assert.equal(draft.plan[3].table?.rows.length, 4);
  assert.equal(draft.report.find(section => section.id === 'practice')?.missing, true);
  const outcome = draft.report.find(section => section.id === 'results');
  assert.equal(outcome?.missing, true);
  assert.equal(outcome?.table, undefined);
  assert.match(outcome?.paragraphs.join(' ') ?? '', /사후 자료 입력 필요/);
});

test('only computes a difference for comparable measurements', () => {
  const matched = { ...blankMetric, label: '설명 점수', unit: '점', before: '2.3', after: '3.2', beforeN: '24', afterN: '24', sameGroup: true };
  assert.equal(summarizeMetric(matched).difference, .9);
  assert.equal(summarizeMetric({ ...matched, after: '2.3' }).difference, 0);
  assert.equal(summarizeMetric({ ...matched, afterN: '23' }).difference, null);
  assert.equal(summarizeMetric({ ...matched, sameGroup: false }).difference, null);
  const outcomes = reportEvidence({ ...blankEvidence, metric: { ...matched, unit: '%', after: '101' } });
  assert.equal(outcomes.find(section => section.id === 'results')?.table, undefined);
});

test('refreshes the report evidence sections while preserving original edits', () => {
  const draft = localDraftProvider.generate(exampleResearch, blankEvidence);
  draft.report[2] = { ...draft.report[2], edited: true, paragraphs: ['교사의 실행 문안'] };
  const evidence = { ...blankEvidence, lessons: [{ id: 'lesson-1', date: '2026-11-18', activity: '가상 실행', observation: '가상 관찰' }] };
  const updated = updateReport(draft, evidence);
  assert.equal(updated.plan, draft.plan);
  assert.equal(updated.report[0], draft.report[0]);
  assert.equal(updated.report[2].paragraphs[0], '교사의 실행 문안');
  assert.equal(updated.report[2].table?.rows[0][2], '가상 실행');
  assert.equal(changedFields(updated, exampleResearch, evidence).evidence, false);
  assert.equal(changedFields(updated, { ...exampleResearch, grade: '4' }, evidence).inputs, true);
  assert.equal(carryEdits(updated.report, draft.report)[2].edited, true);
});

test('imports the full draft and rejects malformed or mismatched documents', () => {
  const draft = localDraftProvider.generate(exampleResearch, blankEvidence);
  const project = { ...blankProject, inputs: exampleResearch, draft };
  assert.equal(parseBackup(JSON.stringify(project)).draft?.inputs.grade, '5');
  assert.throws(() => parseBackup(JSON.stringify({ ...project, profileId: 'other' })), /백업/);
  assert.throws(() => parseBackup(JSON.stringify({ ...project, draft: { ...draft, report: draft.report.slice(0, 3) } })), /문서 구조/);
});

test('pending evidence blocks only the report while pending research inputs block both files', () => {
  const draft = localDraftProvider.generate(exampleResearch, blankEvidence);
  const evidence = { ...blankEvidence, lessons: [{ id: 'lesson-1', date: '', activity: '가상 실행', observation: '' }] };
  const pendingEvidence = changedFields(draft, exampleResearch, evidence);
  assert.equal(exportBlocker('plan', pendingEvidence), null);
  assert.equal(exportBlocker('report', pendingEvidence), 'evidence');

  const pendingInputs = changedFields(draft, { ...exampleResearch, grade: '4' }, evidence);
  assert.equal(exportBlocker('plan', pendingInputs), 'inputs');
  assert.equal(exportBlocker('report', pendingInputs), 'inputs');
  assert.equal(exportBlocker('report', changedFields(updateReport(draft, evidence), exampleResearch, evidence)), null);
});

test('shows evidence readiness without approving originality or source use', () => {
  const partial = { ...blankEvidence, lessons: [{ id: 'lesson-1', date: '', activity: '가상 실행', observation: '가상 관찰' }] };
  const draft = localDraftProvider.generate(exampleResearch, partial);
  assert.deepEqual(commonReviewStatuses(draft), {
    practice: '보완 필요', method: '보완 필요', originality: '직접 확인', sources: '직접 확인',
  });
  const evidence = {
    lessons: [{ ...partial.lessons[0], date: '2026-08-21' }],
    metric: { ...blankMetric, label: '가상 설명 점수', unit: '점', before: '2.3', after: '3.2', beforeN: '24', afterN: '24', sameGroup: true },
  };
  assert.deepEqual(commonReviewStatuses(updateReport(draft, evidence)), {
    practice: '기록 입력됨', method: '비교 조건 입력됨', originality: '직접 확인', sources: '직접 확인',
  });
});

test('keeps contest-specific documents, rubric and saved projects under their own profile', () => {
  for (const profile of profiles) {
    const draft = localDraftProvider.generate(exampleResearch, blankEvidence, profile.id);
    const backedUp = parseBackup(JSON.stringify({ ...blankProject, profileId: profile.id, inputs: exampleResearch, draft }));
    assert.equal(backedUp.profileId, profile.id);
    const settings = getProfile(profile.id);
    if (settings.documents) {
      assert.deepEqual(draft.report.map(section => section.title), settings.documents.report);
      assert.deepEqual(updateReport(draft, blankEvidence, profile.id).report.map(section => section.title), settings.documents.report);
    }
    const points = settings.review.criteria.map(item => item.points ?? 0);
    assert.equal(points.reduce((sum, item) => sum + item, 0), settings.layout ? 100 : 0);
  }
  assert.equal(documentLabels(getProfile('materials-national-57-2026')).report, '교육자료설명서');
});

test('treats a blank evidence form as empty even when only the unit is filled', () => {
  assert.equal(blankMetric.unit, '');
  assert.equal(evidenceEntered(blankEvidence), false);
  assert.equal(evidenceEntered({ ...blankEvidence, metric: { ...blankMetric, unit: '점' } }), false);
  assert.equal(evidenceEntered({ ...blankEvidence, metric: { ...blankMetric, before: '2' } }), true);
  assert.equal(evidenceEntered({ ...blankEvidence, lessons: [{ id: 'l', date: '', activity: '', observation: '' }] }), false);
  assert.equal(evidenceEntered({ ...blankEvidence, lessons: [{ id: 'l', date: '', activity: '가상', observation: '' }] }), true);
});

test('previews the same chapter titles the draft generator uses for every contest', () => {
  for (const profile of profiles) {
    const draft = localDraftProvider.generate(exampleResearch, blankEvidence, profile.id);
    const titles = chapterTitles(profile.id);
    assert.deepEqual(draft.plan.map(section => section.title), [...titles.plan]);
    assert.deepEqual(draft.report.map(section => section.title), [...titles.report]);
    for (const kind of ['plan', 'report'] as const) {
      assert.deepEqual(Object.keys(sectionLinks[kind]), draft[kind].map(section => section.id));
    }
  }
});

test('links review criteria to sections and counts review states for the export summary', () => {
  const digital = getProfile('digital-national-20-2026');
  assert.deepEqual(criteriaForSection(digital.review.criteria, 'report', 'method').map(item => item.title), ['연구방법의 타당성']);
  assert.deepEqual(criteriaForSection(digital.review.criteria, 'report', 'results').map(item => item.title), ['연구 결과의 효과성']);
  const draft = localDraftProvider.generate(exampleResearch, blankEvidence);
  assert.deepEqual(reviewSummary(getProfile(blankProject.profileId).review.criteria, draft), { attention: 2, manual: 3, done: 0 });
});
