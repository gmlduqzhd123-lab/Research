import { useState } from 'react';
import type { ContestProfile } from './competition';
import { downloadFile } from './download';
import type { Project } from './research';
import {
  aiStatement,
  aiUse,
  dDay,
  feedbackLimit,
  finalChecks,
  finalProgress,
  researchSchedule,
  usageReport,
  type AiLogEntry,
} from './submission';

const actionLabels: Record<AiLogEntry['action'], string> = { applied: '반영', confirmed: '확인 완료', discarded: '버림' };

/**
 * The final check before sending the files: things done in 한글 and in the submission itself, which the
 * teacher ticks, and the AI use record the contest may ask about.
 */
export function FinalCheck({
  profile,
  project,
  onChecks,
}: {
  profile: ContestProfile;
  project: Project;
  onChecks: (ids: string[]) => void;
}) {
  const items = finalChecks(profile, project);
  const done = project.checks ?? [];
  const progress = finalProgress(items, done);
  const { daysLeft } = researchSchedule(project);
  const log = project.aiLog ?? [];
  const use = aiUse(log);
  const statement = aiStatement(log);
  const [copied, setCopied] = useState('');
  const toggle = (id: string, checked: boolean) => {
    // Ticks of items no longer listed (an official item reworded) are dropped.
    const kept = done.filter(item => item !== id && items.some(entry => entry.id === item));
    onChecks(checked ? [...kept, id] : kept);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(statement);
      setCopied('문장을 복사했습니다.');
    } catch {
      setCopied('복사하지 못했습니다. 문장을 직접 선택해 복사해 주세요.');
    }
  };
  return (
    <section className="surface final-check" aria-labelledby="final-check-heading">
      <div className="card-heading">
        <div>
          <h2 id="final-check-heading" tabIndex={-1}>
            제출 직전 최종 점검
          </h2>
          <p>앱이 볼 수 없는, 한글 파일과 제출 과정에서 할 일입니다. 확인한 항목에 표시하면 이 프로젝트에 저장됩니다.</p>
        </div>
        <span id="final-progress" className={progress.complete ? 'ok-chip' : 'status-pill'}>
          {progress.ticked}/{progress.total} 확인{daysLeft !== null ? ` · ${dDay(daysLeft)}` : ''}
        </span>
      </div>
      <ul className="final-list">
        {items.map((item, index) => (
          <li key={item.id}>
            <label className="check-field">
              <input
                type="checkbox"
                id={`final-${index}`}
                checked={done.includes(item.id)}
                onChange={event => toggle(item.id, event.target.checked)}
              />
              <span>
                {item.official && <span className="status-pill">공식 요건</span>} {item.label}
                {item.note && <small>{item.note}</small>}
              </span>
            </label>
          </li>
        ))}
      </ul>
      {log.length > 0 && (
        <div className="ai-log" id="ai-log">
          <h3>AI 활용 기록</h3>
          <p>
            확인 후 남긴 절 {use.confirmed.length}개 · 확인 중 {use.pending.length}개 · 버린 절 {use.discarded.length}개
            {use.captions ? ` · 사진 설명 ${use.captions}건` : ''}
          </p>
          {statement && (
            <>
              <p className="field-note">
                대회가 AI 활용 사실을 밝히도록 하면 아래 문장을 참고해 대회가 정한 표현으로 고쳐 쓰세요. 이 기록에 남은 사실만 담았습니다.
              </p>
              <blockquote id="ai-statement">{statement}</blockquote>
              <button type="button" className="text-button" onClick={copy}>
                문장 복사
              </button>{' '}
              <span role="status">{copied}</span>
            </>
          )}
          <details>
            <summary>기록 전체 보기 ({log.length}건)</summary>
            <ol className="ai-log-list">
              {[...log].reverse().map((entry, index) => (
                <li key={index}>
                  <time dateTime={entry.at}>{entry.at.slice(0, 10)}</time> {actionLabels[entry.action]} · {entry.target}
                </li>
              ))}
            </ol>
          </details>
        </div>
      )}
    </section>
  );
}

/**
 * An anonymous usage file and an optional comment for the app's maker. Nothing is sent from here: the
 * teacher downloads the file and passes it on if they want to.
 */
export function UsageFeedback({ profile, project }: { profile: ContestProfile; project: Project }) {
  const [feedback, setFeedback] = useState('');
  const [status, setStatus] = useState('');
  const save = () => {
    try {
      const report = usageReport(profile, project, feedback);
      downloadFile(
        new Blob([JSON.stringify(report, null, 2)], { type: 'application/json;charset=utf-8' }),
        `연구대회 작업실 사용 기록 ${report.createdOn}.json`,
      );
      setStatus('사용 기록 파일을 내려받았습니다. 보낼지 말지는 선생님이 정합니다.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : '파일을 만들지 못했습니다.');
    }
  };
  return (
    <section className="surface usage-feedback" aria-labelledby="usage-heading">
      <div className="card-heading">
        <div>
          <h2 id="usage-heading">앱 개선 의견 보내기</h2>
          <p>
            단계별 날짜, 기록·지표·사진·버전 개수, 점검 진행처럼 숫자만 담은 사용 기록 파일을 내려받아 엽쌤에게 전달할 수 있습니다. 연구
            제목·본문·학생 정보·점수는 넣지 않으며, 앱이 직접 보내지 않습니다.
          </p>
        </div>
      </div>
      <label htmlFor="usage-feedback-text">의견(선택)</label>
      <textarea
        id="usage-feedback-text"
        rows={3}
        maxLength={feedbackLimit}
        value={feedback}
        aria-describedby="usage-feedback-note"
        placeholder="예: 실행 기록을 휴대폰으로 적기 불편했어요."
        onChange={event => {
          setFeedback(event.target.value);
          setStatus('');
        }}
      />
      <p className="field-note" id="usage-feedback-note">
        이름·학교명·연락처는 적지 말아 주세요. 식별 정보로 보이는 표현이 있으면 파일을 만들지 않습니다.
      </p>
      <div className="review-actions">
        <button type="button" className="button light" id="usage-download" onClick={save}>
          사용 기록 파일 내려받기
        </button>
      </div>
      <p role="status" className={status.startsWith('의견에') ? 'inline-note alert-note' : undefined}>
        {status}
      </p>
    </section>
  );
}
