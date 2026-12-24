// Change Groups: the pairs or groups as columns, moved about before they are saved. The words and the arithmetic are
// today's (teacher/team-teacher-model.ts). A graded student stays where they are.
import type { OwnWork, Teams, TeamWay, TeamWork } from '../../../data-api/changeGroups.ts';
import { readJoined } from '../../../data-api/changeGroups.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { counted, LABELS, listed, nameOr } from './labels.ts';

export interface Draft {
  readonly way: TeamWay;
  readonly teams: Teams;
  /** The groups as last moved by hand, which Individual and Pair are cut from and Group puts back. */
  readonly byHand: Teams;
}

/** A column's place, or a new one, or in none. */
export type MoveTo = number | 'new' | 'none';

export const WAYS: readonly { readonly id: TeamWay; readonly name: string }[] = [
  { id: 'individual', name: 'Individual' },
  { id: 'pair', name: 'Pair' },
  { id: 'group', name: 'Group' },
];

export const draftOf = ({ way, teams }: TeamWork): Draft => ({ way, teams, byHand: teams });

const handMade = (teams: Teams): Draft => ({ way: 'group', teams, byHand: teams });

export function movedTo({ teams }: Draft, id: StudentId, to: MoveTo): Draft {
  const without = teams.map(team => team.filter(each => each !== id));
  if (to === 'new') return handMade([...without, [id]]);
  return handMade(without.map((team, at) => (at === to ? [...team, id] : team)));
}

export const withNewGroup = ({ teams }: Draft): Draft => handMade([...teams, []]);

/** Twos, with the last of an odd number in the pair before. */
function pairsOf(team: readonly StudentId[]): Teams {
  const pairs = team.flatMap((_, at) => (at % 2 ? [] : [team.slice(at, at + 2)]));
  const last = pairs.at(-1);
  if (pairs.length < 2 || last?.length !== 1) return pairs;
  return [...pairs.slice(0, -2), [...(pairs.at(-2) ?? []), ...last]];
}

/** Individual takes each group apart and Pair cuts it into twos, but for one that holds a graded student. */
export function inWay({ own }: TeamWork, { byHand }: Draft, way: TeamWay): Draft {
  const isHeld = (team: readonly StudentId[]) => team.some(id => own[id]?.isGraded);
  const cut = (team: readonly StudentId[]): Teams => {
    if (isHeld(team)) return [team];
    return way === 'pair' ? pairsOf(team) : [];
  };
  return { way, teams: way === 'group' ? byHand : byHand.flatMap(cut), byHand };
}

/** What a student has sent: "Graded", "2 Parts", "3 Photos". '' for nothing. */
function sentWords({ isGraded, parts, photos, hasWriting }: OwnWork): string {
  if (isGraded) return LABELS.graded;
  if (parts) return counted(parts, 'Part', 'Parts');
  if (photos) return counted(photos, 'Photo', 'Photos');
  return hasWriting ? LABELS.writing : '';
}

interface Member {
  readonly id: StudentId;
  readonly name: string;
  readonly sent: string;
  readonly isHeld: boolean;
}

export interface Column {
  readonly at: number | 'none';
  readonly name: string;
  readonly members: readonly Member[];
  /** Students made it, and it stands as they did. */
  readonly isTheirs: boolean;
  /** The one the teacher came to change. */
  readonly isAsked: boolean;
}

const sameTeam = (one: readonly StudentId[], other: readonly StudentId[]) =>
  one.length === other.length && one.every(id => other.includes(id));

