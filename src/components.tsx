import { useId, type FormEvent, type ReactNode } from 'react';
import { commonReviewStatuses, researchTitle, summarizeMetric, type Draft, type Evidence, type Kind, type Lesson, type Metric, type Research, type Section } from './research';
import { documentLabels, type ContestProfile } from './competition';

type FieldProps = { label: string; error?: string; children: (id: string) => ReactNode; wide?: boolean; required?: boolean };

function Field({ label, error, children, wide, required }: FieldProps) {
  const id = useId();
  return <div className={`field${wide ? ' wide' : ''}`}>
    <label htmlFor={id}>{label}{required && <span className="required" aria-hidden="true"> *</span>}</label>
    {children(id)}
    {error && <small id={`${id}-error`} className="error-text">{error}</small>}
  </div>;
}

export function ProfileCard({ profile, detailed = false }: { profile: ContestProfile; detailed?: boolean }) {
  return <aside className={`profile-card${detailed ? ' details-card' : ''}`} aria-label="대회 기준">
    <div className="profile-card-top"><span className="paper-icon" aria-hidden="true" /><span className="status-pill">{profile.pending.length ? '검토용 프로필' : '전국대회 프로필'}</span></div>
    <h2>{profile.title}</h2>
    <p className="profile-edition">{profile.edition}</p>
    <div className="profile-rule" />
    <h3>{profile.status}</h3>
    {profile.documents && <p>{profile.documents.notes}</p>}
    {profile.requirements && <details open={detailed || undefined}>
      <summary>{profile.requirementsTitle ?? '분량·서식·제출 조건'}</summary>
      <ul>{profile.requirements.map(item => <li key={item.label}><strong>{item.label}</strong><small>{item.detail}</small></li>)}</ul>
    </details>}
    {profile.pending.length > 0 && <ul className="profile-pending">
      {profile.pending.map(item => <li key={item.label}><strong>{item.label}</strong><small>{item.detail}</small></li>)}
    </ul>}
    <details open={detailed || undefined}>
      <summary>확인한 출처와 적용 범위</summary>
      <ul>{profile.sources.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.title}<span aria-hidden="true"> ↗</span></a><small>{source.detail}</small></li>)}</ul>
    </details>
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
  const labels = documentLabels(profile);
  return <div className="two-column">
    <form className="surface" onSubmit={onSubmit} noValidate>
      <div className="card-heading">
        <div><h2>연구 기본 정보</h2><p>학생이 어떤 어려움을 겪고 무엇을 개선하고 싶은지 적어 주세요.</p></div>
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
      <div className="form-actions"><button className="button primary" type="submit">{profile.documents ? `${labels.plan}·${labels.report}` : '계획서·보고서'} 초안 만들기 <span aria-hidden="true">→</span></button></div>
    </form>
    <ProfileCard profile={profile} />
  </div>;
}

