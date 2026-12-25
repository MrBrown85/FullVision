import { readGivenTo } from '../../../data-api/blocks.ts';
import { confirmQuiz, readLastConfirm, stepKeys, undoConfirm, updateQuiz } from '../../../data-api/quizConfirm.ts';
import { giveLaterDay, giveQuizStatus, showAnswers } from '../../../data-api/quizGrading.ts';
import type { QuizStudent } from '../../../data-api/quizzes.ts';
import { readToReturn, returnGrades } from '../../../data-api/returns.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { Action } from '../../../ui/ActionMenu.tsx';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import {
  confirmedWords,
  returnAsk,
  showAnswersAsk,
  updateAsk,
  updatedWords,
  updateWords,
  waitWords,
} from '../model/asks.ts';
import type { QuizView } from '../model/card.ts';
import { plural, viewsOf } from '../model/card.ts';
import { LABELS } from '../model/labels.ts';
import css from './Bar.module.css';
import { Done } from './Done.tsx';
import type { Grading } from './useGrading.ts';

/** The ways to grade the quiz, and what can be done to all of it. */
export function Bar({ grading, view }: { readonly grading: Grading; readonly view: QuizView }) {
  const { classId, assessmentId, quiz, act } = grading;
  const last = useDoor(() => readLastConfirm(classId, assessmentId));
  const undo = () => act(() => undoConfirm(classId, assessmentId));
  return (
    <div className={css['bar']}>
      <Segments
        label={LABELS.gradeThis}
        kind="tabs"
        segments={viewsOf(quiz.scoring)}
        chosen={view}
        onChoose={id => grading.go({ view: id })}
      />
      <div className={css['end']}>
        <Waits grading={grading} />
        {last && <Done words={confirmedWords(last, quiz.scoring)} onUndo={() => void undo().catch(reportError)} />}
        {grading.said && <Done words={grading.said} />}
        <ForAll grading={grading} />
      </div>
    </div>
  );
}

/** Show Answers to Everyone, Return, Update, and Confirm: each while there is something for it to do, and each asks first. */
function ForAll({ grading }: { readonly grading: Grading }) {
  const { classId, assessmentId, quiz, plan, ask, act, say } = grading;
  const update = updateWords(plan, quiz.scoring);
  const given = useDoor(() => readGivenTo(classId, assessmentId));
  const waiting = useDoor(() => (plan.holds ? readToReturn(classId, assessmentId, given) : null));
  const toReturn = waiting && returnAsk(waiting);
  const onUpdate = async () => {
    if (!(await ask(updateAsk(plan, quiz.scoring, grading.title)))) return;
    await act(() => {
      const did = updateQuiz(classId, assessmentId);
      if (did?.hasMoved) say(updatedWords(did, quiz.scoring));
    });
  };
  const onConfirm = async () => {
    const { confirm } = plan;
    if (!confirm || !(await ask(confirm))) return;
    await act(() => confirmQuiz(classId, assessmentId, stepKeys(grading.steps)));
    grading.clearSteps();
  };
  const onShowAnswers = async () => {
    if (await ask(showAnswersAsk)) await act(() => showAnswers(classId, assessmentId));
  };
  const onReturn = async () => {
    if (toReturn && (await ask(toReturn))) await act(() => void returnGrades(classId, assessmentId, given));
  };
  const button = (icon: 'check' | 'send', words: string, doing: () => Promise<void>, isMain = false) => (
    <button
      type="button"
      className={css[isMain ? 'confirm' : 'button']}
      onClick={() => void doing().catch(reportError)}
    >
      <Icon name={icon} />
      {words}
    </button>
  );
  return (
    <>
      {quiz.canShowAnswers && button('check', LABELS.showAnswers, onShowAnswers)}
      {toReturn && button('send', toReturn.yes, onReturn)}
      {update && button(plan.returning ? 'send' : 'check', update, onUpdate)}
      {plan.confirm && button('check', `Confirm ${plural(plan.confirm.students, 'Student')}`, onConfirm, true)}
    </>
  );
}

/** Who the right answers wait for, with what lets them go. */
function Waits({ grading }: { readonly grading: Grading }) {
  const { quiz, classId, assessmentId, act, go } = grading;
  const who = quiz.waitsFor.flatMap(id => quiz.students.find(student => student.id === id) ?? []);
  if (!who.length) return null;
  const words = waitWords(who.map(({ first }) => first));
  const waysFor = ({ id: studentId, first, tries }: QuizStudent): readonly Action[] => {
    const cell = { classId, assessmentId, studentId };
    const doing = (work: () => ReturnType<typeof giveQuizStatus>) => () => void act(work).catch(reportError);
    return [
      tries.length
        ? {
            name: `Show ${first}’s Answers`,
            icon: 'eye' as const,
            onChoose: () => go({ view: 'student', student: studentId }),
          }
        : {
            name: `Mark ${first} Missing`,
            icon: 'missing' as const,
            onChoose: doing(() => giveQuizStatus(cell, 'missing')),
          },
      { name: `Excuse ${first}`, icon: 'excused', onChoose: doing(() => giveQuizStatus(cell, 'excused')) },
      { name: `Take ${first}’s Day Off`, icon: 'undo', onChoose: doing(() => giveLaterDay(cell, false)) },
    ];
  };
  return (
    <span className={css['waiting']}>
      <ActionMenu label={words} actions={who.flatMap(waysFor)}>
        <Icon name="late" />
        <span className={css['waits']}>{words}</span>
        <Icon name="chevron" />
      </ActionMenu>
    </span>
  );
}
