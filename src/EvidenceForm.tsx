import { useCallback, useEffect, useRef, useState } from 'react';
import {
  blankLesson,
  blankMetric,
  blankReference,
  referenceKinds,
  unlinkedLessons,
  levelsMismatch,
  referenceLimit,
  plannedStatus,
  lessonDateIssues,
  lessonStatusLabels,
  metricLimit,
  newId,
  type LessonStatus,
  evidenceEntered,
  meanText,
  metricStats,
  summarizeMetric,
  type Evidence,
  type Lesson,
  type Metric,
  type Reference,
  type ReferenceKind,
} from './research';
import { toolLabels, toolMetric, type ToolId } from './content';
import type { ContestProfile } from './competition';
import { Field, objectParticle } from './Field';
import { PhotoPanel } from './PhotoPanel';
import type { Photo, Project } from './research';
import { ScheduleCard } from './ScheduleCard';
import { ToolSheet } from './ToolSheet';
import { fixed, pairedTest, pText, readScorePairs, smallSample, type PairedStats } from './statistics';

const tLine = (stats: PairedStats) =>
  stats.t === null || stats.p === null || stats.d === null
    ? '모든 학생의 변화 폭이 같아 t검정을 할 수 없습니다'
    : `대응표본 t검정 t(${stats.df}) = ${fixed(stats.t)}, ${pText(stats.p)}, d = ${fixed(stats.d)}`;
const rankLine = (stats: PairedStats) => {
  const rank = stats.wilcoxon;
  if (!rank) return '';
  const medians = `사전 Mdn ${fixed(rank.beforeMedian)} · 사후 Mdn ${fixed(rank.afterMedian)}`;
  return rank.z === null || rank.p === null || rank.r === null
    ? `${medians} · 점수가 달라진 학생이 없어 Wilcoxon 검정을 할 수 없습니다`
    : `${medians} · Wilcoxon 부호순위 검정 Z = ${fixed(rank.z)}, ${pText(rank.p)}, r = ${fixed(rank.r)}`;
};
const statsLine = (stats: PairedStats) =>
  `${stats.n}명${stats.excluded ? `(한쪽 점수 없는 ${stats.excluded}명 제외)` : ''} · 사전 M ${fixed(stats.beforeMean)}, SD ${fixed(stats.beforeSd)} · 사후 M ${fixed(stats.afterMean)}, SD ${fixed(stats.afterSd)} · ${stats.method === 'wilcoxon' ? rankLine(stats) : tLine(stats)}`;

/**
 * Scores pasted from a spreadsheet give the means, standard deviations and a paired t-test. Only those
 * figures are kept with the metric; the scores live in this box until it is applied or closed.
 */
