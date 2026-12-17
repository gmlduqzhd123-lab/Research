import type { Project } from './research';
import { dDay, researchSchedule } from './submission';

const formatDay = (day: string) => {
  const [, m, d] = day.split('-').map(Number);
  return `${m}. ${d}.`;
};
const kindLabel = { lesson: '수업', skipped: '못 함', measure: '측정', deadline: '마감' } as const;

/**
 * The research year at a glance, from the teacher's own records: lessons and measurement days in date
 * order, the deadline the teacher read in the contest notice, and what to do next.
 */
export function ScheduleCard({ project, onDeadline }: { project: Project; onDeadline: (day: string) => void }) {
  const schedule = researchSchedule(project);
  return (
    <section className="subtle-card schedule-card" aria-labelledby="schedule-heading">
      <h2 id="schedule-heading">연구 일정</h2>
      <label className="schedule-deadline" htmlFor="schedule-deadline">
        제출 마감일 <small>대회 공문에서 확인한 날짜</small>
      </label>
      <div className="schedule-deadline-row">
        <input
          type="date"
          id="schedule-deadline"
          value={project.deadline ?? ''}
          aria-describedby="schedule-deadline-note"
          onChange={event => onDeadline(event.target.value)}
        />
        {schedule.daysLeft !== null && (
          <span
            id="schedule-dday"
            className={schedule.daysLeft < 0 ? 'danger-chip' : schedule.daysLeft <= 14 ? 'warn-chip' : 'status-pill'}
          >
            {dDay(schedule.daysLeft)}
          </span>
        )}
      </div>
      <p className="field-note" id="schedule-deadline-note">
        앱은 공식 날짜를 짐작해 넣지 않습니다. 시·도와 회차마다 다르니 공문을 보고 직접 적어 주세요.
      </p>
      {schedule.planned > 0 && (
        <p className="schedule-progress">
          계획 차시 {schedule.planned}개 중 <strong>{schedule.recorded}개</strong> 기록
        </p>
      )}
      {schedule.next.length > 0 && (
        <>
          <h3>다음 할 일</h3>
          <ol className="schedule-next" id="schedule-next">
            {schedule.next.map(item => (
              <li key={item}>{item}</li>
            ))}
          </ol>
        </>
      )}
      {schedule.items.length > 0 && (
        <>
          <h3>날짜순 기록</h3>
          <ul className="schedule-list" id="schedule-list">
            {schedule.items.map((item, index) => (
              <li key={index} className={item.kind === 'deadline' ? 'is-deadline' : item.past ? 'is-past' : undefined}>
                <time dateTime={item.date}>{formatDay(item.date)}</time>
                <span className="schedule-kind">{kindLabel[item.kind]}</span>
                <span>{item.label}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
