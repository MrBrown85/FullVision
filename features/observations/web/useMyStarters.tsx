import { useEffect, useState } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import type { NewStarter } from '../../../data-api/observations.ts';
import { addStarter } from '../../../data-api/observations.ts';
import type { MyStarter } from '../../../data-api/starters.ts';
import { addSuggestedStarters, changeStarter, moveStarter, removeStarter } from '../../../data-api/starters.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import { LABELS } from '../model/labels.ts';
import { deleteWords, readStartersPage } from '../model/myStarters.ts';

/** The form that is open: a starter's, by its row's key, or this one's. */
export const NEW = 'new';
export const ADD = 'add-starter';
export const buttonId = (key: string, does: 'up' | 'down' | 'edit' | 'delete'): string => `starter-${key}-${does}`;

/** Gives the keyboard to a button once it is drawn: to Add Starter when there is no such button, or it is off. */
function useKeyboard(): (id: string) => void {
  const [to, setTo] = useState<{ readonly id: string } | null>(null);
  useEffect(() => {
    if (!to) return;
    const button = document.getElementById(to.id);
    (button?.matches(':enabled') ? button : document.getElementById(ADD))?.focus();
  }, [to]);
  return id => setTo({ id });
}

/** The teacher's sentence starters, and what each button does. One is edited at a time, and what was typed in it is
    dropped when another is opened. */
export function useMyStarters(classId: ClassId) {
  const page = useDoor(() => readStartersPage(classId));
  const [open, setOpen] = useState<string | null>(null);
  const [isFull, setIsFull] = useState(false);
  const { box, ask } = useQuestion();
  const giveKeyboard = useKeyboard();
  const done = (isKept: boolean, backTo: string) => {
    setIsFull(!isKept);
    giveKeyboard(backTo);
  };
  const show = (key: string) => {
    setIsFull(false);
    setOpen(key);
  };
  const close = (isKept: boolean, backTo: string) => {
    setOpen(null);
    done(isKept, backTo);
  };
  const save = (starter: MyStarter | null, words: NewStarter) => {
    if (starter) return close(changeStarter(starter.id, words), buttonId(starter.key, 'edit'));
    const id = addStarter(words);
    close(id !== null, id ? buttonId(id, 'edit') : ADD);
  };
  const move = ({ id, key }: MyStarter, by: -1 | 1) => {
    const isKept = moveStarter(id, by);
    // The arrow that moved it is off at an end, so the other one takes the keyboard.
    const isAtEnd = !page.starters[page.starters.findIndex(each => each.key === key) + 2 * by];
    const isUp = isAtEnd ? by > 0 : by < 0;
    done(isKept, buttonId(key, isUp ? 'up' : 'down'));
  };
  const remove = async ({ id, text }: MyStarter) => {
    const question = { title: LABELS.deleteStarter, message: deleteWords(text), yes: 'Delete', isDanger: true };
    if (await ask(question)) done(removeStarter(id), ADD);
  };
  return {
    ...page,
    open,
    isFull,
    box,
    show,
    cancel: (starter: MyStarter | null) => close(true, starter ? buttonId(starter.key, 'edit') : ADD),
    save,
    move,
    remove,
    addSuggested: () => done(addSuggestedStarters(), ADD),
  };
}
