import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  markStat,
  statsSummary,
  acceptReview,
  sectionBasis,
  sectionsToRecheck,
  lessonDateIssues,
  blankEvidence,
  blankLesson,
  blankMetric,
  changedSections,
  clipSentences,
  summaryCheck,
  summaryItems,
  contestExamples,
  estimatePages,
  pageEstimate,
  planWording,
  plannedStatus,
  sectionDiffs,
  plannedLessons,
  revisionChanged,
  replaceDraft,
  withVersion,
  blankProject,
  blankResearch,
  carryEdits,
  changedFields,
  chapterTitles,
  commonReviewStatuses,
  criteriaForSection,
  evidenceEntered,
  reviewSummary,
  sectionLinks,
  exampleResearch,
  exportBlocker,
  localDraftProvider,
  reportEvidence,
  summarizeMetric,
  updateReport,
  validateResearch,
} from '../src/research';
import { newProject, type Project } from '../src/research';
import type { ProfileId } from '../src/competition';
import { makeFullBackup, parseBackup, parseFullBackup, planRestore, projectLimit } from '../src/storage';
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
  const matched = {
    ...blankMetric,
    label: '설명 점수',
    unit: '점',
    before: '2.3',
    after: '3.2',
    beforeN: '24',
    afterN: '24',
    sameGroup: true,
  };
  assert.equal(summarizeMetric(matched).difference, 0.9);
  assert.equal(summarizeMetric({ ...matched, after: '2.3' }).difference, 0);
  assert.equal(summarizeMetric({ ...matched, afterN: '23' }).difference, null);
  assert.equal(summarizeMetric({ ...matched, sameGroup: false }).difference, null);
  const outcomes = reportEvidence({ ...blankEvidence, metrics: [{ ...matched, unit: '%', after: '101' }] });
  assert.equal(outcomes.find(section => section.id === 'results')?.table, undefined);
});

test('holds back a comparison whose valid count is larger than the class', () => {
  const matched = {
    ...blankMetric,
    label: '설명 점수',
    unit: '점',
    before: '2.3',
    after: '3.2',
    beforeN: '24',
    afterN: '24',
    sameGroup: true,
  };
  assert.equal(summarizeMetric(matched, '24').comparable, true);
  assert.equal(summarizeMetric(matched, '').comparable, true, 'an undecided class size does not block');
  const over = summarizeMetric({ ...matched, beforeN: '52', afterN: '52' }, '26');
  assert.equal(over.overClass, true);
  assert.equal(over.difference, null);
  const results = reportEvidence({ ...blankEvidence, metrics: [{ ...matched, beforeN: '52', afterN: '52' }] }, undefined, [], '26').find(
    section => section.id === 'results',
  )!;
  assert.match(results.paragraphs.join(' '), /유효 인원 확인 필요: 설명 점수 지표의 유효 인원이 연구 대상 인원\(26명\)보다 많다/);
  assert.equal(results.missing, true);
});

test('refreshes the report evidence sections while preserving original edits', () => {
  const draft = localDraftProvider.generate(exampleResearch, blankEvidence);
  draft.report[2] = { ...draft.report[2], edited: true, paragraphs: ['교사의 실행 문안'] };
  const evidence = {
    ...blankEvidence,
    lessons: [{ ...blankLesson, id: 'lesson-1', date: '2026-11-18', activity: '가상 실행', observation: '가상 관찰' }],
  };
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
  const evidence = { ...blankEvidence, lessons: [{ ...blankLesson, id: 'lesson-1', date: '', activity: '가상 실행', observation: '' }] };
  const pendingEvidence = changedFields(draft, exampleResearch, evidence);
  assert.equal(exportBlocker('plan', pendingEvidence), null);
  assert.equal(exportBlocker('report', pendingEvidence), 'evidence');

  const pendingInputs = changedFields(draft, { ...exampleResearch, grade: '4' }, evidence);
  assert.equal(exportBlocker('plan', pendingInputs), 'inputs');
  assert.equal(exportBlocker('report', pendingInputs), 'inputs');
  assert.equal(exportBlocker('report', changedFields(updateReport(draft, evidence), exampleResearch, evidence)), null);
});

