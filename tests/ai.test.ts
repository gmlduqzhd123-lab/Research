import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  aiReviewer,
  aiSuggestionsKind,
  checkAiSuggestions,
  numbersIn,
  readAiRequest,
  readAiSuggestions,
  sourceFromRequest,
  unknownNumbers,
  type AiSuggestions,
} from '../src/aiCheck';
import {
  aiChatPrompt,
  aiGuide,
  aiSettings,
  applyAiSuggestions,
  confirmAiSection,
  discardAiSection,
  extractSuggestions,
  makeAiRequest,
  previousSuggestions,
  sectionBeforeAi,
  sectionKey,
  sourceFromProject,
} from '../src/aiBundle';
import { checkTexts } from '../src/aiTool';
import { getProfile } from '../src/competition';
import {
  aiSections,
  carryEdits,
  exampleEvidence,
  exampleResearch,
  newProject,
  regenerate,
  sectionBasis,
  type Photo,
  type Project,
} from '../src/research';
import { parseBackup } from '../src/storage';

const id = 'field-national-71-2027' as const;
const profile = getProfile(id);

function project(): Project {
  const evidence = exampleEvidence(id);
  const photos: Photo[] = [
    { id: 'p1', lessonId: evidence.lessons[0].id, caption: '', takenAt: '2026-04-03', width: 1280, height: 960, masked: 2, checked: true },
    { id: 'p2', lessonId: '', caption: '', takenAt: '', width: 1280, height: 960, masked: 0, checked: false },
  ];
  const withPhotos = { ...evidence, photos, photoConsent: true };
  return {
    ...newProject(id),
    name: '김하늘 반 프로젝트',
    inputs: exampleResearch,
    evidence: withPhotos,
    draft: regenerate(exampleResearch, withPhotos, id, null),
  };
}

const suggestions = (request: { id: string; profileId: string }, patch: Partial<AiSuggestions> = {}): AiSuggestions => ({
  kind: aiSuggestionsKind,
  version: 1,
  requestId: request.id,
  profileId: request.profileId,
  createdAt: '2026-12-15T10:00:00Z',
  sections: [],
  captions: [],
  notes: [],
  ...patch,
});

test('sends the draft, evidence and contest rules, but only photos the teacher cleared and no names', () => {
  const request = makeAiRequest(project(), profile, 'req-1', '2026-12-15T09:00:00Z');
  const text = JSON.stringify(request);
  assert.equal(request.documents.report.length, 6);
  assert.equal(request.documents.report[0].base, sectionBasis(project().draft!.report[0]));
  // The unchecked photo, the project name and the version history stay in the browser.
  assert.deepEqual(
    request.evidence.photos.map(photo => [photo.id, photo.file]),
    [['p1', 'photos/photo-1.jpg']],
  );
  assert.ok(!text.includes('김하늘'));
  assert.ok(!('history' in request));
  assert.equal(request.contest.aiUse.confirmed, true);
  assert.ok(request.contest.sources.every(source => source.type === 'official' || source.type === 'reference'));
  // Round trip through the file the folder holds.
  assert.equal(readAiRequest(JSON.stringify(request)).id, 'req-1');
  assert.throws(() => readAiRequest('{"kind":"other"}'), /AI 작업 파일이 아닙니다/);
  const consentless = { ...project(), draft: { ...project().draft!, evidence: { ...project().draft!.evidence, photoConsent: false } } };
  assert.equal(makeAiRequest(consentless, profile, 'req-2').evidence.photos.length, 0);
});

test('the folder guide carries the rules, the section ids and the request id', () => {
  const request = makeAiRequest(project(), profile, 'req-1');
  const guide = aiGuide(request, { checker: true, photos: 1 });
  for (const expected of [
    'req-1',
    '"kind": "research-studio-ai-suggestions"',
    '`practice`',
    '사실을 만들지 마세요',
    'node tools/research-studio-check.mjs',
    profile.aiUse!.rule,
  ])
    assert.ok(guide.includes(expected), expected);
  assert.ok(!aiGuide(request, { checker: false, photos: 0 }).includes('node tools'));
  assert.deepEqual(JSON.parse(aiSettings(true)).permissions.allow, [
    'Edit(ai-suggestions.json)',
    'Bash(node tools/research-studio-check.mjs)',
  ]);
});

