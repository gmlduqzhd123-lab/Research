import { useLayoutEffect, useRef, useState } from 'react';
import { changedSections, summaryCheck, pageEstimate, sectionDiffs, historyLimit, type DraftVersion, commonReviewStatuses, criteriaForSection, missingGuides, researchFieldLabels, inputDisplay, researchTitle, reviewDone, sectionLinks, summarizeMetric, textLength, type Draft, type Kind, type Section } from './research';
import type { sectionComments } from './review';
import { documentLabels, type ContestProfile, type ProfileId } from './competition';
import { sectionHelp } from './content';

/** The contest's writing note that belongs to a section, from the profile's reading of its guide. */
function contestNote(profile: ContestProfile, sectionId: string) {
  const documents = profile.documents;
  if (!documents) return '';
  if (sectionId === 'design' || sectionId === 'method') return documents.designGuide;
  if (sectionId === 'practice') return documents.actionGuide;
  if (sectionId === 'measure' || sectionId === 'results') return documents.evidenceGuide;
  return '';
}

function WritingHelp({ profile, sectionId }: { profile: ContestProfile; sectionId: string }) {
  const help = sectionHelp[sectionId];
  const note = contestNote(profile, sectionId);
  if (!help && !note) return null;
  return <details className="guide-block writing-help">
    <summary>작성 도움말</summary>
    {note && <div className="help-official"><h5>대회 요강에 따른 작성 주안점</h5><p>{note}</p><small className="guide-source">{profile.review.citation}</small></div>}
    {help && <>
      <h5>읽는 사람이 확인하는 점</h5><p>{help.checks}</p>
      <h5>피할 표현</h5><ul>{help.avoid.map(item => <li key={item}>{item}</li>)}</ul>
      <h5>고쳐 쓰기 예</h5>
      <p className="help-before"><span>고치기 전</span>{help.before}</p>
      <p className="help-after"><span>고친 뒤</span>{help.after}</p>
      <small className="guide-source">앱이 만든 작성 참고입니다. 공식 심사기준이 아닙니다.</small>
    </>}
  </details>;
}

export function DocumentTable({ table }: { table: NonNullable<Section['table']> }) {
  return <div className="table-scroll"><table><caption>{table.title}</caption><thead><tr>{table.headers.map((header, i) => <th key={i} scope="col">{header}</th>)}</tr></thead>
    <tbody>{table.rows.map((cells, r) => <tr key={r}>{cells.map((cell, i) => <td key={i}>{cell}</td>)}</tr>)}</tbody></table></div>;
}