test('shows evidence readiness without approving originality or source use', () => {
  const partial = {
    ...blankEvidence,
    lessons: [{ ...blankLesson, id: 'lesson-1', date: '', activity: '가상 실행', observation: '가상 관찰' }],
  };
  const draft = localDraftProvider.generate(exampleResearch, partial);
  assert.deepEqual(commonReviewStatuses(draft), {
    practice: '보완 필요',
    method: '보완 필요',
    originality: '직접 확인',
    sources: '직접 확인',
  });
  const evidence = {
    lessons: [{ ...partial.lessons[0], date: '2026-08-21' }],
    metrics: [
      { ...blankMetric, label: '가상 설명 점수', unit: '점', before: '2.3', after: '3.2', beforeN: '24', afterN: '24', sameGroup: true },
    ],
  };
  assert.deepEqual(commonReviewStatuses(updateReport(draft, evidence)), {
    practice: '기록 입력됨',
    method: '비교 조건 입력됨',
    originality: '직접 확인',
    sources: '직접 확인',
  });
});

test('keeps contest-specific documents, rubric and saved projects under their own profile', () => {
  for (const profile of profiles) {
    const draft = localDraftProvider.generate(exampleResearch, blankEvidence, profile.id);
    const backedUp = parseBackup(JSON.stringify({ ...blankProject, profileId: profile.id, inputs: exampleResearch, draft }));
    assert.equal(backedUp.profileId, profile.id);
    const settings = getProfile(profile.id);
    if (settings.documents) {
      assert.deepEqual(
        draft.report.map(section => section.title),
        settings.documents.report,
      );
      assert.deepEqual(
        updateReport(draft, blankEvidence, profile.id).report.map(section => section.title),
        settings.documents.report,
      );
    }
    const points = settings.review.criteria.map(item => item.points ?? 0);
    assert.equal(
      points.reduce((sum, item) => sum + item, 0),
      settings.layout ? 100 : 0,
    );
  }
  assert.equal(documentLabels(getProfile('materials-national-57-2026')).report, '교육자료설명서');
});

test('treats a blank evidence form as empty even when only the unit is filled', () => {
  assert.equal(blankMetric.unit, '');
  assert.equal(evidenceEntered(blankEvidence), false);
  assert.equal(evidenceEntered({ ...blankEvidence, metrics: [{ ...blankMetric, unit: '점' }] }), false);
  assert.equal(evidenceEntered({ ...blankEvidence, metrics: [{ ...blankMetric, before: '2' }] }), true);
  assert.equal(evidenceEntered({ ...blankEvidence, lessons: [{ ...blankLesson }] }), false);
  assert.equal(evidenceEntered({ ...blankEvidence, lessons: [{ ...blankLesson, activity: '가상' }] }), true);
});

test('previews the same chapter titles the draft generator uses for every contest', () => {
  for (const profile of profiles) {
    const draft = localDraftProvider.generate(exampleResearch, blankEvidence, profile.id);
    const titles = chapterTitles(profile.id);
    assert.deepEqual(
      draft.plan.map(section => section.title),
      [...titles.plan],
    );
    assert.deepEqual(
      draft.report.map(section => section.title),
      [...titles.report],
    );
    for (const kind of ['plan', 'report'] as const) {
      assert.deepEqual(
        Object.keys(sectionLinks[kind]),
        draft[kind].map(section => section.id),
      );
    }
  }
});

test('links review criteria to sections and counts review states for the export summary', () => {
  const digital = getProfile('digital-national-20-2026');
  assert.deepEqual(
    criteriaForSection(digital.review.criteria, 'report', 'method').map(item => item.title),
    ['연구방법의 타당성'],
  );
  assert.deepEqual(
    criteriaForSection(digital.review.criteria, 'report', 'results').map(item => item.title),
    ['연구 결과의 효과성'],
  );
  const draft = localDraftProvider.generate(exampleResearch, blankEvidence);
  assert.deepEqual(reviewSummary(getProfile(blankProject.profileId).review.criteria, draft), { attention: 2, manual: 3, done: 0 });
});

