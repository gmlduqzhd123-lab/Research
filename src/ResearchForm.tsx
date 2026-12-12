import type { FormEvent } from 'react';
import type { Research } from './research';
import type { ContestProfile } from './competition';
import { Field } from './Field';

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
