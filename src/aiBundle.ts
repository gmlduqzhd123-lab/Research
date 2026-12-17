import {
  aiBase,
  aiFiles,
  aiRequestKind,
  aiReviewer,
  aiSectionChars,
  aiSuggestionsKind,
  type AiRequest,
  type AiSource,
  type AiSuggestions,
} from './aiCheck';
import { aiUseStatus, documentLabels, getProfile, type ContestProfile } from './competition';
import { exportablePhotos } from './photos';
import { editBasis, replaceDraft, researchTitle, type Draft, type Kind, type Project, type Section } from './research';
import { reviewLimit, type PeerReview } from './review';
import { aiTarget, logAi, type AiLogEntry } from './submission';

const official = (type?: string) => (type === 'reference' ? ('reference' as const) : ('official' as const));

/**
 * What goes to Claude: the research inputs, the evidence the draft was made from, the draft itself and
 * the contest's rules, plus only the photos the teacher masked, checked and has consent for. The project
 * name, colleagues' names, version history and the teacher's timings stay in the browser.
 */
export function makeAiRequest(project: Project, profile: ContestProfile, id: string, createdAt = new Date().toISOString()): AiRequest {
  const draft = project.draft;
  if (!draft) throw new Error('초안을 만든 뒤 AI 작업 폴더를 만들 수 있습니다.');
  const lessons = draft.evidence.lessons;
  const photos = exportablePhotos(draft.evidence).map((photo, index) => {
    const lesson = lessons.find(item => item.id === photo.lessonId);
    return {
      id: photo.id,
      file: `photos/photo-${index + 1}.jpg`,
      lessonId: photo.lessonId,
      lesson: lesson ? [lesson.planned || '계획 외 활동', lesson.date].filter(Boolean).join(' · ') : '',
      caption: photo.caption,
      takenAt: photo.takenAt,
    };
  });
  const section = (item: Section) => ({
    id: item.id,
    title: item.title,
    paragraphs: item.paragraphs,
    ...(item.table ? { table: item.table } : {}),
    edited: Boolean(item.edited),
    base: aiBase(item),
  });
  const documents = profile.documents;
  return {
    kind: aiRequestKind,
    version: 1,
    id,
    createdAt,
    profileId: profile.id,
    contest: {
      title: profile.title,
      edition: profile.edition,
      track: profile.track,
      labels: documentLabels(profile),
      ...(profile.pageLimit ? { pageLimit: { ...profile.pageLimit } } : {}),
      aiUse: (({ confirmed, text, basis }) => ({ confirmed, text, basis }))(aiUseStatus(profile)),
      criteriaSource: profile.review.citation,
      criteria: profile.review.criteria.map(item => ({
        title: item.title,
        ...(item.points ? { points: item.points } : {}),
        plan: item.plan,
        report: item.report,
      })),
      requirements: (profile.requirements ?? []).map(item => ({ label: item.label, detail: item.detail })),
      ...(documents
        ? {
            guides: {
              design: documents.designGuide,
              action: documents.actionGuide,
              evidence: documents.evidenceGuide,
              notes: documents.notes,
            },
          }
        : {}),
      sources: profile.sources.map(item => ({ title: item.title, url: item.url, type: official((item as { type?: string }).type) })),
    },
    inputs: draft.inputs,
    evidence: { lessons, metrics: draft.evidence.metrics, references: draft.evidence.references ?? [], photos },
    documents: { plan: draft.plan.map(section), report: draft.report.map(section) },
  };
}

/** The open project as a source to check suggestions against; numbers may come from any of its text. */
export function sourceFromProject(project: Project, profile: ContestProfile, requestId?: string): AiSource {
  const draft = project.draft!;
  const section = (item: Section) => ({
    id: item.id,
    title: item.title,
    paragraphs: item.paragraphs,
    ...(item.table ? { table: item.table } : {}),
    edited: Boolean(item.edited),
    base: aiBase(item),
  });
  return {
    ...(requestId ? { requestId } : {}),
    profileId: project.profileId,
    labels: documentLabels(profile),
    documents: { plan: draft.plan.map(section), report: draft.report.map(section) },
    photos: (draft.evidence.photos ?? []).map(photo => ({ id: photo.id, caption: photo.caption })),
    facts: JSON.stringify([
      draft.inputs,
      draft.evidence,
      draft.plan,
      draft.report,
      project.inputs,
      project.evidence,
      profile.pageLimit ?? null,
    ]),
  };
}