test('opens version 1 backups and stored projects as version 2 without losing records', () => {
  const v1Evidence = {
    lessons: [{ id: 'old-1', date: '2026-05-01', activity: '가상 실행', observation: '가상 관찰' }],
    metric: { label: '가상 점수', unit: '점', before: '2', beforeN: '20', after: '3', afterN: '20', sameGroup: true },
  };
  const draft = localDraftProvider.generate(exampleResearch, blankEvidence);
  const v1 = {
    version: 1,
    profileId: blankProject.profileId,
    inputs: exampleResearch,
    evidence: v1Evidence,
    draft: { ...draft, evidence: v1Evidence },
  };
  const project = parseBackup(JSON.stringify(v1));
  assert.equal(project.version, 2);
  assert.equal(project.profileRevision, getProfile(blankProject.profileId).revision);
  assert.deepEqual(project.history, []);
  assert.deepEqual(project.evidence.lessons[0], {
    ...blankLesson,
    id: 'old-1',
    date: '2026-05-01',
    activity: '가상 실행',
    observation: '가상 관찰',
  });
  assert.equal(project.evidence.metrics.length, 1);
  assert.equal(project.evidence.metrics[0].before, '2');
  assert.equal(project.draft?.evidence.metrics[0].label, '가상 점수');
  assert.equal(revisionChanged(project), false);

  const unused = parseBackup(
    JSON.stringify({
      ...v1,
      evidence: {
        lessons: [],
        metric: { ...v1Evidence.metric, label: '', before: '', beforeN: '', after: '', afterN: '', sameGroup: false },
      },
      draft: null,
    }),
  );
  assert.deepEqual(unused.evidence.metrics, []);
  assert.equal(parseBackup(JSON.stringify(project)).evidence.metrics[0].id, 'metric-1');
});

test('links lessons to the planned schedule and reports changed or skipped lessons', () => {
  const draft = localDraftProvider.generate(exampleResearch, blankEvidence);
  const planned = plannedLessons(draft.plan);
  assert.deepEqual(planned, ['1차시 출발점 확인', '2차시 근거 찾기', '3차시 비교와 수정', '4차시 전이와 성찰']);
  const evidence = {
    ...blankEvidence,
    lessons: [
      { ...blankLesson, id: 'a', planned: planned[0], date: '2026-05-01', activity: '사전 과제', observation: '관찰' },
      {
        ...blankLesson,
        id: 'b',
        planned: planned[1],
        status: 'changed' as const,
        date: '2026-05-08',
        activity: '모둠 비교',
        observation: '관찰',
        note: '시간 부족',
      },
      { ...blankLesson, id: 'c', planned: planned[2], status: 'skipped' as const, date: '2026-05-15', note: '학교 행사' },
    ],
  };
  const practice = updateReport(draft, evidence).report.find(section => section.id === 'practice')!;
  assert.match(practice.paragraphs[0], /계획대로 1건, 바꿔서 실행 1건, 실행하지 못함 1건/);
  assert.match(practice.paragraphs[0], /기록이 없는 계획 차시: 4차시 전이와 성찰/);
  assert.deepEqual(practice.table?.headers, ['계획 차시', '실행일', '실제 활동', '관찰 내용']);
  assert.equal(practice.table?.rows[1][2], '모둠 비교 (변경: 시간 부족)');
  assert.equal(practice.table?.rows[2][2], '실행하지 못함: 학교 행사');
  assert.equal(commonReviewStatuses(updateReport(draft, evidence)).practice, '기록 입력됨');
  const missingReason = { ...evidence, lessons: [{ ...evidence.lessons[1], note: '' }] };
  assert.equal(commonReviewStatuses(updateReport(draft, missingReason)).practice, '보완 필요');
});

test('reports several metrics and holds interpretation until every one is comparable', () => {
  const draft = localDraftProvider.generate(exampleResearch, blankEvidence);
  const ready = {
    ...blankMetric,
    id: 'm1',
    label: '설명 점수',
    unit: '점',
    before: '2',
    beforeN: '24',
    after: '3',
    afterN: '24',
    sameGroup: true,
    missing: '결석 1명 제외',
  };
  const pending = { ...ready, id: 'm2', label: '참여 비율', unit: '%', before: '50', after: '70', afterN: '22', missing: '' };
  const evidence = { ...blankEvidence, metrics: [ready, pending] };
  const updated = updateReport(draft, evidence);
  const results = updated.report.find(section => section.id === 'results')!;
  assert.equal(results.missing, true);
  assert.deepEqual(results.table?.rows, [
    ['설명 점수 (점)', '2 (24명)', '3 (24명)', '+1점'],
    ['참여 비율 (%)', '50 (24명)', '70 (22명)', '비교 조건 확인 필요'],
  ]);
  assert.match(results.paragraphs[0], /비교 조건 확인 필요: 참여 비율/);
  assert.match(results.paragraphs[0], /결측·제외 기준: 설명 점수 — 결석 1명 제외/);
  assert.match(results.paragraphs[0], /결측·제외 기준 미입력: 참여 비율/);
  assert.equal(commonReviewStatuses(updated).method, '보완 필요');
  const both = updateReport(draft, { ...evidence, metrics: [ready, { ...pending, afterN: '24' }] });
  assert.equal(both.report.find(section => section.id === 'results')!.missing, false);
  assert.equal(commonReviewStatuses(both).method, '비교 조건 입력됨');
});

