import assert from 'node:assert/strict';
import { test } from 'node:test';
import { draftRewrites, rewriteShare, sentences, similarity } from '../src/originality';
import { exampleEvidence, exampleResearch, localDraftProvider } from '../src/research';

test('sentences split on sentence ends and line breaks, and drop fragments', () => {
  assert.deepEqual(sentences('첫 문장이다. 두 번째 문장이다!\n세 번째 줄\n- '), ['첫 문장이다.', '두 번째 문장이다!', '세 번째 줄']);
});

test('similarity ignores spacing and punctuation, and tells different text apart', () => {
  assert.equal(similarity('학생들이 근거를 들어 말했다.', '학생들이  근거를 들어 말했다'), 1);
  assert.ok(similarity('학생들이 근거를 들어 말했다.', '학생들은 근거를 들어 말하였다.') > 0.6);
  assert.ok(similarity('학생들이 근거를 들어 말했다.', '모둠별 토의 시간이 길어졌다.') < 0.3);
});

test('the share counts only sentences that differ from the automatic ones, by length', () => {
  const auto = ['학생들은 근거를 찾아 발표하였다. 교사는 활동지를 나누어 주었다.'];
  assert.equal(rewriteShare(auto, auto).share, 0);
  // One word changed in a long sentence still reads as the app's sentence.
  assert.equal(rewriteShare(['학생들은 근거를 찾아서 발표하였다. 교사는 활동지를 나누어 주었다.'], auto).share, 0);
  const mixed = rewriteShare(['학생들은 근거를 찾아 발표하였다. 3모둠은 지도에서 찾은 근거를 서로 비교하며 반박하였다.'], auto);
  assert.ok(mixed.share > 0.5 && mixed.share < 1);
  assert.equal(rewriteShare(['완전히 새로 쓴 문장으로만 채웠다.'], auto).share, 1);
  assert.deepEqual(rewriteShare([], auto), { chars: 0, rewritten: 0, share: 0 });
});

test('a fresh draft is all automatic text, and an edited section counts as rewritten', () => {
  const id = 'field-national-70-2026';
  const draft = localDraftProvider.generate(exampleResearch, exampleEvidence(id), id);
  const fresh = draftRewrites(draft, draft);
  assert.ok(fresh.length > 3);
  assert.ok(fresh.every(item => item.share === 0));
  const edited = {
    ...draft,
    report: draft.report.map((section, index) =>
      index === 1 ? { ...section, paragraphs: ['가상 교사가 직접 관찰한 장면을 길게 적은 새 문단이다. '.repeat(4)] } : section,
    ),
  };
  const rewritten = draftRewrites(edited, draft).find(item => item.kind === 'report' && item.id === draft.report[1].id);
  assert.equal(rewritten?.share, 1);
});
