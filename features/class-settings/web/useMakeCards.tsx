import type { ReactNode } from 'react';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import type { ClassDetails } from '../../../data-api/classDetails.ts';
import type { PageStudent } from '../../../data-api/pageStudents.ts';
import type { Ask, Question } from '../../../ui/useQuestion.tsx';
import { askFor, askMany, askNewCodes, askReplace, toMake } from '../model/cards.ts';
import { CardPages } from './CardFace.tsx';
import { printPage } from './printPage.ts';
import { ShowCards } from './ShowCards.tsx';
import type { CardsHere } from './useCards.ts';

/** Every way to make cards: it asks when a card a student may hold would stop, then prints them or shows them here. */
export function useMakeCards(props: {
  readonly of: ClassDetails;
  readonly ask: Ask;
  readonly cards: CardsHere;
  readonly students: readonly PageStudent[];
  readonly site: string;
}) {
  const { of, ask, cards, students, site } = props;
  const [isShowing, setIsShowing] = useState(false);
  const list = cards.cards ?? [];
  const className = [of.name, of.block].filter(Boolean).join(' · ');
  const print = (names: readonly string[]) =>
    printPage([names.length === 1 ? `Student Card – ${names[0]}` : 'Student Cards', of.name].join(' – '));
  const make = async (whose: readonly PageStudent[], isShown: boolean, question: Question | null) => {
    if (question && !(await ask(question))) return false;
    const made = await cards.make(students, askFor(list, whose), isShown);
    if (!made) return true;
    if (isShown) setIsShowing(true);
    else print(made.map(({ student }) => student.name));
    return true;
  };
  const start = (made: Promise<boolean>) => void made.catch(reportError);
  const { held } = cards;
  const pages: ReactNode = held && (
    <>
      <CardPages cards={held.cards} className={className} site={site} />
      {isShowing && (
        <ShowCards cards={held.cards} className={className} site={site} onClose={() => setIsShowing(false)} />
      )}
    </>
  );
  return {
    pages,
    /** Those with no card, or with one no student can be holding. */
    makeNew: () => start(make(toMake(list, students), false, null)),
    replace: (student: PageStudent, isShown: boolean) =>
      start(make([student], isShown, askReplace(list, student, isShown))),
    /** Answers whether it went ahead. */
    replaceMany: (whose: readonly PageStudent[], isShown: boolean) =>
      make(whose, isShown, askMany(list, whose, isShown)),
    newCodes: () => start(make(students, false, askNewCodes(list, students))),
    printAgain: () => {
      if (!held) return;
      flushSync(cards.printed);
      print(held.cards.map(({ student }) => student.name));
    },
  };
}

export type Making = ReturnType<typeof useMakeCards>;