test('reads a suggestion file and names the place of each mistake', () => {
  assert.equal(readAiSuggestions('{"kind":"research-studio-review"}').matched, false);
  assert.equal(readAiSuggestions('not json').matched, false);
  const bad = readAiSuggestions(
    JSON.stringify({
      kind: aiSuggestionsKind,
      version: 1,
      requestId: 'r',
      profileId: id,
      createdAt: 'now',
      sections: [
        { kind: 'report', id: 'practice', paragraphs: ['첫 문단\n\n둘째 문단'] },
        { kind: 'memo', id: 'x', paragraphs: ['a'] },
        { kind: 'report', id: 'results', paragraphs: ['가'.repeat(3300)] },
      ],
      captions: [{ photoId: 'p1', caption: '' }],
    }),
  );
  assert.equal(bad.matched, true);
  assert.equal(bad.suggestions, null);
  assert.equal(bad.errors.length, 4);
  assert.match(bad.errors.join(' '), /sections\[0\].*빈 줄/);
  assert.match(bad.errors.join(' '), /sections\[1\]/);
  assert.match(bad.errors.join(' '), /3,200자/);
  assert.match(bad.errors.join(' '), /captions\[0\]/);
  assert.match(
    readAiSuggestions(JSON.stringify({ kind: aiSuggestionsKind, version: 1, requestId: 'r', profileId: id, createdAt: 'now' })).errors[0],
    /하나 이상/,
  );
});

test('flags numbers that are not in the data, plan wording and identifying words', () => {
  assert.deepEqual([...numbersIn('3.50점에서 1,240명, 08월')].sort(), ['1240', '3.5', '8']);
  assert.deepEqual(unknownNumbers('평균이 3.2점에서 87%로, 5개 모둠', '사전 3.2'), ['87']);
  const source = project();
  const request = makeAiRequest(source, profile, 'req-1');
  const practice = request.documents.report.find(item => item.id === 'practice')!;
  const result = checkAiSuggestions(
    sourceFromRequest(request),
    suggestions(request, {
      sections: [
        {
          kind: 'report',
          id: 'practice',
          base: practice.base,
          paragraphs: ['학생들의 참여율이 87%로 높아졌으며 다음 학기에도 운영할 예정이다.'],
        },
        { kind: 'report', id: 'results', base: 'wrong', paragraphs: ['한빛초등학교 학생들이 참여했다.'] },
        { kind: 'plan', id: 'nothing', paragraphs: ['없는 절'] },
      ],
      captions: [{ photoId: 'p9', caption: '모둠 활동' }],
      notes: [{ kind: 'report', sectionId: 'practice', text: '참여율 근거 확인 필요' }],
    }),
    true,
  );
  const first = result.sections[0];
  assert.deepEqual(first.unknownNumbers, ['87']);
  assert.ok(first.planWording.length > 0);
  const messages = result.issues.map(item => `${item.level} ${item.where} ${item.message}`).join('\n');
  assert.match(messages, /error .*base가 project.json의 값과 다릅니다/);
  assert.match(messages, /error .*식별 정보: ‘한빛초등학교’/);
  assert.match(messages, /error sections\[2\]/);
  assert.match(messages, /error captions\[0\]/);
  // In the app a changed base is the teacher's own later edit: a warning, not an error.
  const relaxed = checkAiSuggestions(
    sourceFromProject(source, profile, 'req-1'),
    suggestions(request, { sections: [{ kind: 'report', id: 'results', base: 'wrong', paragraphs: ['결과를 정리했다.'] }] }),
  );
  assert.equal(relaxed.sections[0].changedSince, true);
  assert.ok(relaxed.issues.every(item => item.level === 'warn'));
  const stale = checkAiSuggestions(
    sourceFromProject(source, profile, 'req-2'),
    suggestions(request, { notes: [{ kind: 'report', sectionId: 'practice', text: '확인' }] }),
  );
  assert.match(stale.issues[0].message, /이전 폴더/);
});

