import type { ContestProfile } from './competition';
import { criterionTargets, selfNoteLimit, type Draft, type Kind, type SelfScore } from './research';

type Criterion = ContestProfile['review']['criteria'][number];

/** The most a criterion can score: its points, or 5 on a plain scale where the notice gives none. */
export const criterionMax = (item: Criterion) => item.points ?? 5;

/** Total, maximum and the weakest scored criterion of a mock judging. */
export function mockSummary(criteria: readonly Criterion[], scores: Record<string, SelfScore> = {}) {
  const scored = criteria.filter(item => scores[item.id]);
  const total = scored.reduce((sum, item) => sum + scores[item.id].score, 0);
  const max = scored.reduce((sum, item) => sum + criterionMax(item), 0);
  const weakest = [...scored].sort((a, b) => scores[a.id].score / criterionMax(a) - scores[b.id].score / criterionMax(b))[0];
  return { scored: scored.length, total, max, weakest: weakest && scores[weakest.id].score < criterionMax(weakest) ? weakest : undefined };
}

/**
 * Judging one's own draft as the contest's judges would, criterion by criterion. The scores and notes
 * stay with the project, never in the documents, and point to the sections to strengthen.
 */
export function MockReview({
  profile,
  draft,
  scores = {},
  onChange,
  onSection,
}: {
  profile: ContestProfile;
  draft: Draft;
  scores?: Record<string, SelfScore>;
  onChange: (scores: Record<string, SelfScore> | undefined) => void;
  onSection: (kind: Kind, id: string) => void;
}) {
  const criteria = profile.review.criteria;
  const summary = mockSummary(criteria, scores);
  const pointed = criteria.some(item => item.points);
  const set = (id: string, patch: Partial<SelfScore>) => {
    const next = { ...scores, [id]: { score: scores[id]?.score ?? 0, note: scores[id]?.note ?? '', ...patch } };
    onChange(next);
  };
  return (
    <section className="surface mock-review" aria-labelledby="mock-heading">
      <div className="card-heading">
        <div>
          <h2 id="mock-heading">모의 심사</h2>
          <p>
            심사위원이 되어 이 초안을 심사 기준별로 채점해 봅니다.{' '}
            {pointed ? '배점은 공고의 심사 기준을 따릅니다.' : '공고에 배점이 없어 5점 척도로 매깁니다.'} 점수와 메모는 이 프로젝트에만
            저장되고 문서에는 들어가지 않습니다.
          </p>
        </div>
        {summary.scored > 0 && (
          <span id="mock-total" className="status-pill">
            {summary.scored}/{criteria.length}개 기준 · {summary.total}/{summary.max}점
          </span>
        )}
      </div>
      {summary.weakest && (
        <p className="inline-note" id="mock-weakest">
          가장 약한 기준은 ‘{summary.weakest.title}’({scores[summary.weakest.id].score}/{criterionMax(summary.weakest)}점)입니다. 그 기준의
          근거 절부터 보강해 보세요.
        </p>
      )}
      <ol className="mock-list">
        {criteria.map((item, index) => {
          const max = criterionMax(item);
          const targets = criterionTargets(item);
          const entry = scores[item.id];
          return (
            <li key={item.id}>
              <div className="mock-head">
                <strong>
                  {item.title}
                  {item.points ? ` · ${item.points}점` : ''}
                </strong>
                <label className="mock-score">
                  <span className="sr-only">{item.title} 점수</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    id={`mock-${index}-score`}
                    min={0}
                    max={max}
                    step={1}
                    value={entry ? entry.score : ''}
                    placeholder="-"
                    onChange={event => {
                      const value = event.target.value;
                      if (value === '') {
                        const { [item.id]: _removed, ...rest } = scores;
                        onChange(Object.keys(rest).length ? rest : undefined);
                        return;
                      }
                      set(item.id, { score: Math.max(0, Math.min(max, Math.round(Number(value)) || 0)) });
                    }}
                  />
                  <span aria-hidden="true">/ {max}</span>
                </label>
              </div>
              <small>계획서 · {item.plan}</small>
              <small>보고서 · {item.report}</small>
              <label className="sr-only" htmlFor={`mock-${index}-note`}>
                {item.title} 메모
              </label>
              <input
                type="text"
                id={`mock-${index}-note`}
                className="mock-note"
                maxLength={selfNoteLimit}
                value={entry?.note ?? ''}
                placeholder="심사위원이라면 어디를 짚을지 적어 두세요."
                onChange={event => set(item.id, { note: event.target.value })}
              />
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
              </div>
            </li>
          );
        })}
      </ol>
      {summary.scored > 0 && (
        <div className="review-actions">
          <button type="button" className="text-button" onClick={() => onChange(undefined)}>
            모의 심사 지우기
          </button>
        </div>
      )}
    </section>
  );
}
