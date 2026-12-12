import type { Finding } from './privacy';
import { summaryCheck, pageEstimate, planWording, lessonDateIssues, plannedLessons, commonReviewStatuses, criterionTargets, exportBlocker, reviewDone, reviewSummary, type changedFields, type Draft, type Kind } from './research';
import { documentLabels, type ContestProfile, type ProfileId } from './competition';
import { profileStatus } from './ContestBar';

export function ExportPanel({ profile, draft, changes, busy, lastBackup, findings, ignoredCount, onSummaryOpen, onIgnore, onResetIgnored, onDownload, onPreview, onBackup, onSetup, onEvidence, onSection, onShowRules, onFinding }: {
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
  onPreview: (kind: Kind) => void;
  onBackup: () => void;
  onSetup: () => void;
  onEvidence: (target: 'practice' | 'method' | 'apply') => void;
  onSection: (kind: Kind, id: string) => void;
  onShowRules: () => void;
}) {
  const statuses: Record<string, string> = commonReviewStatuses(draft);
  const labels = documentLabels(profile);
  const wording = planWording(draft);
  const pages = pageEstimate(profile, draft);
  const summaryState = summaryCheck(draft, profile.id as ProfileId);
  const summaryIssue = Boolean(summaryState && (summaryState.over || summaryState.pending.length));
  const dateIssues = lessonDateIssues(draft.evidence.lessons, plannedLessons(draft.plan));
  const dateFixes = dateIssues.filter(item => item.level === 'fix');
  const summary = reviewSummary(profile.review.criteria, draft, findings.length, wording.length, summaryIssue, dateFixes.length);
  const highFindings = findings.filter(item => item.level === 'high').length;
  const summaryText = summary.attention
    ? `보완이 필요한 항목이 ${summary.attention}개 있습니다. 내려받은 뒤 한글에서 고쳐도 되지만, 아래 항목을 먼저 확인하면 다시 고칠 일이 줄어듭니다.`
    : `자동 점검 항목은 입력되었습니다. 직접 확인 ${summary.manual}개를 살펴본 뒤 내려받으세요.`;
  return <div className="stack">
    <section className="surface export-ready" aria-labelledby="export-ready-heading">
      <div className="card-heading"><div><h2 id="export-ready-heading">출력 준비 상태</h2><p>{summaryText}</p></div></div>
      <div className="review-summary" aria-label="출력 전 확인 요약">
        <span className={summary.attention ? 'warn-chip' : 'ok-chip'}>보완 필요 {summary.attention}</span>
        <span className="status-pill">직접 확인 {summary.manual}</span>
        <span className="ok-chip">입력됨 {summary.done}</span>
        <a href="#review-list" className="text-button" onClick={event => { event.preventDefault(); document.getElementById('review-heading')?.focus(); document.getElementById('review-list')?.scrollIntoView({ block: 'start' }); }}>확인 항목 보기</a>
      </div>
      <h3 className="download-heading">편집용 HWPX <small>한글에서 이어서 편집할 수 있습니다.</small></h3>
      <div className="download-grid">{(['plan', 'report'] as const).map(kind => {
        const blocker = exportBlocker(kind, changes);
        return <div className="download-item" key={kind}>
          <button className="download-button" disabled={Boolean(busy) || Boolean(blocker)} onClick={() => onDownload(kind)}>
            <span className="download-icon" aria-hidden="true">↓</span>
            <span><strong>{labels[kind]} 다운로드</strong><small>{busy === kind ? '파일 만드는 중…' : blocker === 'inputs' ? '기본 정보 반영 필요' : blocker === 'evidence' ? '실행 기록 반영 필요' : summary.attention ? `검토용 초안 · 보완 ${summary.attention}건 남음` : '다운로드 가능 · 검토용 초안'}</small></span>
          </button>
        </div>;
      })}</div>
      {pages && <p className={`page-estimate${pages.estimate > pages.pages ? ' over' : ''}`}>
        <strong>{labels[pages.kind]} 분량 추정 약 {pages.estimate}쪽</strong> / {pages.basis}
        <small>앱에 있는 본문을 11pt·줄 간격 140%로 가정해 계산한 값입니다. 한글에서 그림과 표를 넣은 뒤 최종 쪽수를 확인하세요.</small>
      </p>}
      <div className="preview-row"><span>인쇄·PDF <small>화면에서 확인하고 PDF로 저장합니다.</small></span>{(['plan', 'report'] as const).map(kind => <button key={kind} type="button" className="text-button" onClick={() => onPreview(kind)}>{labels[kind]} 미리보기</button>)}</div>
      {changes.inputs && <button type="button" className="button light export-action" onClick={onSetup}>기본 정보 반영하러 가기</button>}
      {!changes.inputs && changes.evidence && <button type="button" className="button light export-action" onClick={() => onEvidence('apply')}>실행 기록 반영하러 가기</button>}
      <div className="backup-row"><span>작업 백업(JSON) · 마지막 백업 {lastBackup}</span><button type="button" className="text-button" onClick={onBackup}>백업 내려받기</button></div>
    </section>
    <div className="two-column">
      <section className="surface" id="review-list">
        <div className="card-heading"><div><h2 id="review-heading" tabIndex={-1}>출력 전 확인</h2><p>{profile.review.title}</p></div></div>
        <ul className="review-list">
          {profile.review.criteria.map((item, index) => {
            const status = statuses[item.id] ?? '직접 확인';
            const targets = criterionTargets(item);
            return <li key={index}>
              <div className="review-heading"><strong>{item.title}{item.points ? ` · ${item.points}점` : ''}</strong><span className={reviewDone(status) ? 'ok-chip' : 'warn-chip'}>{status}</span></div>
              <small>계획서 · {item.plan}</small><small>보고서 · {item.report}</small>
              <div className="review-actions">
                {targets.plan && <button type="button" className="text-button" onClick={() => onSection('plan', targets.plan!)}>계획서 {draft.plan.find(section => section.id === targets.plan)?.title} 열기</button>}
                {targets.report && <button type="button" className="text-button" onClick={() => onSection('report', targets.report!)}>보고서 {draft.report.find(section => section.id === targets.report)?.title} 열기</button>}
                {status === '보완 필요' && item.id === 'practice' && <button type="button" className="text-button" onClick={() => onEvidence('practice')}>실행 기록 보완</button>}
                {status === '보완 필요' && item.id === 'method' && <button type="button" className="text-button" onClick={() => onEvidence('method')}>비교 조건 보완</button>}
              </div>
            </li>;
          })}
          <li id="identity-check">
            <div className="review-heading"><strong>식별 정보 확인</strong><span className="warn-chip">{findings.length ? '보완 필요' : '직접 확인'}</span></div>
            {findings.length
              ? <small>자동 점검에서 {findings.length}건을 찾았습니다{highFindings ? ` (확실한 식별 정보 ${highFindings}건)` : ''}. 해당 위치를 열어 지우거나 익명으로 바꾸세요. ‘주의’ 항목은 실제 식별 정보가 아니면 그대로 두어도 됩니다.</small>
              : <small>자동 점검에서 전화번호·이메일·주민등록번호 형식·학교명·지역명·이름으로 보이는 표현을 찾지 못했습니다. 사진과 첨부 자료, 한글에서 추가한 내용은 직접 확인하세요.</small>}
            {findings.length > 0 && <ul className="finding-list">{findings.slice(0, 12).map((item, index) => <li key={index}>
              <span className={item.level === 'high' ? 'danger-chip' : 'warn-chip'}>{item.level === 'high' ? item.type : `주의 · ${item.type}`}</span>
              <span className="finding-text"><mark>{item.match}</mark><small>{item.where}</small></span>
              <span className="finding-actions">
                <button type="button" className="text-button" onClick={() => onFinding(item)}>열기</button>
                {item.level === 'caution' && <button type="button" className="text-button" aria-label={`‘${item.match}’ 식별 정보 아님으로 표시`} onClick={() => onIgnore(item)}>식별 정보 아님</button>}
              </span>
            </li>)}</ul>}
            {findings.length > 12 && <small>그 밖에 {findings.length - 12}건이 더 있습니다. 앞의 항목을 고치면 이어서 표시됩니다.</small>}
            {ignoredCount > 0 && <small>‘식별 정보 아님’으로 표시한 표현 {ignoredCount}건은 목록에서 뺐습니다. <button type="button" className="text-button" onClick={onResetIgnored}>다시 점검</button></small>}
            <div className="review-actions"><button type="button" className="text-button" onClick={() => onSection('report', 'appendix')}>보고서 부록 열기</button></div>
          </li>
          {summaryState && <li id="summary-check">
            <div className="review-heading"><strong>요약서 확인</strong><span className={summaryIssue ? 'warn-chip' : 'ok-chip'}>{summaryIssue ? '보완 필요' : '자동 점검 통과'}</span></div>
            <small>약 {summaryState.estimate}쪽{summaryState.limit ? ` / ${summaryState.limit.basis}` : ''}. {summaryState.pending.length ? `입력이 필요한 항목: ${summaryState.pending.join(', ')}.` : ''}{summaryState.over ? ' 분량을 줄여 주세요.' : ''}</small>
            <div className="review-actions"><button type="button" className="text-button" onClick={onSummaryOpen}>요약서 열기</button></div>
          </li>}
          {draft.evidence.lessons.some(lesson => lesson.date) && <li id="date-check">
            <div className="review-heading"><strong>수업 날짜 확인</strong><span className={dateFixes.length ? 'warn-chip' : 'ok-chip'}>{dateFixes.length ? '보완 필요' : '자동 점검 통과'}</span></div>
            {dateIssues.length
              ? <ul className="finding-list">{dateIssues.slice(0, 8).map((item, index) => <li key={index}>
                <span className={item.level === 'fix' ? 'warn-chip' : 'status-pill'}>기록 {item.index + 1}</span>
                <span className="finding-text"><small>{item.message}</small></span>
                <span className="finding-actions"><button type="button" className="text-button" onClick={() => onEvidence('practice')}>열기</button></span>
              </li>)}</ul>
              : <small>오늘 이후의 실행일, 계획 순서와 어긋난 실행일, 두 번 고른 계획 차시가 없습니다.</small>}
          </li>}
          <li id="wording-check">
            <div className="review-heading"><strong>보고서 시제 확인</strong><span className={wording.length ? 'warn-chip' : 'ok-chip'}>{wording.length ? '보완 필요' : '자동 점검 통과'}</span></div>
            {wording.length
              ? <><small>보고서는 실행한 뒤의 기록이므로 계획처럼 읽히는 표현을 실제로 한 일과 결과로 바꿔 주세요. 운영 기간처럼 계획임을 밝힌 문장은 그대로 두어도 됩니다.</small>
                <ul className="finding-list">{wording.slice(0, 8).map((item, index) => <li key={index}>
                  <span className="warn-chip">{item.title}</span>
                  <span className="finding-text"><mark>{item.match}</mark></span>
                  <span className="finding-actions"><button type="button" className="text-button" onClick={() => onSection('report', item.sectionId)}>열기</button></span>
                </li>)}</ul></>
              : <small>보고서에서 ‘예정이다’, ‘할 것이다’, ‘기대된다’ 같은 계획 표현을 찾지 못했습니다.</small>}
          </li>
        </ul>
      </section>
      <aside className="subtle-card submission-card">
        <span className={profileStatus(profile).tone}>{profileStatus(profile).label}</span>
        <h2>공식 제출 요건</h2>
        <p>{profile.status}</p>
        <p>{profile.submissionStatus}</p>
        {profile.exportChecks && <ul>{profile.exportChecks.map(item => <li key={item}>{item}</li>)}</ul>}
        <button type="button" className="button light export-action" onClick={onShowRules}>제출 조건·원문 보기</button>
      </aside>
    </div>
  </div>;
}