test('the check tool reports what Claude must fix before the teacher opens the file', () => {
  const request = makeAiRequest(project(), profile, 'req-1');
  const practice = request.documents.report.find(item => item.id === 'practice')!;
  const good = checkTexts(
    JSON.stringify(request),
    JSON.stringify(
      suggestions(request, {
        sections: [{ kind: 'report', id: 'practice', base: practice.base, paragraphs: ['네 차시 동안 모둠별로 근거를 비교했다.'] }],
      }),
    ),
  );
  assert.equal(good.ok, true);
  assert.match(good.report, /오류 0건/);
  const missingBase = checkTexts(
    JSON.stringify(request),
    JSON.stringify(suggestions(request, { sections: [{ kind: 'report', id: 'practice', paragraphs: ['고쳤다.'] }] })),
  );
  assert.equal(missingBase.ok, false);
  assert.match(missingBase.report, /\[오류\].*base/);
  assert.match(checkTexts(JSON.stringify(request), '{').report, /JSON 형식이 아닙니다/);
});

test('applies only chosen suggestions, keeps the old draft and marks AI text until checked', () => {
  const before = project();
  const request = makeAiRequest(before, profile, 'req-1');
  const file = suggestions(request, {
    sections: [
      { kind: 'report', id: 'practice', paragraphs: ['네 차시 동안 모둠별로 근거를 비교했다.'] },
      { kind: 'report', id: 'results', paragraphs: ['고르지 않은 제안'] },
    ],
    captions: [{ photoId: 'p1', caption: '모둠별로 근거 카드를 비교하는 장면' }],
    notes: [
      { kind: 'report', sectionId: 'results', text: '사후 검사 인원 확인 필요' },
      { kind: 'report', sectionId: 'gone', text: '없는 절' },
    ],
  });
  const { project: after, taken } = applyAiSuggestions(
    before,
    file,
    { sections: new Set([sectionKey('report', 'practice')]), captions: new Set(['p1']), notes: true },
    'review-1',
    '2026-12-15T11:00:00Z',
  );
  assert.deepEqual(taken, { sections: 1, captions: 1, notes: 1 });
  const practice = after.draft!.report.find(item => item.id === 'practice')!;
  assert.deepEqual(practice.paragraphs, ['네 차시 동안 모둠별로 근거를 비교했다.']);
  assert.equal(practice.ai, true);
  assert.equal(practice.edited, true);
  assert.equal(practice.basis, sectionBasis(before.draft!.report.find(item => item.id === 'practice')!));
  assert.deepEqual(
    after.draft!.report.find(item => item.id === 'results')!.paragraphs,
    before.draft!.report.find(item => item.id === 'results')!.paragraphs,
  );
  assert.equal(after.history[0].reason, 'AI 제안 반영 전');
  // The caption changes in the evidence and the draft alike, so the report needs no re-apply.
  assert.equal(after.evidence.photos![0].caption, '모둠별로 근거 카드를 비교하는 장면');
  assert.equal(JSON.stringify(after.draft!.evidence), JSON.stringify(after.evidence));
  assert.equal(after.reviews![0].reviewer, aiReviewer);
  assert.deepEqual(
    after.reviews![0].comments.map(item => item.sectionId),
    ['results'],
  );
  assert.deepEqual(
    aiSections(after.draft!).map(item => item.id),
    ['practice'],
  );
  // The same file twice adds its notes once.
  const again = applyAiSuggestions(after, file, { sections: new Set(), captions: new Set(), notes: true }, 'review-2');
  assert.equal(again.taken.notes, 0);
  assert.equal(again.project.reviews!.length, 1);
  // The mark survives storage and a new draft, and goes once the teacher checks the section.
  const restored = parseBackup(JSON.stringify(after));
  assert.equal(restored.draft!.report.find(item => item.id === 'practice')!.ai, true);
  const regenerated = carryEdits(regenerate(after.inputs, after.evidence, id, null).report, after.draft!.report);
  assert.equal(regenerated.find(item => item.id === 'practice')!.ai, true);
  const checked = confirmAiSection(practice);
  assert.equal(checked.ai, undefined);
  assert.equal(checked.edited, true);
});

