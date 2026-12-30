import { useState } from 'react';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { readUnconfirmed } from '../../../data-api/returns.ts';
import type { DraftsLeftOut, PrintedStudent } from '../../../data-api/rubricPrints.ts';
import { readDraftsLeftOut, returnLeftOut } from '../../../data-api/rubricPrints.ts';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import { useWaiting } from '../../../ui/useWaiting.ts';
import type { RubricChoices } from '../model/choices.ts';
import { mayBePrinted } from '../model/choices.ts';
import { LABELS } from '../model/labels.ts';
import { confirmReturns } from './confirmReturns.ts';
import type { DraftsAnswer } from './Drafts.tsx';

const STALE = { title: LABELS.printRubrics, message: LABELS.printAnyway, yes: LABELS.print };

/** In a class that holds grades, Print asks first about any draft it would leave out, and waits for the server where a Return
    of one it would print is still on its way. Another choice ends that print, and so does closing the box. */
export function useDrafts(
  classId: ClassId,
  choices: RubricChoices,
  students: readonly PrintedStudent[],
  onReady: () => void,
) {
  const { assessmentId, isBlank } = choices;
  const [drafts, setDrafts] = useState<DraftsLeftOut | null>(null);
  const [failed, setFailed] = useState('');
  const { box: question, ask } = useQuestion();
  const { isWaiting, begin, end } = useWaiting();
  const ids = mayBePrinted(choices, students);
  const onItsWay = () => (assessmentId && !isBlank ? readUnconfirmed(classId, assessmentId, ids) : []);
  const [before, setBefore] = useState<readonly StudentId[]>([]);
  const print = async (returned: readonly StudentId[]) => {
    if (!assessmentId || isBlank) return onReady();
    const isWanted = begin();
    const isAgreed = async () => isWanted() && ask(STALE);
    const how = await confirmReturns(classId, assessmentId, { students: ids, returned }, isAgreed);
    if (!isWanted()) return;
    end();
    if (how === 'print') onReady();
    if (how === 'failed') setFailed(LABELS.returnFailed);
  };
  return {
    drafts,
    failed,
    question,
    isWaiting,
    forget: () => {
      setFailed('');
      end();
    },
    ask: () => {
      const found = assessmentId && !isBlank ? readDraftsLeftOut(classId, assessmentId, ids) : null;
      setFailed('');
      setBefore(onItsWay());
      if (found) setDrafts(found);
      else print(onItsWay()).catch(reportError);
    },
    answer: (answer: DraftsAnswer) => {
      setDrafts(null);
      if (answer === 'cancel' || !drafts || !assessmentId) return;
      if (answer === 'return' && !returnLeftOut(classId, assessmentId, drafts)) setFailed(LABELS.returnFailed);
      // Those on their way when Print was pressed too: one refused while the question was up is a draft again.
      else print([...before, ...onItsWay()]).catch(reportError);
    },
  };
}