const edited0 = (d: Project['draft'] & object) => ({
  ...d,
  plan: d.plan.map((section, i) => (i ? section : { ...section, paragraphs: ['다른 문장'] })),
});

test('keeps the last ten drafts, newest first, and names the sections that differ', () => {
  const draft = localDraftProvider.generate(exampleResearch, blankEvidence);
  let project: Project = { ...blankProject, inputs: exampleResearch, draft };
  for (let i = 0; i < 12; i += 1) project = withVersion(project, `버전 ${i}`, `2026-12-${String(i + 1).padStart(2, '0')}T00:00:00.000Z`);
  assert.equal(project.history.length, 10);
  assert.equal(project.history[0].reason, '버전 11');
  assert.equal(withVersion(blankProject, '초안 없음'), blankProject);
  assert.equal(replaceDraft(project, project.draft!, '같은 초안'), project);
  assert.equal(replaceDraft(project, edited0(project.draft!), '바뀐 초안').history[0].reason, '바뀐 초안');
  const edited = {
    ...draft,
    report: draft.report.map(section => (section.id === 'overview' ? { ...section, paragraphs: ['바뀐 문장'] } : section)),
  };
  assert.deepEqual(changedSections(draft, edited), [{ kind: 'report', id: 'overview', title: '연구 배경과 목적' }]);
  const restored = parseBackup(JSON.stringify(project));
  assert.equal(restored.history.length, 10);
  assert.throws(() => parseBackup(JSON.stringify({ ...project, history: [...project.history, project.history[0]] })), /버전 기록/);
});

test('notices when a project follows an older contest revision', () => {
  assert.equal(revisionChanged(blankProject), false);
  assert.equal(revisionChanged({ ...blankProject, profileRevision: '2026-01-01' }), true);
  for (const profile of profiles) {
    assert.match(profile.revision, /^\d{4}-\d{2}-\d{2}$/);
    for (const source of profile.sources) assert.match(source.recorded, /^\d{4}-\d{2}-\d{2}$/, source.title);
  }
});

test('marks a planned lesson complete only when its record is finished', () => {
  const planned = ['1차시 A', '2차시 B', '3차시 C'];
  const evidence = {
    ...blankEvidence,
    lessons: [
      { ...blankLesson, id: 'a', planned: '1차시 A', date: '2026-05-01', activity: '활동', observation: '관찰' },
      { ...blankLesson, id: 'b', planned: '2차시 B' },
    ],
  };
  assert.deepEqual(plannedStatus(evidence, planned), { '1차시 A': 'complete', '2차시 B': 'draft', '3차시 C': 'none' });
});

test('writes the real teaching period into the report and flags plan wording', () => {
  const draft = localDraftProvider.generate(exampleResearch, blankEvidence);
  assert.match(draft.report.find(section => section.id === 'method')!.paragraphs[0], /운영 기간\(계획\): 4차시 운영 예정/);
  assert.deepEqual(planWording(draft), []);
  const evidence = {
    ...blankEvidence,
    lessons: [
      { ...blankLesson, id: 'b', date: '2026-05-15', activity: '둘째', observation: '관찰' },
      { ...blankLesson, id: 'a', date: '2026-05-01', activity: '첫째', observation: '관찰' },
    ],
  };
  const updated = updateReport(draft, evidence);
  assert.match(
    updated.report.find(section => section.id === 'practice')!.paragraphs[0],
    /실제 운영 기간\(실행일 기준\): 2026\. 5\. 1\.~2026\. 5\. 15\./,
  );
  const edited = {
    ...updated,
    report: updated.report.map(section =>
      section.id === 'conclusion' ? { ...section, paragraphs: ['다음 학기에 적용할 예정이다.', '효과가 클 것으로 기대된다.'] } : section,
    ),
  };
  assert.deepEqual(
    planWording(edited).map(item => item.match),
    ['예정이다', '기대된다'],
  );
  assert.equal(reviewSummary([], edited, { planPhrases: 2 }).attention, 1);
});

