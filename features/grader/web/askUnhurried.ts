import type { Ask, Question } from '../../../ui/useQuestion.tsx';
import { LABELS } from '../model/labels.ts';

/** Long enough to have read it. */
const TO_READ = 1000;

/** Asks. Return This Grade Now? opens under ⌘Return or Enter with its Yes in focus, and the same keys pressed twice would
    answer it unseen: for its first second Enter and Space do nothing. Escape and a click answer it at once. */
export async function askUnhurried(ask: Ask, question: Question): Promise<boolean> {
  if (question.title !== LABELS.returnUnassessed) return ask(question);
  const hold = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    event.stopPropagation();
  };
  const letGo = () => document.removeEventListener('keydown', hold, { capture: true });
  document.addEventListener('keydown', hold, { capture: true });
  setTimeout(letGo, TO_READ);
  const isYes = await ask(question);
  letGo();
  return isYes;
}