/** Where Claude's answer to the previous request goes when the work folder is written again. */
export const previousSuggestions = 'ai-suggestions-이전.json';

/** The version-history reason of the draft kept just before AI suggestions were applied. */
export const aiHistoryReason = 'AI 제안 반영 전';

export type AiChoice = { sections: ReadonlySet<string>; captions: ReadonlySet<string>; notes: boolean };
export const sectionKey = (kind: Kind, id: string) => `${kind}:${id}`;

/**
 * Takes the suggestions the teacher picked. Sections become edited text marked as AI text until the
 * teacher checks them, the draft before goes to the version history, photo captions change in the
 * evidence and the draft alike, and notes join the section comments like a colleague's review.
 */
export function applyAiSuggestions(
  project: Project,
  suggestions: AiSuggestions,
  choice: AiChoice,
  reviewId: string,
  receivedAt = new Date().toISOString(),
) {
  if (!project.draft) throw new Error('초안을 만든 뒤 AI 제안을 불러올 수 있습니다.');
  let draft: Draft = project.draft;
  const taken = { sections: 0, captions: 0, notes: 0 };
  const labels = documentLabels(getProfile(project.profileId));
  const log: Omit<AiLogEntry, 'at'>[] = [];
  for (const suggestion of suggestions.sections) {
    if (!choice.sections.has(sectionKey(suggestion.kind, suggestion.id))) continue;
    const kind = suggestion.kind;
    const before = draft;
    draft = {
      ...draft,
      [kind]: draft[kind].map(item =>
        item.id !== suggestion.id
          ? item
          : {
              ...item,
              paragraphs: suggestion.paragraphs,
              edited: true,
              ai: true,
              basis: item.edited ? item.basis : editBasis(before, kind, item, project.profileId),
            },
      ),
    };
    if (draft !== before) {
      taken.sections += 1;
      log.push({ action: 'applied', target: aiTarget(labels, kind, draft[kind].find(item => item.id === suggestion.id)!.title) });
    }
  }
  const captions = new Map(
    suggestions.captions.filter(item => choice.captions.has(item.photoId)).map(item => [item.photoId, item.caption]),
  );
  const recaption = <T extends { photos?: Project['evidence']['photos'] }>(evidence: T): T =>
    evidence.photos?.some(photo => captions.has(photo.id))
      ? {
          ...evidence,
          photos: evidence.photos.map(photo => (captions.has(photo.id) ? { ...photo, caption: captions.get(photo.id)! } : photo)),
        }
      : evidence;
  taken.captions = (project.evidence.photos ?? []).filter(photo => captions.has(photo.id)).length;
  draft = { ...draft, evidence: recaption(draft.evidence) };
  let next: Project = { ...replaceDraft(project, draft, aiHistoryReason, receivedAt), evidence: recaption(project.evidence) };
  const notes = suggestions.notes.filter(note => draft[note.kind].some(item => item.id === note.sectionId));
  if (choice.notes && notes.length) {
    const reviews = next.reviews ?? [];
    if (
      !reviews.some(
        item => item.requestId === suggestions.requestId && item.reviewer === aiReviewer && item.createdAt === suggestions.createdAt,
      )
    ) {
      const review: PeerReview = {
        id: reviewId,
        requestId: suggestions.requestId,
        reviewer: aiReviewer,
        createdAt: suggestions.createdAt,
        receivedAt,
        comments: notes.map(note => ({ kind: note.kind, sectionId: note.sectionId, text: note.text, resolved: false })),
      };
      next = { ...next, reviews: [review, ...reviews].slice(0, reviewLimit) };
      taken.notes = notes.length;
    }
  }
  if (taken.captions) log.push({ action: 'applied', target: `사진 설명 ${taken.captions}건` });
  if (taken.notes) log.push({ action: 'applied', target: `검토 의견 ${taken.notes}건` });
  return { project: logAi(next, log, receivedAt), taken };
}

/** Clears the AI mark once the teacher has read the section; the text stays as edited text. */
export function confirmAiSection(section: Section): Section {
  const { ai: _ai, ...rest } = section;
  return rest;
}

/**
 * The section as it was just before the latest AI suggestions were applied, from the version history,
 * or null when that version has since left the history.
 */