test('estimates pages against the official limit and compares versions by paragraph', () => {
  const draft = localDraftProvider.generate(contestExamples['field-national-70-2026']!, blankEvidence, 'field-national-70-2026');
  const estimate = pageEstimate(getProfile('field-national-70-2026'), draft)!;
  assert.equal(estimate.pages, 50);
  assert.ok(estimate.estimate > 0 && estimate.estimate < 5);
  assert.equal(pageEstimate(getProfile('elementary-jeonnam-2026-draft-v1'), draft), null);
  const long = [{ id: 'x', title: '긴 절', paragraphs: Array(90).fill('가'.repeat(42)) }];
  assert.equal(estimatePages(long), 2.0);
  const edited = {
    ...draft,
    report: draft.report.map(section =>
      section.id === 'overview' ? { ...section, paragraphs: [section.paragraphs[0], '새 문단'] } : section,
    ),
  };
  const [diff] = sectionDiffs(draft, edited);
  assert.equal(diff.id, 'overview');
  assert.deepEqual(
    diff.after.filter(line => line.changed).map(line => line.line),
    ['새 문단'],
  );
  assert.equal(diff.before.filter(line => line.changed).length, draft.report[0].paragraphs.length - 1);
});

test('keeps identity marks in backups and opens version 2 backups that predate them', () => {
  const project = { ...blankProject, ignoredFindings: ['지역명|순천'] };
  assert.deepEqual(parseBackup(JSON.stringify(project)).ignoredFindings, ['지역명|순천']);
  const { ignoredFindings: _, ...older } = project;
  assert.deepEqual(parseBackup(JSON.stringify(older)).ignoredFindings, []);
  assert.throws(() => parseBackup(JSON.stringify({ ...project, ignoredFindings: [1] })), /식별 정보 점검/);
});

test('builds the summary from whole sentences and keeps the teacher’s items', () => {
  assert.equal(clipSentences('첫 문장이다. 둘째 문장이다.', 8), '첫 문장이다.');
  assert.equal(clipSentences('가'.repeat(20), 10), `${'가'.repeat(7)}…`);
  const id = 'field-national-70-2026';
  const draft = localDraftProvider.generate(contestExamples[id]!, blankEvidence, id);
  const items = summaryItems(draft, id)!;
  assert.equal(items.length, 5);
  assert.ok(items.every(item => !item.edited && item.text.length <= 175));
  assert.equal(summaryItems(draft, 'elementary-jeonnam-2026-draft-v1'), null);
  const edited = { ...draft, summary: [null, '직접 쓴 대상과 기간'] };
  assert.equal(summaryItems(edited, id)![1].text, '직접 쓴 대상과 기간');
  assert.equal(summaryItems(edited, id)![1].edited, true);
  assert.equal(summaryItems(edited, id)![0].text, items[0].text);
  const check = summaryCheck({ ...draft, summary: Array(5).fill('가'.repeat(1400)) }, id)!;
  assert.equal(check.limit!.pages, 1);
  assert.equal(check.over, true);
  assert.deepEqual(
    changedSections(draft, edited).map(item => item.id),
    ['summary'],
  );
  const restored = parseBackup(JSON.stringify({ ...blankProject, profileId: id, inputs: contestExamples[id], draft: edited }));
  assert.deepEqual(restored.draft!.summary, [null, '직접 쓴 대상과 기간']);
  assert.throws(
    () => parseBackup(JSON.stringify({ ...blankProject, profileId: id, inputs: contestExamples[id], draft: { ...draft, summary: [3] } })),
    /문서 구조/,
  );
});

