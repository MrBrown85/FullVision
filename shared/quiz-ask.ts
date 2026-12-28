/* What Confirm asks before it writes a quiz's scores: { title, message, button }. Read by shared/grader.ts and the new data
   layer (door/quizSaves.ts). */
const _plural = (n: number, one: string, many: string) => n + ' ' + (n === 1 ? one : many);

/** @param name the quiz's title @param held students see a grade only once it is returned */
export function quizAsk(
  name: string,
  plan: Pick<QuizPlan, 'cells' | 'points' | 'students' | 'replaced' | 'kept' | 'locked' | 'waiting'>,
  held: boolean,
) {
  const n = plan.cells.length;
  const title = name || 'this quiz';
  const unit = plan.points ? ['score', 'scores', 'Score', 'Scores'] : ['level', 'levels', 'Level', 'Levels'];
  if (!n)
    return {
      title: 'Nothing to Confirm',
      message: plan.points
        ? 'Every student who sent this quiz already has a score on it, is waiting for a short answer to be assessed, or is marked Missing or Excused.'
        : 'Every suggested level is already set, is waiting for a short answer to be assessed, or is for a student marked Missing or Excused.',
      button: 'OK',
      none: true,
    };
  const parts = [
    'Confirm ' +
      _plural(n, unit[0], unit[1]) +
      ' for ' +
      _plural(plan.students, 'student', 'students') +
      ' on ' +
      title +
      (plan.replaced
        ? ', ' + (n === 1 ? 'replacing' : plan.replaced + ' of them replacing') + ' what you confirmed before?'
        : '?'),
    n === 1 ? 'It counts toward the student’s grade.' : 'They count toward each student’s grade.',
    held
      ? (n === 1 ? 'It stays a draft' : 'They stay drafts') + ' until you return ' + (n === 1 ? 'it.' : 'them.')
      : 'Students see ' + (n === 1 ? 'it' : 'them') + ' at once.',
  ];
  if (plan.kept)
    parts.push(
      (plan.points ? _plural(plan.kept, 'score', 'scores') : _plural(plan.kept, 'level', 'levels')) +
        ' you set on this piece ' +
        (plan.kept === 1 ? 'stays as it is.' : 'stay as they are.'),
    );
  if (plan.locked)
    parts.push(
      (plan.locked === 1 ? '1 student is' : plan.locked + ' students are') + ' marked Missing or Excused and left out.',
    );
  if (plan.waiting)
    parts.push(
      _plural(plan.waiting, 'student waits', 'students wait') +
        ' for a short answer to be assessed and ' +
        (plan.waiting === 1 ? 'is' : 'are') +
        ' left out.',
    );
  return {
    title: 'Confirm ' + _plural(n, unit[2], unit[3]),
    message: parts.join(' '),
    button: 'Confirm ' + _plural(n, unit[2], unit[3]),
  };
}
