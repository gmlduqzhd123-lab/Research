import type { ReactNode } from 'react';
import { chapterTitles } from './research';
import { aiUseStatus, documentLabels, profiles, type ContestProfile, type ProfileId } from './competition';
import { formatDay } from './Field';

const sourceStale = (day: string, now = Date.now()) => now - Date.parse(day) > 182 * 24 * 60 * 60 * 1000;

export function profileStatus(profile: ContestProfile) {
  if (!profile.pending.length) return { label: '요강 확인됨', tone: 'ok-chip' };
  if (profile.requirements?.length) return { label: '일부 확인', tone: 'warn-chip' };
  return { label: '원문 확인 대기', tone: 'warn-chip' };
}

function ProfileRules({ profile }: { profile: ContestProfile }) {
  return (
    <div className="profile-rules">
      {profile.documents && <p>{profile.documents.notes}</p>}
      {profile.requirements && (
        <div>
          <h4>{profile.requirementsTitle ?? '분량·서식·제출 조건'}</h4>
          <ul>
            {profile.requirements.map(item => (
              <li key={item.label}>
                <strong>{item.label}</strong>
                <small>{item.detail}</small>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="ai-use">
        <h4>생성형 AI 활용 조건</h4>
        {(() => {
          const ai = aiUseStatus(profile);
          return (
            <p className={ai.confirmed ? undefined : 'ai-pending'}>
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
          );
        })()}
      </div>
      {profile.pending.length > 0 && (
        <div>
          <h4>공식 원문 확인 대기</h4>
          <ul className="profile-pending">
            {profile.pending.map(item => (
              <li key={item.label}>
                <strong>{item.label}</strong>
                <small>{item.detail}</small>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div>
        <h4>확인한 출처와 적용 범위</h4>
        <p>{profile.review.title}</p>
        <ul>
          {profile.sources.map(source => (
            <li key={source.url}>
              <a href={source.url} target="_blank" rel="noreferrer">
                {source.title}
                <span aria-hidden="true"> ↗</span>
              </a>
              <small>{source.detail}</small>
              <small className="source-meta">
                <span className={source.type === 'reference' ? 'source-kind reference' : 'source-kind'}>
                  {source.type === 'reference' ? '작성 참고' : '공식 자료'}
                </span>{' '}
                앱 반영 {formatDay(source.recorded)}
                {sourceStale(source.recorded) && <strong> · 반영 후 6개월이 지나 재확인 권장</strong>}
              </small>
            </li>
          ))}
        </ul>
        <small className="source-note">앱 반영일은 이 앱에 출처를 기록한 날입니다. 공고 원문의 게시일·개정일은 원문에서 확인하세요.</small>
      </div>
    </div>
  );
}

export type SavedState = Partial<Record<ProfileId, string>>;

const statusRank = (profile: ContestProfile) => (!profile.pending.length ? 0 : profile.requirements?.length ? 1 : 2);
/** Contests whose rules are confirmed come first, so a first-time teacher does not start on an unconfirmed one. */
const pickerOrder = [...profiles].sort((a, b) => statusRank(a) - statusRank(b));

export function ContestBar({
  profile,
  projectLabel,
  pickerOpen,
  disabled,
  saved,
  saveStatus,
  onTogglePicker,
  onSelect,
}: {
  profile: ContestProfile;
  projectLabel?: ReactNode;
  pickerOpen: boolean;
  disabled: boolean;
  saved: SavedState;
  saveStatus: ReactNode;
  onTogglePicker: () => void;
  onSelect: (id: ProfileId) => void;
}) {
  const status = profileStatus(profile);
  return (
    <section className="contest-bar" aria-label="대회 선택">
      <div className="contest-current">
        <div className="contest-name">
          <span className="eyebrow">대회</span>
          <strong>{profile.title}</strong>
          <span className={status.tone}>{status.label}</span>
        </div>
        <div className="contest-tools">
          {saveStatus}
          <button
            type="button"
            className="button light"
            aria-expanded={pickerOpen}
            aria-controls="contest-picker"
            disabled={disabled}
            onClick={onTogglePicker}
          >
            {pickerOpen ? '닫기' : '대회 변경'}
          </button>
        </div>
      </div>
      <p className="contest-edition">
        {profile.edition} · {profile.track}
      </p>
      {projectLabel && <p className="contest-project">{projectLabel}</p>}
      {pickerOpen && (
        <div id="contest-picker" className="contest-picker">
          <p>참가할 대회를 고르세요. 대회마다 작업이 이 브라우저에 따로 저장되므로, 다른 대회로 바꿔도 지금 작업은 남아 있습니다.</p>
          <div className="contest-grid">
            {pickerOrder.map(item => {
              const itemStatus = profileStatus(item);
              const current = item.id === profile.id;
              return (
                <button
                  type="button"
                  key={item.id}
                  className="contest-card"
                  aria-pressed={current}
                  disabled={disabled}
                  onClick={() => onSelect(item.id)}
                >
                  <span className="contest-card-top">
                    <strong>{item.title}</strong>
                    {current && <span className="current-mark">선택됨</span>}
                  </span>
                  <small>{item.edition}</small>
                  <small>{item.track}</small>
                  <span className="contest-card-chips">
                    <span className={itemStatus.tone}>{itemStatus.label}</span>
                    {saved[item.id] && <span className="status-pill">{saved[item.id]}</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      <details id="contest-details" className="contest-details" key={profile.id}>
        <summary>
          <span>{profile.status}</span>
          <span className="contest-summary-link">기준·출처 보기</span>
        </summary>
        <div className="contest-summary-body">
          <ProfileRules profile={profile} />
        </div>
      </details>
    </section>
  );
}

export function SetupGuide({ profile }: { profile: ContestProfile }) {
  const titles = chapterTitles(profile.id as ProfileId);
  const labels = documentLabels(profile);
  return (
    <aside className="subtle-card setup-guide" aria-label="작성 안내">
      <h2>만들어질 문서 목차</h2>
      <div className="chapter-preview">
        {(['plan', 'report'] as const).map(kind => (
          <div key={kind}>
            <h3>{labels[kind]}</h3>
            <ol>
              {titles[kind].map(title => (
                <li key={title}>{title}</li>
              ))}
            </ol>
          </div>
        ))}
      </div>
      <h2>입력 요령</h2>
      <ul className="tip-list">
        <li>학생 이름, 학교명처럼 사람을 알아볼 수 있는 정보는 적지 않습니다.</li>
        <li>학생 실태는 수업에서 관찰한 행동으로 적으면 연구 질문이 구체적으로 만들어집니다.</li>
        <li>인원·단원·기간이 아직 정해지지 않았으면 비워 두세요. 문서에 ‘미정’ 또는 ‘확정 필요’로 표시됩니다.</li>
        <li>연구 결과는 이 단계에서 만들지 않습니다. 수업 후 실행·근거 단계에서 기록합니다.</li>
      </ul>
    </aside>
  );
}
