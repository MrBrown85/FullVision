// Late Work, as a list of assessments shows and changes it: what each piece's setting reads as, what it can be set to,
// and whether students can send to it now.
import { formatShortDate } from '../shared/names-and-dates.ts';
import { kept } from './changes.ts';
import type { AssessmentId, ChangeId, ClassId } from './ids.ts';
import { layer } from './parts.ts';
import { classTakesWork } from './showLists.ts';
import type { LateWork, WorkDates } from './workDates.ts';
import { moveDates, storedDates } from './workDates.ts';

interface LateChoice {
  readonly id: LateWork;
  /** "Until End of Term" */
  readonly name: string;
}

export interface LateShown {
  /** Null where the setting means nothing: no work is taken, or there is no due date. */
  readonly late: LateWork | null;
  /** "Until Feb 7". */
  readonly words: string;
  /** With the last day of a term spelled out, for a tip and a screen reader. */
  readonly fullWords: string;
  /** The last day, for a day of its own. '' for none. */
  readonly until: string;
  readonly choices: readonly LateChoice[];
  /** It takes work, and students can't send now. */
  readonly isClosed: boolean;
}

const CHOICES = [
  { id: 'keep', name: 'Yes, Marked Late' },
  { id: 'term', name: 'Until End of Term' },
  { id: 'until', name: 'Until a Day…' },
  { id: 'stop', name: 'No' },
] as const;

/** The last day of the term that holds `day`. '' when none does. */
export function termEndOf(classId: ClassId, day: string): string {
  const terms = layer().things.read(classId, 'class', classId)?.terms ?? [];
  return (day && terms.find(({ starts, ends }) => day >= starts && day <= ends)?.ends) || '';
}

/** What students get. Until the end of a term means nothing where no term holds the due date: it is taken, marked late. */
const inForce = ({ late }: WorkDates, termEnd: string): LateWork => (late === 'term' && !termEnd ? 'keep' : late);

/** The last day students can send. '' for no last day. */
const lastDay = (dates: WorkDates, termEnd: string): string =>
  ({ keep: '', term: termEnd, until: dates.until, stop: dates.due })[inForce(dates, termEnd)];

const isOver = (last: string, today: string): boolean => last !== '' && today > last;

/** Whether students can send to it now, and the last day they can: '' for none. */
export function takingNow(classId: ClassId, id: AssessmentId): { readonly isOpen: boolean; readonly closes: string } {
  const dates = storedDates(classId, id);
  const closes = dates ? lastDay(dates, termEndOf(classId, dates.due)) : '';
  return { isOpen: dates !== null && !isOver(closes, layer().today(classId)), closes };
}

function shownOf(classId: ClassId, dates: WorkDates, takes: boolean): LateShown {
  const today = layer().today(classId);
  const [termEnd, dayText] = [termEndOf(classId, dates.due), (day: string) => formatShortDate(day, today)];
  const [late, last] = [inForce(dates, termEnd), lastDay(dates, termEnd)];
  const isClosed = takes && isOver(last, today);
  const nameOf = (id: LateWork): string => CHOICES.find(each => each.id === id)?.name ?? '';
  const words =
    late === 'until' && dates.until ? `Until ${dayText(dates.until)}` : nameOf(late === 'until' ? 'keep' : late);
  const applies = (takes && dates.due !== '') || isClosed;
  return {
    late: applies ? late : null,
    words: applies ? words : '',
    fullWords: applies ? (late === 'term' ? `${words}, ${dayText(termEnd)}` : words) : '',
    until: dates.until,
    choices: CHOICES.filter(({ id }) => id !== 'term' || termEnd).map(({ id, name }) => ({
      id,
      name: id === 'until' && dates.until ? words : name,
    })),
    isClosed,
  };
}

/** By assessment. Empty in a class that takes no work. */
export const readLateWork = kept((classId: ClassId): Readonly<Record<AssessmentId, LateShown>> => {
  if (!classTakesWork(classId)) return {};
  return Object.fromEntries(
    layer()
      .work.list(classId)
      .flatMap(({ id, takes }) => {
        const dates = storedDates(classId, id);
        return dates ? [[id, shownOf(classId, dates, takes.length > 0)]] : [];
      }),
  );
});

/** Whether `day` can be the last day for work due on `due`: a whole date, and not before it. */
function canBeUntil(day: string, due: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < '1900' || day < due) return false;
  const at = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === day;
}

/** Sets it on each piece it can apply to, and leaves the rest. Answers with how many, and the way back. */
export function setLateWork(
  classId: ClassId,
  ids: readonly AssessmentId[],
  late: LateWork,
  until = '',
): { readonly count: number; readonly change: ChangeId | null } {
  const shown = readLateWork(classId);
  const to = ids.flatMap(id => {
    const [now, own] = [storedDates(classId, id), shown[id]];
    if (!now || !own?.late || !own.choices.some(choice => choice.id === late)) return [];
    const day = late === 'until' ? until || own.until : '';
    return late === 'until' && !canBeUntil(day, now.due) ? [] : [[id, { ...now, late, until: day }] as const];
  });
  return { count: to.length, change: moveDates(classId, Object.fromEntries(to)) };
}
