import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addReview,
  makeReviewReply,
  makeReviewRequest,
  openComments,
  parseReviewFile,
  sectionComments,
  setCommentResolved,
} from '../src/review';
import { blankEvidence, exampleResearch, localDraftProvider, newProject } from '../src/research';
import { parseBackup } from '../src/storage';
import type { ProfileId } from '../src/competition';

const id = 'digital-national-20-2026' as ProfileId;
const labels = { plan: '연구계획서', report: '연구보고서' };

test('a review request holds only the document text and a reply comes back as section comments', () => {
  const project = { ...newProject(id), inputs: exampleResearch, draft: localDraftProvider.generate(exampleResearch, blankEvidence, id) };
  const request = makeReviewRequest(project, labels, '제목', 'req-1', '2026-12-12T00:00:00Z');
  const text = JSON.stringify(request);
  assert.ok(!text.includes('"inputs"') && !text.includes('"evidence"'), 'no raw inputs or records');
  const read = parseReviewFile(text);
  assert.equal(read?.type, 'request');
  assert.equal(parseReviewFile(JSON.stringify(project)), null, 'a backup is not a review file');

  const reply = makeReviewReply(
    request,
    ' 동료 교사 ',
    [
      { kind: 'report', sectionId: 'results', text: '사후 검사 문항을 부록에 넣어 주세요.' },
      { kind: 'plan', sectionId: 'need', text: '   ' },
    ],
    '2026-12-13T00:00:00Z',
  );
  assert.equal(reply.reviewer, '동료 교사');
  assert.equal(reply.comments.length, 1, 'empty comments are left out');
  const parsed = parseReviewFile(JSON.stringify(reply));
  assert.equal(parsed?.type, 'reply');

  const first = addReview(project, reply, 'r1', '2026-12-14T00:00:00Z');
  assert.equal(first.added, true);
  assert.equal(addReview(first.project, reply, 'r2').added, false, 'the same file is added once');
  assert.equal(openComments(first.project), 1);
  assert.equal(sectionComments(first.project, 'report', 'results')[0].text, '사후 검사 문항을 부록에 넣어 주세요.');
  const resolved = setCommentResolved(first.project, 'r1', 0, true);
  assert.equal(openComments(resolved), 0);
  // Comments travel with the project backup.
  assert.equal(parseBackup(JSON.stringify(resolved)).reviews?.[0].comments[0].resolved, true);
  assert.throws(() => addReview(newProject('field-national-70-2026' as ProfileId), reply, 'r3'), /디지털교육연구대회/);
  assert.throws(() => parseReviewFile(JSON.stringify({ ...reply, comments: [{ kind: 'x', sectionId: 'a', text: 'b' }] })));
});
