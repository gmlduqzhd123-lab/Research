import { useId, useState } from 'react';
import type { ContestProfile } from './competition';
import { aiUseStatus } from './competition';

export type AiPending = { kind: 'plan' | 'report'; id: string; label: string };

/**
 * Working with Claude from the export step: make the AI work folder, then read Claude's answer. The
 * panel says plainly what leaves the browser and what the contest's notice says about generative AI.
 */
export function AiPanel({
  profile,
  folderSupported,
  folderName,
  photos,
  busy,
  pending,
  status,
  chatText,
  onExport,
  onLoad,
  onPickFile,
  onCopyChat,
  onReadChat,
  onSection,
}: {
  profile: ContestProfile;
  folderSupported: boolean;
  /** The folder this project last wrote to, when the browser still holds it. */
  folderName: string;
  photos: number;
  busy: boolean;
  pending: readonly AiPending[];
  status: string;
  /** The chat request, shown for copying by hand where the browser would not copy it. */
  chatText: string;
  onExport: (newFolder: boolean) => void;
  onLoad: () => void;
  onPickFile: () => void;
  onCopyChat: () => void;
  onReadChat: (answer: string) => void;
  onSection: (kind: 'plan' | 'report', id: string) => void;
}) {
  const ai = aiUseStatus(profile);
  const [answer, setAnswer] = useState('');
  const answerId = useId();
  // The way this browser can actually use comes first; the other waits behind ‘다른 방법’.
  const folderFirst = folderSupported || Boolean(folderName);
  const [otherOpen, setOtherOpen] = useState(false);
  const folderMethod = (
    <div className="ai-folder">
      <ol className="ai-steps">
        <li>
          <strong>AI 작업 폴더 만들기</strong> ·{' '}
          {folderSupported
            ? '폴더를 고르면 그 안에 작업 폴더를 만들고 파일을 씁니다.'
            : '이 브라우저는 폴더에 직접 쓸 수 없어 ZIP으로 내려받습니다. 압축을 풀어 주세요.'}
        </li>
        <li>
          <strong>Claude에게 맡기기</strong> · 터미널에서 그 폴더로 이동해 <code>claude</code>를 실행하거나, Claude 데스크톱 앱의 Code
          탭에서 그 폴더를 고른 뒤 “보고서 말투를 고쳐 줘”처럼 말합니다.
        </li>
        <li>
          <strong>AI 제안 불러오기</strong> · Claude가 저장한 <code>ai-suggestions.json</code>을 읽어 항목마다 확인하고 반영합니다.
        </li>
      </ol>
      <div className="ai-actions">
        {folderName ? (
          <>
            <button type="button" className="button primary" id="ai-export" disabled={busy} onClick={() => onExport(false)}>
              ‘{folderName}’에 다시 쓰기
            </button>
            <button type="button" className="text-button" disabled={busy} onClick={() => onExport(true)}>
              다른 폴더 고르기
            </button>
          </>
        ) : (
          <button type="button" className="button primary" id="ai-export" disabled={busy} onClick={() => onExport(true)}>
            {folderSupported ? 'AI 작업 폴더 만들기' : 'AI 작업 파일(ZIP) 내려받기'}
          </button>
        )}
        {folderName && (
          <button type="button" className="button light" id="ai-load" disabled={busy} onClick={onLoad}>
            AI 제안 불러오기
          </button>
        )}
        <button type="button" className="text-button" id="ai-pick" disabled={busy} onClick={onPickFile}>
          {folderName ? '제안 파일 직접 고르기' : 'AI 제안 파일 고르기'}
        </button>
      </div>
    </div>
  );
  const chatMethod = (
    <>
      <section className="ai-chat" aria-labelledby="ai-chat-heading">
        <h3 id="ai-chat-heading">
          Claude 채팅으로 하기 <small>설치 없이</small>
        </h3>
        <p className="field-note">
          요청을 복사해 Claude 채팅(claude.ai 또는 Claude 앱)의 새 대화에 붙여넣고 “보고서 말투를 고쳐 줘”처럼 말합니다. Claude가 준 답을
          그대로 붙여넣으면 같은 검사를 거쳐 확인 창이 열립니다. 사진 설명은 폴더 방식에서만 할 수 있습니다.
        </p>
        <div className="ai-actions">
          <button type="button" className="button light" id="ai-chat-copy" disabled={busy} onClick={onCopyChat}>
            채팅용 요청 복사
          </button>
        </div>
        {chatText && (
          <>
            <label htmlFor="ai-chat-request">채팅용 요청(직접 복사)</label>
            <textarea id="ai-chat-request" readOnly value={chatText} rows={6} onFocus={event => event.currentTarget.select()} />
          </>
        )}
        <label htmlFor={answerId}>Claude의 답 붙여넣기</label>
        <textarea
          id={answerId}
          className="ai-chat-answer"
          value={answer}
          rows={4}
          placeholder="Claude 답의 ```json 코드 블록을 복사해 붙여넣으세요."
          onChange={event => setAnswer(event.target.value)}
        />
        <div className="ai-actions">
          <button
            type="button"
            className="button light"
            id="ai-chat-read"
            disabled={busy || !answer.trim()}
            onClick={() => onReadChat(answer)}
          >
            답 읽기
          </button>
        </div>
      </section>
    </>
  );
  return (
    <section className="surface ai-panel" aria-labelledby="ai-heading">
      <div className="card-heading">
        <div>
          <h2 id="ai-heading">Claude와 함께 다듬기</h2>
          <p>
            초안과 실행 기록을 AI 작업 폴더로 내보내면, Claude Code나 Claude 데스크톱 앱이 그 폴더에서 문장 다듬기·사진 설명·심사 기준
            점검을 제안합니다. 설치 없이 Claude 채팅에 붙여넣어 쓸 수도 있습니다. 제안은 고른 것만 반영합니다.
          </p>
        </div>
      </div>
      <p className="field-note">
        보내는 내용: 연구 정보, 실행 기록·집계·참고문헌, 계획서·보고서 본문{photos ? `, 얼굴을 가리고 확인한 사진 ${photos}장(폴더만)` : ''}
        . 프로젝트 이름·동료 이름·버전 기록은 보내지 않습니다. Claude에서 폴더를 열거나 채팅에 붙여넣으면 이 내용은 Anthropic 서버에서
        처리됩니다.
      </p>
      <p className={ai.confirmed ? 'field-note' : 'field-note ai-pending'}>
        생성형 AI 활용 규정:{' '}
        {ai.confirmed ? (
          <>
            {ai.text} <small>({ai.basis})</small>
          </>
        ) : (
          <>
            <span className="warn-chip">확인 필요</span> {ai.text}
          </>
        )}
      </p>
      {folderFirst ? folderMethod : chatMethod}
      <details className="ai-other" open={otherOpen} onToggle={event => setOtherOpen(event.currentTarget.open)}>
        <summary>
          다른 방법 · {folderFirst ? 'Claude 채팅으로 하기(설치 없이)' : 'AI 작업 파일(ZIP)로 하기(Claude Code·데스크톱 앱)'}
        </summary>
        {folderFirst ? chatMethod : folderMethod}
      </details>
      {status && (
        <p className="inline-note" role="status" id="ai-status">
          {status}
        </p>
      )}
      {pending.length > 0 && (
        <div className="inline-note alert-note" id="ai-pending">
          AI 제안을 반영하고 아직 확인하지 않은 절이 {pending.length}개 있습니다. 읽고 ‘확인 완료’를 눌러야 그 문서를 내려받을 수 있습니다.
          <ul>
            {pending.map(item => (
              <li key={`${item.kind}-${item.id}`}>
                <button type="button" className="text-button" onClick={() => onSection(item.kind, item.id)}>
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
