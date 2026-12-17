import assert from 'node:assert/strict';
import { test } from 'node:test';
import { documentLabels, getProfile } from '../src/competition';
import { applyAiSuggestions } from '../src/aiBundle';
import {
  blankMetric,
  exampleEvidence,
  exampleResearch,
  localDraftProvider,
  markStat,
  newProject,
  plannedLessons,
  type Project,
} from '../src/research';
import { parseBackup } from '../src/storage';
import { aiLogLimit, aiStatement, aiUse, dDay, finalChecks, finalProgress, logAi, researchSchedule, usageReport } from '../src/submission';

const id = 'field-national-70-2026' as const;
const profile = getProfile(id);
const report = documentLabels(profile).report;
function project(patch: Partial<Project> = {}): Project {
  const evidence = exampleEvidence(id);
  return {
    ...newProject(id),
    inputs: { ...exampleResearch, count: '24' },
    evidence,
    draft: localDraftProvider.generate({ ...exampleResearch, count: '24' }, evidence, id),
    ...patch,
  };
}

test('the AI log keeps actions and titles only, and the statement names checked sections', () => {
  const base = project();
  const draft = base.draft!;
  const suggestions = {
    kind: 'research-studio-ai-suggestions',
    version: 1,
    requestId: 'r',
    createdAt: '2026-11-30T00:00:00Z',
    summary: '',
    sections: [
      { kind: 'report' as const, id: 'practice', paragraphs: ['고친 문장'] },
      { kind: 'report' as const, id: 'conclusion', paragraphs: ['고친 결론'] },
    ],
    captions: [],
    notes: [],
  };
  const applied = applyAiSuggestions(
    base,
    suggestions as never,
    { sections: new Set(['report:practice', 'report:conclusion']), captions: new Set(), notes: false },
    'review',
    '2026-12-01T09:00:00Z',
  ).project;
  const practice = draft.report.find(section => section.id === 'practice')!.title;
  const conclusion = draft.report.find(section => section.id === 'conclusion')!.title;
  assert.deepEqual(applied.aiLog, [
    { at: '2026-12-01T09:00:00Z', action: 'applied', target: `${report} · ${practice}` },
    { at: '2026-12-01T09:00:00Z', action: 'applied', target: `${report} · ${conclusion}` },
  ]);
  assert.equal(aiStatement(applied.aiLog), '', 'nothing is stated before the teacher checks a section');

  const checked = logAi(
    logAi(applied, [{ action: 'confirmed', target: applied.aiLog![0].target }], '2026-12-02T09:00:00Z'),
    [{ action: 'discarded', target: applied.aiLog![1].target }],
    '2026-12-03T09:00:00Z',
  );
  const use = aiUse(checked.aiLog);
  assert.deepEqual([use.confirmed.length, use.pending.length, use.discarded.length], [1, 0, 1]);
  assert.equal(
    aiStatement(checked.aiLog),
    `연구 주제 설정, 수업 실행, 자료 수집과 분석은 연구자가 직접 수행했다. 생성형 AI(Claude)는 ${report}의 ‘${practice}’ 절 문장 다듬기에 참고로 활용했으며(2026-12-01~2026-12-03), 반영한 문장은 연구자가 실행 기록·집계와 대조해 확인하고 고쳐 썼다.`,
  );
  assert.doesNotMatch(JSON.stringify(checked.aiLog), /고친 문장/);

  const long = logAi(
    base,
    Array.from({ length: aiLogLimit + 5 }, (_, i) => ({ action: 'applied' as const, target: `t${i}` })),
  );
  assert.equal(long.aiLog!.length, aiLogLimit);
  assert.equal(long.aiLog![0].target, 't5');
});

test('the final check lists the official items and drops ticks of items no longer listed', () => {
  const items = finalChecks(profile, project());
  assert.ok(items.some(item => item.id === 'pages' && /앱 추정 약/.test(item.note ?? '')));
  assert.equal(items.filter(item => item.official).length, profile.exportChecks?.length ?? 0);
  assert.equal(
    items.some(item => item.id === 'consent'),
    false,
    'no photos, no consent item',
  );
  const withPhotos = project();
  withPhotos.draft = {
    ...withPhotos.draft!,
    evidence: {
      ...withPhotos.draft!.evidence,
      photoConsent: true,
      photos: [{ id: 'p', lessonId: '', caption: '', takenAt: '', width: 10, height: 10, masked: 0, checked: true }],
    },
  };
  assert.ok(finalChecks(profile, withPhotos).some(item => item.id === 'consent'));
  assert.deepEqual(finalProgress(items, ['pages', 'author', 'gone']), { ticked: 2, total: items.length, complete: false });
  assert.equal(
    finalProgress(
      items,
      items.map(item => item.id),
    ).complete,
    true,
  );
});

