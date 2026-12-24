import type { ReactNode } from 'react';
import { useState } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import type { LinkedRubricChange } from '../../../data-api/linkedRubrics.ts';
import { readRubricChanges } from '../../../data-api/linkedRubrics.ts';
import type { WholeRubric } from '../../../data-api/wholeRubric.ts';
import { Box, Foot } from '../../../ui/Box.tsx';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import { LABELS } from '../model/labels.ts';
import type { ChosenChange, RubricQuestion, RubricTold } from '../model/saving.ts';
import { askGrades, askLevels, rubricSaved, savedAsCopy, updatedElsewhere } from '../model/saving.ts';
import css from './RubricBank.module.css';
import { UpdateOthers } from './UpdateOthers.tsx';

type LevelsAnswer = 'change' | 'copy' | 'cancel';
type Open =
  | { readonly what: 'levels'; readonly question: RubricQuestion; readonly answer: (answer: LevelsAnswer) => void }
  | {
      readonly what: 'update';
      readonly changes: readonly LinkedRubricChange[];
      readonly answer: (chosen: readonly ChosenChange[]) => void;
    };

export interface Saving {
  /** Asks what has to be asked, then saves. False when the teacher stopped it. `was` is null for a new one. */
  readonly save: (was: WholeRubric | null, now: WholeRubric) => Promise<boolean>;
  /** Offers a change already made here to the classes with a copy. */
  readonly offer: (was: WholeRubric, now: WholeRubric) => Promise<void>;
  readonly box: ReactNode;
}

/** Saving a rubric, one question at a time. */
export function useSaving(classId: ClassId, tell: (told: RubricTold) => void): Saving {
  const { box, ask } = useQuestion();
  const [open, setOpen] = useState<Open | null>(null);
  const askAboutLevels = (question: RubricQuestion) =>
    new Promise<LevelsAnswer>(answer => setOpen({ what: 'levels', question, answer }));
  const offer = async (was: WholeRubric, now: WholeRubric) => {
    const changes = await readRubricChanges(classId, was, now);
    if (!changes.length) return;
    const chosen = await new Promise<readonly ChosenChange[]>(answer => setOpen({ what: 'update', changes, answer }));
    const told = updatedElsewhere(classId, chosen);
    if (told) tell(told);
  };
  const save = async (was: WholeRubric | null, now: WholeRubric): Promise<boolean> => {
    const levels = was && askLevels(classId, was, now);
    const answer = levels ? await askAboutLevels(levels) : 'change';
    if (answer === 'cancel') return false;
    if (answer === 'copy') {
      savedAsCopy(classId, now);
      return true;
    }
    const grades = was && askGrades(classId, was, now);
    if (grades && !(await ask(grades))) return false;
    const told = rubricSaved(classId, now);
    if (told) tell(told);
    if (was) await offer(was, now);
    return true;
  };
  return {
    save,
    offer,
    box: (
      <>
        {box}
        {open && <OpenBox open={open} onClose={() => setOpen(null)} />}
      </>
    ),
  };
}

function OpenBox({ open, onClose }: { readonly open: Open; readonly onClose: () => void }) {
  const answered =
    <T,>(answer: (given: T) => void) =>
    (given: T) => {
      onClose();
      answer(given);
    };
  return open.what === 'levels' ? (
    <LevelsBox question={open.question} onAnswer={answered(open.answer)} />
  ) : (
    <UpdateOthers changes={open.changes} onAnswer={answered(open.answer)} />
  );
}

function LevelsBox(props: { readonly question: RubricQuestion; readonly onAnswer: (answer: LevelsAnswer) => void }) {
  const { question, onAnswer } = props;
  return (
    <Box wide={520} title={question.title} onClose={() => onAnswer('cancel')}>
      <p className={css['about']}>{question.message}</p>
      <Foot>
        <button type="button" className={css['outline']} onClick={() => onAnswer('cancel')}>
          {LABELS.cancel}
        </button>
        <button type="button" className={css['outline']} onClick={() => onAnswer('copy')}>
          {LABELS.saveCopy}
        </button>
        <button type="button" className={css['main']} onClick={() => onAnswer('change')}>
          {LABELS.changeLevels}
        </button>
      </Foot>
    </Box>
  );
}