test('a full backup restores every contest without overwriting written work or adding copies', () => {
  const written = (id: ProfileId, title: string): Project => ({ ...newProject(id), inputs: { ...exampleResearch, title } });
  const J = 'elementary-jeonnam-2026-draft-v1' as ProfileId,
    D = 'digital-national-20-2026' as ProfileId;
  const jeonnam = written(J, '전남 연구');
  const digital = written(D, '디지털 연구');
  const text = makeFullBackup([jeonnam, digital, written(D, '디지털 둘째')], '2026-12-01T00:00:00.000Z');
  const restored = parseFullBackup(text)!;
  assert.equal(restored.length, 3);
  assert.equal(parseFullBackup(JSON.stringify(jeonnam)), null, 'a single project backup is not a full backup');

  let n = 0;
  const id = () => `r${++n}`;
  // An empty browser: each contest's first project takes the first slot.
  const fresh = planRestore([], restored, id);
  assert.deepEqual(
    fresh.writes.map(item => item.slot),
    ['current', D, `${D}#r1`],
  );
  // A blank first slot may be replaced, written work never is, and the same project is not added twice.
  const existing = [
    { slot: 'current', project: newProject(J) },
    { slot: D, project: written(D, '이미 쓰던 연구') },
    { slot: `${D}#old`, project: digital },
  ];
  const again = planRestore(existing, restored, id);
  assert.deepEqual(
    again.writes.map(item => [item.slot, item.project.inputs.title]),
    [
      ['current', '전남 연구'],
      [`${D}#r2`, '디지털 둘째'],
    ],
  );
  assert.equal(again.duplicates, 1);
  // A contest at the project limit takes no more.
  const full = Array.from({ length: projectLimit }, (_, i) => ({ slot: i ? `${D}#f${i}` : D, project: written(D, `기존 ${i}`) }));
  assert.equal(planRestore(full, restored, id).overLimit, 2);
  assert.throws(() => parseFullBackup(JSON.stringify({ kind: 'research-studio-all-projects', version: 1, projects: [{ version: 9 }] })));
});

test('points out lesson dates that a reviewer would question', () => {
  const planned = ['1차시 출발점 확인', '2차시 근거 찾기', '3차시 질문 응답'];
  const lesson = (id: string, plannedLesson: string, date: string, status: 'done' | 'changed' | 'skipped' = 'done') => ({
    ...blankLesson,
    id,
    planned: plannedLesson,
    date,
    status,
    activity: '활동',
  });
  assert.deepEqual(
    lessonDateIssues([lesson('a', planned[0], '2026-11-02'), lesson('b', planned[1], '2026-11-09')], planned, '2026-12-01'),
    [],
  );
  const issues = lessonDateIssues(
    [
      lesson('a', planned[0], '2026-11-10'),
      lesson('b', planned[1], '2026-11-03'),
      lesson('c', planned[2], '2026-12-20'),
      lesson('d', planned[2], '2026-11-24', 'changed'),
      lesson('e', '', '2026-12-30', 'skipped'),
    ],
    planned,
    '2026-12-01',
  );
  assert.deepEqual(
    issues.map(item => [item.lessonId, item.level]),
    [
      ['b', 'fix'],
      ['c', 'fix'],
      ['c', 'note'],
      ['d', 'note'],
    ],
  );
  assert.match(issues[0].message, /1차시 출발점 확인 뒤인데 실행일이 더 이릅니다/);
  assert.match(issues[1].message, /오늘 이후/);
  assert.match(issues[2].message, /기록 4에서도/);
});

