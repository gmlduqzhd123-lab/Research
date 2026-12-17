import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { aiFiles, numbersIn, readAiSuggestions, unknownNumbers, type AiSource, type AiSuggestions } from './aiCheck';
import {
  aiChatPrompt,
  aiGuide,
  aiPendingLabels,
  aiReadme,
  aiSettings,
  applyAiSuggestions,
  confirmAiSection,
  discardAiSection,
  extractSuggestions,
  makeAiRequest,
  sectionBeforeAi,
  sourceFromProject,
  type AiChoice,
} from './aiBundle';
import { folderSupported, makeZip, pickFolder, readFolderSuggestions, savedFolder, writeFolder, type AiFile } from './aiFolder';
import { AiPanel } from './AiPanel';
import type { useConfirm } from './ConfirmDialog';
import { documentLabels, getProfile, type ContestProfile, type ProfileId } from './competition';
import { downloadFile } from './download';
import { getPhotos } from './photoStore';
import { exportablePhotos } from './photos';
import { readPreference, writePreference } from './preferences';
import type { Finding } from './privacy';
import { aiSections, automaticDraft, automaticSection, newId, type Kind, type Project, type Section } from './research';
import { aiTarget, logAi, type AiLogEntry } from './submission';

const AiReview = lazy(() => import('./AiReview').then(module => ({ default: module.AiReview })));

const aiRequestPreference = (key: string) => `research-studio-ai-request-${key}`;

/**
 * The check tool and the tool server Claude runs in the folder, from this site. The single-file
 * offline copy has no site to fetch them from, and the folder works without them.
 */
async function loadAiTools() {
  if (import.meta.env.MODE === 'portable') return null;
  try {
    const fetchText = async (name: string) => {
      const response = await fetch(new URL(`claude/${name}`, document.baseURI));
      if (!response.ok) throw new Error(String(response.status));
      return response.text();
    };
    const [checker, server] = await Promise.all([fetchText('research-studio-check.mjs'), fetchText('research-studio-mcp.mjs')]);
    return { checker, server };
  } catch {
    return null;
  }
}

/** Copies text; false where the browser does not allow it, so the page shows the text instead. */
async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Everything about working with Claude: the AI work folder or ZIP, the chat request to paste into
 * Claude, reading the answer back, and the marks on AI text until the teacher has checked it.
 */
