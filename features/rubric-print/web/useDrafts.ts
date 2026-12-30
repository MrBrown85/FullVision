import { useEffect, useRef, useState } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import type { DraftsLeftOut, PrintedStudent } from '../../../data-api/rubricPrints.ts';
import { readDraftsLeftOut } from '../../../data-api/rubricPrints.ts';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import type { RubricChoices } from '../model/choices.ts';
import { mayBePrinted } from '../model/choices.ts';
import { LABELS } from '../model/labels.ts';
import type { DraftsAnswer } from './Drafts.tsx';
import { returnFirst } from './returnFirst.ts';

const STALE = { title: LABELS.printRubrics, message: LABELS.printAnyway, yes: LABELS.print };

/** The print waiting for the server, if any. Another choice ends it, and so does closing the box. */
function useWait() {
  const latest = useRef<symbol | null>(null);
  const [isWaiting, setIsWaiting] = useState(false);
  const end = () => {
    latest.current = null;
    setIsWaiting(false);
  };
  useEffect(
    () => () => {
      latest.current = null;
    },
    [],
  );
  return {
    isWaiting,
    end,
    /** Answers with whether it is still wanted. */
    begin: () => {
      const mine = Symbol();
      latest.current = mine;
      setIsWaiting(true);
      return () => latest.current === mine;
    },
  };
}

/** In a class that holds grades, Print asks first about any draft it would leave out. */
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
  const { isWaiting, begin, end } = useWait();
  const returnThenPrint = async (of: DraftsLeftOut) => {
    if (!assessmentId) return;
    const isWanted = begin();
    const how = await returnFirst(classId, assessmentId, of, async () => isWanted() && ask(STALE));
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
      const ids = mayBePrinted(choices, students);
      const found = assessmentId && !isBlank ? readDraftsLeftOut(classId, assessmentId, ids) : null;
      if (found) setDrafts(found);
      else onReady();
    },
    answer: (answer: DraftsAnswer) => {
      setDrafts(null);
      if (answer === 'without') onReady();
      if (answer === 'return' && drafts) returnThenPrint(drafts).catch(reportError);
    },
  };
}
