import { lazy, Suspense, useId, useState, type FormEvent } from 'react';
import type { Reference, Research } from './research';
import { isMaterialsContest, type ContestProfile } from './competition';
import { Field } from './Field';
import { defaultTool, lessonModel, lessonModels, subjectOptions, toolId, toolIds, toolLabels } from './content';

// The plan import dialog and its HWPX/DOCX reader load when the teacher opens it.
const PlanImport = lazy(() => import('./PlanImport').then(module => ({ default: module.PlanImport })));

export function ResearchForm({
  profile,
  values,
  errors,
  onChange,
  onExample,
  onFullExample,
  onSubmit,
  onImport,
}: {
  profile: ContestProfile;
  values: Research;
  errors: Partial<Record<keyof Research, string>>;
  onChange: (key: keyof Research, value: string) => void;
  onExample: () => void;
  onFullExample: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onImport: (patch: Partial<Research>, references: Omit<Reference, 'id'>[]) => void;
}) {
  const [importing, setImporting] = useState(false);
  const models = lessonModels[values.subject.trim()] ?? [];
  const modelNoteId = useId();
  return (
    <form className="surface research-form" onSubmit={onSubmit} noValidate>
      <div className="card-heading">
        <div>
          <h1 className="research-heading">연구 기본 정보</h1>
          <p>교과와 학년을 고르고 학생 실태와 개선 목표를 적어 주세요.</p>
        </div>
        <span className="example-actions">
          <button type="button" className="button light" id="open-plan-import" onClick={() => setImporting(true)}>
            작성한 계획서 불러오기
          </button>
          <span className="example-group" role="group" aria-label="가상 예시로 둘러보기">
            <span className="example-label" aria-hidden="true">
              가상 예시로 둘러보기
            </span>
            <button type="button" className="button light" onClick={onExample}>
              예시 불러오기
            </button>
            <button type="button" className="button light" onClick={onFullExample}>
              실행 기록까지 채운 예시
            </button>
          </span>
        </span>
      </div>
      <div className="field-grid">
        <Field label="교과·영역" required error={errors.subject}>
          {id => (
            <input
              id={id}
              aria-invalid={Boolean(errors.subject)}
              aria-describedby={errors.subject ? `${id}-error` : undefined}
              placeholder="예: 과학"
              maxLength={48}
              list="subject-options"
              value={values.subject}
              onChange={e => onChange('subject', e.target.value)}
            />
          )}
        </Field>
        <datalist id="subject-options">
          {subjectOptions.map(subject => (
            <option key={subject} value={subject} />
          ))}
        </datalist>
        <div className="target-fields" role="group" aria-label="연구대상">
          <Field label="학년" required error={errors.grade}>
            {id => (
              <select
                id={id}
                aria-invalid={Boolean(errors.grade)}
                aria-describedby={errors.grade ? `${id}-error` : undefined}
                value={values.grade}
                onChange={e => onChange('grade', e.target.value)}
              >
                <option value="">학년 선택</option>
                {[1, 2, 3, 4, 5, 6].map(grade => (
                  <option value={grade} key={grade}>
                    초등 {grade}학년
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="인원" error={errors.count}>
            {id => (
              <input
                id={id}
                inputMode="numeric"
                aria-invalid={Boolean(errors.count)}
                aria-describedby={errors.count ? `${id}-error` : undefined}
                maxLength={3}
                value={values.count}
                placeholder="예: 24"
                onChange={e => onChange('count', e.target.value)}
              />
            )}
          </Field>
        </div>
        <Field label="학생 실태" required wide error={errors.baseline}>
          {id => (
            <textarea
              id={id}
              rows={3}
              maxLength={1000}
              aria-invalid={Boolean(errors.baseline)}
              aria-describedby={errors.baseline ? `${id}-error` : undefined}
              value={values.baseline}
              placeholder="이름을 제외하고, 수업에서 관찰한 어려움이나 강점을 적어 주세요."
              onChange={e => onChange('baseline', e.target.value)}
            />
          )}
        </Field>
        <Field label="개선 목표" required wide error={errors.goal}>
          {id => (
            <textarea
              id={id}
              rows={2}
              maxLength={700}
              aria-invalid={Boolean(errors.goal)}
              aria-describedby={errors.goal ? `${id}-error` : undefined}
              value={values.goal}
              placeholder="예: 관찰 증거를 골라 주장과 연결하는 설명력을 기른다."
              onChange={e => onChange('goal', e.target.value)}
            />
          )}
        </Field>
      </div>
      <details className="extras" open={values.title || values.unit || values.period ? true : undefined}>
        <summary>
          연구 제목·단원·운영 기간 <span>선택</span>
        </summary>
        <div className="field-grid">
          <Field label="연구 제목" wide>
            {id => (
              <input
                id={id}
                maxLength={120}
                value={values.title}
                placeholder="비워 두면 교과와 학년에 맞춰 제목을 넣습니다."
                onChange={e => onChange('title', e.target.value)}
              />
            )}
          </Field>
          <Field label="단원">
            {id => <input id={id} maxLength={80} value={values.unit} onChange={e => onChange('unit', e.target.value)} />}
          </Field>
          <Field label="운영 기간">
            {id => (
              <input
                id={id}
                maxLength={80}
                value={values.period}
                placeholder="예: 4차시 운영 예정"
                onChange={e => onChange('period', e.target.value)}
              />
            )}
          </Field>
        </div>
      </details>
      <details
        className="extras"
        open={values.model || values.tasks || values.tool || values.standards || values.terms || values.method ? true : undefined}
      >
        <summary>
          수업 설계: 수업 모형·실천 과제·검사 도구 <span>선택</span>
        </summary>
        <div className="field-grid">
          <Field label="수업 모형">
            {id => (
              <select
                id={id}
                aria-describedby={modelNoteId}
                value={lessonModel(values.subject, values.model).id}
                disabled={!models.length}
                onChange={e => onChange('model', e.target.value)}
              >
                {models.length ? (
                  models.map(item => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))
                ) : (
                  <option value="general">목표 중심 수업</option>
                )}
              </select>
            )}
          </Field>
          <p className="field-note wide" id={modelNoteId}>
            {models.length
              ? lessonModel(values.subject, values.model).summary
              : '교과·영역을 목록에서 고르면 교과별 수업 모형을 고를 수 있습니다.'}
          </p>
          {isMaterialsContest(profile.id) ? (
            <p className="field-note wide" id="materials-plan-note">
              교육자료전 제작계획서는 설계·제작·현장 적용·개선·보급의 네 단계로 일정을 만들므로 실천 과제 수와 과제별 차시는 쓰지 않습니다.
            </p>
          ) : (
            <>
              <Field label="실천 과제 수" error={errors.tasks}>
                {id => (
                  <select id={id} value={values.tasks ?? ''} onChange={e => onChange('tasks', e.target.value)}>
                    <option value="">기본 4차시 운영안</option>
                    {[1, 2, 3].map(count => (
                      <option key={count} value={count}>
                        실천 과제 {count}개
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field label="과제별 차시" error={errors.perTask}>
                {id => (
                  <select
                    id={id}
                    value={values.perTask || '2'}
                    disabled={!values.tasks}
                    onChange={e => onChange('perTask', e.target.value)}
                  >
                    {[1, 2, 3, 4].map(count => (
                      <option key={count} value={count}>
                        {count}차시
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            </>
          )}
          <Field label="검사 도구">
            {id => (
              <select id={id} value={toolId(values.tool, defaultTool(profile.id))} onChange={e => onChange('tool', e.target.value)}>
                {toolIds.map(tool => (
                  <option key={tool} value={tool}>
                    {toolLabels[tool]}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="관련 성취기준" wide>
            {id => (
              <textarea
                id={id}
                rows={2}
                maxLength={600}
                value={values.standards ?? ''}
                placeholder="교육과정 원문의 성취기준 코드와 문장을 그대로 옮겨 적어 주세요. 앱이 성취기준을 만들어 넣지는 않습니다."
                onChange={e => onChange('standards', e.target.value)}
              />
            )}
          </Field>
          <Field label="연구 방법·절차" wide>
            {id => (
              <textarea
                id={id}
                rows={3}
                maxLength={1500}
                value={values.method ?? ''}
                placeholder="계획서의 연구 방법·절차를 내 말로 적거나 계획서에서 불러오면, 계획서 ‘연구 대상과 설계’와 보고서 ‘연구 설계와 방법’에 문단 그대로 넣습니다. 보고서의 ‘~할 것이다’ 같은 계획 표현은 점검 단계에서 표시합니다."
                onChange={e => onChange('method', e.target.value)}
              />
            )}
          </Field>
          <Field label="용어 정의" wide>
            {id => (
              <textarea
                id={id}
                rows={2}
                maxLength={1000}
                value={values.terms ?? ''}
                placeholder={'한 줄에 하나씩 “용어: 뜻”으로 적어 주세요.\n예: 근거 기반 설명: 관찰 기록을 들어 자기 주장을 말하는 것'}
                onChange={e => onChange('terms', e.target.value)}
              />
            )}
          </Field>
        </div>
      </details>
      {importing && (
        <Suspense fallback={null}>
          <PlanImport
            values={values}
            onClose={() => {
              setImporting(false);
              requestAnimationFrame(() => document.getElementById('open-plan-import')?.focus());
            }}
            onApply={(patch, references) => {
              setImporting(false);
              onImport(patch, references);
            }}
          />
        </Suspense>
      )}
      <div className="form-actions">
        <button id="generate-draft" className="button primary" type="submit">
          {isMaterialsContest(profile.id) ? '계획서·설명서' : '계획서·보고서'} 초안 만들기 <span aria-hidden="true">→</span>
        </button>
      </div>
    </form>
  );
}