function ScoreTest({ metric, index, onChange }: { metric: Metric; index: number; onChange: (metric: Metric) => void }) {
  const [scores, setScores] = useState('');
  const read = scores.trim() ? readScorePairs(scores) : null;
  const preview = read && !read.errors.length ? pairedTest(read.pairs, read.excluded) : null;
  const kept = metricStats(metric);
  const [method, setMethod] = useState<'t' | 'wilcoxon'>(metric.stats?.method ?? 't');
  const chosen = preview ? { ...preview, ...(method === 'wilcoxon' ? { method: 'wilcoxon' as const } : {}) } : null;
  const apply = (stats: PairedStats) => {
    onChange({
      ...metric,
      before: meanText(stats.beforeMean),
      after: meanText(stats.afterMean),
      beforeN: String(stats.n),
      afterN: String(stats.n),
      sameGroup: true,
      stats,
      missing: metric.missing.trim() || (stats.excluded ? `사전·사후 중 한쪽 점수가 없는 ${stats.excluded}명은 두 시점 모두에서 제외` : ''),
    });
    setScores('');
  };
  const clear = () => {
    const { stats: _stats, ...rest } = metric;
    onChange(rest);
  };
  return (
    <details className="score-test" open={Boolean(metric.stats) || undefined}>
      <summary>
        학생별 점수로 검정하기 <span>선택 · 점수는 저장하지 않습니다</span>
      </summary>
      <p className="field-note" id={`metric-${index}-scores-note`}>
        스프레드시트에서 사전·사후 점수 두 열만 복사해 붙여넣습니다(한 줄에 한 학생, 이름·번호 열은 빼고). 평균·표준편차·대응표본 t검정·효과
        크기만 계산해 이 지표에 남기고, 붙여넣은 점수는 저장하지 않습니다.
      </p>
      <label htmlFor={`metric-${index}-scores`}>사전·사후 점수</label>
      <textarea
        id={`metric-${index}-scores`}
        rows={4}
        value={scores}
        aria-describedby={`metric-${index}-scores-note`}
        placeholder={'예:\n70\t75\n82\t85'}
        onChange={event => setScores(event.target.value)}
      />
      {read && read.errors.length > 0 && (
        <p className="inline-note alert-note" role="status">
          두 점수로 읽지 못한 줄이 있습니다: {read.errors.slice(0, 3).join(', ')}. 숫자 두 개만 남겨 주세요.
        </p>
      )}
      {read && !read.errors.length && !preview && (
        <p className="inline-note" role="status">
          두 점수가 모두 있는 학생이 2명 이상이어야 계산합니다.
        </p>
      )}
      {preview && (
        <fieldset className="test-method">
          <legend>보고서에 쓸 검정</legend>
          <label>
            <input type="radio" name={`metric-${index}-method`} checked={method === 't'} onChange={() => setMethod('t')} /> 대응표본 t검정
          </label>
          <label>
            <input type="radio" name={`metric-${index}-method`} checked={method === 'wilcoxon'} onChange={() => setMethod('wilcoxon')} />{' '}
            Wilcoxon 부호순위 검정
          </label>
          <small>
            학생 수가 적거나(대략 30명 미만) 점수가 한쪽으로 몰려 있으면 정규분포를 가정하지 않는 Wilcoxon 부호순위 검정이 더 알맞습니다.
            대회나 지도 교수가 정한 방법이 있으면 그것을 따르세요.
          </small>
        </fieldset>
      )}
      {preview && chosen && (
        <div className="inline-note" role="status" id={`metric-${index}-scores-preview`}>
          {statsLine(chosen)}
          {preview.n < smallSample ? ` · 유효 인원이 ${smallSample}명보다 적어 보고서에 해석 주의를 함께 씁니다.` : ''}
          <div className="score-actions">
            <button type="button" className="button light" id={`metric-${index}-scores-apply`} onClick={() => apply(chosen)}>
              집계에 넣기
            </button>
          </div>
        </div>
      )}
      {kept && (
        <p className="inline-note" id={`metric-${index}-stats`}>
          보고서에 넣는 검정 결과: {statsLine(kept)}{' '}
          <button type="button" className="text-button" onClick={clear}>
            검정 결과 지우기
          </button>
        </p>
      )}
      {metric.stats && !kept && (
        <p className="inline-note alert-note" id={`metric-${index}-stats`}>
          집계 값이나 비교 조건을 바꿔 검정 결과를 보고서에서 뺐습니다. 다시 계산하려면 점수를 붙여넣어 주세요.{' '}
          <button type="button" className="text-button" onClick={clear}>
            검정 결과 지우기
          </button>
        </p>
      )}
    </details>
  );
}