export function sectionBeforeAi(project: Pick<Project, 'history'>, kind: Kind, id: string): Section | null {
  for (const version of project.history) {
    if (version.reason !== aiHistoryReason) continue;
    const before = version.draft?.[kind].find(item => item.id === id);
    if (before) return before;
  }
  return null;
}

/** Puts back the text from before the AI suggestion; the table stays as the current evidence made it. */
export function discardAiSection(current: Section, before: Section): Section {
  const { ai: _ai, basis: _basis, ...rest } = current;
  return {
    ...rest,
    paragraphs: before.paragraphs,
    edited: before.edited,
    ...(before.basis !== undefined ? { basis: before.basis } : {}),
    ...(before.ai ? { ai: true } : {}),
  };
}

/**
 * The JSON part of an answer pasted from a Claude chat: a ```json block when there is one (the one
 * holding the suggestions kind first), otherwise the text from the first brace to the last.
 */
export function extractSuggestions(text: string): string | null {
  const blocks = [...text.matchAll(/```(?:json)?\s*\n([\s\S]*?)```/g)].map(match => match[1].trim());
  const block = blocks.find(item => item.includes(aiSuggestionsKind)) ?? blocks.find(item => item.startsWith('{'));
  if (block) return block;
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  return start >= 0 && end > start ? text.slice(start, end + 1) : null;
}

const lines = (items: readonly string[]) => items.filter(Boolean).join('\n');

/**
 * The folder's CLAUDE.md. Claude Code reads it when it starts in the folder, so the rules travel with
 * the work and always match the app version that wrote it.
 */
export function aiGuide(request: AiRequest, options: { checker: boolean; photos: number; chat?: boolean }) {
  const chat = Boolean(options.chat);
  const { contest } = request;
  const labels = contest.labels;
  const chapters = (kind: Kind) =>
    request.documents[kind]
      .map((item, index) => `  - \`${item.id}\` ${index + 1}. ${item.title}${item.edited ? ' (선생님이 직접 고친 절)' : ''}`)
      .join('\n');
  const limit = contest.pageLimit ? `- 분량: ${labels[contest.pageLimit.kind]} ${contest.pageLimit.basis}` : '';
  const files = chat
    ? `## 자료
- 이 글 맨 끝의 \`${aiFiles.request}\` 코드 블록: 연구 정보(inputs), 실행 기록·사전·사후 집계·참고문헌(evidence), 계획서·보고서 초안의 절(documents), 대회 기준(contest)
- 사진은 보내지 않았습니다. 사진 설명(captions)은 빈 배열로 두세요.
`
    : `## 파일
- \`${aiFiles.request}\`: 연구 정보(inputs), 실행 기록·사전·사후 집계·참고문헌(evidence), 계획서·보고서 초안의 절(documents), 대회 기준(contest)
${options.photos ? `- \`photos/\`: 선생님이 얼굴을 가리고 확인한 수업 사진 ${options.photos}장. evidence.photos에 사진마다 id, file, 연결된 차시가 있습니다.\n` : ''}${options.checker ? `- \`${aiFiles.checker}\`: 제안 파일 검사 도구(Node.js 필요)\n- \`${aiFiles.server}\`: Claude 데스크톱 앱에 연결하는 도구 서버(선택)\n` : ''}- \`${aiFiles.suggestions}\`: 여기에 제안을 저장합니다. 없으면 새로 만드세요.
- \`${previousSuggestions}\`(있을 때): 이 폴더를 다시 쓰기 전 요청에 대한 답입니다. 앱은 읽지 않습니다. 고치지 말고 필요하면 참고만 하세요.
`;
  return `# 연구대회 작업실 · ${chat ? 'Claude 채팅 요청' : 'AI 작업 폴더'}

${
  chat
    ? `‘연구대회 작업실’ 앱이 만든 요청입니다. 선생님의 **${contest.title}(${contest.edition})** ${labels.plan}·${labels.report} 초안을 함께 다듬습니다.
앱은 답에 담긴 제안 JSON 하나만 읽습니다.`
    : `이 폴더는 ‘연구대회 작업실’ 앱이 만든 AI 작업 폴더입니다. 선생님의 **${contest.title}(${contest.edition})** ${labels.plan}·${labels.report} 초안을 함께 다듬습니다.
앱은 이 폴더의 \`${aiFiles.suggestions}\`만 읽습니다. 다른 파일은 고치지 마세요.`
}