export function EvidenceForm({ profile, evidence, hasDraft, onChange, onApply }: {
  profile: ContestProfile;
  evidence: Evidence;
  hasDraft: boolean;
  onChange: (evidence: Evidence) => void;
  onApply: () => void;
}) {
  const updateLesson = (lessonId: string, key: keyof Omit<Lesson, 'id'>, value: string) => onChange({ ...evidence, lessons: evidence.lessons.map(lesson => lesson.id === lessonId ? { ...lesson, [key]: value } : lesson) });
  const metric = evidence.metric;
  const updateMetric = <K extends keyof Metric>(key: K, value: Metric[K]) => onChange({ ...evidence, metric: { ...metric, [key]: value } });
  const { comparable, validValues, difference } = summarizeMetric(metric);
  return <div className="two-column">
    <div className="stack">
      <section className="surface">
        <div className="card-heading"><div><h2>수업 실행 기록</h2><p>실제 운영한 차시의 활동과 관찰을 적어 주세요.</p></div>
          <button className="button light" disabled={evidence.lessons.length >= 40} onClick={() => onChange({ ...evidence, lessons: [...evidence.lessons, { id: crypto.randomUUID(), date: '', activity: '', observation: '' }] })}>+ 기록 추가</button></div>
        {evidence.lessons.length === 0 && <div className="empty-box">등록한 실행 기록이 없습니다.</div>}
        {evidence.lessons.map((lesson, index) => <div className="lesson" key={lesson.id}>
          <div className="lesson-head"><strong>기록 {index + 1}</strong><button type="button" className="text-button" aria-label={`기록 ${index + 1} 삭제`} onClick={() => onChange({ ...evidence, lessons: evidence.lessons.filter(item => item.id !== lesson.id) })}>삭제</button></div>
          <div className="field-grid">
            <Field label="실행일">{id => <input type="date" id={id} value={lesson.date} onChange={e => updateLesson(lesson.id, 'date', e.target.value)} />}</Field>
            <Field label="수업 활동">{id => <input id={id} maxLength={180} value={lesson.activity} placeholder="예: 증거를 골라 모둠에서 비교하기" onChange={e => updateLesson(lesson.id, 'activity', e.target.value)} />}</Field>
            <Field label="관찰 내용" wide>{id => <textarea id={id} rows={2} maxLength={500} value={lesson.observation} placeholder="개인 식별 정보 없이 관찰한 행동을 적어 주세요." onChange={e => updateLesson(lesson.id, 'observation', e.target.value)} />}</Field>
          </div>
        </div>)}
      </section>
      <section className="surface">
        <div className="card-heading"><div><h2>사전·사후 집계</h2><p>같은 기준으로 측정한 실제 집계값과 유효 인원을 기록합니다.</p></div></div>
        <div className="field-grid">
          <Field label="측정 지표">{id => <input id={id} value={metric.label} maxLength={80} placeholder="예: 증거 기반 설명 점수" onChange={e => updateMetric('label', e.target.value)} />}</Field>
          <Field label="단위">{id => <input id={id} value={metric.unit} maxLength={12} placeholder="예: 점, %" onChange={e => updateMetric('unit', e.target.value)} />}</Field>
          {([['before', '사전 값'], ['beforeN', '사전 유효 인원'], ['after', '사후 값'], ['afterN', '사후 유효 인원']] as const).map(([key, label]) => <Field label={label} key={key}>{id => <input id={id} inputMode={key.endsWith('N') ? 'numeric' : 'decimal'} maxLength={14} value={metric[key]} onChange={e => updateMetric(key, e.target.value)} />}</Field>)}
        </div>
        <label className="check-field"><input type="checkbox" checked={metric.sameGroup} onChange={e => updateMetric('sameGroup', e.target.checked)} /> 같은 학생을 동일한 지표와 단위로 비교했습니다.</label>
        {metric.before && metric.after && <div className="inline-note" role="status">{comparable ? `사후 − 사전: ${difference! > 0 ? '+' : ''}${difference}${metric.unit.trim() === '%' ? '%p' : ` ${metric.unit}`}` : (validValues ? '비교 조건을 확인하기 전까지 변화량 해석을 보류합니다.' : '집계값과 단위를 확인해 주세요.')}</div>}
        <div className="form-actions"><button className="button primary" disabled={!hasDraft} onClick={onApply}>보고서에 기록 반영 <span aria-hidden="true">→</span></button></div>
      </section>
    </div>
    <aside className="subtle-card"><h2>문서에 반영되는 위치</h2><ol>{(profile.documents?.report.slice(2, 5) ?? ['실제 수업 운영', '검증과 결과', '결론과 제언']).map(title => <li key={title}>{title}</li>)}</ol><p>교사가 편집한 문장은 유지합니다. 표는 지금 입력한 집계와 실행 기록으로 갱신합니다.</p></aside>
  </div>;
}

export function DocumentTable({ table }: { table: NonNullable<Section['table']> }) {
  return <div className="table-scroll"><table><caption>{table.title}</caption><thead><tr>{table.headers.map((header, i) => <th key={i} scope="col">{header}</th>)}</tr></thead>
    <tbody>{table.rows.map((cells, r) => <tr key={r}>{cells.map((cell, i) => <td key={i}>{cell}</td>)}</tr>)}</tbody></table></div>;
}

