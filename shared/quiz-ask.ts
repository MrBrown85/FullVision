/* What Confirm asks before it writes a quiz's scores: { title, message, button }. Read by shared/grader.ts and the new data
   layer (data-api/quizSaves.ts). */
type Asked = Pick<QuizPlan, 'cells' | 'points' | 'students' | 'replaced' | 'kept' | 'locked' | 'waiting'>;

const _count = (n: number, one: string, many: string) => n + ' ' + (n === 1 ? one : many);

/** What Confirm would do. @param held students see a grade only once it is returned */
function _willDo(name: string, plan: Asked, held: boolean) {
  const n = plan.cells.length;
  const unit = plan.points ? ['score', 'scores'] : ['level', 'levels'];
  const replaced = n === 1 ? 'replacing' : plan.replaced + ' of them replacing';
  return [
    `Confirm ${_count(n, unit[0], unit[1])} for ${_count(plan.students, 'student', 'students')} on ${name}` +
      (plan.replaced ? `, ${replaced} what you confirmed before?` : '?'),
    n === 1 ? 'It counts toward the student’s grade.' : 'They count toward each student’s grade.',
    held
      ? (n === 1 ? 'It stays a draft' : 'They stay drafts') + ' until you return ' + (n === 1 ? 'it.' : 'them.')
      : 'Students see ' + (n === 1 ? 'it' : 'them') + ' at once.',
  ];
}

/** Whom and what it leaves as they are. */
function _leaves(plan: Asked) {
  const kept = plan.points ? _count(plan.kept, 'score', 'scores') : _count(plan.kept, 'level', 'levels');
  const locked = plan.locked === 1 ? '1 student is' : plan.locked + ' students are';
  const waiting = _count(plan.waiting, 'student waits', 'students wait');
  return [
    plan.kept && `${kept} you set on this piece ${plan.kept === 1 ? 'stays as it is.' : 'stay as they are.'}`,
    plan.locked && `${locked} marked Missing or Excused and left out.`,
    plan.waiting && `${waiting} for a short answer to be assessed and ${plan.waiting === 1 ? 'is' : 'are'} left out.`,
  ].filter(Boolean);
}

/** @param name the quiz's title */
export function quizAsk(name: string, plan: Asked, held: boolean) {
  const n = plan.cells.length;
  if (!n)
    return {
      title: 'Nothing to Confirm',
      message: plan.points
        ? 'Every student who sent this quiz already has a score on it, is waiting for a short answer to be assessed, or is marked Missing or Excused.'
        : 'Every suggested level is already set, is waiting for a short answer to be assessed, or is for a student marked Missing or Excused.',
      button: 'OK',
      none: true,
    };
  const title = 'Confirm ' + (plan.points ? _count(n, 'Score', 'Scores') : _count(n, 'Level', 'Levels'));
  return { title, message: [..._willDo(name || 'this quiz', plan, held), ..._leaves(plan)].join(' '), button: title };
}