${files}
## 선생님과 할 수 있는 일
선생님이 고른 일만 하세요. 고르지 않았으면 아래 목록을 보여 주고 무엇을 할지 물어보세요.
1. **보고서 말투 고치기**: ${labels.report}에 남은 계획 표현(‘~할 것이다’, ‘~예정이다’, ‘~하고자 한다’)을 실제로 한 일의 과거형으로 바꿉니다.
2. **실천 과정·결과·결론 다듬기**: 실행 기록(evidence.lessons)과 집계(evidence.metrics)에 있는 사실과 숫자만으로 문장을 더 분명하게 씁니다.
3. **사진 설명 쓰기**: ${chat ? '채팅에는 사진을 보내지 않았으므로 할 수 없습니다. 선생님께 AI 작업 폴더로 하도록 안내하세요.' : 'photos/의 사진을 보고 수업 장면을 한 문장(40자 안팎)으로 씁니다. 앱이 그림 번호·차시·날짜를 앞에 붙이므로 장면만 쓰세요.'}
4. **심사 기준 점검**: 아래 심사 기준에 비추어 절마다 보완할 점을 notes로 남깁니다. 본문은 바꾸지 않습니다.
5. **계획서 다듬기**: ${labels.plan}의 문장을 읽기 쉽게 고칩니다. 계획서는 앞으로 할 일이므로 계획 표현을 써도 됩니다.

## 반드시 지킬 것
- **사실을 만들지 마세요.** ${aiFiles.request}에 없는 숫자·점수·비율·인원·날짜·학생 반응·인용을 쓰지 마세요. 필요한데 자료에 없으면 본문에 넣지 말고 notes에 “선생님 확인 필요: …”로 남기세요.
- 자료로 계산한 값(예: 사전·사후 평균의 차)은 reason에 계산식을 적으세요.
- 학생 이름, 학교명, 지역명, 연락처, 얼굴·옷차림 같은 외모 특징을 쓰지 마세요. 사진에 글자(이름표·학교명)가 보이면 설명에 옮기지 말고 notes에 알려 주세요.
- 선생님이 직접 고친 절(edited: true)은 선생님의 문장입니다. 뜻을 바꾸지 말고 꼭 필요한 곳만 고치고, reason에 무엇을 고쳤는지 적으세요.
- 한 절은 문단 배열로 쓰고, 문단 안에 빈 줄을 넣지 마세요. 한 절은 ${aiSectionChars.toLocaleString('ko-KR')}자 이내입니다.
- 표(table)는 앱이 기록으로 만듭니다. 표 내용은 제안하지 말고, 바꿀 점은 notes에 쓰세요.
- 공식 규정(contest.sources의 type: "official")과 작성 참고(type: "reference")를 구분하세요. 작성 참고를 규정처럼 말하지 마세요.
${limit}
- 생성형 AI 활용: ${contest.aiUse.confirmed ? `${contest.aiUse.text} (${contest.aiUse.basis})` : contest.aiUse.text}

## 심사 기준 · ${contest.criteriaSource}
${contest.criteria.map(item => `- ${item.title}${item.points ? `(${item.points}점)` : ''}: 계획서 ${item.plan} / 보고서 ${item.report}`).join('\n')}
${contest.guides ? `\n## 대회 작성 주안점\n- 설계: ${contest.guides.design}\n- 실행: ${contest.guides.action}\n- 근거: ${contest.guides.evidence}\n` : ''}
## 절 id
- ${labels.plan}(kind: "plan")
${chapters('plan')}
- ${labels.report}(kind: "report")
${chapters('report')}

## ${chat ? '제안 JSON 형식' : `제안 파일 형식 · ${aiFiles.suggestions}`}
\`\`\`json
{
  "kind": "${aiSuggestionsKind}",
  "version": 1,
  "requestId": "${request.id}",
  "profileId": "${request.profileId}",
  "createdAt": "제안을 만든 시각(ISO 8601)",
  "sections": [
    { "kind": "report", "id": "절 id", "base": "project.json의 그 절 base 값", "paragraphs": ["문단 1", "문단 2"], "reason": "무엇을 왜 고쳤는지 한두 문장" }
  ],
  "captions": [
    { "photoId": "evidence.photos의 id", "caption": "모둠별로 근거 카드를 비교하는 장면", "reason": "선택" }
  ],
  "notes": [
    { "kind": "report", "sectionId": "절 id", "text": "보완할 점 또는 선생님 확인 필요 사항" }
  ]
}
\`\`\`
- 쓰지 않는 항목은 빈 배열로 두세요. 바꾸지 않는 절은 넣지 마세요.
- paragraphs는 그 절의 **전체** 본문입니다. 고친 문단만 넣으면 나머지 문단이 사라집니다.

${
  chat
    ? `## 답하는 방법