function MetricFields({
  metric,
  index,
  classSize,
  onChange,
  onRemove,
}: {
  metric: Metric;
  index: number;
  classSize: string;
  onChange: (metric: Metric) => void;
  onRemove: () => void;
}) {
  const update = <K extends keyof Metric>(key: K, value: Metric[K]) => onChange({ ...metric, [key]: value });
  const { comparable, validValues, difference, overClass, countsFit, shares } = summarizeMetric(metric, classSize);
  return (
    <div className="lesson metric">
      <div className="lesson-head">
        <strong>지표 {index + 1}</strong>
        <button type="button" className="text-button" aria-label={`지표 ${index + 1} 삭제`} onClick={onRemove}>
          삭제
        </button>
      </div>
      <div className="field-grid">
        <Field label="측정 지표" inputId={`metric-${index}-label`}>
          {id => (
            <input
              id={id}
              value={metric.label}
              maxLength={80}
              placeholder="예: 증거 기반 설명 점수"
              onChange={e => update('label', e.target.value)}
            />
          )}
        </Field>
        <Field label="단위" inputId={`metric-${index}-unit`}>
          {id => (
            <input id={id} value={metric.unit} maxLength={12} placeholder="예: 점, %" onChange={e => update('unit', e.target.value)} />
          )}
        </Field>
        {(
          [
            ['before', '사전 값'],
            ['beforeN', '사전 유효 인원'],
            ['after', '사후 값'],
            ['afterN', '사후 유효 인원'],
          ] as const
        ).map(([key, label]) => (
          <Field label={label} key={key} inputId={`metric-${index}-${key}`}>
            {id => (
              <input
                id={id}
                inputMode={key.endsWith('N') ? 'numeric' : 'decimal'}
                maxLength={14}
                value={metric[key]}
                onChange={e => update(key, e.target.value)}
              />
            )}
          </Field>
        ))}
        <Field label="사전 측정일" inputId={`metric-${index}-beforeDate`}>
          {id => <input type="date" id={id} value={metric.beforeDate ?? ''} onChange={e => update('beforeDate', e.target.value)} />}
        </Field>
        <Field label="사후 측정일" inputId={`metric-${index}-afterDate`}>
          {id => <input type="date" id={id} value={metric.afterDate ?? ''} onChange={e => update('afterDate', e.target.value)} />}
        </Field>
        <Field label="결측·제외 기준" wide inputId={`metric-${index}-missing`}>
          {id => (
            <input
              id={id}
              value={metric.missing}
              maxLength={200}
              placeholder="예: 사후 검사 결석 2명은 사전·사후 모두에서 제외"
              onChange={e => update('missing', e.target.value)}
            />
          )}
        </Field>
      </div>
      <fieldset className="level-fields">
        <legend>
          수준별 인원 <span>선택 · 루브릭 등으로 상·중·하를 판정했을 때</span>
        </legend>
        {(['levelsBefore', 'levelsAfter'] as const).map(key => {
          const counts = (metric[key] ?? '').split('/');
          const set = (i: number, value: string) => {
            const next = [0, 1, 2].map(j => (j === i ? value : (counts[j] ?? '')).replace(/\D/g, '').slice(0, 3));
            update(key, next.some(Boolean) ? next.join('/') : '');
          };
          return (
            <div className="level-row" key={key}>
              <span>{key === 'levelsBefore' ? '사전' : '사후'}</span>
              {['상', '중', '하'].map((level, i) => (
                <Field key={level} label={level} inputId={`metric-${index}-${key}-${i}`}>
                  {id => <input id={id} inputMode="numeric" maxLength={3} value={counts[i] ?? ''} onChange={e => set(i, e.target.value)} />}
                </Field>
              ))}
            </div>
          );
        })}
        {(levelsMismatch(metric.levelsBefore, metric.beforeN) || levelsMismatch(metric.levelsAfter, metric.afterN)) && (
          <p className="inline-note alert-note" id={`metric-${index}-levels`}>
            상·중·하 인원의 합이 같은 시점의 유효 인원과 같아야 보고서 표에 넣습니다.
          </p>
        )}
      </fieldset>
      <label className="check-field">
        <input type="checkbox" checked={metric.sameGroup} onChange={e => update('sameGroup', e.target.checked)} /> 같은 학생을 동일한 지표와
        단위로 비교했습니다.
      </label>
      {metric.unit.trim() !== '명' && <ScoreTest metric={metric} index={index} onChange={onChange} />}
      {overClass && (
        <div className="inline-note alert-note" id={`metric-${index}-over`}>
          유효 인원이 연구 기본 정보의 인원({classSize.trim()}명)보다 많습니다. 다른 학급의 집계가 섞이지 않았는지 확인해 주세요. 확인
          전까지 변화량을 비교하지 않습니다.
        </div>
      )}
      {metric.before && metric.after && !overClass && (
        <div className="inline-note" role="status">
          {comparable
            ? `사후 − 사전: ${difference! > 0 ? '+' : ''}${difference}${metric.unit.trim() === '%' ? '%p' : ` ${metric.unit}`}${shares.before !== null && shares.after !== null ? ` (유효 인원 중 ${shares.before}% → ${shares.after}%)` : ''}`
            : !countsFit
              ? '단위가 ‘명’인 지표는 0 이상, 유효 인원 이하의 정수로 적어 주세요.'
              : validValues
                ? '비교 조건을 확인하기 전까지 변화량 해석을 보류합니다.'
                : '집계값과 단위를 확인해 주세요.'}
        </div>
      )}
    </div>
  );
}