test('the chat request carries the guide and the data in one text, without photos or file steps', () => {
  const request = makeAiRequest(project(), profile, 'req-chat');
  request.evidence.photos = [];
  const text = aiChatPrompt(request);
  assert.match(text, /Claude 채팅 요청/);
  assert.match(text, /사실을 만들지 마세요/);
  assert.match(text, /```json 코드 블록 \*\*하나\*\*/);
  assert.ok(!text.includes('tools/research-studio-check.mjs'));
  assert.ok(!text.includes('photos/'));
  assert.ok(!text.includes(previousSuggestions));
  // The request rides at the end as JSON the chat can read back exactly.
  const block = text.slice(text.lastIndexOf('```json') + 7, text.lastIndexOf('```')).trim();
  assert.equal(readAiRequest(block).id, 'req-chat');
  // The folder guide is unchanged by the chat option and names the set-aside answer.
  const guide = aiGuide(request, { checker: true, photos: 1 });
  assert.match(guide, /# 연구대회 작업실 · AI 작업 폴더/);
  assert.ok(guide.includes(previousSuggestions));
});

test('finds the suggestions in a pasted chat answer', () => {
  const json = JSON.stringify({ kind: aiSuggestionsKind, version: 1, requestId: 'r', profileId: id, createdAt: 'now', sections: [] });
  assert.equal(extractSuggestions(`보고서 말투를 고쳤습니다.\n\n\`\`\`json\n${json}\n\`\`\`\n확인해 주세요.`), json);
  // A block of other JSON before it does not win, and a bare answer still reads.
  assert.equal(extractSuggestions(`예시: \`\`\`json\n{"a":1}\n\`\`\`\n답:\n\`\`\`\n${json}\n\`\`\``), json);
  assert.equal(extractSuggestions(`여기 있습니다 ${json} 끝`), json);
  assert.equal(extractSuggestions('JSON이 없습니다'), null);
  assert.equal(readAiSuggestions(extractSuggestions(`\`\`\`json\n${json}\n\`\`\``)!).matched, true);
});

test('discarding an AI suggestion puts back the text from before it, keeping the current table', () => {
  const before = project();
  const original = before.draft!.report.find(item => item.id === 'practice')!;
  const request = makeAiRequest(before, profile, 'req-1');
  const file = suggestions(request, { sections: [{ kind: 'report', id: 'practice', paragraphs: ['AI 문장'] }] });
  const { project: after } = applyAiSuggestions(
    before,
    file,
    { sections: new Set([sectionKey('report', 'practice')]), captions: new Set(), notes: false },
    'r1',
  );
  const current = after.draft!.report.find(item => item.id === 'practice')!;
  const previous = sectionBeforeAi(after, 'report', 'practice');
  assert.deepEqual(previous!.paragraphs, original.paragraphs);
  const table = { headers: ['가'], rows: [['나']] };
  const restored = discardAiSection({ ...current, table } as typeof current, previous!);
  assert.deepEqual(restored.paragraphs, original.paragraphs);
  assert.equal(restored.ai, undefined);
  assert.equal(restored.edited, original.edited);
  assert.equal(restored.basis, original.basis);
  assert.deepEqual(restored.table, table);
  // Once that version has left the history there is nothing to put back.
  assert.equal(sectionBeforeAi({ history: [] }, 'report', 'practice'), null);
});
