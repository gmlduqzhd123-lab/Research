import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyGenerated, generationRequest } from '../src/generation';
import { blankEvidence, blankLesson, exampleResearch, localDraftProvider, newProject } from '../src/research';
import type { ProfileId } from '../src/competition';

const id = 'digital-national-20-2026' as ProfileId;

test('a generation request carries only allowed, anonymised fields and is blocked by identifying details', () => {
  const project = {
    ...newProject(id),
    name: '김하늘 반 프로젝트',
    inputs: exampleResearch,
    evidence: { ...blankEvidence, lessons: [{ ...blankLesson, id: 'a', activity: '근거 찾기', observation: '모둠 설명이 길어졌다.' }] },
  };
  const result = generationRequest(project, 'report', ['practice']);
  assert.ok('request' in result);
  const text = JSON.stringify(result.request);
  assert.ok(!text.includes('김하늘') && !text.includes(exampleResearch.title), 'no project name or title');
  assert.equal(result.request.lessons[0].observation, '모둠 설명이 길어졌다.');

  const named = {
    ...project,
    evidence: { ...project.evidence, lessons: [{ ...project.evidence.lessons[0], observation: '김하늘 학생이 설명했다. 010-1234-5678' }] },
  };
  const blocked = generationRequest(named, 'report', ['practice']);
  assert.ok('blocked' in blocked);
  assert.deepEqual(blocked.blocked.map(item => item.type).sort(), ['이름으로 보이는 표현', '전화번호']);
  // A caution the teacher marked as not identifying no longer blocks; a certain one always does.
  const marked = { ...named, ignoredFindings: ['이름으로 보이는 표현|김하늘 학생'] };
  const still = generationRequest(marked, 'report', ['practice']);
  assert.ok('blocked' in still && still.blocked.length === 1 && still.blocked[0].type === '전화번호');
});

test('generated sections replace only untouched sections and malformed answers are refused', () => {
  const draft = localDraftProvider.generate(exampleResearch, blankEvidence, id);
  draft.report[1] = { ...draft.report[1], paragraphs: ['교사 문장'], edited: true };
  const {
    draft: next,
    applied,
    skipped,
  } = applyGenerated(draft, 'report', {
    sections: [
      { id: draft.report[0].id, paragraphs: ['새 배경 문장'] },
      { id: draft.report[1].id, paragraphs: ['덮어쓰면 안 되는 문장'] },
      { id: draft.report[2].id, paragraphs: [42] },
    ],
  });
  assert.deepEqual(applied, [draft.report[0].id]);
  assert.deepEqual(skipped, [draft.report[1].id, draft.report[2].id]);
  assert.deepEqual(next.report[0].paragraphs, ['새 배경 문장']);
  assert.deepEqual(next.report[1].paragraphs, ['교사 문장']);
  assert.deepEqual(next.report[2], draft.report[2]);
  assert.throws(() => applyGenerated(draft, 'report', { text: 'x' }));
});
