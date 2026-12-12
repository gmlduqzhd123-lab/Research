import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { findingKey, type Finding } from './privacy';
import { blankLesson, blankMetric, changedSections, summaryCheck, pageEstimate, planWording, plannedStatus, sectionDiffs, historyLimit, lessonDateIssues, lessonStatusLabels, plannedLessons, metricLimit, newId, type DraftVersion, type LessonStatus, chapterTitles, commonReviewStatuses, criteriaForSection, criterionTargets, evidenceEntered, exportBlocker, missingGuides, researchFieldLabels, researchTitle, reviewDone, reviewSummary, sectionLinks, summarizeMetric, textLength, type changedFields, type Draft, type Evidence, type Kind, type Lesson, type Metric, type Research, type Section } from './research';
import { documentLabels, profiles, type ContestProfile, type ProfileId } from './competition';

type FieldProps = { label: string; inputId?: string; error?: string; children: (id: string) => ReactNode; wide?: boolean; required?: boolean };

function Field({ label, inputId, error, children, wide, required }: FieldProps) {
  const generatedId = useId();
  const id = inputId ?? generatedId;
  return <div className={`field${wide ? ' wide' : ''}`}>
    <label htmlFor={id}>{label}{required && <span className="required" aria-hidden="true"> *</span>}</label>
    {children(id)}
    {error && <small id={`${id}-error`} className="error-text">{error}</small>}
  </div>;
}

/** 을/를 after a label that ends in a digit read in Sino-Korean (일, 이, 삼 …). */
const objectParticle = (label: string) => '2459'.includes(label.at(-1) ?? '') ? '를' : '을';
const formatDay = (day: string) => day.replace(/^(\d{4})-(\d{2})-(\d{2})$/, (_, y, m, d) => `${y}. ${Number(m)}. ${Number(d)}.`);
const sourceStale = (day: string, now = Date.now()) => now - Date.parse(day) > 182 * 24 * 60 * 60 * 1000;

export function profileStatus(profile: ContestProfile) {
  if (!profile.pending.length) return { label: '요강 확인됨', tone: 'ok-chip' };
  if (profile.requirements?.length) return { label: '일부 확인', tone: 'warn-chip' };
  return { label: '원문 확인 대기', tone: 'warn-chip' };
}

function ProfileRules({ profile }: { profile: ContestProfile }) {
  return <div className="profile-rules">
    {profile.documents && <p>{profile.documents.notes}</p>}
    {profile.requirements && <div>
      <h4>{profile.requirementsTitle ?? '분량·서식·제출 조건'}</h4>
      <ul>{profile.requirements.map(item => <li key={item.label}><strong>{item.label}</strong><small>{item.detail}</small></li>)}</ul>
    </div>}
    {profile.pending.length > 0 && <div>
      <h4>공식 원문 확인 대기</h4>
      <ul className="profile-pending">{profile.pending.map(item => <li key={item.label}><strong>{item.label}</strong><small>{item.detail}</small></li>)}</ul>
    </div>}
    <div>
      <h4>확인한 출처와 적용 범위</h4>
      <p>{profile.review.title}</p>
      <ul>{profile.sources.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.title}<span aria-hidden="true"> ↗</span></a><small>{source.detail}</small>
        <small className="source-meta"><span className={source.type === 'reference' ? 'source-kind reference' : 'source-kind'}>{source.type === 'reference' ? '작성 참고' : '공식 자료'}</span> 앱 반영 {formatDay(source.recorded)}{sourceStale(source.recorded) && <strong> · 반영 후 6개월이 지나 재확인 권장</strong>}</small></li>)}</ul>
      <small className="source-note">앱 반영일은 이 앱에 출처를 기록한 날입니다. 공고 원문의 게시일·개정일은 원문에서 확인하세요.</small>
    </div>
  </div>;
}

export type SavedState = Partial<Record<ProfileId, string>>;

