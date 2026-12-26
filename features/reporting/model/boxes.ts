// What each box holds for the student: the facts FullVision has, each with its mark, the sentence the comment already says
// about it or a Say This, and the box's closed line. Every level and mark is worded by the door.
import type { Piece } from '../../../data-api/commentEngine.ts';
import { commentBank, engine } from '../../../data-api/commentEngine.ts';
import { levelName, readHeadGrade } from '../../../data-api/commentFacts.ts';
import { toAssessmentId } from '../../../data-api/ids.ts';
import type { RequiredPart } from './basis.ts';
import { requiredIn } from './basis.ts';
import type { Desk } from './desk.ts';
import type { BoxParts, Fact } from './facts.ts';
import { linesFor, PLAIN_FACT, skillFact, skillHead, skillSaid } from './facts.ts';
import type { Line, Sheet } from './lines.ts';
import { inGroups, inList } from './lines.ts';
import { otherBox } from './moreBoxes.ts';
import type { BoxKey } from './parts.ts';
import { BOXES, isBestPiece } from './parts.ts';
import type { SayThis } from './say.ts';
import { closeTo, sentenceFor } from './say.ts';

export interface BoxView {
  readonly key: BoxKey;
  readonly name: string;
  /** Its main fact, said while it is closed too. */
  readonly head: string;
  /** How many of its sentences are in the comment. */
  readonly said: number;
  /** It holds something to settle, so it is open whatever the teacher did. */
  readonly mustOpen: boolean;
  /** The facts with a sentence stand first, under "In the Comment". */
  readonly isGrouped: boolean;
  /** Sentences on no fact of the box's. */
  readonly loose: readonly Line[];
  readonly facts: readonly Fact[];
  readonly required: readonly RequiredPart[];
  readonly canWrite: boolean;
  /** The piece Open in Grader opens, and whether it has a Note for the Report. */
  readonly piece: NonNullable<BoxParts['piece']> | null;
  /** How many more there are than show. */
  readonly more: number;
}

function gradeBox({ desk }: Sheet, mine: readonly Line[]): BoxParts {
  const { grade, note } = readHeadGrade(desk.place, desk.facts);
  const isClose = ({ at }: Line) => desk.rows[at]?.id.startsWith('close:') === true;
  const said = mine.filter(line => !isClose(line));
  const letter = closeTo(desk) ?? desk.rows.find(({ id }) => id.startsWith('close:'))?.id.slice('close:'.length);
  const close = mine.filter(isClose);
  const own: Fact = {
    ...PLAIN_FACT,
    id: 'grade',
    name: 'Grade So Far This Year',
    chips: note ? [{ text: note, look: 'plain' }] : [],
    value: grade,
    say: said.length || desk.path ? null : { box: 'grade', fact: '' },
    lines: inList(said),
  };
  if (!letter) return { head: grade, facts: [own] };
  const name = `Close to ${engine().aOrAn(letter)}`;
  const say = close.length ? null : ({ box: 'grade', fact: 'close' } as const);
  return { head: grade, facts: [own, { ...PLAIN_FACT, id: 'close', name, say, lines: inList(close) }] };
}

/** How many pieces show before All Assignments. */
export const FEW_PIECES = 6;

/** The mark as the class shows one: a Letter class's work in points has its own percent. */
const markOf = ({ facts, place }: Desk, piece: Piece): string =>
  facts.grade.mode === 'letter' ? commentBank().workMark(facts, piece) : levelName(place.classId, piece.v);

function bestBox(sheet: Sheet, mine: readonly Line[]): BoxParts {
  const { desk } = sheet;
  const order: Piece[] = commentBank().bestOrderOf(desk.facts);
  const lines = linesFor(
    mine,
    sheet,
    order.map(({ id }) => `work:${id}`),
  );
  const named = order[lines.findIndex(({ length }) => length > 0)];
  const picked = order.find(({ id }) => id === desk.facts.bestPickId);
  const aim = named ?? order[0];
  const noteOf = ({ note }: Piece) => (typeof note === 'string' ? note.trim() : '');
  return {
    head: (named ?? picked ?? order[0])?.title ?? '',
    more: Math.max(0, order.length - FEW_PIECES),
    piece: aim ? { id: toAssessmentId(aim.id), hasNote: noteOf(aim) !== '' } : null,
    facts: order.map((piece, i): Fact => {
      const own = lines[i] ?? [];
      return {
        ...PLAIN_FACT,
        id: `work:${piece.id}`,
        name: piece.title || 'Untitled',
        quote: piece === aim && noteOf(piece) ? `Note for the report: “${noteOf(piece)}”` : '',
        value: markOf(desk, piece),
        say: own.length ? null : { box: 'best', fact: `work:${piece.id}` },
        sayName: desk.rows.some(isBestPiece) ? 'Name This One' : 'Say This',
        lines: own,
      };
    }),
  };
}

const MOST_SKILLS = 10;