test('the schedule orders the teacher’s own dates, counts planned lessons and says what comes next', () => {
  const base = project();
  const planned = plannedLessons(base.draft!.plan);
  const evidence = {
    ...base.evidence,
    lessons: [
      { ...base.evidence.lessons[0], planned: planned[1], date: '2026-05-10', status: 'done' as const },
      { ...base.evidence.lessons[0], id: 'b', planned: planned[0], date: '2026-05-03', status: 'done' as const },
    ],
    metrics: [
      {
        ...blankMetric,
        id: 'm',
        label: '설명 점수',
        unit: '점',
        before: '2',
        beforeN: '24',
        beforeDate: '2026-04-28',
        after: '',
        afterN: '',
      },
    ],
  };
  const schedule = researchSchedule({ ...base, evidence, deadline: '2026-06-30' }, '2026-06-16');
  assert.deepEqual(
    schedule.items.map(item => [item.date, item.kind]),
    [
      ['2026-04-28', 'measure'],
      ['2026-05-03', 'lesson'],
      ['2026-05-10', 'lesson'],
      ['2026-06-30', 'deadline'],
    ],
  );
  assert.equal(schedule.recorded, 2);
  assert.equal(schedule.daysLeft, 14);
  assert.equal(dDay(14), 'D-14');
  assert.equal(dDay(0), '오늘 마감');
  assert.equal(dDay(-3), '마감 3일 지남');
  assert.ok(schedule.next.some(item => item.startsWith(`${planned[2]} 실행 기록 남기기`)));
  assert.ok(schedule.next.includes('‘설명 점수’ 사후 측정 결과 입력하기'));
  assert.ok(!schedule.next.some(item => /마감일/.test(item)));
  assert.ok(researchSchedule({ ...base, evidence }).next.includes('대회 공문에서 제출 마감일을 확인해 적기'));
  assert.deepEqual(researchSchedule(newProject(id)).next, [
    '연구 정보를 넣고 초안을 만들어 차시 계획을 세우기',
    '대회 공문에서 제출 마감일을 확인해 적기',
  ]);
});

test('the usage file holds counts and days only, and refuses a comment with identifying details', () => {
  const base = markStat(
    markStat(
      { ...project(), name: '우리 반 비밀 프로젝트', checks: ['pages'], deadline: '2026-06-30' },
      'startedAt',
      '2026-04-01T09:00:00Z',
    ),
    'firstDraftAt',
    '2026-04-01T09:20:00Z',
  );
  const report = usageReport(profile, base, '  실행 기록 화면이 편했어요. ', '2026-12-15T10:00:00Z');
  assert.equal(report.contest, id);
  assert.equal(report.steps.minutesToFirstDraft, 20);
  assert.equal(report.steps.startedOn, '2026-04-01');
  assert.equal(report.counts.finalChecks, 1);
  assert.equal(report.feedback, '실행 기록 화면이 편했어요.');
  const text = JSON.stringify(report);
  for (const secret of [base.name, base.inputs.goal, base.inputs.baseline, base.evidence.lessons[0]?.observation].filter(Boolean))
    assert.doesNotMatch(text, new RegExp(secret!.slice(0, 12).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.throws(() => usageReport(profile, base, '010-1234-5678로 연락 주세요'), /식별 정보로 보이는 표현/);
});

test('backups keep the AI log, the ticks and the deadline, and reject malformed ones', () => {
  const base = {
    ...project(),
    aiLog: [{ at: '2026-12-01T09:00:00Z', action: 'confirmed' as const, target: '연구보고서 · 결론' }],
    checks: ['pages'],
    deadline: '2026-06-30',
  };
  const restored = parseBackup(JSON.stringify(base));
  assert.deepEqual([restored.aiLog, restored.checks, restored.deadline], [base.aiLog, base.checks, base.deadline]);
  const older = parseBackup(JSON.stringify({ ...base, aiLog: undefined, checks: undefined, deadline: undefined }));
  assert.equal('aiLog' in older || 'checks' in older || 'deadline' in older, false);
  for (const bad of [
    { aiLog: [{ at: 'x', action: 'deleted', target: 'y' }] },
    { aiLog: [{ at: 'x', action: 'applied', target: 'y', text: '본문' }] },
    { checks: [1] },
    { deadline: '6월 30일' },
  ]) {
    assert.throws(() => parseBackup(JSON.stringify({ ...base, ...bad })));
  }
});