1. 무엇을 고쳤는지 짧게 설명하고, 제안 전체를 \`\`\`json 코드 블록 **하나**에 담아 답하세요. 파일을 만들 수 있는 환경이면 \`${aiFiles.suggestions}\` 파일로도 주세요.
2. 선생님께 이렇게 안내하세요: “코드 블록을 복사해 앱의 ‘점검·출력’ 단계 → ‘Claude와 함께 다듬기’ → ‘Claude 채팅으로 하기’의 답 칸에 붙여넣고 ‘답 읽기’를 누르세요. 반영한 절은 직접 읽고 ‘확인 완료’를 눌러야 내려받을 수 있습니다.”
`
    : `## 저장한 뒤
${options.checker ? `1. \`node ${aiFiles.checker}\`를 실행해 검사하세요. 오류를 모두 고치고, 경고는 읽고 필요하면 고친 뒤 다시 검사하세요. Node.js가 없으면 이 단계는 건너뜁니다.\n2.` : '1.'} 선생님께 이렇게 안내하세요: “앱의 ‘점검·출력’ 단계 → ‘Claude와 함께 다듬기’ → ‘AI 제안 불러오기’를 누르고, 반영할 항목을 골라 주세요. 반영한 절은 직접 읽고 ‘확인 완료’를 눌러야 내려받을 수 있습니다.”
`
}`;
}

/** The whole chat request: the guide, then the request as a JSON block the chat can read. */
export function aiChatPrompt(request: AiRequest) {
  return `${aiGuide(request, { checker: false, photos: 0, chat: true })}
## ${aiFiles.request}
\`\`\`json
${JSON.stringify(request)}
\`\`\`
`;
}

/** A short note for the teacher, in the folder beside the files. */
export function aiReadme(request: AiRequest, checker: boolean) {
  return lines([
    '연구대회 작업실 · AI 작업 폴더 사용 방법',
    '',
    `연구: ${researchTitle(request.inputs)}`,
    `대회: ${request.contest.title} (${request.contest.edition})`,
    '',
    '1. Claude Code(터미널): 이 폴더에서 claude 를 실행하고 “보고서 말투를 고쳐 줘”처럼 할 일을 말합니다.',
    '   Claude 데스크톱 앱: Code 탭에서 이 폴더를 고르고 같은 방식으로 말합니다.',
    '2. Claude가 ai-suggestions.json을 저장하면 앱의 ‘점검·출력’ → ‘Claude와 함께 다듬기’ → ‘AI 제안 불러오기’를 누릅니다.',
    '3. 반영할 항목을 고르고, 반영한 절을 직접 읽은 뒤 ‘확인 완료’를 누르면 내려받을 수 있습니다.',
    '',
    '이 폴더의 내용은 Claude에서 열면 Anthropic 서버에서 처리됩니다. 학생 이름·학교명이 없는지 앱의 식별 정보 점검으로 먼저 확인했습니다.',
    checker
      ? 'tools 폴더의 검사 도구는 Node.js가 있을 때 Claude가 실행합니다. Claude 데스크톱 앱 채팅에 연결하는 방법은 앱 저장소의 docs/claude.md를 보세요.'
      : '',
    `만든 시각: ${request.createdAt}`,
  ]);
}

/**
 * Claude Code settings for the folder: the check tool may run and the suggestion file may be written
 * without asking each time. Everything else still asks.
 */
export function aiSettings(checker: boolean) {
  return JSON.stringify(
    {
      permissions: {
        allow: [
          // Edit rules cover every file-writing tool.
          `Edit(${aiFiles.suggestions})`,
          ...(checker ? [`Bash(node ${aiFiles.checker})`] : []),
        ],
      },
    },
    null,
    2,
  );
}

/** Document label and section title for each AI section still waiting for the teacher. */
export function aiPendingLabels(draft: Draft, profile: ContestProfile) {
  const labels = documentLabels(profile);
  return (['plan', 'report'] as const).flatMap(kind =>
    draft[kind].filter(item => item.ai).map(item => ({ kind, id: item.id, label: `${labels[kind]} · ${item.title}` })),
  );
}