export function useClaude({
  project,
  setProject,
  profileId,
  slot,
  kind,
  changes,
  findings,
  ask,
  setNotice,
  openSection,
  setUndo,
}: {
  project: Project;
  setProject: Dispatch<SetStateAction<Project>>;
  profileId: ProfileId;
  slot: string;
  /** The document open in the editor, where the AI box's buttons act. */
  kind: Kind;
  changes: { inputs: boolean; evidence: boolean };
  findings: readonly Finding[];
  ask: ReturnType<typeof useConfirm>['ask'];
  setNotice: (notice: string) => void;
  openSection: (kind: Kind, id: string) => void;
  setUndo: (undo: { kind: Kind; section: Section }) => void;
}) {
  const profile: ContestProfile = getProfile(profileId);
  const labels = documentLabels(profile);
  const key = `${profileId}|${slot}`;
  const [folder, setFolder] = useState<Awaited<ReturnType<typeof savedFolder>>>(undefined);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [chatText, setChatText] = useState('');
  const [review, setReview] = useState<{ suggestions: AiSuggestions; source: AiSource } | null>(null);
  const closeReview = useCallback(() => setReview(null), []);
  useEffect(() => {
    let active = true;
    setFolder(undefined);
    setChatText('');
    if (folderSupported())
      savedFolder(key).then(handle => {
        if (active) setFolder(handle);
      });
    return () => {
      active = false;
    };
  }, [key]);

  // Numbers AI text may use: the teacher's data, the text the teacher wrote and the automatic text.
  const facts = useMemo(() => {
    const draft = project.draft;
    if (!draft || !aiSections(draft).length) return new Set<string>();
    let automatic: unknown = null;
    try {
      automatic = automaticDraft(draft.inputs, draft.evidence, profileId, draft);
    } catch {
      /* Older inputs keep their checks to the data itself. */
    }
    const own = (['plan', 'report'] as const).map(item => draft[item].filter(section => !section.ai));
    return numbersIn(JSON.stringify([draft.inputs, draft.evidence, own, automatic, getProfile(profileId).pageLimit ?? null]));
  }, [project.draft, profileId]);

  /** Why nothing may leave the browser yet, or an empty string. */
  function blocked(what: string) {
    if (changes.inputs || changes.evidence)
      return '바꾼 연구 정보나 실행 기록을 먼저 초안에 반영해 주세요. Claude는 지금 초안을 보고 제안합니다.';
    const certain = findings.filter(item => item.level === 'high');
    if (certain.length)
      return `확실한 식별 정보 ${certain.length}건(${certain
        .slice(0, 3)
        .map(item => item.match)
        .join(', ')})이 남아 있어 ${what} 만들지 않았습니다. 지운 뒤 다시 시도해 주세요.`;
    return '';
  }
  const leftNote = () =>
    findings.length ? `\n식별 정보일 수 있는 표현 ${findings.length}건이 남아 있습니다. 점검 목록에서 확인해 주세요.` : '';

  /**
   * Writes the AI work folder, or a ZIP where the browser cannot write folders. Certain identifying
   * details stop it, as they stop a review request, and the teacher confirms what leaves the browser.
   */
  async function exportFolder(newFolder: boolean) {
    if (!project.draft || busy) return;
    const stop = blocked('AI 작업 폴더를');
    if (stop) {
      setStatus(stop);
      return;
    }
    const folderMode = folderSupported();
    const title = `${profile.shortTitle} AI 작업`;
    const photoCount = exportablePhotos(project.draft.evidence).length;
    if (
      !(await ask({
        title: 'AI 작업 폴더를 만들까요?',
        message: `연구 정보, 실행 기록·집계·참고문헌, ${labels.plan}·${labels.report} 본문${photoCount ? `, 얼굴을 가리고 확인한 사진 ${photoCount}장` : ''}을 ${folderMode ? (newFolder || !folder ? '고른 폴더 안의 ‘' + title + '’ 폴더에' : `‘${folder.name}’ 폴더에`) : 'ZIP 파일에'} 씁니다. Claude에서 이 폴더를 열면 내용이 Anthropic 서버에서 처리됩니다.${leftNote()}`,
        confirmLabel: folderMode ? (newFolder || !folder ? '폴더 고르기' : '다시 쓰기') : 'ZIP 내려받기',
      }))
    )
      return;
    setBusy(true);
    setStatus('');
    try {
      // The folder picker needs the click that just confirmed, so it opens before anything else waits.
      let handle = folderMode ? (newFolder ? null : (folder ?? null)) : null;
      if (folderMode && !handle) {
        handle = await pickFolder(title);
        if (!handle) return;
      }
      const request = makeAiRequest(project, profile, newId());
      const blobs = await getPhotos(request.evidence.photos.map(photo => photo.id)).catch(() => new Map<string, Blob>());
      // A photo whose file is gone is left out, so every file the request names is in the folder.
      request.evidence.photos = request.evidence.photos.filter(photo => blobs.has(photo.id));
      const tools = await loadAiTools();
      const files: AiFile[] = [
        { path: aiFiles.guide, data: aiGuide(request, { checker: Boolean(tools), photos: request.evidence.photos.length }) },
        { path: aiFiles.request, data: JSON.stringify(request, null, 2) },
        { path: aiFiles.readme, data: aiReadme(request, Boolean(tools)) },
        { path: '.claude/settings.json', data: aiSettings(Boolean(tools)) },
        ...request.evidence.photos.map(photo => ({ path: photo.file, data: blobs.get(photo.id)! })),
        ...(tools
          ? [
              { path: aiFiles.checker, data: tools.checker },
              { path: aiFiles.server, data: tools.server },
            ]
          : []),
      ];
      const sent = `${request.evidence.photos.length ? ` 사진 ${request.evidence.photos.length}장을 함께 넣었습니다.` : ''}`;
      if (handle) {
        const setAside = await writeFolder(handle, key, files);
        setFolder(handle);
        setStatus(
          `‘${handle.name}’ 폴더에 AI 작업 파일을 썼습니다.${sent}${setAside ? ' 지난번 제안 파일은 ai-suggestions-이전.json으로 이름을 바꿔 두었습니다.' : ''} 그 폴더에서 Claude Code를 열고 할 일을 말한 뒤, Claude가 제안을 저장하면 ‘AI 제안 불러오기’를 누르세요.`,
        );
      } else {
        downloadFile(await makeZip(title, files), `${title}.zip`);
        setStatus(
          `‘${title}.zip’을 내려받았습니다.${sent} 압축을 푼 폴더에서 Claude Code를 열고 할 일을 말한 뒤, Claude가 저장한 ai-suggestions.json을 ‘AI 제안 파일 고르기’로 불러오세요.`,
        );
      }
      writePreference(aiRequestPreference(key), request.id);
    } catch (error) {
      setStatus(error instanceof Error ? `AI 작업 폴더를 만들지 못했습니다. ${error.message}` : 'AI 작업 폴더를 만들지 못했습니다.');
    } finally {
      setBusy(false);
    }
  }

  /** The same request as one text for a Claude chat (claude.ai or the desktop app), without photos. */
  async function copyChat() {
    if (!project.draft || busy) return;
    const stop = blocked('채팅용 요청을');
    if (stop) {
      setStatus(stop);
      return;
    }
    if (
      !(await ask({
        title: 'Claude 채팅에 붙여넣을 요청을 복사할까요?',
        message: `연구 정보, 실행 기록·집계·참고문헌, ${labels.plan}·${labels.report} 본문을 한 글로 복사합니다. 사진은 넣지 않습니다. Claude 채팅에 붙여넣어 보내면 내용이 Anthropic 서버에서 처리됩니다.${leftNote()}`,
        confirmLabel: '복사하기',
      }))
    )
      return;
    const request = makeAiRequest(project, profile, newId());
    request.evidence.photos = [];
    const text = aiChatPrompt(request);
    writePreference(aiRequestPreference(key), request.id);
    if (await copyText(text)) {
      setChatText('');
      setStatus(
        '채팅용 요청을 복사했습니다. Claude 채팅(claude.ai 또는 Claude 앱)의 새 대화에 붙여넣고 할 일을 말한 뒤, Claude가 준 답을 ‘Claude의 답 붙여넣기’ 칸에 붙여넣고 ‘답 읽기’를 누르세요.',
      );
    } else {
      setChatText(text);
      setStatus(
        '이 브라우저가 바로 복사하지 못하게 해서 ‘채팅용 요청(직접 복사)’ 칸에 요청을 펼쳤습니다. 칸을 누르면 전체가 선택되니 복사(Ctrl+C)해 주세요.',
      );
    }
  }

  /** Reads Claude's answer and opens it for the teacher to check item by item. */
  function openSuggestions(text: string) {
    const read = readAiSuggestions(text);
    if (!read.matched) {
      setStatus('AI 제안 파일(ai-suggestions.json)이 아닙니다. AI 작업 폴더에서 Claude가 저장한 파일을 골라 주세요.');
      return;
    }
    if (!read.suggestions) {
      setStatus(
        `AI 제안에 고칠 곳이 있어 읽지 못했습니다: ${read.errors.slice(0, 3).join(' ')} Claude에게 이 내용을 알려 주고 제안을 다시 달라고 말해 주세요.`,
      );
      return;
    }
    if (!project.draft) {
      setStatus('초안을 만든 뒤 AI 제안을 불러올 수 있습니다.');
      return;
    }
    setStatus('');
    setReview({
      suggestions: read.suggestions,
      source: sourceFromProject(project, profile, readPreference(aiRequestPreference(key)) ?? undefined),
    });
  }

  function readChatAnswer(answer: string) {
    const json = extractSuggestions(answer);
    if (!json) {
      setStatus('붙여넣은 글에서 AI 제안(JSON)을 찾지 못했습니다. Claude 답의 ```json 코드 블록을 그대로 복사해 붙여넣어 주세요.');
      return;
    }
    openSuggestions(json);
  }

  async function loadFromFolder() {
    if (!folder || busy) return;
    setBusy(true);
    try {
      const text = await readFolderSuggestions(folder);
      if (text === null)
        setStatus(`‘${folder.name}’ 폴더에 아직 ${aiFiles.suggestions}이 없습니다. Claude가 제안을 저장했는지 확인해 주세요.`);
      else openSuggestions(text);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'AI 제안 파일을 읽지 못했습니다.');
    } finally {
      setBusy(false);
    }
  }

  /** A file input made for each pick, so the page keeps one file field (the project backup). */
  function pickFile() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) return;
      if (file.size > 2_000_000) {
        setStatus('AI 제안 파일이 너무 큽니다(2MB 초과).');
        return;
      }
      openSuggestions(await file.text());
    });
    input.click();
  }

  function apply(choice: AiChoice) {
    if (!review) return;
    const result = applyAiSuggestions(project, review.suggestions, choice, newId());
    setProject(result.project);
    const { sections, captions, notes } = result.taken;
    const parts = [sections && `문장 ${sections}절`, captions && `사진 설명 ${captions}건`, notes && `검토 의견 ${notes}건`]
      .filter(Boolean)
      .join(', ');
    setStatus('');
    setChatText('');
    const first = result.project.draft && aiSections(result.project.draft)[0];
    if (first) openSection(first.kind, first.id);
    setNotice(
      parts
        ? `AI 제안을 반영했습니다: ${parts}.${sections ? ' ‘AI 제안’ 표시가 있는 절을 읽고 사실과 숫자를 확인한 뒤 ‘확인 완료’를 눌러 주세요. 반영 전 초안은 버전 기록에 있습니다.' : ''}`
        : '반영한 AI 제안이 없습니다.',
    );
  }

  const logged = (value: Project, action: AiLogEntry['action'], sectionId: string) => {
    const title = value.draft?.[kind].find(item => item.id === sectionId)?.title;
    return title ? logAi(value, [{ action, target: aiTarget(documentLabels(profile), kind, title) }]) : value;
  };

  function confirm(sectionId: string) {
    setProject(current =>
      current.draft
        ? logged(
            {
              ...current,
              draft: { ...current.draft, [kind]: current.draft[kind].map(item => (item.id === sectionId ? confirmAiSection(item) : item)) },
            },
            'confirmed',
            sectionId,
          )
        : current,
    );
    setNotice('AI 제안을 확인했습니다. 이 절은 직접 고친 문장으로 남습니다.');
  }

  /** Puts back the section from before the AI suggestion, or the automatic text when that is gone. */
  async function discard(sectionId: string) {
    const draft = project.draft;
    const current = draft?.[kind].find(item => item.id === sectionId);
    if (!draft || !current) return;
    const before = sectionBeforeAi(project, kind, sectionId);
    if (
      !(await ask({
        title: '이 절의 AI 제안을 버릴까요?',
        message: before
          ? 'AI 제안을 반영하기 전 문장으로 돌아갑니다. 바로 다음에 실행 취소할 수 있습니다.'
          : '반영하기 전 문장이 버전 기록에 남아 있지 않아 자동 문안으로 돌아갑니다. 바로 다음에 실행 취소할 수 있습니다.',
        confirmLabel: '버리기',
      }))
    )
      return;
    const next = before ? discardAiSection(current, before) : automaticSection(draft, kind, sectionId, profileId);
    if (!next) return;
    setProject(value =>
      value.draft
        ? logged(
            {
              ...value,
              draft: { ...value.draft, [kind]: value.draft[kind].map(item => (item.id === sectionId ? next : item)) },
            },
            'discarded',
            sectionId,
          )
        : value,
    );
    setUndo({ kind, section: current });
    setNotice(before ? 'AI 제안을 버리고 반영 전 문장으로 돌아갔습니다.' : 'AI 제안을 버리고 자동 문안으로 돌아갔습니다.');
  }

  const panel = project.draft ? (
    <AiPanel
      profile={profile}
      folderSupported={folderSupported()}
      folderName={folder?.name ?? ''}
      photos={exportablePhotos(project.draft.evidence).length}
      busy={busy}
      pending={aiPendingLabels(project.draft, profile)}
      status={status}
      chatText={chatText}
      onExport={exportFolder}
      onLoad={loadFromFolder}
      onPickFile={pickFile}
      onCopyChat={copyChat}
      onReadChat={readChatAnswer}
      onSection={openSection}
    />
  ) : null;

  const dialog = review ? (
    <Suspense fallback={null}>
      <AiReview
        suggestions={review.suggestions}
        source={review.source}
        onApply={apply}
        onClose={closeReview}
        photoLabel={id => {
          const photos = project.draft?.evidence.photos ?? [];
          const index = photos.findIndex(photo => photo.id === id);
          return index < 0 ? '사진' : `사진 ${index + 1}${photos[index].caption ? ` · ${photos[index].caption}` : ''}`;
        }}
      />
    </Suspense>
  ) : null;

  return {
    panel,
    dialog,
    openSuggestions,
    confirm,
    discard,
    numbers: (text: string) => unknownNumbers(text, facts),
    pending: project.draft
      ? { plan: aiSections(project.draft, 'plan').length, report: aiSections(project.draft, 'report').length }
      : { plan: 0, report: 0 },
  };
}
