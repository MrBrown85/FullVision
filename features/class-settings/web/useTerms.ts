import { useState } from 'react';
import type { ClassDetails } from '../../../data-api/classDetails.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { TermsPlan } from '../../../data-api/saveTerms.ts';
import { planTerms, saveTerms } from '../../../data-api/saveTerms.ts';
import { useDoor, useUnsaved } from '../../../data-api/useDoor.ts';
import type { Ask } from '../../../ui/useQuestion.tsx';
import { askTerms, termsSavedSays } from '../model/askTerms.ts';
import type { TermsDraft } from '../model/termsDraft.ts';
import { startTerms } from '../model/termsDraft.ts';
import { alsoSaved, readTermsFrom } from '../model/termsTab.ts';

/** What is being typed, by class. It stays through the other tabs and classes until it is saved or cancelled. */
const typed = new Map<ClassId, TermsDraft>();

/** Whether a class has terms typed and not saved. */
export const hasTypedTerms = (classId: ClassId): boolean => typed.get(classId)?.isChanged === true;

/** Whether any class has, which leaving Class Settings would lose. */
export const hasAnyTypedTerms = (): boolean => [...typed.values()].some(({ isChanged }) => isChanged);
export const forgetTypedTerms = (): void => typed.clear();

/** The terms being changed, and Save Terms. */
export function useTerms(of: ClassDetails, ask: Ask) {
  const from = useDoor(() => readTermsFrom(of.id));
  // A school picked and not used is forgotten with the tab.
  const [draft, setDraft] = useState<TermsDraft>(() => ({
    ...(typed.get(of.id) ?? startTerms(from)),
    picked: '',
  }));
  const [said, setSaid] = useState<readonly string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [over, setOver] = useState(from.saved);
  const isTouched = draft.isChanged || draft.isOpen || draft.isOwn;
  // Terms saved on another device, or just loaded, take the place of ones not being changed.
  if (over !== from.saved) {
    setOver(from.saved);
    if (!isTouched) setDraft({ ...startTerms(from), picked: draft.picked });
  }
  useUnsaved(`class-settings|${of.id}|terms`, draft.isChanged);
  const change = (to: TermsDraft) => {
    typed.set(of.id, to);
    setSaid([]);
    setDraft(to);
  };
  const restart = (now = readTermsFrom(of.id)) => {
    typed.delete(of.id);
    setDraft(startTerms(now));
  };
  /** Asks before a grade would change, and again when others would by the time the answer comes. */
  const askThenSave = async (plan: TermsPlan): Promise<void> => {
    const question = askTerms(plan);
    if (question && !(await ask({ ...question, message: question.words.join('\n') }))) return;
    const answer = saveTerms(plan);
    if (answer.askAgain) return askThenSave(answer.askAgain);
    if (answer.saved.includes(of.id)) restart();
    setSaid(termsSavedSays(answer));
  };
  const save = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      await askThenSave(await planTerms(of.id, draft.terms, alsoSaved(of.id, draft)));
    } finally {
      setIsSaving(false);
    }
  };
  return { from, draft, change, cancel: () => restart(from), save, isSaving, said };
}
