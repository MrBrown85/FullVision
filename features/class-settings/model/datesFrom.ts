// Dates From: another class's dates, or a school's, shown before they replace the class's own.
import type { Term } from '../../../data-api/classes.ts';
import { readOtherClasses, readTerms } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { numberTerms, readSchools, schoolDatesYear, schoolOf, schoolTerms } from '../../../data-api/termDates.ts';
import { LABELS } from './labels.ts';
import { dayShown, daysShown } from './termProblem.ts';
import type { TermsDraft } from './termsDraft.ts';
import { classPicked, datesFrom, datesOffered, pickOfClass } from './termsDraft.ts';

interface DatesChoice {
  readonly id: string;
  readonly name: string;
}
interface DatesGroup {
  /** '' for a choice on its own. */
  readonly name: string;
  readonly choices: readonly DatesChoice[];
}
export interface DatesFrom {
  /** What is chosen. '' shows `placeholder`: none is ever chosen for the teacher. */
  readonly chosen: string;
  readonly placeholder: string;
  readonly groups: readonly DatesGroup[];
  /** The button that takes them. '' for none. */
  readonly use: string;
  /** "Grandview Heights Secondary: Term 1 Sep 8 – Nov 20 · …", when they aren't the dates below. */
  readonly preview: string;
  readonly hint: string;
}

const sameAs = (terms: readonly Term[]): string => JSON.stringify(terms);

/** The other classes with dates of their own, which are no school's, each set once with the classes that share it. */
function ownSets(classId: ClassId | 'none', saved: readonly Term[]): readonly DatesChoice[] {
  const sets = new Map<string, { first: { id: ClassId; name: string }; terms: readonly Term[]; more: number }>();
  for (const other of readOtherClasses(classId)) {
    const terms = numberTerms(readTerms(other.id));
    if (!terms.length || schoolOf(terms) || sameAs(terms) === sameAs(numberTerms(saved))) continue;
    const set = sets.get(sameAs(terms));
    if (set) set.more += 1;
    else sets.set(sameAs(terms), { first: other, terms, more: 0 });
  }
  return [...sets.values()].map(({ first, terms, more }) => {
    const count = `${terms.length} ${terms.length === 1 ? 'term' : 'terms'}`;
    const days = `${dayShown(terms[0]?.starts ?? '')} – ${dayShown(terms.at(-1)?.ends ?? '')}`;
    return { id: pickOfClass(first.id), name: `${first.name}${more ? ` and ${more} more` : ''} (${count}, ${days})` };
  });
}

const areSameDays = (one: readonly Term[], other: readonly Term[]): boolean =>
  one.length === other.length &&
  one.every(({ starts, ends }, at) => other[at]?.starts === starts && other[at].ends === ends);

function hintOf(chosen: string, today: string): string {
  const school = readSchools()
    .flatMap(({ schools }) => schools)
    .find(({ id }) => id === chosen);
  if (!school) return '';
  if (!schoolTerms(chosen, today))
    return `School dates are loaded for ${schoolDatesYear()} only. Use Create New to make your own.`;
  return school.isGuess
    ? `${school.name} has not published its semester turnaround, so Semester 2 starts Feb 1. Adjust if yours differs.`
    : '';
}

function buttonOf(draft: TermsDraft, chosen: string): string {
  if (classPicked(chosen)) return LABELS.useTheseDates;
  if (!draft.terms.length) return LABELS.useSchoolDates;
  // The saved terms are already this school's: only another choice is offered.
  const isTheirs = !draft.isChanged && !draft.isOpen && schoolOf(numberTerms(draft.terms))?.id === chosen;
  return isTheirs ? '' : LABELS.replaceDates;
}

/** `classId` is 'none' for a class being made. */
export function readDatesFrom(classId: ClassId | 'none', draft: TermsDraft, today: string): DatesFrom {
  const chosen = datesFrom(draft);
  const own = ownSets(classId, classId === 'none' ? [] : readTerms(classId));
  const groups = [
    { name: '', choices: chosen === 'own' ? [{ id: 'own', name: LABELS.yourOwnDates }] : [] },
    { name: LABELS.yourClasses, choices: own },
    ...readSchools().map(({ name, schools }) => ({
      name,
      choices: schools.map(({ id, name: called }) => ({ id, name: called })),
    })),
  ].filter(({ choices }) => choices.length);
  const offered = datesOffered(draft, today);
  const isNew = offered !== null && offered.length > 0 && !areSameDays(offered, numberTerms(draft.terms));
  const other = classPicked(chosen);
  const all = other ? readOtherClasses(classId) : groups.flatMap(({ choices }) => choices);
  const name = all.find(({ id }) => id === (other ?? chosen))?.name ?? '';
  return {
    chosen,
    placeholder: own.length ? LABELS.chooseSchoolOrClass : LABELS.chooseSchool,
    groups,
    use: offered ? buttonOf(draft, chosen) : '',
    preview: isNew ? `${name}: ${offered.map(term => `${term.name} ${daysShown(term)}`).join(' · ')}` : '',
    hint: hintOf(chosen, today),
  };
}
