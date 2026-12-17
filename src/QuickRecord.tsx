import { useEffect, useRef, useState } from 'react';
import { localToday, type Lesson } from './research';

export type QuickLesson = Pick<Lesson, 'date' | 'planned' | 'activity' | 'observation'>;

/**
 * A short form for right after class, opened from the project menu or the home-screen shortcut
 * (./#quick): the day, the planned lesson, what was done and what the teacher saw.
 */
export function QuickRecord({
  planned,
  recorded,
  full,
  onSave,
  onClose,
}: {
  planned: readonly string[];
  /** Planned lessons that already have a record, so the next one is offered first. */
  recorded: readonly string[];
  full: boolean;
  onSave: (lesson: QuickLesson) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [date, setDate] = useState(localToday());
  const [lesson, setLesson] = useState(() => planned.find(item => !recorded.includes(item)) ?? '');
  const [activity, setActivity] = useState('');
  const [observation, setObservation] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="confirm-dialog quick-record"
      aria-labelledby="quick-title"
      onCancel={event => {
        event.preventDefault();
        onClose();
      }}
    >
      <form
        method="dialog"
        onSubmit={event => {
          event.preventDefault();
          if (full) return setError('실행 기록은 40개까지 넣을 수 있습니다.');
          if (!activity.trim()) return setError('수업 활동을 적어 주세요.');
          onSave({ date, planned: lesson, activity: activity.trim(), observation: observation.trim() });
        }}
      >
        <h2 id="quick-title">빠른 수업 기록</h2>
        <p className="confirm-message">
          수업 직후 한두 줄로 남기고, 자세한 내용은 실행·근거에서 고칩니다. 학생 이름 대신 ‘가 모둠’, ‘한 학생’처럼 적어 주세요.
        </p>
        <label htmlFor="quick-date">실행일</label>
        <input id="quick-date" type="date" value={date} max={localToday()} onChange={event => setDate(event.target.value)} />
        {planned.length > 0 && (
          <>
            <label htmlFor="quick-planned">계획 차시</label>
            <select id="quick-planned" value={lesson} onChange={event => setLesson(event.target.value)}>
              <option value="">계획에 없던 수업</option>
              {planned.map(item => (
                <option key={item} value={item}>
                  {item}
                  {recorded.includes(item) ? ' (기록 있음)' : ''}
                </option>
              ))}
            </select>
          </>
        )}
        <label htmlFor="quick-activity">수업 활동</label>
        <input
          id="quick-activity"
          type="text"
          maxLength={200}
          value={activity}
          autoFocus
          placeholder="예: 근거 카드로 모둠 토의"
          onChange={event => {
            setActivity(event.target.value);
            setError('');
          }}
        />
        <label htmlFor="quick-observation">관찰 내용</label>
        <textarea
          id="quick-observation"
          rows={3}
          maxLength={1000}
          value={observation}
          placeholder="예: 근거를 두 가지 이상 든 모둠이 지난 시간보다 늘었다."
          onChange={event => setObservation(event.target.value)}
        />
        <p role="alert" className="field-error">
          {error}
        </p>
        <div className="dialog-actions">
          <button type="button" className="button light" onClick={onClose}>
            닫기
          </button>
          <button type="submit" className="button primary">
            기록 저장
          </button>
        </div>
      </form>
    </dialog>
  );
}