export function DraftEditor({ profile, draft, kind, sectionId, onKind, onSelect, onEdit, onRevert }: {
  profile: ContestProfile;
  draft: Draft; kind: Kind; sectionId: string;
  onKind: (kind: Kind) => void; onSelect: (id: string) => void;
  onEdit: (sectionId: string, value: string) => void; onRevert: (sectionId: string) => void;
}) {
  const sections = draft[kind];
  const kindLabels = documentLabels(profile);
  const section = sections.find(item => item.id === sectionId) ?? sections[0];
  const activePosition = sections.indexOf(section) + 1;
  return <section className="surface draft-workspace">
    <div className="card-heading"><div><h2>{researchTitle(draft.inputs)}</h2><p>문서와 목차를 선택하면 해당 절의 내용을 바로 편집할 수 있습니다.</p></div></div>
    <div className="kind-switch" aria-label="문서 종류">{(['plan', 'report'] as const).map(value => <button key={value} type="button" aria-pressed={value === kind} onClick={() => onKind(value)}>{kindLabels[value]}</button>)}</div>
    <div className="draft-grid">
      <nav className="outline" aria-label={`${kindLabels[kind]} 목차`}><h3>목차</h3>{sections.map((item, i) => <button type="button" key={item.id} aria-current={item.id === section.id ? 'true' : undefined} onClick={() => onSelect(item.id)}><span>{i + 1}</span><span>{item.title}</span>{item.missing && <i className="outline-dot" aria-label="보완 필요" />}</button>)}</nav>
      <article className="editor-pane">
        <div className="section-heading"><h3>{activePosition}. {section.title}</h3>{section.missing && <span className="warn-chip">보완 필요</span>}</div>
        <label className="sr-only" htmlFor="document-content">{section.title} 본문</label>
        <textarea id="document-content" rows={8} maxLength={3200} value={section.paragraphs.join('\n\n')} onChange={e => onEdit(section.id, e.target.value)} />
        {section.table && <DocumentTable table={section.table} />}
        {section.edited && <div className="editor-actions"><span>교사 편집 중</span><button type="button" className="text-button" onClick={() => onRevert(section.id)}>자동 문안으로 되돌리기</button></div>}
      </article>
    </div>
  </section>;
}

export function ExportPanel({ profile, draft, pending, busy, onDownload }: { profile: ContestProfile; draft: Draft; pending: boolean; busy: Kind | null; onDownload: (kind: Kind) => void }) {
  const statuses = commonReviewStatuses(draft);
  const labels = documentLabels(profile);
  return <div className="two-column">
    <div className="stack">
      <section className="surface">
        <div className="card-heading"><div><h2>출력 전 확인</h2><p>{profile.review.title}</p></div></div>
        <ul className="review-list">
          {profile.review.criteria.map((item, index) => {
            const status = statuses[item.id as keyof typeof statuses] ?? '직접 확인';
            const hasEvidence = status === '기록 입력됨' || status === '비교 조건 입력됨';
            return <li key={index}><div><strong>{item.title}{item.points ? ` · ${item.points}점` : ''}</strong><small>계획서 · {item.plan}</small><small>보고서 · {item.report}</small></div><span className={hasEvidence ? 'ok-chip' : 'warn-chip'}>{status}</span></li>;
          })}
          <li><div><strong>식별 정보 확인</strong><small>본문과 부록의 학생 이름·사진·연락처를 확인하세요.</small></div><span className="warn-chip">직접 확인</span></li>
        </ul>
      </section>
      <section className="surface">
        <div className="card-heading"><div><h2>한글 파일 다운로드</h2><p>{pending ? '바뀐 입력과 기록을 초안에 반영한 뒤 다운로드하세요.' : '편집용 HWPX를 내려받습니다. 제출 형식과 부속 서류는 대회 조건을 확인하세요.'}</p></div></div>
        <div className="download-grid">{(['plan', 'report'] as const).map(value => <button className="download-button" key={value} disabled={Boolean(busy) || pending} onClick={() => onDownload(value)}><span className="download-icon" aria-hidden="true">↓</span><span><strong>{labels[value]} 다운로드</strong><small>{busy === value ? '파일 만드는 중…' : 'HWPX · 검토용 초안'}</small></span></button>)}</div>
      </section>
    </div>
    <ProfileCard profile={profile} detailed />
  </div>;
}