/** Not in a Group is last. `asked` is the group students made that the teacher came to change. */
export function columnsOf(
  work: TeamWork,
  { way, teams }: Draft,
  students: readonly Student[],
  asked: string | null,
): readonly Column[] {
  const memberOf = (id: StudentId): Member => {
    const own = work.own[id];
    const name = nameOr(students.find(student => student.id === id)?.name);
    return { id, name, sent: own ? sentWords(own) : '', isHeld: own?.isGraded ?? false };
  };
  const inTeams = new Set(teams.flat());
  const inNone = students.flatMap(({ id }) => (work.studentIds.includes(id) && !inTeams.has(id) ? [id] : []));
  return [
    ...teams.map((team, at) => {
      const made = team.length > 1 ? work.made.find(({ studentIds }) => sameTeam(studentIds, team)) : undefined;
      return {
        at,
        name: `${way === 'pair' ? 'Pair' : 'Group'} ${at + 1}`,
        members: team.map(memberOf),
        isTheirs: made !== undefined,
        isAsked: made !== undefined && made.team === asked,
      };
    }),
    { at: 'none', name: LABELS.notInGroup, members: inNone.map(memberOf), isTheirs: false, isAsked: false },
  ];
}

/** Something a save will do, or won't. `who` is said first, in bold. */
export interface TeamNote {
  readonly who: string;
  readonly words: string;
}

export function notesOf(work: TeamWork, { teams }: Draft, students: readonly Student[]): readonly TeamNote[] {
  const firstName = (id: StudentId) => nameOr(students.find(student => student.id === id)?.shortName);
  const joined = readJoined(work, teams).map(ids => joinedNote(work, ids, firstName));
  const held = work.studentIds.filter(id => work.own[id]?.isGraded);
  const alone = teams.filter(({ length }) => length === 1).length;
  return [
    ...joined,
    ...(held.length ? [heldNote(work, held, students, firstName)] : []),
    ...(alone
      ? [
          {
            who: '',
            words:
              alone === 1 ? 'A group of one is saved as Not in a Group.' : 'Groups of one are saved as Not in a Group.',
          },
        ]
      : []),
  ];
}

/** Students who each started, put together: what becomes of their work. */
function joinedNote({ own }: TeamWork, ids: readonly StudentId[], nameOf: (id: StudentId) => string): TeamNote {
  const names = ids.map(nameOf);
  const isRecorded = ids.every(id => (own[id]?.parts ?? 0) > 0);
  const [what, joins, after] = isRecorded
    ? ['a recording', 'joins their parts', 'move them']
    : ['their own work', 'shares what they sent', 'change it'];
  return {
    who: listed(names),
    words: `each started ${what}. Putting them together ${joins}, ${names[0]}'s first. They can ${after} after.`,
  };
}

const STAYS: Readonly<Record<string, readonly [who: string, own: string]>> = {
  'she/her': ['she stays', 'her'],
  'he/him': ['he stays', 'his'],
};

function heldNote(
  { teams }: TeamWork,
  held: readonly StudentId[],
  students: readonly Student[],
  nameOf: (id: StudentId) => string,
): TeamNote {
  const [only] = held;
  if (held.length > 3) return { who: `${held.length} students`, words: 'are graded, so they stay where they are.' };
  if (!only || held.length > 1)
    return { who: listed(held.map(nameOf)), words: 'are graded, so they stay where they are.' };
  const pronouns = students.find(({ id }) => id === only)?.pronouns ?? '';
  const [stays, own] = STAYS[pronouns] ?? ['they stay', 'their'];
  const isAlone = !teams.some(team => team.length > 1 && team.includes(only));
  return { who: nameOf(only), words: `is graded, so ${stays} ${isAlone ? `on ${own} own.` : `with ${own} group.`}` };
}

/** Each other group, New Group, and Not in a Group. */
export function movesFrom(
  columns: readonly Column[],
  at: Column['at'],
): readonly { readonly name: string; readonly to: MoveTo }[] {
  const others = columns.filter(column => column.at !== at).map(({ name, at: to }) => ({ name, to }));
  const isNone = ({ to }: { readonly to: MoveTo }) => to === 'none';
  return [
    ...others.filter(other => !isNone(other)),
    { name: LABELS.newGroup, to: 'new' },
    ...others.filter(other => isNone(other)),
  ];
}