function AutoTextarea({ value, onChange, ...props }: { id: string; value: string; maxLength: number; onChange: (value: string) => void; 'aria-describedby'?: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.max(element.scrollHeight + 2, 180)}px`;
  }, [value]);
  return <textarea ref={ref} rows={8} value={value} onChange={event => onChange(event.target.value)} {...props} />;
}

const basisText = {
  plan: '계획 단계 문안입니다. 실제 결과가 아니라 예정한 내용과 예상 효과로 씁니다.',
  inputs: '연구 정보에서 만든 문안입니다.',
  evidence: '실행·근거 기록에서 만든 문안입니다. 기록을 바꾸면 이 절의 표가 갱신됩니다.',
  teacher: '교사가 직접 채우는 절입니다.',
} as const;

function SectionGuide({ profile, draft, kind, section, onSetup, onEvidence }: {
  profile: ContestProfile; draft: Draft; kind: Kind; section: Section;
  onSetup: () => void; onEvidence: () => void;
}) {
  const links = sectionLinks[kind][section.id];
  const criteria = criteriaForSection(profile.review.criteria, kind, section.id);
  const statuses: Record<string, string> = commonReviewStatuses(draft);
  const lessons = draft.evidence.lessons.filter(lesson => lesson.activity.trim());
  const labelled = draft.evidence.metrics.filter(metric => metric.label.trim());
  const references = (draft.evidence.references ?? []).filter(reference => reference.title.trim() || reference.author.trim());
  const comparableCount = labelled.filter(metric => summarizeMetric(metric, draft.inputs.count).comparable).length;
  return <aside className="section-guide" aria-label="이 절의 기준과 근거">
    <h3>이 절의 기준과 근거</h3>
    {links && <p className="guide-basis">{basisText[links.basis]}</p>}
    {section.missing && <div className="guide-block guide-missing">
      <h4>보완할 내용</h4>
      <p>{missingGuides[section.id] ?? '입력이 비어 있는 항목을 확인해 주세요.'}</p>
      {(links?.lessons || links?.metric || links?.references) && <button type="button" className="text-button" onClick={onEvidence}>실행·근거 입력하기</button>}
    </div>}
    <div className="guide-block">
      <h4>관련 심사 항목</h4>
      {criteria.length ? <ul>{criteria.map((item, index) => {
        const status = statuses[item.id] ?? '직접 확인';
        return <li key={`${item.id}-${index}`}><span className="guide-criterion"><strong>{item.title}{item.points ? ` · ${item.points}점` : ''}</strong><span className={reviewDone(status) ? 'ok-chip' : 'warn-chip'}>{status}</span></span><small>{item[kind]}</small></li>;
      })}</ul> : <p>이 절과 직접 연결된 심사 항목은 없습니다.</p>}
      <small className="guide-source">{profile.review.citation}</small>
    </div>
    <WritingHelp profile={profile} sectionId={section.id} />
    {links && (links.inputs.length > 0 || links.lessons || links.metric || links.references) && <div className="guide-block">
      <h4>연결된 입력</h4>
      <dl>
        {links.inputs.map(key => <div key={key}><dt>{researchFieldLabels[key]}</dt><dd>{inputDisplay(draft.inputs, key) || <em>미입력</em>}</dd></div>)}
        {links.lessons && <div><dt>실행 기록</dt><dd>{lessons.length ? `${lessons.length}건` : <em>없음</em>}</dd></div>}
        {links.references && <div><dt>참고문헌</dt><dd>{references.length ? `${references.length}건` : <em>없음</em>}</dd></div>}
        {links.metric && <div><dt>사전·사후 집계</dt><dd>{labelled.length ? `지표 ${labelled.length}개 · 비교 가능 ${comparableCount}개` : <em>없음</em>}</dd></div>}
      </dl>
      {links.inputs.length > 0 && <button type="button" className="text-button" onClick={onSetup}>연구 정보 수정</button>}
      {(links.lessons || links.metric || links.references) && !section.missing && <button type="button" className="text-button" onClick={onEvidence}>실행·근거 수정</button>}
    </div>}
  </aside>;
}

export function VersionPanel({ draft, history, kindNames, onRestore, onClose }: { draft: Draft; history: readonly DraftVersion[]; kindNames: Record<Kind, string>; onRestore: (id: string) => void; onClose: () => void }) {
  const [compare, setCompare] = useState('');
  return <section className="surface version-panel" aria-labelledby="version-heading">
    <div className="card-heading"><div><h2 id="version-heading" tabIndex={-1}>버전 기록</h2><p>초안을 다시 만들거나 기록을 반영하기 전 상태를 최근 {historyLimit}개까지 보관합니다. 복원해도 연구 정보와 실행 기록은 지금 내용을 유지합니다.</p></div>
      <button type="button" className="button light" onClick={onClose}>닫기</button></div>
    {history.length === 0 ? <div className="empty-box">아직 보관한 버전이 없습니다.</div> : <ol className="version-list">{history.map(version => {
      const diff = changedSections(version.draft, draft);
      const open = compare === version.id;
      return <li key={version.id}>
        <div className="version-row">
          <div><strong>{new Date(version.savedAt).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</strong> · {version.reason}
            <small>{diff.length ? `지금과 다른 절 ${diff.length}개: ${diff.slice(0, 4).map(item => item.title).join(', ')}${diff.length > 4 ? ' 외' : ''}` : '지금 초안과 같은 내용'}</small></div>
          <span className="version-actions">
            <button type="button" className="text-button" disabled={!diff.length} aria-expanded={open} aria-controls={`compare-${version.id}`} onClick={() => setCompare(open ? '' : version.id)}>{open ? '비교 닫기' : '비교'}</button>
            <button type="button" className="button light" disabled={!diff.length} onClick={() => onRestore(version.id)}>복원</button>
          </span>
        </div>
        {open && <div className="version-compare" id={`compare-${version.id}`}>
          {sectionDiffs(version.draft, draft).map(item => <section key={`${item.kind}-${item.id}`} aria-label={`${kindNames[item.kind]} ${item.title} 비교`}>
            <h3>{kindNames[item.kind]} · {item.title}</h3>
            <div className="diff-grid">
              <div><h4>이 버전</h4>{item.before.length ? item.before.map((line, i) => <p key={i} className={line.changed ? 'diff-removed' : undefined}>{line.changed && <span className="sr-only">바뀐 문단: </span>}{line.line}</p>) : <p className="muted">내용 없음</p>}</div>
              <div><h4>지금</h4>{item.after.length ? item.after.map((line, i) => <p key={i} className={line.changed ? 'diff-added' : undefined}>{line.changed && <span className="sr-only">바뀐 문단: </span>}{line.line}</p>) : <p className="muted">내용 없음</p>}</div>
            </div>
          </section>)}
        </div>}
      </li>;
    })}</ol>}
  </section>;
}

type SectionComment = ReturnType<typeof sectionComments>[number];

export function DraftEditor({ profile, draft, kind, sectionId, historyCount, summaryOpen, onSummary, onSummaryEdit, onHistory, onKind, onSelect, onEdit, onRevert, onConfirmReview, comments, onResolveComment, onSetup, onEvidence }: {
  profile: ContestProfile;
  historyCount: number; onHistory: () => void;
  summaryOpen: boolean; onSummary: () => void; onSummaryEdit: (index: number, value: string | null) => void;
  draft: Draft; kind: Kind; sectionId: string;
  onKind: (kind: Kind) => void; onSelect: (id: string) => void;
  onEdit: (sectionId: string, value: string) => void; onRevert: (sectionId: string) => void; onConfirmReview: (sectionId: string) => void;
  comments: (sectionId: string) => SectionComment[]; onResolveComment: (reviewId: string, index: number, resolved: boolean) => void;
  onSetup: () => void; onEvidence: () => void;
}) {
  const sections = draft[kind];
  const kindLabels = documentLabels(profile);
  const section = sections.find(item => item.id === sectionId) ?? sections[0];
  const activeIndex = sections.indexOf(section);
  const missingCount = sections.filter(item => item.missing).length;
  const pages = pageEstimate(profile, draft);
  const summary = summaryCheck(draft, profile.id as ProfileId);
  const summaryLabel = profile.documents?.summaryLabel;
  return <section className="surface draft-workspace">
    <div className="card-heading"><h2>{researchTitle(draft.inputs)}</h2><button type="button" className="button light" onClick={onHistory}>버전 기록 {historyCount}</button></div>
    <div className="kind-switch" aria-label="문서 종류">{(['plan', 'report'] as const).map(value => <button key={value} type="button" aria-pressed={!summaryOpen && value === kind} onClick={() => onKind(value)}>{kindLabels[value]}</button>)}
      {summary && summaryLabel && <button type="button" aria-pressed={summaryOpen} onClick={onSummary}>요약서</button>}</div>
    {summaryOpen && summary && summaryLabel ? <SummaryEditor label={summaryLabel} check={summary} onEdit={onSummaryEdit} /> : <>
    <div className="mobile-outline">
      <label htmlFor="current-section">현재 절</label>
      <select id="current-section" value={section.id} onChange={event => onSelect(event.target.value)}>
        {sections.map((item, i) => <option value={item.id} key={item.id}>{i + 1}. {item.title}{item.missing ? ' · 보완 필요' : ''}{item.review ? ' · 근거 재확인' : item.edited ? ' · 직접 편집' : ''}</option>)}
      </select>
      <div className="section-pagination">
        <button type="button" className="text-button" disabled={activeIndex === 0} onClick={() => onSelect(sections[activeIndex - 1].id)}><span aria-hidden="true">‹ </span>이전 절</button>
        <button type="button" className="text-button" disabled={activeIndex === sections.length - 1} onClick={() => onSelect(sections[activeIndex + 1].id)}>다음 절<span aria-hidden="true"> ›</span></button>
      </div>
    </div>
    <div className="draft-grid">
      <nav className="outline" aria-label={`${kindLabels[kind]} 목차`}><h3>목차{missingCount > 0 && <span> · 보완 {missingCount}</span>}</h3>
        {sections.map((item, i) => <button type="button" key={item.id} aria-current={item.id === section.id ? 'true' : undefined} onClick={() => onSelect(item.id)}>
          <span>{i + 1}</span><span>{item.title}</span>
          <span className="outline-marks">{item.review && <i className="outline-recheck" aria-label="근거 재확인 필요" title="근거 재확인 필요">!</i>}{item.edited && <i className="outline-edit" aria-label="직접 편집함" title="직접 편집함">✎</i>}{item.missing && <i className="outline-dot" aria-label="보완 필요" title="보완 필요" />}</span>
        </button>)}
        <p className="outline-legend"><span><i className="outline-dot" aria-hidden="true" /> 보완 필요</span><span><i className="outline-edit" aria-hidden="true">✎</i> 직접 편집</span>{sections.some(item => item.review) && <span><i className="outline-recheck" aria-hidden="true">!</i> 근거 재확인</span>}</p>
      </nav>
      <article className="editor-pane">
        <div className="section-heading"><h3 id="editor-section" tabIndex={-1}>{activeIndex + 1}. {section.title}</h3>{section.missing && <span className="warn-chip">보완 필요</span>}{section.edited && <span className="status-pill">직접 편집</span>}{section.review && <span className="warn-chip">근거 재확인</span>}</div>
        {section.review && <div className="recheck-box" id="recheck-box" role="region" aria-labelledby="recheck-heading">
          <h4 id="recheck-heading">이 절을 고친 뒤 근거가 바뀌었습니다</h4>
          <p>연구 정보·실행 기록·집계가 바뀌어 자동 문안이 달라졌습니다. 고친 문장에 있는 숫자와 해석이 지금 근거와 맞는지 확인하세요. 표는 이미 새 근거로 바뀌었습니다.</p>
          <div className="recheck-compare">
            <div><h5>고친 문장(지금 문서)</h5>{section.paragraphs.map((paragraph, i) => <p key={i}>{paragraph}</p>)}</div>
            <div><h5>새 근거로 만든 자동 문안</h5>{section.review.map((paragraph, i) => <p key={i}>{paragraph}</p>)}</div>
          </div>
          <div className="recheck-actions">
            <button type="button" className="button light" onClick={() => onConfirmReview(section.id)}>확인했음 · 고친 문장 유지</button>
            <button type="button" className="text-button" onClick={() => onRevert(section.id)}>자동 문안으로 바꾸기</button>
          </div>
        </div>}
        <label className="sr-only" htmlFor="document-content">{section.title} 본문</label>
        <AutoTextarea id="document-content" maxLength={3200} value={section.paragraphs.join('\n\n')} aria-describedby="section-count" onChange={value => onEdit(section.id, value)} />
        <p className="editor-meta" id="section-count">이 절 {textLength(section.paragraphs).toLocaleString('ko-KR')}자 · {kindLabels[kind]} 본문 {sections.reduce((sum, item) => sum + textLength(item.paragraphs), 0).toLocaleString('ko-KR')}자 <span>(공백·표 제외)</span>
          {pages?.kind === kind && <> · <span className={pages.estimate > pages.pages ? 'over-limit' : undefined}>약 {pages.estimate}쪽 / {pages.pages}쪽 이내</span> <span>(11pt·줄 간격 140% 추정)</span></>}</p>
        {section.table && <DocumentTable table={section.table} />}
        {(() => {
          const list = comments(section.id);
          if (!list.length) return null;
          const open = list.filter(item => !item.resolved).length;
          return <div className="peer-comments" id="peer-comments">
            <h4>동료 의견 {list.length}건{open ? ` · 확인 전 ${open}건` : ' · 모두 반영'}</h4>
            <ul>{list.map(item => <li key={`${item.reviewId}-${item.index}`} className={item.resolved ? 'resolved' : undefined}>
              <p><strong>{item.reviewer}</strong> {item.text}</p>
              <label className="check-field"><input type="checkbox" checked={Boolean(item.resolved)} onChange={event => onResolveComment(item.reviewId, item.index, event.target.checked)} /> 반영했거나 확인함</label>
            </li>)}</ul>
          </div>;
        })()}
        {section.edited && <div className="editor-actions"><span>교사가 편집한 문장은 초안을 다시 만들어도 유지됩니다.</span><button type="button" className="text-button" onClick={() => onRevert(section.id)}>자동 문안으로 되돌리기</button></div>}
      </article>
      <SectionGuide profile={profile} draft={draft} kind={kind} section={section} onSetup={onSetup} onEvidence={onEvidence} />
    </div></>}
  </section>;
}

function SummaryEditor({ label, check, onEdit }: { label: string; check: NonNullable<ReturnType<typeof summaryCheck>>; onEdit: (index: number, value: string | null) => void }) {
  const { items, limit, estimate, pending, over } = check;
  return <div className="summary-editor">
    <div className="section-heading"><h3 id="editor-section" tabIndex={-1}>{label}</h3>
      {over && <span className="warn-chip">분량 초과</span>}{pending.length > 0 && <span className="warn-chip">입력 필요 {pending.length}</span>}</div>
    <p className="summary-meta">약 {estimate}쪽{limit ? ` / ${limit.basis}` : ''} <span>(11pt·줄 간격 140% 추정)</span>
      {limit && !limit.figures && <strong> 요약서에는 표와 그림을 넣을 수 없습니다.</strong>}</p>
    <p className="summary-meta">자동 문안은 보고서 내용을 따라 바뀝니다. 고친 항목은 초안을 다시 만들거나 기록을 반영해도 그대로 남습니다.</p>
    {items.map((item, index) => <div className="summary-item" key={index}>
      <div className="summary-head"><label htmlFor={`summary-${index}`}>{index + 1}. {item.heading}</label>
        {item.edited ? <span className="status-pill">직접 편집</span> : <span className="status-pill muted-pill">자동 문안</span>}</div>
      <textarea id={`summary-${index}`} rows={3} maxLength={1500} value={item.text} aria-describedby={`summary-${index}-count`} onChange={event => onEdit(index, event.target.value)} />
      <div className="summary-foot"><small id={`summary-${index}-count`}>{textLength([item.text]).toLocaleString('ko-KR')}자</small>
        {item.edited && <button type="button" className="text-button" onClick={() => onEdit(index, null)}>자동 문안으로 되돌리기</button>}</div>
    </div>)}
  </div>;
}