function strengthBox(sheet: Sheet, mine: readonly Line[]): BoxParts {
  const { desk } = sheet;
  const skills = desk.facts.comps.filter(({ level }) => level > 0).sort((a, b) => b.level - a.level);
  const shown = skills.slice(0, MOST_SKILLS);
  const lines = linesFor(
    mine,
    sheet,
    shown.map(({ id }) => `comp:${id}`),
  );
  const enough = skills.filter(({ scores }) => scores.length >= 3);
  const strongest = commentBank().strongestOf(skills)[0] ?? enough[0] ?? skills[0];
  return {
    head: skillHead(desk, skillSaid(desk, mine) ?? strongest),
    facts: shown.map((skill, i) => skillFact(sheet, skill, 'strength', lines[i] ?? [])),
  };
}

function partsOf(sheet: Sheet, key: BoxKey, mine: readonly Line[]): BoxParts {
  if (key === 'grade') return gradeBox(sheet, mine);
  if (key === 'best') return bestBox(sheet, mine);
  if (key === 'strength') return strengthBox(sheet, mine);
  return otherBox(sheet, key, mine);
}

const GROUPED: readonly BoxKey[] = ['best', 'strength', 'voice', 'next'];

/** In a box of skills or pieces, the ones that hold a sentence come first, in the comment's order, and a sentence on none
    of them is a row of its own. */
function grouped(facts: readonly Fact[], loose: readonly Line[]): readonly Fact[] {
  const alone = loose.map((line): Fact => ({ ...PLAIN_FACT, id: `loose:${line.key}`, name: '', lines: [line] }));
  const said = [...alone, ...facts]
    .filter(({ lines }) => lines.length > 0)
    .sort((a, b) => (a.lines[0]?.at ?? 0) - (b.lines[0]?.at ?? 0));
  const moving = inGroups(said.map(({ lines }) => lines));
  return [
    ...said.map((fact, i) => ({ ...fact, lines: moving[i] ?? [] })),
    ...facts.filter(({ lines }) => !lines.length),
  ];
}

const needsSettling = ({ isEarlier, change, hasOldPronouns }: Line): boolean =>
  isEarlier || change !== null || hasOldPronouns;

export function boxView(sheet: Sheet, key: BoxKey): BoxView {
  const { desk, lines, required } = sheet;
  const mine = lines.filter(line => line.box === key && !required.has(line.at));
  const { head, facts, piece = null, more = 0 } = partsOf(sheet, key, mine);
  const held = new Set(facts.flatMap(fact => fact.lines.map(({ at }) => at)));
  const loose = mine.filter(({ at }) => !held.has(at));
  const isGrouped = GROUPED.includes(key);
  const parts = requiredIn(desk, key);
  const name = BOXES.find(box => box.key === key)?.name ?? '';
  return {
    key,
    name: key === 'voice' ? `${desk.facts.name}’s Voice` : name,
    head,
    said: mine.length,
    mustOpen: parts.length > 0 || mine.some(needsSettling),
    isGrouped,
    loose: isGrouped ? [] : inList(loose),
    facts: isGrouped ? grouped(facts, loose) : facts,
    required: parts,
    canWrite: key !== 'observations' && key !== 'yours',
    piece,
    more,
  };
}

const known = new Map<string, boolean>();
const MOST_KNOWN = 500;

/** Whether the bank has a sentence for it. Asking looks through the whole bank, so the answer is kept while what it rests
    on stays. */
function canSay({ desk, uses }: Sheet, say: SayThis): boolean {
  const { place, facts, rows, saved } = desk;
  if (say.box === 'voice' || say.fact === 'close') return true;
  if (say.box === 'best' && rows.some(isBestPiece)) return true;
  const marks = facts.comps.map(({ id, level, scores }) => `${id}:${level}:${scores.length}`).join();
  const said = rows.map(({ id }) => id).join();
  const totals = [facts.absent, facts.late, facts.notHandedIn.count, facts.work.length].join();
  const key = [
    place.studentId,
    place.report,
    say.box,
    say.fact,
    said,
    marks,
    totals,
    JSON.stringify(saved.habits),
  ].join('|');
  const had = known.get(key);
  if (had !== undefined) return had;
  if (known.size > MOST_KNOWN) known.clear();
  const can = sentenceFor(desk, say, uses) !== null;
  known.set(key, can);
  return can;
}

/** The fact with its Say This settled: a skill or piece the bank can't say says so. */
export function settledFact(sheet: Sheet, fact: Fact): Fact {
  if (!fact.say || canSay(sheet, fact.say)) return fact;
  return { ...fact, say: null, isWanting: /^(comp|work):/.test(fact.say.fact) };
}

/** Whether a search finds this fact, or a sentence of it. */
export function isFound(search: string, fact: Pick<Fact, 'name' | 'quote' | 'lines'>): boolean {
  const wanted = search.trim().toLowerCase();
  return [fact.name, fact.quote, ...fact.lines.map(({ text }) => text)].some(text =>
    text.toLowerCase().includes(wanted),
  );
}
