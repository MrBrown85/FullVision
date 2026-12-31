// The student's own words, for a report.
import './layer.ts';
import { StudentVoice } from '../shared/student-voice.ts';
import { fieldsIfAny, fieldsOf, listIfAny, listOf, textOf } from './check.ts';
import { getCoreCompetency } from '../shared/constants.ts';

interface SelfAssessed {
  /** "Communicating" */
  readonly competency: string;
  readonly why: string;
}

/** The student's own words, for this report. */
export interface StudentWords {
  readonly core: readonly SelfAssessed[];
  readonly goal: string;
  readonly howItIsGoing: string;
  readonly next: string;
  /** The questionnaires they are from: "November Reflection". */
  readonly coreFrom: string;
  readonly goalFrom: string;
}

/** An answer as today's page prints it: its words, or the choices ticked. */
function answerOf(item: unknown): string {
  const { text, json } = fieldsOf(fieldsOf(item)['v']);
  return textOf(text).trim() || listIfAny(json).map(textOf).filter(Boolean).join(', ');
}

/** Only this report's questionnaires, or those tied to none (docs/DECISIONS.md, "Year-to-date grading" 9). */
export function studentWords(entries: ReturnType<typeof StudentVoice.entries>, report: number): StudentWords {
  const all = entries.filter(({ period }) => period === report || (period ?? null) === null);
  const reflection = all.find(({ kind }) => kind === 'core_reflection');
  const items = listOf(fieldsOf(reflection)['items']).map(fieldsOf);
  const core = items.flatMap(({ q, v }) => {
    const { kind, core_ids: ids } = fieldsOf(q);
    const why = fieldsIfAny(fieldsIfAny(fieldsOf(v)['json'])['why']);
    if (kind !== 'scale4') return [];
    return listOf(ids).flatMap(id => {
      const said = textOf(why[textOf(id)]).trim();
      const label = textOf(fieldsOf(getCoreCompetency(textOf(id)))['label']) || textOf(id);
      return said ? [{ competency: label.replaceAll(' & ', ' and '), why: said }] : [];
    });
  });
  const { checkin } = StudentVoice.profile(all);
  const goalAt = all.find(({ kind }) => kind === 'goal_checkin');
  return {
    core,
    goal: answerOf(checkin?.coreGoal),
    howItIsGoing: answerOf(checkin?.status),
    next: answerOf(checkin?.next) || answerOf(checkin?.coreStep),
    coreFrom: textOf(fieldsOf(reflection)['title']) || 'Reflection',
    goalFrom: textOf(fieldsOf(goalAt)['title']) || 'Goal Check-In',
  };
}