test('flags an edited section whose evidence changed and keeps the teacher text', () => {
  const metric = {
    ...blankMetric,
    id: 'm',
    label: '설명 점수',
    unit: '점',
    before: '2.1',
    beforeN: '24',
    after: '3.0',
    afterN: '24',
    sameGroup: true,
  };
  const draft = updateReport(localDraftProvider.generate(exampleResearch, blankEvidence), { ...blankEvidence, metrics: [metric] });
  const results = draft.report.find(section => section.id === 'results')!;
  // The teacher rewrites the result text with the current number.
  const edited = {
    ...draft,
    report: draft.report.map(section =>
      section.id === 'results'
        ? { ...section, paragraphs: ['설명 점수가 0.9점 올랐다.'], edited: true, basis: sectionBasis(results) }
        : section,
    ),
  };
  assert.deepEqual(sectionsToRecheck(updateReport(edited, edited.evidence)), [], 'the same evidence needs no re-check');
  const changed = updateReport(edited, { ...edited.evidence, metrics: [{ ...metric, after: '2.5' }] });
  const flagged = changed.report.find(section => section.id === 'results')!;
  assert.deepEqual(flagged.paragraphs, ['설명 점수가 0.9점 올랐다.']);
  assert.match(flagged.review!.join(' '), /\+0\.4점/);
  assert.equal(flagged.table!.rows[0][2], '2.5 (24명)', 'the table follows the new evidence at once');
  assert.deepEqual(
    sectionsToRecheck(changed).map(item => item.id),
    ['results'],
  );
  assert.equal(reviewSummary([], changed, { recheck: 1 }).attention, 1);
  // Confirming keeps the text and clears the flag until the evidence changes again.
  const confirmed = { ...changed, report: changed.report.map(section => (section.id === 'results' ? acceptReview(section) : section)) };
  assert.deepEqual(sectionsToRecheck(confirmed), []);
  assert.deepEqual(sectionsToRecheck(updateReport(confirmed, confirmed.evidence)), []);
  assert.deepEqual(
    sectionsToRecheck(updateReport(confirmed, { ...confirmed.evidence, metrics: [] })).map(item => item.id),
    ['results', 'conclusion'].filter(id => confirmed.report.find(section => section.id === id)!.edited),
  );
  // Edits saved before fingerprints existed adopt the current automatic content instead of being flagged.
  const legacy = {
    ...draft,
    report: draft.report.map(section => (section.id === 'results' ? { ...section, paragraphs: ['예전 편집'], edited: true } : section)),
  };
  assert.deepEqual(sectionsToRecheck(updateReport(legacy, { ...legacy.evidence, metrics: [{ ...metric, after: '2.5' }] })), []);
});

test('records participants, work samples, measurement dates and shares for counted metrics', () => {
  const lesson = {
    ...blankLesson,
    id: 'a',
    date: '2026-11-03',
    activity: '근거 찾기',
    observation: '근거를 말했다.',
    participants: '23',
    artifact: '부록 3 활동지',
  };
  const metric = {
    ...blankMetric,
    id: 'm',
    label: '근거 제시 학생',
    unit: '명',
    before: '6',
    beforeN: '24',
    after: '15',
    afterN: '24',
    sameGroup: true,
    beforeDate: '2026-11-02',
    afterDate: '2026-11-27',
  };
  const sections = reportEvidence({ lessons: [lesson], metrics: [metric] }, undefined, [], '24');
  const practice = sections.find(section => section.id === 'practice')!.table!;
  assert.deepEqual(practice.rows[0].slice(1, 4), ['2026-11-03 · 참여 23명', '근거 찾기', '근거를 말했다. (산출물: 부록 3 활동지)']);
  const results = sections.find(section => section.id === 'results')!.table!;
  assert.deepEqual(results.rows[0].slice(1), [
    '6 (24명 중 25%, 2026. 11. 2. 측정)',
    '15 (24명 중 62.5%, 2026. 11. 27. 측정)',
    '+9명 (+37.5%p)',
  ]);
  assert.equal(summarizeMetric({ ...metric, after: '30' }).comparable, false, 'a count larger than the valid count is not compared');
  assert.equal(summarizeMetric({ ...metric, after: '2.5' }).countsFit, false);
  assert.match(
    lessonDateIssues([{ ...lesson, participants: '30' }], [], '2026-12-01', '24')[0].message,
    /참여 인원\(30명\)이 연구 대상 인원\(24명\)보다 많습니다/,
  );
});

test('keeps the teacher’s own first times without overwriting them', () => {
  const labels = { plan: '연구계획서', report: '연구보고서' };
  let project = markStat(newProject(blankProject.profileId), 'startedAt', '2026-12-01T09:00:00Z');
  assert.equal(statsSummary(project.stats, labels), '첫 초안 전 · 아직 출력 전');
  project = markStat(project, 'startedAt', '2026-12-02T09:00:00Z');
  project = markStat(project, 'firstDraftAt', '2026-12-01T09:04:00Z');
  project = markStat(markStat(project, 'report', '2026-12-03T00:00:00Z'), 'report', '2026-12-04T00:00:00Z');
  assert.equal(project.stats?.startedAt, '2026-12-01T09:00:00Z');
  assert.equal(project.stats?.exported?.report, '2026-12-03T00:00:00Z');
  assert.equal(statsSummary(project.stats, labels), '첫 초안까지 4분 · 연구보고서 출력함');
  assert.equal(statsSummary(undefined, labels), '');
});
