// A sentence of the teacher's own for My Bank: the part it belongs under, which students it is for, and how it is kept.
import { commentBank, engine } from '../../../data-api/commentEngine.ts';
import type { About, Binding, OwnSentence } from '../../../data-api/ownSentences.ts';
import { mayKeep, readOwnSentence } from '../../../data-api/ownSentences.ts';
import type { BankPart } from './bank.ts';
import { partName, partOfBox, partOfStep, PARTS, readBank } from './bank.ts';
import type { Desk } from './desk.ts';
import { BOX_STEPS } from './parts.ts';
import type { Row } from './rows.ts';

/** What is being written. `at`: the sentence of the comment it is, null on the Comment Bank's sheet. */
export interface OwnDraft {
  readonly at: number | null;
  readonly text: string;
  readonly part: BankPart;
  /** '' for Any Student. */
  readonly caseId: string;
  /** The part it was opened from, when My Bank keeps none of that part. */
  readonly refused: BankPart | null;
}

const stepIn = (part: BankPart): string => PARTS.find(({ id }) => id === part)?.steps.find(mayKeep) ?? '';
export const ownParts = () => PARTS.filter(({ id }) => stepIn(id) !== '');

/** Why My Bank keeps none of a part's sentences. */
export function whyRefused(part: BankPart): string {
  const why = part === 'grade' ? 'the grade sentence states the mark' : 'they are set for the class on their row';
  return `My Bank keeps no ${partName(part)} sentences: ${why}. Pick the part this one belongs under.`;
}

const FIRST: BankPart = 'bestPiece';

export function beginOwn(desk: Desk, at: number): OwnDraft {
  const row = desk.rows[at];
  const box = row?.box ?? null;
  const from = partOfStep(row?.step ?? (box && BOX_STEPS[box]?.[0]) ?? null) ?? (box && partOfBox(box));
  const isKept = from !== null && stepIn(from) !== '';
  return {
    at,
    text: row?.text ?? '',
    part: from && isKept ? from : (ownParts()[0]?.id ?? FIRST),
    caseId: '',
    refused: from && !isKept ? from : null,
  };
}

/** On the sheet it starts on the open part, and the first case shown. */
export function beginOnSheet(desk: Desk, part: BankPart, firstCase: string): OwnDraft {
  const isKept = stepIn(part) !== '';
  const own = isKept ? part : (ownParts()[0]?.id ?? FIRST);
  const isCase = isKept && ownCases(desk, own, true).some(({ id }) => id === firstCase);
  return { at: null, text: '', part: own, caseId: isCase ? firstCase : '', refused: isKept ? null : part };
}

/** Whether a sentence keeps the case of the bank sentence it was, so there is nothing to choose. */
const keepsCase = (row: Row | undefined): row is Row => Boolean(row?.step && row.sentence && mayKeep(row.step));
export const isBound = ({ rows }: Desk, { at }: OwnDraft): boolean => at !== null && keepsCase(rows[at]);

/** The facts a case needs, beyond the ones a sentence names. */
const CASE_NEEDS = new Set(
  `habitsExcellent habitsGood habitToBuild habitsToBuild missingWork missingTitle missingTitles missingGroup missingMany
   missingCount climb slide split hidden newcomer new bestNote assignment absentOnly lateOnly absentClasses lateTimes
   attendance`.split(/\s+/),
);
const SUMMARIES: Readonly<Record<string, string>> = {
  'sum:excellent': 'habitsExcellent',
  'sum:good': 'habitsGood',
  'sum:one': 'habitToBuild',
  'sum:two': 'habitsToBuild',
};

/** What a case asks of a student. A habit's is its rating. Any other's is what the bank's sentence for it needs. */
function bindingOf({ context }: Desk, part: BankPart, caseId: string): Binding {
  const [, habit, rating] = /^cell:(\w+):([1-4])$/.exec(caseId) ?? [];
  const summary = SUMMARIES[caseId];
  if (habit) return { step: 'habits', when: { [habit]: Number(rating) }, group: 'Work Habits' };
  if (summary) return { step: 'habits', needs: [summary], group: 'Work Habits' };
  const casesFor = (each: CbSentence) => engine().casesOfSentence(part, each);
  const all = engine()
    .bankSentences()
    .filter(each => !each.mine && partOfStep(commentBank().stepOf(each)) === part)
    .filter(each => mayKeep(commentBank().stepOf(each) ?? '') && casesFor(each).includes(caseId));
  const only = all.filter(each => casesFor(each).length === 1);
  const pool = only.length ? only : all;
  const model = pool.find(each => commentBank().fits(each, context)) ?? pool[0];
  if (!model) return { step: stepIn(part) };
  return {
    step: commentBank().stepOf(model) ?? stepIn(part),
    when: { ...model.when },
    needs: (model.needs ?? []).filter(need => CASE_NEEDS.has(need)),
    group: model.group,
  };
}

/** The cases Used For offers: on the sheet every one the part has, in a comment only the student's own. One that asks
    nothing of a student is Any Student. */
export function ownCases(desk: Desk, part: BankPart, isOnSheet: boolean): readonly { id: string; name: string }[] {
  const asks = (caseId: string) => {
    const { when = {}, needs = [] } = bindingOf(desk, part, caseId);
    return Object.keys(when).length + needs.length > 0;
  };
  const named = engine().casesOf(part);
  const ids = isOnSheet
    ? readBank(desk, { part, isAll: true, search: '' }, '').cases.map(({ id }) => id)
    : engine().ownCases(part, desk.context);
  return ids.filter(asks).flatMap(id => named.filter(each => each.id === id).map(({ label }) => ({ id, name: label })));
}

export const aboutDesk = ({ place, context, facts }: Desk): About => ({ place, context, facts });

export const asOwnRow = ({ step, text, sentence, rests, isEdited, isClassLine }: Row): CpRow => ({
  step,
  text,
  s: sentence,
  prov: rests,
  edited: isEdited,
  classLine: isClassLine,
});

/** The sentence as it would be kept, or why it can't be. */
export function readOwn(desk: Desk, draft: OwnDraft): OwnSentence {
  const row = draft.at === null ? undefined : desk.rows[draft.at];
  const bound = keepsCase(row)
    ? { from: asOwnRow(row) }
    : draft.caseId
      ? bindingOf(desk, draft.part, draft.caseId)
      : { step: stepIn(draft.part) };
  return readOwnSentence(draft.text, bound, aboutDesk(desk));
}
