import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getProfile } from '../src/competition';
import { criterionMax, mockSummary } from '../src/MockReview';
import { newProject } from '../src/research';
import { parseBackup } from '../src/storage';

test('mock judging totals scored criteria and names the weakest by share of its points', () => {
  const criteria = getProfile('materials-national-57-2026').review.criteria;
  assert.equal(criterionMax(criteria[0]), criteria[0].points);
  const summary = mockSummary(criteria, { [criteria[0].id]: { score: 18, note: '' }, [criteria[1].id]: { score: 10, note: '도입 보강' } });
  assert.equal(summary.scored, 2);
  assert.equal(summary.total, 28);
  assert.equal(summary.max, (criteria[0].points ?? 0) + (criteria[1].points ?? 0));
  assert.equal(summary.weakest?.id, criteria[1].id);
  assert.equal(mockSummary(criteria, { [criteria[0].id]: { score: criterionMax(criteria[0]), note: '' } }).weakest, undefined);
});

test('contests without points use a five-point scale', () => {
  const unpointed = getProfile('elementary-jeonnam-2026-draft-v1').review.criteria.find(item => !item.points);
  if (unpointed) assert.equal(criterionMax(unpointed), 5);
});

test('backups keep the mock judging and reject malformed scores', () => {
  const project = { ...newProject('field-national-70-2026'), selfReview: { practice: { score: 4, note: '가상 메모' } } };
  assert.deepEqual(parseBackup(JSON.stringify(project)).selfReview, project.selfReview);
  for (const bad of [
    { practice: { score: '4', note: '' } },
    { practice: { score: 101, note: '' } },
    { practice: { score: 3, note: 'x'.repeat(301) } },
    { practice: { score: 3, note: '', extra: 1 } },
    [],
  ])
    assert.throws(() => parseBackup(JSON.stringify({ ...project, selfReview: bad })), /모의 심사/);
});