export function ContestBar({ profile, projectLabel, pickerOpen, disabled, saved, saveStatus, onTogglePicker, onSelect }: {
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
  return <section className="contest-bar" aria-label="대회 선택">
    <div className="contest-current">
      <div className="contest-name">
        <span className="eyebrow">대회</span>
        <strong>{profile.title}</strong>
        <span className={status.tone}>{status.label}</span>
      </div>
      <div className="contest-tools">
        {saveStatus}
        <button type="button" className="button light" aria-expanded={pickerOpen} aria-controls="contest-picker" disabled={disabled} onClick={onTogglePicker}>{pickerOpen ? '닫기' : '대회 변경'}</button>
      </div>
    </div>
    <p className="contest-edition">{profile.edition} · {profile.track}</p>
    {projectLabel && <p className="contest-project">{projectLabel}</p>}
    {pickerOpen && <div id="contest-picker" className="contest-picker">
      <p>참가할 대회를 고르세요. 대회마다 작업이 이 브라우저에 따로 저장되므로, 다른 대회로 바꿔도 지금 작업은 남아 있습니다.</p>
      <div className="contest-grid">{profiles.map(item => {
        const itemStatus = profileStatus(item);
        const current = item.id === profile.id;
        return <button type="button" key={item.id} className="contest-card" aria-pressed={current} disabled={disabled} onClick={() => onSelect(item.id)}>
          <span className="contest-card-top"><strong>{item.title}</strong>{current && <span className="current-mark">선택됨</span>}</span>
          <small>{item.edition}</small>
          <small>{item.track}</small>
          <span className="contest-card-chips"><span className={itemStatus.tone}>{itemStatus.label}</span>{saved[item.id] && <span className="status-pill">{saved[item.id]}</span>}</span>
        </button>;
      })}</div>
    </div>}
    <details id="contest-details" className="contest-details" key={profile.id}>
      <summary><span>{profile.status}</span><span className="contest-summary-link">기준·출처 보기</span></summary>
      <div className="contest-summary-body">
        <ProfileRules profile={profile} />
      </div>
    </details>
  </section>;
}

export function SetupGuide({ profile }: { profile: ContestProfile }) {
  const titles = chapterTitles(profile.id as ProfileId);
  const labels = documentLabels(profile);
  return <aside className="subtle-card setup-guide" aria-label="작성 안내">
    <h2>만들어질 문서 목차</h2>
    <div className="chapter-preview">
      {(['plan', 'report'] as const).map(kind => <div key={kind}>
        <h3>{labels[kind]}</h3>
        <ol>{titles[kind].map(title => <li key={title}>{title}</li>)}</ol>
      </div>)}
    </div>
    <h2>입력 요령</h2>
    <ul className="tip-list">
      <li>학생 이름, 학교명처럼 사람을 알아볼 수 있는 정보는 적지 않습니다.</li>
      <li>학생 실태는 수업에서 관찰한 행동으로 적으면 연구 질문이 구체적으로 만들어집니다.</li>
      <li>인원·단원·기간이 아직 정해지지 않았으면 비워 두세요. 문서에 ‘미정’ 또는 ‘확정 필요’로 표시됩니다.</li>
      <li>연구 결과는 이 단계에서 만들지 않습니다. 수업 후 실행·근거 단계에서 기록합니다.</li>
    </ul>
  </aside>;
}

export function ResearchForm({ profile, values, errors, onChange, onExample, onSubmit }: {
  profile: ContestProfile;
  values: Research;
  errors: Partial<Record<keyof Research, string>>;
  onChange: (key: keyof Research, value: string) => void;
  onExample: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return <form className="surface research-form" onSubmit={onSubmit} noValidate>
      <div className="card-heading">
        <div><h1 className="research-heading">연구 기본 정보</h1><p>교과와 학년을 고르고 학생 실태와 개선 목표를 적어 주세요.</p></div>
        <button type="button" className="button light" onClick={onExample}>예시 불러오기</button>
      </div>
      <div className="field-grid">
        <Field label="교과·영역" required error={errors.subject}>{id => <input id={id} aria-invalid={Boolean(errors.subject)} aria-describedby={errors.subject ? `${id}-error` : undefined} placeholder="예: 과학" maxLength={48} list="subject-options" value={values.subject} onChange={e => onChange('subject', e.target.value)} />}</Field>
        <datalist id="subject-options">{['국어', '수학', '과학', '사회', '영어', '체육', '음악', '미술', '도덕', '실과', '통합교과'].map(subject => <option key={subject} value={subject} />)}</datalist>
        <div className="target-fields" role="group" aria-label="연구대상">
          <Field label="학년" required error={errors.grade}>{id => <select id={id} aria-invalid={Boolean(errors.grade)} aria-describedby={errors.grade ? `${id}-error` : undefined} value={values.grade} onChange={e => onChange('grade', e.target.value)}>
            <option value="">학년 선택</option>{[1, 2, 3, 4, 5, 6].map(grade => <option value={grade} key={grade}>초등 {grade}학년</option>)}
          </select>}</Field>
          <Field label="인원" error={errors.count}>{id => <input id={id} inputMode="numeric" aria-invalid={Boolean(errors.count)} aria-describedby={errors.count ? `${id}-error` : undefined} maxLength={3} value={values.count} placeholder="예: 24" onChange={e => onChange('count', e.target.value)} />}</Field>
        </div>
        <Field label="학생 실태" required wide error={errors.baseline}>{id => <textarea id={id} rows={3} maxLength={1000} aria-invalid={Boolean(errors.baseline)} aria-describedby={errors.baseline ? `${id}-error` : undefined} value={values.baseline} placeholder="이름을 제외하고, 수업에서 관찰한 어려움이나 강점을 적어 주세요." onChange={e => onChange('baseline', e.target.value)} />}</Field>
        <Field label="개선 목표" required wide error={errors.goal}>{id => <textarea id={id} rows={2} maxLength={700} aria-invalid={Boolean(errors.goal)} aria-describedby={errors.goal ? `${id}-error` : undefined} value={values.goal} placeholder="예: 관찰 증거를 골라 주장과 연결하는 설명력을 기른다." onChange={e => onChange('goal', e.target.value)} />}</Field>
      </div>
      <details className="extras" open={values.title || values.unit || values.period ? true : undefined}>
        <summary>연구 제목·단원·운영 기간 <span>선택</span></summary>
        <div className="field-grid">
          <Field label="연구 제목" wide>{id => <input id={id} maxLength={120} value={values.title} placeholder="비워 두면 교과와 학년에 맞춰 제목을 넣습니다." onChange={e => onChange('title', e.target.value)} />}</Field>
          <Field label="단원">{id => <input id={id} maxLength={80} value={values.unit} onChange={e => onChange('unit', e.target.value)} />}</Field>
          <Field label="운영 기간">{id => <input id={id} maxLength={80} value={values.period} placeholder="예: 4차시 운영 예정" onChange={e => onChange('period', e.target.value)} />}</Field>
        </div>
      </details>
      <div className="form-actions"><button id="generate-draft" className="button primary" type="submit">{profile.id === 'materials-national-57-2026' ? '계획서·설명서' : '계획서·보고서'} 초안 만들기 <span aria-hidden="true">→</span></button></div>
  </form>;
}

function MetricFields({ metric, index, classSize, onChange, onRemove }: { metric: Metric; index: number; classSize: string; onChange: (metric: Metric) => void; onRemove: () => void }) {
  const update = <K extends keyof Metric>(key: K, value: Metric[K]) => onChange({ ...metric, [key]: value });
  const { comparable, validValues, difference, overClass } = summarizeMetric(metric, classSize);
  return <div className="lesson metric">
    <div className="lesson-head"><strong>지표 {index + 1}</strong><button type="button" className="text-button" aria-label={`지표 ${index + 1} 삭제`} onClick={onRemove}>삭제</button></div>
    <div className="field-grid">
      <Field label="측정 지표" inputId={`metric-${index}-label`}>{id => <input id={id} value={metric.label} maxLength={80} placeholder="예: 증거 기반 설명 점수" onChange={e => update('label', e.target.value)} />}</Field>
      <Field label="단위" inputId={`metric-${index}-unit`}>{id => <input id={id} value={metric.unit} maxLength={12} placeholder="예: 점, %" onChange={e => update('unit', e.target.value)} />}</Field>
      {([['before', '사전 값'], ['beforeN', '사전 유효 인원'], ['after', '사후 값'], ['afterN', '사후 유효 인원']] as const).map(([key, label]) => <Field label={label} key={key} inputId={`metric-${index}-${key}`}>{id => <input id={id} inputMode={key.endsWith('N') ? 'numeric' : 'decimal'} maxLength={14} value={metric[key]} onChange={e => update(key, e.target.value)} />}</Field>)}
      <Field label="결측·제외 기준" wide inputId={`metric-${index}-missing`}>{id => <input id={id} value={metric.missing} maxLength={200} placeholder="예: 사후 검사 결석 2명은 사전·사후 모두에서 제외" onChange={e => update('missing', e.target.value)} />}</Field>
    </div>
    <label className="check-field"><input type="checkbox" checked={metric.sameGroup} onChange={e => update('sameGroup', e.target.checked)} /> 같은 학생을 동일한 지표와 단위로 비교했습니다.</label>
    {overClass && <div className="inline-note alert-note" id={`metric-${index}-over`}>유효 인원이 연구 기본 정보의 인원({classSize.trim()}명)보다 많습니다. 다른 학급의 집계가 섞이지 않았는지 확인해 주세요. 확인 전까지 변화량을 비교하지 않습니다.</div>}
    {metric.before && metric.after && !overClass && <div className="inline-note" role="status">{comparable ? `사후 − 사전: ${difference! > 0 ? '+' : ''}${difference}${metric.unit.trim() === '%' ? '%p' : ` ${metric.unit}`}` : (validValues ? '비교 조건을 확인하기 전까지 변화량 해석을 보류합니다.' : '집계값과 단위를 확인해 주세요.')}</div>}
  </div>;
}

export function EvidenceForm({ profile, evidence, classSize, planned, hasDraft, inputsChanged, pending, saveLabel, confirmation, onChange, onApply, onSetup, onSection, onBackup }: {
  profile: ContestProfile;
  evidence: Evidence;
  classSize: string;
  planned: readonly string[];
  hasDraft: boolean;
  inputsChanged: boolean;
  pending: boolean;
  saveLabel: string;
  confirmation: string;
  onChange: (evidence: Evidence) => void;
  onApply: () => void;
  onSetup: () => void;
  onSection: (id: string) => void;
  onBackup: () => void;
}) {
  // The last deleted record stays restorable until the next edit.
  const [removed, setRemoved] = useState<{ list: 'lessons'; index: number; item: Lesson; label: string } | { list: 'metrics'; index: number; item: Metric; label: string } | null>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (removed) undoButton.current?.focus(); }, [removed]);
  const change = (next: Evidence) => { setRemoved(null); onChange(next); };
  const removeLesson = (index: number) => {
    setRemoved({ list: 'lessons', index, item: evidence.lessons[index], label: `기록 ${index + 1}` });
    onChange({ ...evidence, lessons: evidence.lessons.filter((_, i) => i !== index) });
  };
  const removeMetric = (index: number) => {
    setRemoved({ list: 'metrics', index, item: evidence.metrics[index], label: `지표 ${index + 1}` });
    onChange({ ...evidence, metrics: evidence.metrics.filter((_, i) => i !== index) });
  };
  const undoRemove = () => {
    if (!removed) return;
    const insert = <T,>(list: readonly T[], item: T) => [...list.slice(0, removed.index), item, ...list.slice(removed.index)];
    onChange(removed.list === 'lessons' ? { ...evidence, lessons: insert(evidence.lessons, removed.item) } : { ...evidence, metrics: insert(evidence.metrics, removed.item) });
    const target = removed.list === 'lessons' ? `lesson-${removed.index}-planned` : `metric-${removed.index}-label`;
    setRemoved(null);
    requestAnimationFrame(() => document.getElementById(target)?.focus());
  };
  const coverage = plannedStatus(evidence, planned);
  const dateIssues = lessonDateIssues(evidence.lessons, planned);
  const updateLesson = <K extends keyof Lesson>(lessonId: string, key: K, value: Lesson[K]) => change({ ...evidence, lessons: evidence.lessons.map(lesson => lesson.id === lessonId ? { ...lesson, [key]: value } : lesson) });
  const nextPlanned = planned.find(item => !evidence.lessons.some(lesson => lesson.planned === item)) ?? '';
  const entered = evidenceEntered(evidence);
  const saved = saveLabel === '저장됨' ? '기록 저장됨' : saveLabel === '백업 필요' ? '기록 백업 필요' : '기록 저장 중…';
  const status = !hasDraft ? '보고서 반영 대기 · 초안 만들기 필요'
    : inputsChanged ? '기본 정보의 변경 내용을 먼저 초안에 반영해 주세요.'
    : pending ? `${saved} · 보고서 반영 대기`
    : entered ? '현재 기록이 보고서에 반영되어 있습니다.'
    : '아직 입력한 기록이 없습니다. 실행한 차시나 사전·사후 집계를 입력하면 보고서에 반영할 수 있습니다.';
  return <div className="stack">
    {confirmation && <section id="evidence-confirmation" tabIndex={-1} className="inline-note evidence-confirmation" aria-label="보고서 반영 완료">
      <p>{confirmation}</p>
      <div className="review-actions">
        <button type="button" className="button light" onClick={() => onSection('practice')}>실천 과정 보기</button>
        <button type="button" className="button light" onClick={() => onSection('results')}>결과·근거 보기</button>
        <button type="button" className="text-button" onClick={onBackup}>작업 백업 내려받기</button>
      </div>
    </section>}
    <div className="two-column">
    <div className="stack">
      <section className="surface">
        <div className="card-heading"><div><h2>수업 실행 기록</h2><p>계획한 차시별로 실제 운영한 활동과 관찰을 적어 주세요. 바꿔서 실행했거나 하지 못한 차시도 이유와 함께 남깁니다.</p></div>
          <button id="add-lesson" className="button light" disabled={evidence.lessons.length >= 40} onClick={() => change({ ...evidence, lessons: [...evidence.lessons, { ...blankLesson, id: newId(), planned: nextPlanned }] })}>+ 기록 추가</button></div>
        {planned.length > 0 && <div className="plan-coverage" aria-label="계획 차시 기록 현황">
          <span>계획 차시 기록</span>
          {planned.map(item => coverage[item] === 'complete' ? <span key={item} className="ok-chip">✓ {item}</span>
            : coverage[item] === 'draft' ? <span key={item} className="warn-chip" title="실행일과 관찰(또는 사유)을 채우면 완료로 표시됩니다.">작성 중 · {item}</span>
            : <span key={item} className="status-pill muted-pill">{item}</span>)}
        </div>}
        {evidence.lessons.length === 0 && <div className="empty-box">등록한 실행 기록이 없습니다. ‘+ 기록 추가’로 실제 운영한 차시를 적어 주세요.</div>}
        {evidence.lessons.map((lesson, index) => <div className="lesson" key={lesson.id}>
          <div className="lesson-head"><strong>기록 {index + 1}</strong><button type="button" className="text-button" aria-label={`기록 ${index + 1} 삭제`} onClick={() => removeLesson(index)}>삭제</button></div>
          <div className="field-grid">
            <Field label="계획 차시" inputId={`lesson-${index}-planned`}>{id => <select id={id} value={lesson.planned} onChange={e => updateLesson(lesson.id, 'planned', e.target.value)}>
              <option value="">계획 외 활동</option>
              {planned.map(item => <option key={item} value={item}>{item}</option>)}
              {lesson.planned && !planned.includes(lesson.planned) && <option value={lesson.planned}>{lesson.planned}</option>}
            </select>}</Field>
            <Field label="실행 상태" inputId={`lesson-${index}-status`}>{id => <select id={id} value={lesson.status} onChange={e => updateLesson(lesson.id, 'status', e.target.value as LessonStatus)}>
              {(Object.keys(lessonStatusLabels) as LessonStatus[]).map(key => <option key={key} value={key}>{lessonStatusLabels[key]}</option>)}
            </select>}</Field>
            <Field label={lesson.status === 'skipped' ? '예정일' : '실행일'} inputId={`lesson-${index}-date`}>{id => <input type="date" id={id} value={lesson.date} aria-describedby={dateIssues.some(item => item.index === index) ? `lesson-${index}-issues` : undefined} onChange={e => updateLesson(lesson.id, 'date', e.target.value)} />}</Field>
            <Field label={lesson.status === 'skipped' ? '계획했던 활동' : '수업 활동'} inputId={`lesson-${index}-activity`}>{id => <input id={id} maxLength={180} value={lesson.activity} placeholder="예: 증거를 골라 모둠에서 비교하기" onChange={e => updateLesson(lesson.id, 'activity', e.target.value)} />}</Field>
            {lesson.status !== 'done' && <Field label={lesson.status === 'skipped' ? '실행하지 못한 이유' : '바꾼 점과 이유'} inputId={`lesson-${index}-note`} wide>{id => <input id={id} maxLength={300} value={lesson.note} placeholder={lesson.status === 'skipped' ? '예: 학교 행사로 차시 취소, 다음 주에 통합 운영' : '예: 모둠 토의 시간을 늘리고 개인 기록지를 줄임'} onChange={e => updateLesson(lesson.id, 'note', e.target.value)} />}</Field>}
            {lesson.status !== 'skipped' && <Field label="관찰 내용" inputId={`lesson-${index}-observation`} wide>{id => <textarea id={id} rows={2} maxLength={500} value={lesson.observation} placeholder="개인 식별 정보 없이 관찰한 행동을 적어 주세요." onChange={e => updateLesson(lesson.id, 'observation', e.target.value)} />}</Field>}
          </div>
          {dateIssues.some(item => item.index === index) && <ul className="lesson-issues" id={`lesson-${index}-issues`}>
            {dateIssues.filter(item => item.index === index).map((item, i) => <li key={i} className={item.level === 'fix' ? 'alert-note' : undefined}>{item.message}</li>)}
          </ul>}
        </div>)}
      </section>
      <section className="surface">
        <div className="card-heading"><div><h2 id="metric-heading" tabIndex={-1}>사전·사후 집계</h2><p>같은 기준으로 측정한 실제 집계값과 유효 인원을 지표별로 기록합니다. 최대 {metricLimit}개까지 넣을 수 있습니다.</p></div>
          <button id="add-metric" type="button" className="button light" disabled={evidence.metrics.length >= metricLimit} onClick={() => change({ ...evidence, metrics: [...evidence.metrics, { ...blankMetric, id: newId() }] })}>+ 지표 추가</button></div>
        {evidence.metrics.length === 0 && <div className="empty-box">등록한 지표가 없습니다. ‘+ 지표 추가’로 사전·사후에 같은 기준으로 잰 값을 적어 주세요.</div>}
        {evidence.metrics.map((metric, index) => <MetricFields key={metric.id} metric={metric} index={index} classSize={classSize}
          onChange={next => change({ ...evidence, metrics: evidence.metrics.map(item => item.id === metric.id ? next : item) })}
          onRemove={() => removeMetric(index)} />)}
        <div className="evidence-actions">
          <p role="status">{status}</p>
          {!hasDraft || inputsChanged
            ? <button className="button light" type="button" onClick={onSetup}>{hasDraft ? '기본 정보 반영하러 가기' : '초안 만들러 가기'}</button>
            : <button id="apply-evidence" className="button primary" type="button" disabled={!pending} onClick={onApply}>{pending || !entered ? <>보고서에 기록 반영 <span aria-hidden="true">→</span></> : '반영 완료'}</button>}
        </div>
      </section>
    </div>
    <div className="undo-toast" role="status">{removed && <><span>{removed.label}{objectParticle(removed.label)} 삭제했습니다.</span><button type="button" ref={undoButton} className="text-button" onClick={undoRemove}>되돌리기</button><button type="button" className="text-button" aria-label="삭제 안내 닫기" onClick={() => setRemoved(null)}>닫기</button></>}</div>
    <aside className="subtle-card"><h2>문서에 반영되는 위치</h2><ol>{(profile.documents?.report.slice(2, 5) ?? ['실제 수업 운영', '검증과 결과', '결론과 제언']).map(title => <li key={title}>{title}</li>)}</ol><p>교사가 편집한 문장은 유지합니다. 표는 지금 입력한 집계와 실행 기록으로 갱신합니다. 반영하기 전 초안은 버전 기록에 남습니다.</p></aside>
    </div>
  </div>;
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
  const comparableCount = labelled.filter(metric => summarizeMetric(metric, draft.inputs.count).comparable).length;
  return <aside className="section-guide" aria-label="이 절의 기준과 근거">
    <h3>이 절의 기준과 근거</h3>
    {links && <p className="guide-basis">{basisText[links.basis]}</p>}
    {section.missing && <div className="guide-block guide-missing">
      <h4>보완할 내용</h4>
      <p>{missingGuides[section.id] ?? '입력이 비어 있는 항목을 확인해 주세요.'}</p>
      {(links?.lessons || links?.metric) && <button type="button" className="text-button" onClick={onEvidence}>실행·근거 입력하기</button>}
    </div>}
    <div className="guide-block">
      <h4>관련 심사 항목</h4>
      {criteria.length ? <ul>{criteria.map((item, index) => {
        const status = statuses[item.id] ?? '직접 확인';
        return <li key={`${item.id}-${index}`}><span className="guide-criterion"><strong>{item.title}{item.points ? ` · ${item.points}점` : ''}</strong><span className={reviewDone(status) ? 'ok-chip' : 'warn-chip'}>{status}</span></span><small>{item[kind]}</small></li>;
      })}</ul> : <p>이 절과 직접 연결된 심사 항목은 없습니다.</p>}
      <small className="guide-source">{profile.review.citation}</small>
    </div>
    {links && (links.inputs.length > 0 || links.lessons || links.metric) && <div className="guide-block">
      <h4>연결된 입력</h4>
      <dl>
        {links.inputs.map(key => <div key={key}><dt>{researchFieldLabels[key]}</dt><dd>{draft.inputs[key].trim() ? (key === 'grade' ? `초등 ${draft.inputs[key]}학년` : draft.inputs[key]) : <em>미입력</em>}</dd></div>)}
        {links.lessons && <div><dt>실행 기록</dt><dd>{lessons.length ? `${lessons.length}건` : <em>없음</em>}</dd></div>}
        {links.metric && <div><dt>사전·사후 집계</dt><dd>{labelled.length ? `지표 ${labelled.length}개 · 비교 가능 ${comparableCount}개` : <em>없음</em>}</dd></div>}
      </dl>
      {links.inputs.length > 0 && <button type="button" className="text-button" onClick={onSetup}>연구 정보 수정</button>}
      {(links.lessons || links.metric) && !section.missing && <button type="button" className="text-button" onClick={onEvidence}>실행·근거 수정</button>}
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

export function DraftEditor({ profile, draft, kind, sectionId, historyCount, summaryOpen, onSummary, onSummaryEdit, onHistory, onKind, onSelect, onEdit, onRevert, onSetup, onEvidence }: {
  profile: ContestProfile;
  historyCount: number; onHistory: () => void;
  summaryOpen: boolean; onSummary: () => void; onSummaryEdit: (index: number, value: string | null) => void;
  draft: Draft; kind: Kind; sectionId: string;
  onKind: (kind: Kind) => void; onSelect: (id: string) => void;
  onEdit: (sectionId: string, value: string) => void; onRevert: (sectionId: string) => void;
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
        {sections.map((item, i) => <option value={item.id} key={item.id}>{i + 1}. {item.title}{item.missing ? ' · 보완 필요' : ''}{item.edited ? ' · 직접 편집' : ''}</option>)}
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
          <span className="outline-marks">{item.edited && <i className="outline-edit" aria-label="직접 편집함" title="직접 편집함">✎</i>}{item.missing && <i className="outline-dot" aria-label="보완 필요" title="보완 필요" />}</span>
        </button>)}
        <p className="outline-legend"><span><i className="outline-dot" aria-hidden="true" /> 보완 필요</span><span><i className="outline-edit" aria-hidden="true">✎</i> 직접 편집</span></p>
      </nav>
      <article className="editor-pane">
        <div className="section-heading"><h3 id="editor-section" tabIndex={-1}>{activeIndex + 1}. {section.title}</h3>{section.missing && <span className="warn-chip">보완 필요</span>}{section.edited && <span className="status-pill">직접 편집</span>}</div>
        <label className="sr-only" htmlFor="document-content">{section.title} 본문</label>
        <AutoTextarea id="document-content" maxLength={3200} value={section.paragraphs.join('\n\n')} aria-describedby="section-count" onChange={value => onEdit(section.id, value)} />
        <p className="editor-meta" id="section-count">이 절 {textLength(section.paragraphs).toLocaleString('ko-KR')}자 · {kindLabels[kind]} 본문 {sections.reduce((sum, item) => sum + textLength(item.paragraphs), 0).toLocaleString('ko-KR')}자 <span>(공백·표 제외)</span>
          {pages?.kind === kind && <> · <span className={pages.estimate > pages.pages ? 'over-limit' : undefined}>약 {pages.estimate}쪽 / {pages.pages}쪽 이내</span> <span>(11pt·줄 간격 140% 추정)</span></>}</p>
        {section.table && <DocumentTable table={section.table} />}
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

export type ConfirmRequest = { title: string; message?: string; confirmLabel: string; danger?: boolean };

export function ConfirmDialog({ request, onClose }: { request: ConfirmRequest | null; onClose: (ok: boolean) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (request && !dialog.open) dialog.showModal();
    if (!request && dialog.open) dialog.close();
  }, [request]);
  return <dialog ref={ref} className="confirm-dialog" aria-labelledby="confirm-title" aria-describedby={request?.message ? 'confirm-message' : undefined}
    onCancel={event => { event.preventDefault(); onClose(false); }}>
    {request && <form method="dialog" onSubmit={event => { event.preventDefault(); onClose(true); }}>
      <h2 id="confirm-title">{request.title}</h2>
      {request.message && <p id="confirm-message">{request.message}</p>}
      <div className="dialog-actions">
        <button type="button" className="button light" autoFocus onClick={() => onClose(false)}>취소</button>
        <button type="submit" className={`button ${request.danger ? 'danger' : 'primary'}`}>{request.confirmLabel}</button>
      </div>
    </form>}
  </dialog>;
}

/** Promise-based confirm dialog shared by every destructive action. */
export function useConfirm() {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const resolver = useRef<(ok: boolean) => void>(() => {});
  const ask = (next: ConfirmRequest) => new Promise<boolean>(resolve => {
    resolver.current = resolve;
    setRequest(next);
  });
  const dialog = <ConfirmDialog request={request} onClose={ok => { setRequest(null); resolver.current(ok); }} />;
  return { ask, dialog };
}