export function EvidenceForm({
  profile,
  evidence,
  classSize,
  planned,
  tool,
  hasDraft,
  inputsChanged,
  pending,
  saveLabel,
  confirmation,
  onChange,
  onApply,
  onSetup,
  onSection,
  onBackup,
  project,
  onDeadline,
}: {
  profile: ContestProfile;
  evidence: Evidence;
  classSize: string;
  planned: readonly string[];
  tool: ToolId;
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
  /** The whole project, for the schedule; the form itself edits only the evidence. */
  project: Project;
  onDeadline: (day: string) => void;
}) {
  const [sheetOpen, setSheetOpen] = useState(false);
  // Stable, so the sheet's focus and key handling are set up once.
  const closeSheet = useCallback(() => setSheetOpen(false), []);
  // The last deleted record stays restorable until the next edit.
  const [removed, setRemoved] = useState<
    | { list: 'lessons'; index: number; item: Lesson; label: string }
    | { list: 'metrics'; index: number; item: Metric; label: string }
    | { list: 'references'; index: number; item: Reference; label: string }
    | { list: 'photos'; index: number; item: Photo; label: string }
    | null
  >(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (removed) undoButton.current?.focus();
  }, [removed]);
  const change = (next: Evidence) => {
    setRemoved(null);
    onChange(next);
  };
  const removeLesson = (index: number) => {
    setRemoved({ list: 'lessons', index, item: evidence.lessons[index], label: `기록 ${index + 1}` });
    onChange({ ...evidence, lessons: evidence.lessons.filter((_, i) => i !== index) });
  };
  const removeMetric = (index: number) => {
    setRemoved({ list: 'metrics', index, item: evidence.metrics[index], label: `지표 ${index + 1}` });
    onChange({ ...evidence, metrics: evidence.metrics.filter((_, i) => i !== index) });
  };
  const removeReference = (index: number) => {
    setRemoved({ list: 'references', index, item: references[index], label: `문헌 ${index + 1}` });
    onChange({ ...evidence, references: references.filter((_, i) => i !== index) });
  };
  const removePhoto = (index: number) => {
    const photos = evidence.photos ?? [];
    setRemoved({ list: 'photos', index, item: photos[index], label: `사진 ${index + 1}` });
    onChange({ ...evidence, photos: photos.filter((_, i) => i !== index) });
  };
  const undoRemove = () => {
    if (!removed) return;
    const insert = <T,>(list: readonly T[], item: T) => [...list.slice(0, removed.index), item, ...list.slice(removed.index)];
    onChange(
      removed.list === 'lessons'
        ? { ...evidence, lessons: insert(evidence.lessons, removed.item) }
        : removed.list === 'metrics'
          ? { ...evidence, metrics: insert(evidence.metrics, removed.item) }
          : removed.list === 'photos'
            ? { ...evidence, photos: insert(evidence.photos ?? [], removed.item) }
            : { ...evidence, references: insert(references, removed.item) },
    );
    const target =
      removed.list === 'lessons'
        ? `lesson-${removed.index}-planned`
        : removed.list === 'metrics'
          ? `metric-${removed.index}-label`
          : removed.list === 'photos'
            ? `photo-${removed.index}-caption`
            : `reference-${removed.index}-author`;
    setRemoved(null);
    requestAnimationFrame(() => document.getElementById(target)?.focus());
  };
  const references = evidence.references ?? [];
  const updateReference = <K extends keyof Reference>(referenceId: string, key: K, value: Reference[K]) =>
    change({ ...evidence, references: references.map(item => (item.id === referenceId ? { ...item, [key]: value } : item)) });
  const coverage = plannedStatus(evidence, planned);
  const stale = planned.length ? unlinkedLessons(evidence.lessons, planned) : [];
  const preset = toolMetric[tool];
  const addToolMetric = () => {
    const n = /^\d{1,3}$/.test(classSize.trim()) ? classSize.trim() : '';
    change({
      ...evidence,
      metrics: [...evidence.metrics, { ...blankMetric, id: newId(), label: preset.label, unit: preset.unit, beforeN: n, afterN: n }],
    });
    requestAnimationFrame(() => document.getElementById(`metric-${evidence.metrics.length}-before`)?.focus());
  };
  const dateIssues = lessonDateIssues(evidence.lessons, planned, undefined, classSize);
  const updateLesson = <K extends keyof Lesson>(lessonId: string, key: K, value: Lesson[K]) =>
    change({ ...evidence, lessons: evidence.lessons.map(lesson => (lesson.id === lessonId ? { ...lesson, [key]: value } : lesson)) });
  const nextPlanned = planned.find(item => !evidence.lessons.some(lesson => lesson.planned === item)) ?? '';
  const entered = evidenceEntered(evidence);
  const saved = saveLabel === '저장됨' ? '기록 저장됨' : saveLabel === '백업 필요' ? '기록 백업 필요' : '기록 저장 중…';
  const status = !hasDraft
    ? '보고서 반영 대기 · 초안 만들기 필요'
    : inputsChanged
      ? '기본 정보의 변경 내용을 먼저 초안에 반영해 주세요.'
      : pending
        ? `${saved} · 보고서 반영 대기`
        : entered
          ? '현재 기록이 보고서에 반영되어 있습니다.'
          : '아직 입력한 기록이 없습니다. 실행한 차시나 사전·사후 집계를 입력하면 보고서에 반영할 수 있습니다.';
  return (
    <div className="stack">
      {confirmation && (
        <section id="evidence-confirmation" tabIndex={-1} className="inline-note evidence-confirmation" aria-label="보고서 반영 완료">
          <p>{confirmation}</p>
          <div className="review-actions">
            <button type="button" className="button light" onClick={() => onSection('practice')}>
              실천 과정 보기
            </button>
            <button type="button" className="button light" onClick={() => onSection('results')}>
              결과·근거 보기
            </button>
            <button type="button" className="text-button" onClick={onBackup}>
              작업 백업 내려받기
            </button>
          </div>
        </section>
      )}
      <div className="two-column">
        <div className="stack">
          <section className="surface">
            <div className="card-heading">
              <div>
                <h2>수업 실행 기록</h2>
                <p>계획한 차시별로 실제 운영한 활동과 관찰을 적어 주세요. 바꿔서 실행했거나 하지 못한 차시도 이유와 함께 남깁니다.</p>
              </div>
              <button
                id="add-lesson"
                className="button light"
                disabled={evidence.lessons.length >= 40}
                onClick={() =>
                  change({ ...evidence, lessons: [...evidence.lessons, { ...blankLesson, id: newId(), planned: nextPlanned }] })
                }
              >
                + 기록 추가
              </button>
            </div>
            {planned.length > 0 && (
              <div className="plan-coverage" aria-label="계획 차시 기록 현황">
                <span>계획 차시 기록</span>
                {planned.map(item =>
                  coverage[item] === 'complete' ? (
                    <span key={item} className="ok-chip">
                      ✓ {item}
                    </span>
                  ) : coverage[item] === 'draft' ? (
                    <span key={item} className="warn-chip" title="실행일과 관찰(또는 사유)을 채우면 완료로 표시됩니다.">
                      작성 중 · {item}
                    </span>
                  ) : (
                    <span key={item} className="status-pill muted-pill">
                      {item}
                    </span>
                  ),
                )}
              </div>
            )}
            {stale.length > 0 && (
              <p className="inline-note alert-note" id="stale-lessons">
                기록 {stale.map(lesson => evidence.lessons.indexOf(lesson) + 1).join(', ')}의 계획 차시(
                {[...new Set(stale.map(lesson => lesson.planned))].join(', ')})가 지금 계획에 없습니다. 계획 차시를 다시 골라 주세요.
              </p>
            )}
            {evidence.lessons.length === 0 && (
              <div className="empty-box">등록한 실행 기록이 없습니다. ‘+ 기록 추가’로 실제 운영한 차시를 적어 주세요.</div>
            )}
            {evidence.lessons.map((lesson, index) => (
              <div className="lesson" key={lesson.id}>
                <div className="lesson-head">
                  <strong>
                    기록 {index + 1}
                    {(evidence.photos ?? []).some(photo => photo.lessonId === lesson.id) && (
                      <span className="status-pill muted-pill lesson-photos">
                        사진 {(evidence.photos ?? []).filter(photo => photo.lessonId === lesson.id).length}장
                      </span>
                    )}
                  </strong>
                  <button type="button" className="text-button" aria-label={`기록 ${index + 1} 삭제`} onClick={() => removeLesson(index)}>
                    삭제
                  </button>
                </div>
                <div className="field-grid">
                  <Field label="계획 차시" inputId={`lesson-${index}-planned`}>
                    {id => (
                      <select id={id} value={lesson.planned} onChange={e => updateLesson(lesson.id, 'planned', e.target.value)}>
                        <option value="">계획 외 활동</option>
                        {planned.map(item => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                        {lesson.planned && !planned.includes(lesson.planned) && <option value={lesson.planned}>{lesson.planned}</option>}
                      </select>
                    )}
                  </Field>
                  <Field label="실행 상태" inputId={`lesson-${index}-status`}>
                    {id => (
                      <select
                        id={id}
                        value={lesson.status}
                        onChange={e => updateLesson(lesson.id, 'status', e.target.value as LessonStatus)}
                      >
                        {(Object.keys(lessonStatusLabels) as LessonStatus[]).map(key => (
                          <option key={key} value={key}>
                            {lessonStatusLabels[key]}
                          </option>
                        ))}
                      </select>
                    )}
                  </Field>
                  <Field label={lesson.status === 'skipped' ? '예정일' : '실행일'} inputId={`lesson-${index}-date`}>
                    {id => (
                      <input
                        type="date"
                        id={id}
                        value={lesson.date}
                        aria-describedby={dateIssues.some(item => item.index === index) ? `lesson-${index}-issues` : undefined}
                        onChange={e => updateLesson(lesson.id, 'date', e.target.value)}
                      />
                    )}
                  </Field>
                  <Field label={lesson.status === 'skipped' ? '계획했던 활동' : '수업 활동'} inputId={`lesson-${index}-activity`}>
                    {id => (
                      <input
                        id={id}
                        maxLength={180}
                        value={lesson.activity}
                        placeholder="예: 증거를 골라 모둠에서 비교하기"
                        onChange={e => updateLesson(lesson.id, 'activity', e.target.value)}
                      />
                    )}
                  </Field>
                  {lesson.status !== 'done' && (
                    <Field
                      label={lesson.status === 'skipped' ? '실행하지 못한 이유' : '바꾼 점과 이유'}
                      inputId={`lesson-${index}-note`}
                      wide
                    >
                      {id => (
                        <input
                          id={id}
                          maxLength={300}
                          value={lesson.note}
                          placeholder={
                            lesson.status === 'skipped'
                              ? '예: 학교 행사로 차시 취소, 다음 주에 통합 운영'
                              : '예: 모둠 토의 시간을 늘리고 개인 기록지를 줄임'
                          }
                          onChange={e => updateLesson(lesson.id, 'note', e.target.value)}
                        />
                      )}
                    </Field>
                  )}
                  {lesson.status !== 'skipped' && (
                    <Field label="실제 참여 인원" inputId={`lesson-${index}-participants`}>
                      {id => (
                        <input
                          id={id}
                          inputMode="numeric"
                          maxLength={3}
                          value={lesson.participants ?? ''}
                          placeholder={classSize.trim() ? `예: ${classSize.trim()}` : '예: 23'}
                          onChange={e => updateLesson(lesson.id, 'participants', e.target.value)}
                        />
                      )}
                    </Field>
                  )}
                  {lesson.status !== 'skipped' && (
                    <Field label="산출물 위치" inputId={`lesson-${index}-artifact`}>
                      {id => (
                        <input
                          id={id}
                          maxLength={120}
                          value={lesson.artifact ?? ''}
                          placeholder="예: 부록 3 활동지(익명화)"
                          onChange={e => updateLesson(lesson.id, 'artifact', e.target.value)}
                        />
                      )}
                    </Field>
                  )}
                  {lesson.status !== 'skipped' && (
                    <Field label="관찰 내용" inputId={`lesson-${index}-observation`} wide>
                      {id => (
                        <textarea
                          id={id}
                          rows={2}
                          maxLength={500}
                          value={lesson.observation}
                          placeholder="개인 식별 정보 없이 관찰한 행동을 적어 주세요."
                          onChange={e => updateLesson(lesson.id, 'observation', e.target.value)}
                        />
                      )}
                    </Field>
                  )}
                </div>
                {dateIssues.some(item => item.index === index) && (
                  <ul className="lesson-issues" id={`lesson-${index}-issues`}>
                    {dateIssues
                      .filter(item => item.index === index)
                      .map((item, i) => (
                        <li key={i} className={item.level === 'fix' ? 'alert-note' : undefined}>
                          {item.message}
                        </li>
                      ))}
                  </ul>
                )}
              </div>
            ))}
          </section>
          <PhotoPanel evidence={evidence} planned={planned} onChange={change} onRemove={removePhoto} />
          <section className="surface" aria-labelledby="reference-heading">
            <div className="card-heading">
              <div>
                <h2 id="reference-heading" tabIndex={-1}>
                  참고문헌
                </h2>
                <p>
                  실제로 읽고 참고한 문헌만 적어 주세요. ‘참고한 내용’을 적으면 보고서의 연구 배경에 출처와 함께 넣고, 목록은 참고 자료 절에
                  정리합니다.
                </p>
              </div>
              <button
                id="add-reference"
                type="button"
                className="button light"
                disabled={references.length >= referenceLimit}
                onClick={() => change({ ...evidence, references: [...references, { ...blankReference, id: newId() }] })}
              >
                + 문헌 추가
              </button>
            </div>
            {references.length === 0 && (
              <div className="empty-box">
                등록한 문헌이 없습니다. 앱은 문헌을 지어내지 않으므로, 참고한 자료가 있으면 직접 추가해 주세요.
              </div>
            )}
            {references.map((reference, index) => (
              <div className="lesson" key={reference.id}>
                <div className="lesson-head">
                  <strong>문헌 {index + 1}</strong>
                  <button
                    type="button"
                    className="text-button"
                    aria-label={`문헌 ${index + 1} 삭제`}
                    onClick={() => removeReference(index)}
                  >
                    삭제
                  </button>
                </div>
                <div className="field-grid">
                  <Field label="자료 종류" inputId={`reference-${index}-kind`}>
                    {id => (
                      <select
                        id={id}
                        value={reference.kind ?? ''}
                        onChange={e => updateReference(reference.id, 'kind', (e.target.value || undefined) as ReferenceKind | undefined)}
                      >
                        <option value="">선택 안 함</option>
                        {(Object.keys(referenceKinds) as ReferenceKind[]).map(key => (
                          <option key={key} value={key}>
                            {referenceKinds[key].label}
                          </option>
                        ))}
                      </select>
                    )}
                  </Field>
                  <Field label="저자" inputId={`reference-${index}-author`}>
                    {id => (
                      <input
                        id={id}
                        maxLength={120}
                        value={reference.author}
                        placeholder="예: 교육부"
                        onChange={e => updateReference(reference.id, 'author', e.target.value)}
                      />
                    )}
                  </Field>
                  <Field label="연도" inputId={`reference-${index}-year`}>
                    {id => (
                      <input
                        id={id}
                        inputMode="numeric"
                        maxLength={10}
                        value={reference.year}
                        placeholder="예: 2022"
                        onChange={e => updateReference(reference.id, 'year', e.target.value)}
                      />
                    )}
                  </Field>
                  <Field label="자료명" inputId={`reference-${index}-title`} wide>
                    {id => (
                      <input
                        id={id}
                        maxLength={300}
                        value={reference.title}
                        onChange={e => updateReference(reference.id, 'title', e.target.value)}
                      />
                    )}
                  </Field>
                  <Field label="발행처·접근 정보" inputId={`reference-${index}-source`} wide>
                    {id => (
                      <input
                        id={id}
                        maxLength={300}
                        value={reference.source}
                        placeholder={reference.kind ? referenceKinds[reference.kind].source : '예: 학술지명 권(호), 쪽 / 발행 기관 / URL'}
                        onChange={e => updateReference(reference.id, 'source', e.target.value)}
                      />
                    )}
                  </Field>
                  <Field label="이 연구에서 참고한 내용" inputId={`reference-${index}-note`} wide>
                    {id => (
                      <textarea
                        id={id}
                        rows={2}
                        maxLength={500}
                        value={reference.note}
                        placeholder="원문을 옮기지 말고, 참고한 관점이나 방법을 내 말로 한두 문장 적어 주세요."
                        onChange={e => updateReference(reference.id, 'note', e.target.value)}
                      />
                    )}
                  </Field>
                </div>
              </div>
            ))}
          </section>
          <section className="surface">
            <div className="card-heading">
              <div>
                <h2 id="metric-heading" tabIndex={-1}>
                  사전·사후 집계
                </h2>
                <p>같은 기준으로 측정한 실제 집계값과 유효 인원을 지표별로 기록합니다. 최대 {metricLimit}개까지 넣을 수 있습니다.</p>
                <p className="field-note" id="tool-metric-note">
                  검사 도구 맞춤 지표: {toolLabels[tool]} · ‘{preset.label}’({preset.unit}) 지표를 학급 인원과 함께 채웁니다.
                </p>
              </div>
              <span className="heading-actions">
                <button id="open-tool-sheet" type="button" className="text-button" onClick={() => setSheetOpen(true)}>
                  기록지 인쇄
                </button>
                <button
                  id="add-tool-metric"
                  type="button"
                  className="text-button"
                  disabled={evidence.metrics.length >= metricLimit}
                  aria-describedby="tool-metric-note"
                  onClick={addToolMetric}
                >
                  검사 도구 맞춤 지표
                </button>
                <button
                  id="add-metric"
                  type="button"
                  className="button light"
                  disabled={evidence.metrics.length >= metricLimit}
                  onClick={() => change({ ...evidence, metrics: [...evidence.metrics, { ...blankMetric, id: newId() }] })}
                >
                  + 지표 추가
                </button>
              </span>
            </div>
            {sheetOpen && <ToolSheet project={project} tool={tool} onClose={closeSheet} />}
            {evidence.metrics.length === 0 && (
              <div className="empty-box">등록한 지표가 없습니다. ‘+ 지표 추가’로 사전·사후에 같은 기준으로 잰 값을 적어 주세요.</div>
            )}
            {evidence.metrics.map((metric, index) => (
              <MetricFields
                key={metric.id}
                metric={metric}
                index={index}
                classSize={classSize}
                onChange={next => change({ ...evidence, metrics: evidence.metrics.map(item => (item.id === metric.id ? next : item)) })}
                onRemove={() => removeMetric(index)}
              />
            ))}
            {evidence.metrics.length > 0 && (
              <label className="check-field">
                <input
                  id="metric-charts"
                  type="checkbox"
                  checked={Boolean(evidence.charts)}
                  aria-describedby="metric-charts-note"
                  onChange={e => change({ ...evidence, charts: e.target.checked || undefined })}
                />{' '}
                보고서에 사전·사후 그래프 넣기
              </label>
            )}
            {evidence.metrics.length > 0 && (
              <p className="field-note" id="metric-charts-note">
                같은 단위로 비교할 수 있는 지표를 막대그래프로 그려 ‘결과’ 절 뒤에 넣습니다. 그래프 하나가 약 반 쪽을 차지하니 분량 제한을
                함께 확인해 주세요.
              </p>
            )}
            <div className="evidence-actions">
              <p role="status">{status}</p>
              {!hasDraft || inputsChanged ? (
                <button className="button light" type="button" onClick={onSetup}>
                  {hasDraft ? '기본 정보 반영하러 가기' : '초안 만들러 가기'}
                </button>
              ) : (
                <button id="apply-evidence" className="button primary" type="button" disabled={!pending} onClick={onApply}>
                  {pending || !entered ? (
                    <>
                      보고서에 기록 반영 <span aria-hidden="true">→</span>
                    </>
                  ) : (
                    '반영 완료'
                  )}
                </button>
              )}
            </div>
          </section>
        </div>
        <div className="stack side-stack">
          <ScheduleCard project={project} onDeadline={onDeadline} />
          <aside className="subtle-card">
            <h2>문서에 반영되는 위치</h2>
            <ol>
              {(profile.documents?.report.slice(2, 5) ?? ['실제 수업 운영', '검증과 결과', '결론과 제언']).map(title => (
                <li key={title}>{title}</li>
              ))}
            </ol>
            <p>
              참고문헌은 ‘{profile.documents?.report[0] ?? '연구 배경과 목적'}’, ‘{profile.documents?.report[5] ?? '참고 자료와 부록'}’ 절에
              들어갑니다. 교사가 편집한 문장과 직접 고친 표는 유지합니다. 자동 표는 지금 입력한 집계와 실행 기록으로 갱신합니다. 반영하기 전
              초안은 버전 기록에 남습니다.
            </p>
          </aside>
        </div>
      </div>
      <div className="undo-toast" role="status">
        {removed && (
          <>
            <span>
              {removed.label}
              {objectParticle(removed.label)} 삭제했습니다.
            </span>
            <button type="button" ref={undoButton} className="text-button" onClick={undoRemove}>
              되돌리기
            </button>
            <button type="button" className="text-button" aria-label="삭제 안내 닫기" onClick={() => setRemoved(null)}>
              닫기
            </button>
          </>
        )}
      </div>
    </div>
  );
}
