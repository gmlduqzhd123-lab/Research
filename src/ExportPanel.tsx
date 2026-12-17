import { useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Finding } from './privacy';
import type { PeerReview } from './review';
import {
  legacySections,
  sectionsToRecheck,
  summaryCheck,
  pageEstimate,
  planWording,
  lessonDateIssues,
  plannedLessons,
  commonReviewStatuses,
  criterionTargets,
  exportBlocker,
  reviewDone,
  reviewSummary,
  automaticDraft,
  type changedFields,
  type Draft,
  type Kind,
} from './research';
import { aiUseStatus, documentLabels, type ContestProfile, type ProfileId } from './competition';
import { profileStatus } from './ContestBar';
import { draftRewrites, percent, rewriteGoal } from './originality';
import { FinalCheck, UsageFeedback } from './FinalCheck';
import { MockReview } from './MockReview';
import { finalChecks, finalProgress } from './submission';
import type { Project } from './research';

export function ExportPanel({
  aiPending,
  aiPanel,
  profile,
  draft,
  changes,
  busy,
  lastBackup,
  findings,
  ignoredCount,
  onSummaryOpen,
  onIgnore,
  onResetIgnored,
  onDownload,
  onDocx,
  reviews,
  onReviewRequest,
  onPreview,
  onBackup,
  onSetup,
  onEvidence,
  onSection,
  onShowRules,
  onFinding,
  onRenewLegacy,
  project,
  onChecks,
  onSelfReview,
}: {
  profile: ContestProfile;
  draft: Draft;
  findings: Finding[];
  onFinding: (finding: Finding) => void;
  ignoredCount: number;
  onSummaryOpen: () => void;
  onIgnore: (finding: Finding) => void;
  onResetIgnored: () => void;
  changes: ReturnType<typeof changedFields>;
  busy: Kind | null;
  lastBackup: string;
  onDownload: (kind: Kind) => void;
  onDocx: (kind: Kind) => void;
  reviews: readonly PeerReview[];
  onReviewRequest: () => void;
  onPreview: (kind: Kind) => void;
  onBackup: () => void;
  onSetup: () => void;
  onEvidence: (target: 'practice' | 'method' | 'apply') => void;
  onSection: (kind: Kind, id: string) => void;
  onShowRules: () => void;
  onRenewLegacy: () => void;
  /** Sections per document holding AI text the teacher has not checked yet; they hold back that download. */
  aiPending: Record<Kind, number>;
  aiPanel: ReactNode;
  project: Project;
  onChecks: (ids: string[]) => void;
  onSelfReview: (scores: Project['selfReview']) => void;
}) {
  const statuses: Record<string, string> = commonReviewStatuses(draft);
  const labels = documentLabels(profile);
  const wording = planWording(draft);
  const pages = pageEstimate(profile, draft);
  const summaryState = summaryCheck(draft, profile.id as ProfileId);
  const summaryIssue = Boolean(summaryState && (summaryState.over || summaryState.pending.length));
  const dateIssues = lessonDateIssues(draft.evidence.lessons, plannedLessons(draft.plan), undefined, draft.inputs.count);
  const dateFixes = dateIssues.filter(item => item.level === 'fix');
  const recheck = sectionsToRecheck(draft);
  const legacy = legacySections(draft, profile.id as ProfileId);
  const rewrites = draftRewrites(draft, automaticDraft(draft.inputs, draft.evidence, profile.id as ProfileId, draft));
  const unchanged = rewrites.filter(item => item.share < rewriteGoal);
  const rewrittenShare =
    rewrites.reduce((sum, item) => sum + item.rewritten, 0) /
    Math.max(
      1,
      rewrites.reduce((sum, item) => sum + item.chars, 0),
    );
  const ai = aiUseStatus(profile);
  const summary = reviewSummary(profile.review.criteria, draft, {
    identityFindings: findings.length,
    planPhrases: wording.length,
    summaryIssue,
    dateIssues: dateFixes.length,
    recheck: recheck.length,
    legacy: legacy.length,
    aiPending: !ai.confirmed,
    aiText: aiPending.plan + aiPending.report,
  });
  const highFindings = findings.filter(item => item.level === 'high').length;
  const summaryText = summary.attention
    ? `보완이 필요한 항목이 ${summary.attention}개 있습니다. 내려받은 뒤 한글에서 고쳐도 되지만, 아래 항목을 먼저 확인하면 다시 고칠 일이 줄어듭니다.`
    : `자동 점검 항목은 입력되었습니다. 직접 확인 ${summary.manual}개를 살펴본 뒤 내려받으세요.`;
  const final = finalProgress(finalChecks(profile, project), project.checks);
  const [tab, setTab] = useState<'review' | 'submit'>('review');
  const openTab = (next: 'review' | 'submit', focusId?: string) => {
    setTab(next);
    if (focusId)
      requestAnimationFrame(() => {
        const target = document.getElementById(focusId);
        target?.focus();
        target?.scrollIntoView({ block: 'start' });
      });
  };
  const tabKeys = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 'review' : event.key === 'End' ? 'submit' : tab === 'review' ? 'submit' : 'review';
    setTab(next);
    document.getElementById(`export-tab-${next}`)?.focus();
  };
  return (
    <div className="stack">
      <section className="surface export-ready" aria-labelledby="export-ready-heading">
        <div className="card-heading">
          <div>
            <h2 id="export-ready-heading">출력 준비 상태</h2>
            <p>{summaryText}</p>
          </div>
        </div>
        <div className="review-summary" aria-label="출력 전 확인 요약">
          <span className={summary.attention ? 'warn-chip' : 'ok-chip'}>보완 필요 {summary.attention}</span>
          <span className="status-pill">직접 확인 {summary.manual}</span>
          <span className="ok-chip">입력됨 {summary.done}</span>
          <span className={final.complete ? 'ok-chip' : 'status-pill'}>
            제출 전 할 일 {final.ticked}/{final.total}
          </span>
          <a
            href="#review-list"
            className="text-button"
            onClick={event => {
              event.preventDefault();
              openTab('review', 'review-heading');
            }}
          >
            확인 항목 보기
          </a>
        </div>
        <h3 className="download-heading">
          편집용 HWPX <small>한글에서 이어서 편집할 수 있습니다.</small>
        </h3>
        <div className="download-grid">
          {(['plan', 'report'] as const).map(kind => {
            const blocker = exportBlocker(kind, changes);
            return (
              <div className="download-item" key={kind}>
                <button
                  className="download-button"
                  disabled={Boolean(busy) || Boolean(blocker) || aiPending[kind] > 0}
                  onClick={() => onDownload(kind)}
                >
                  <span className="download-icon" aria-hidden="true">
                    ↓
                  </span>
                  <span>
                    <strong>{labels[kind]} 다운로드</strong>
                    <small>
                      {busy === kind
                        ? '파일 만드는 중…'
                        : blocker === 'inputs'
                          ? '기본 정보 반영 필요'
                          : blocker === 'evidence'
                            ? '실행 기록 반영 필요'
                            : aiPending[kind]
                              ? `AI 제안 확인 필요 ${aiPending[kind]}절`
                              : summary.attention
                                ? `검토용 초안 · 보완 ${summary.attention}건 남음`
                                : '다운로드 가능 · 검토용 초안'}
                    </small>
                  </span>
                </button>
              </div>
            );
          })}
        </div>
        {pages && (
          <p className={`page-estimate${pages.estimate > pages.pages ? ' over' : ''}`}>
            <strong>
              {labels[pages.kind]} 분량 추정 약 {pages.estimate}쪽
            </strong>{' '}
            / {pages.basis}
            <small>앱에 있는 본문을 11pt·줄 간격 140%로 가정해 계산한 값입니다. 한글에서 그림과 표를 넣은 뒤 최종 쪽수를 확인하세요.</small>
          </p>
        )}
        <div className="docx-row">
          <span>
            Word(DOCX) <small>같은 내용을 Word 편집용으로 내려받습니다. 대회가 정한 제출 형식을 먼저 확인하세요.</small>
          </span>
          {(['plan', 'report'] as const).map(kind => (
            <button
              key={kind}
              type="button"
              className="text-button"
              disabled={Boolean(busy) || Boolean(exportBlocker(kind, changes)) || aiPending[kind] > 0}
              onClick={() => onDocx(kind)}
            >
              {labels[kind]} DOCX
            </button>
          ))}
        </div>
        <div className="docx-row peer-row">
          <span>
            동료 검토 <small>본문만 담은 검토 요청 파일을 보내고, 받은 의견 파일은 프로젝트 메뉴의 ‘백업 불러오기’로 엽니다.</small>
          </span>
          <button type="button" className="text-button" onClick={onReviewRequest}>
            검토 요청 파일 내려받기
          </button>
        </div>
        <div className="preview-row">
          <span>
            인쇄·PDF <small>화면에서 확인하고 PDF로 저장합니다.</small>
          </span>
          {(['plan', 'report'] as const).map(kind => (
            <button key={kind} type="button" className="text-button" onClick={() => onPreview(kind)}>
              {labels[kind]} 미리보기
            </button>
          ))}
        </div>
        {changes.inputs && (
          <button type="button" className="button light export-action" onClick={onSetup}>
            기본 정보 반영하러 가기
          </button>
        )}
        {!changes.inputs && changes.evidence && (
          <button type="button" className="button light export-action" onClick={() => onEvidence('apply')}>
            실행 기록 반영하러 가기
          </button>
        )}
        <div className="backup-row">
          <span>작업 백업(JSON) · 마지막 백업 {lastBackup}</span>
          <button type="button" className="text-button" onClick={onBackup}>
            백업 내려받기
          </button>
        </div>
      </section>
      <div className="export-tabs" role="tablist" aria-label="출력 전 할 일">
        <button
          type="button"
          role="tab"
          id="export-tab-review"
          aria-controls="export-panel-review"
          aria-selected={tab === 'review'}
          tabIndex={tab === 'review' ? 0 : -1}
          onKeyDown={tabKeys}
          onClick={() => setTab('review')}
        >
          자동 점검{' '}
          <span className={summary.attention ? 'warn-chip' : 'ok-chip'}>{summary.attention ? `보완 ${summary.attention}` : '통과'}</span>
        </button>
        <button
          type="button"
          role="tab"
          id="export-tab-submit"
          aria-controls="export-panel-submit"
          aria-selected={tab === 'submit'}
          tabIndex={tab === 'submit' ? 0 : -1}
          onKeyDown={tabKeys}
          onClick={() => setTab('submit')}
        >
          제출 전 할 일{' '}
          <span className={final.complete ? 'ok-chip' : 'status-pill'}>
            {final.ticked}/{final.total}
          </span>
        </button>
      </div>
      <div className="stack" role="tabpanel" id="export-panel-review" aria-labelledby="export-tab-review" hidden={tab !== 'review'}>
        {aiPanel}
        <section className="surface" id="review-list">
          <div className="card-heading">
            <div>
              <h2 id="review-heading" tabIndex={-1}>
                출력 전 확인
              </h2>
              <p>{profile.review.title}</p>
            </div>
          </div>
          <ul className="review-list">
            {profile.review.criteria.map((item, index) => {
              const status = statuses[item.id] ?? '직접 확인';
              const targets = criterionTargets(item);
              return (
                <li key={index}>
                  <div className="review-heading">
                    <strong>
                      {item.title}
                      {item.points ? ` · ${item.points}점` : ''}
                    </strong>
                    <span className={reviewDone(status) ? 'ok-chip' : 'warn-chip'}>{status}</span>
                  </div>
                  <small>계획서 · {item.plan}</small>
                  <small>보고서 · {item.report}</small>
                  <div className="review-actions">
                    {targets.plan && (
                      <button type="button" className="text-button" onClick={() => onSection('plan', targets.plan!)}>
                        계획서 {draft.plan.find(section => section.id === targets.plan)?.title} 열기
                      </button>
                    )}
                    {targets.report && (
                      <button type="button" className="text-button" onClick={() => onSection('report', targets.report!)}>
                        보고서 {draft.report.find(section => section.id === targets.report)?.title} 열기
                      </button>
                    )}
                    {status === '보완 필요' && item.id === 'practice' && (
                      <button type="button" className="text-button" onClick={() => onEvidence('practice')}>
                        실행 기록 보완
                      </button>
                    )}
                    {status === '보완 필요' && item.id === 'method' && (
                      <button type="button" className="text-button" onClick={() => onEvidence('method')}>
                        비교 조건 보완
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
            <li id="identity-check">
              <div className="review-heading">
                <strong>식별 정보 확인</strong>
                <span className="warn-chip">{findings.length ? '보완 필요' : '직접 확인'}</span>
              </div>
              {findings.length ? (
                <small>
                  자동 점검에서 {findings.length}건을 찾았습니다{highFindings ? ` (확실한 식별 정보 ${highFindings}건)` : ''}. 해당 위치를
                  열어 지우거나 익명으로 바꾸세요. ‘주의’ 항목은 실제 식별 정보가 아니면 그대로 두어도 됩니다.
                </small>
              ) : (
                <small>
                  자동 점검에서 전화번호·이메일·주민등록번호 형식·학교명·지역명·이름으로 보이는 표현을 찾지 못했습니다. 사진과 첨부 자료,
                  한글에서 추가한 내용은 직접 확인하세요.
                </small>
              )}
              {findings.length > 0 && (
                <ul className="finding-list">
                  {findings.slice(0, 12).map((item, index) => (
                    <li key={index}>
                      <span className={item.level === 'high' ? 'danger-chip' : 'warn-chip'}>
                        {item.level === 'high' ? item.type : `주의 · ${item.type}`}
                      </span>
                      <span className="finding-text">
                        <mark>{item.match}</mark>
                        <small>{item.where}</small>
                      </span>
                      <span className="finding-actions">
                        <button type="button" className="text-button" onClick={() => onFinding(item)}>
                          열기
                        </button>
                        {item.level === 'caution' && (
                          <button
                            type="button"
                            className="text-button"
                            aria-label={`‘${item.match}’ 식별 정보 아님으로 표시`}
                            onClick={() => onIgnore(item)}
                          >
                            식별 정보 아님
                          </button>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {findings.length > 12 && <small>그 밖에 {findings.length - 12}건이 더 있습니다. 앞의 항목을 고치면 이어서 표시됩니다.</small>}
              {ignoredCount > 0 && (
                <small>
                  ‘식별 정보 아님’으로 표시한 표현 {ignoredCount}건은 목록에서 뺐습니다.{' '}
                  <button type="button" className="text-button" onClick={onResetIgnored}>
                    다시 점검
                  </button>
                </small>
              )}
              <small id="file-info-note">
                내려받은 파일의 문서 정보에는 작성자를 넣지 않습니다. 한글에서 저장하면 [파일] → [문서 정보]의 작성자에 한글 사용자 이름이
                들어갈 수 있으니 제출 전에 확인해 지워 주세요.
              </small>
              <div className="review-actions">
                <button type="button" className="text-button" onClick={() => onSection('report', 'appendix')}>
                  보고서 부록 열기
                </button>
              </div>
            </li>
            {legacy.length > 0 && (
              <li id="legacy-check">
                <div className="review-heading">
                  <strong>이전 버전 안내 문장</strong>
                  <span className="warn-chip">보완 필요</span>
                </div>
                <small>
                  이전 버전에서 만든 초안이라 본문에 작성 안내 문장이 남아 있습니다. 그대로 내려받으면 제출 문서에 안내 문장이 들어갑니다.
                </small>
                <ul className="finding-list">
                  {legacy.map(item => (
                    <li key={`${item.kind}-${item.id}`}>
                      <span className="warn-chip">{labels[item.kind]}</span>
                      <span className="finding-text">
                        {item.title}
                        {item.edited && <small>직접 편집한 절이라 안내 문장을 직접 지워야 합니다.</small>}
                      </span>
                      <span className="finding-actions">
                        <button type="button" className="text-button" onClick={() => onSection(item.kind, item.id)}>
                          열기
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="review-actions">
                  <button type="button" className="text-button" onClick={onRenewLegacy}>
                    새 문안으로 다시 만들기
                  </button>
                </div>
              </li>
            )}
            {rewrites.length > 0 && (
              <li id="rewrite-check">
                <div className="review-heading">
                  <strong>고쳐 쓴 정도</strong>
                  <span className={unchanged.length ? 'warn-chip' : 'ok-chip'}>
                    {unchanged.length ? `다듬기 권장 ${unchanged.length}절` : '자동 점검 통과'}
                  </span>
                </div>
                <small>
                  두 문서 본문의 {percent(rewrittenShare)}가 앱의 자동 문안과 다른 문장입니다.{' '}
                  {unchanged.length
                    ? `아래 절은 고쳐 쓴 문장이 ${percent(rewriteGoal)}보다 적어, 같은 앱을 쓴 다른 보고서와 문장이 겹칠 수 있습니다. 실제 수업의 장면·학생 반응·교사의 판단으로 고쳐 써 주세요.`
                    : '모든 절에서 자동 문안을 충분히 고쳐 썼습니다.'}
                </small>
                {unchanged.length > 0 && (
                  <ul className="finding-list">
                    {unchanged.slice(0, 10).map(item => (
                      <li key={`${item.kind}-${item.id}`}>
                        <span className="warn-chip">{labels[item.kind]}</span>
                        <span className="finding-text">
                          {item.title}
                          <small>고쳐 쓴 문장 {percent(item.share)}</small>
                        </span>
                        <span className="finding-actions">
                          <button type="button" className="text-button" onClick={() => onSection(item.kind, item.id)}>
                            열기
                          </button>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            )}
            {[...draft.plan, ...draft.report].some(section => section.edited || section.tableEdited) && (
              <li id="recheck-check">
                <div className="review-heading">
                  <strong>고친 절의 근거 확인</strong>
                  <span className={recheck.length ? 'warn-chip' : 'ok-chip'}>{recheck.length ? '보완 필요' : '자동 점검 통과'}</span>
                </div>
                {recheck.length ? (
                  <>
                    <small>
                      직접 고친 뒤 연구 정보·실행 기록·집계가 바뀐 절입니다. 고친 문장과 표의 숫자·해석을 새 근거와 비교해 주세요.
                    </small>
                    <ul className="finding-list">
                      {recheck.map(item => (
                        <li key={`${item.kind}-${item.id}`}>
                          <span className="warn-chip">{labels[item.kind]}</span>
                          <span className="finding-text">{item.title}</span>
                          <span className="finding-actions">
                            <button type="button" className="text-button" onClick={() => onSection(item.kind, item.id)}>
                              열기
                            </button>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <small>직접 고친 문장과 표는 모두 지금 근거로 만든 자동 문안과 같은 근거를 바탕으로 합니다.</small>
                )}
              </li>
            )}
            {aiPending.plan + aiPending.report > 0 && (
              <li id="ai-text-check">
                <div className="review-heading">
                  <strong>AI 제안 확인</strong>
                  <span className="warn-chip">보완 필요</span>
                </div>
                <small>
                  Claude의 제안을 반영한 절입니다. 사실·숫자·학생 반응이 실행 기록과 맞는지 읽고 ‘확인 완료’를 눌러야 그 문서를 내려받을 수
                  있습니다.
                </small>
                <ul className="finding-list">
                  {(['plan', 'report'] as const).flatMap(kind =>
                    draft[kind]
                      .filter(section => section.ai)
                      .map(section => (
                        <li key={`${kind}-${section.id}`}>
                          <span className="warn-chip">{labels[kind]}</span>
                          <span className="finding-text">{section.title}</span>
                          <span className="finding-actions">
                            <button type="button" className="text-button" onClick={() => onSection(kind, section.id)}>
                              열기
                            </button>
                          </span>
                        </li>
                      )),
                  )}
                </ul>
              </li>
            )}
            {summaryState && (
              <li id="summary-check">
                <div className="review-heading">
                  <strong>요약서 확인</strong>
                  <span className={summaryIssue ? 'warn-chip' : 'ok-chip'}>{summaryIssue ? '보완 필요' : '자동 점검 통과'}</span>
                </div>
                <small>
                  약 {summaryState.estimate}쪽{summaryState.limit ? ` / ${summaryState.limit.basis}` : ''}.{' '}
                  {summaryState.pending.length ? `입력이 필요한 항목: ${summaryState.pending.join(', ')}.` : ''}
                  {summaryState.over ? ' 분량을 줄여 주세요.' : ''}
                </small>
                <div className="review-actions">
                  <button type="button" className="text-button" onClick={onSummaryOpen}>
                    요약서 열기
                  </button>
                </div>
              </li>
            )}
            {draft.evidence.lessons.some(lesson => lesson.date) && (
              <li id="date-check">
                <div className="review-heading">
                  <strong>실행 기록 날짜·인원 확인</strong>
                  <span className={dateFixes.length ? 'warn-chip' : 'ok-chip'}>{dateFixes.length ? '보완 필요' : '자동 점검 통과'}</span>
                </div>
                {dateIssues.length ? (
                  <ul className="finding-list">
                    {dateIssues.slice(0, 8).map((item, index) => (
                      <li key={index}>
                        <span className={item.level === 'fix' ? 'warn-chip' : 'status-pill'}>기록 {item.index + 1}</span>
                        <span className="finding-text">
                          <small>{item.message}</small>
                        </span>
                        <span className="finding-actions">
                          <button type="button" className="text-button" onClick={() => onEvidence('practice')}>
                            열기
                          </button>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <small>
                    오늘 이후의 실행일, 계획 순서와 어긋난 실행일, 연구 대상보다 많은 참여 인원, 두 번 고른 계획 차시가 없습니다.
                  </small>
                )}
              </li>
            )}
            {reviews.length > 0 &&
              (() => {
                const open = reviews.flatMap(review =>
                  review.comments.filter(item => !item.resolved).map(item => ({ ...item, reviewer: review.reviewer || '동료' })),
                );
                return (
                  <li id="peer-check">
                    <div className="review-heading">
                      <strong>동료 검토 의견</strong>
                      <span className={open.length ? 'status-pill' : 'ok-chip'}>
                        {open.length ? `확인 전 ${open.length}건` : '모두 확인'}
                      </span>
                    </div>
                    <small>
                      {reviews.length}명에게서 받은 의견 {reviews.reduce((sum, review) => sum + review.comments.length, 0)}건 중{' '}
                      {open.length}건을 아직 반영하거나 확인하지 않았습니다.
                    </small>
                    {open.length > 0 && (
                      <ul className="finding-list">
                        {open.slice(0, 8).map((item, index) => {
                          const section = draft[item.kind].find(entry => entry.id === item.sectionId);
                          return (
                            <li key={index}>
                              <span className="status-pill">{labels[item.kind]}</span>
                              <span className="finding-text">
                                {section?.title ?? '삭제된 절'}
                                <small>
                                  {item.reviewer}: {item.text.length > 80 ? `${item.text.slice(0, 80)}…` : item.text}
                                </small>
                              </span>
                              {section && (
                                <span className="finding-actions">
                                  <button type="button" className="text-button" onClick={() => onSection(item.kind, item.sectionId)}>
                                    열기
                                  </button>
                                </span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                );
              })()}
            <li id="ai-check">
              <div className="review-heading">
                <strong>생성형 AI 활용 조건</strong>
                <span className={ai.confirmed ? 'ok-chip' : 'status-pill'}>{ai.confirmed ? '조건 확인됨' : '직접 확인'}</span>
              </div>
              <small>
                {ai.confirmed ? `${ai.text} (${ai.basis})` : ai.text} 이 앱의 초안은 교과별 문장 틀로 만든 검토용이므로, 제출 문장은
                선생님의 실제 수업과 판단으로 고쳐 써야 합니다.
              </small>
              <div className="review-actions">
                <button type="button" className="text-button" onClick={onShowRules}>
                  제출 조건·원문 보기
                </button>
              </div>
            </li>
            <li id="wording-check">
              <div className="review-heading">
                <strong>보고서 시제 확인</strong>
                <span className={wording.length ? 'warn-chip' : 'ok-chip'}>{wording.length ? '보완 필요' : '자동 점검 통과'}</span>
              </div>
              {wording.length ? (
                <>
                  <small>
                    보고서는 실행한 뒤의 기록이므로 계획처럼 읽히는 표현을 실제로 한 일과 결과로 바꿔 주세요. 운영 기간처럼 계획임을 밝힌
                    문장은 그대로 두어도 됩니다.
                  </small>
                  <ul className="finding-list">
                    {wording.slice(0, 8).map((item, index) => (
                      <li key={index}>
                        <span className="warn-chip">{item.title}</span>
                        <span className="finding-text">
                          <mark>{item.match}</mark>
                        </span>
                        <span className="finding-actions">
                          <button type="button" className="text-button" onClick={() => onSection('report', item.sectionId)}>
                            열기
                          </button>
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <small>보고서에서 ‘예정이다’, ‘할 것이다’, ‘기대된다’ 같은 계획 표현을 찾지 못했습니다.</small>
              )}
            </li>
          </ul>
        </section>
        <MockReview profile={profile} draft={draft} scores={project.selfReview} onChange={onSelfReview} onSection={onSection} />
      </div>
      <div className="stack" role="tabpanel" id="export-panel-submit" aria-labelledby="export-tab-submit" hidden={tab !== 'submit'}>
        <div className="subtle-card submission-card">
          <div>
            <span className={profileStatus(profile).tone}>{profileStatus(profile).label}</span> <strong>공식 제출 요건</strong>
          </div>
          <p>
            {profile.status} {profile.submissionStatus}
          </p>
          <p className="field-note">공식 요건은 아래 점검표에 ‘공식 요건’으로 표시했습니다.</p>
          <button type="button" className="text-button" onClick={onShowRules}>
            제출 조건·원문 보기
          </button>
        </div>
        <FinalCheck profile={profile} project={project} onChecks={onChecks} />
        <UsageFeedback profile={profile} project={project} />
      </div>
    </div>
  );
}
