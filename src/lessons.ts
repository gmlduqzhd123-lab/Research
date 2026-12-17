/** Lesson records against the planned lessons: dates, links and completion. */
import { type Lesson, type Evidence, type Section, tidy } from './model';
import { sampleSize } from './metrics';

/** Today in the teacher's time zone as YYYY-MM-DD, the format of a date input. */
export function localToday(now = new Date()) {
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/** `fix` needs correcting before submission; `note` may be intended and only asks the teacher to look. */
export type LessonDateIssue = { lessonId: string; index: number; level: 'fix' | 'note'; message: string };

/**
 * Date problems a reviewer would notice in the lesson log: a lesson recorded as run after today,
 * a lesson run “as planned” before an earlier planned lesson, and the same planned lesson chosen twice.
 */
export function lessonDateIssues(
  lessons: readonly Lesson[],
  planned: readonly string[],
  today = localToday(),
  classSize = '',
): LessonDateIssue[] {
  const issues: LessonDateIssue[] = [];
  const dated = (lesson: Lesson) => /^\d{4}-\d{2}-\d{2}$/.test(lesson.date);
  lessons.forEach((lesson, index) => {
    const add = (message: string, level: LessonDateIssue['level'] = 'fix') => issues.push({ lessonId: lesson.id, index, level, message });
    if (lesson.status !== 'skipped' && dated(lesson) && lesson.date > today)
      add('실행일이 오늘 이후입니다. 실제로 수업한 날짜인지 확인해 주세요.');
    const order = planned.indexOf(lesson.planned);
    if (lesson.status === 'done' && order >= 0 && dated(lesson)) {
      // Only lessons marked as run as planned; a changed lesson already explains its new order.
      const earlier = lessons.find(
        other =>
          other !== lesson &&
          other.status !== 'skipped' &&
          dated(other) &&
          planned.indexOf(other.planned) >= 0 &&
          planned.indexOf(other.planned) < order &&
          other.date > lesson.date,
      );
      if (earlier)
        add(
          `계획 순서로는 ${earlier.planned} 뒤인데 실행일이 더 이릅니다. 순서를 바꿨다면 실행 상태를 ‘바꿔서 실행’으로 고르고 이유를 적어 주세요.`,
        );
    }
    const joined = tidy(lesson.participants ?? '');
    if (joined && sampleSize(tidy(classSize)) && /^\d{1,3}$/.test(joined) && Number(joined) > Number(tidy(classSize)))
      add(`참여 인원(${joined}명)이 연구 대상 인원(${tidy(classSize)}명)보다 많습니다.`);
    if (lesson.planned) {
      const others = lessons.map((other, i) => (other !== lesson && other.planned === lesson.planned ? i + 1 : 0)).filter(Boolean);
      if (others.length)
        add(
          `같은 계획 차시(${lesson.planned})를 기록 ${others.join(', ')}에서도 골랐습니다. 나눠 운영했다면 그대로 두어도 됩니다.`,
          'note',
        );
    }
  });
  return issues;
}

/** Planned lessons from the plan's schedule table, e.g. “2차시 근거 찾기”. */
export function plannedLessons(plan: Section[]) {
  const schedule = plan.find(section => section.id === 'schedule')?.table;
  return schedule ? schedule.rows.map(([order, task]) => `${/^\d+$/.test(order) ? `${order}단계` : order} ${task}`.trim()) : [];
}

export const recordedLessons = (evidence: Evidence) =>
  evidence.lessons.filter(lesson => tidy(lesson.activity) || (lesson.status === 'skipped' && Boolean(tidy(lesson.note) || lesson.planned)));

export function lessonActivity(lesson: Lesson) {
  const note = tidy(lesson.note) || '이유 미입력';
  if (lesson.status === 'skipped') return `실행하지 못함: ${note}${tidy(lesson.activity) ? ` (계획 활동: ${tidy(lesson.activity)})` : ''}`;
  if (lesson.status === 'changed') return `${tidy(lesson.activity)} (변경: ${note})`;
  return tidy(lesson.activity);
}

/**
 * Points lessons at the new plan's lessons when the plan changed: a name that is gone moves to the
 * lesson in the same place, or the same relative place when the number of lessons changed.
 */
export function relinkLessons(lessons: readonly Lesson[], from: readonly string[], to: readonly string[]) {
  const moves: { from: string; to: string }[] = [];
  const next = lessons.map(lesson => {
    const index = from.indexOf(lesson.planned);
    if (!lesson.planned || to.includes(lesson.planned) || index < 0 || !to.length) return lesson;
    const target = to[from.length === to.length ? index : Math.round((index * (to.length - 1)) / Math.max(from.length - 1, 1))];
    if (!moves.some(move => move.from === lesson.planned)) moves.push({ from: lesson.planned, to: target });
    return { ...lesson, planned: target };
  });
  return { lessons: next, moves };
}

/** Lessons whose planned lesson is no longer in the plan. */
export const unlinkedLessons = (lessons: readonly Lesson[], planned: readonly string[]) =>
  lessons.filter(lesson => lesson.planned && !planned.includes(lesson.planned));

export const lessonComplete = (lesson: Lesson) =>
  Boolean(lesson.date) &&
  (lesson.status === 'skipped' ? Boolean(tidy(lesson.note)) : Boolean(tidy(lesson.observation))) &&
  (lesson.status !== 'changed' || Boolean(tidy(lesson.note)));

/** Per planned lesson: a finished record, a record still being written, or none. */
export function plannedStatus(evidence: Evidence, planned: readonly string[]): Record<string, 'complete' | 'draft' | 'none'> {
  return Object.fromEntries(
    planned.map(item => {
      const linked = evidence.lessons.filter(lesson => lesson.planned === item);
      return [item, linked.some(lessonComplete) ? 'complete' : linked.length ? 'draft' : 'none'];
    }),
  );
}
