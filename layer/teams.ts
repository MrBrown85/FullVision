// Groups on a piece of work: the teacher's, and those students made with a code. Students' own are never written into the
// teacher's (`fv.team`, database/functions/group.sql has the same rules), so read a piece's groups here, not from its fields.
import { notesApart } from './alone.ts';
import { markKey } from './change.ts';
import type { MarkEdit } from './change.ts';
import type { Changes } from './changes.ts';
import type { Fields } from './fields.ts';
import type { AssessmentId, ClassId, StudentId, TeamId } from './ids.ts';
import { openKept } from './kept.ts';
import type { Keep } from './kept.ts';
import { editsOf } from './things.ts';
import type { Things } from './things.ts';
import { copyOf } from './view.ts';

type Group = readonly StudentId[];

interface Grouped {
  readonly members: Group;
  /** They hand in as one. */
  readonly isTogether: boolean;
}

interface Team {
  readonly id: TeamId;
  readonly work: AssessmentId;
  readonly code: string;
  readonly state: 'asking' | 'ok';
  readonly startedBy: StudentId | null;
  readonly askedAt: string;
  /** In the order they joined. */
  readonly members: Group;
  /** Those another member took out, and who did. */
  readonly removed: readonly { readonly student: StudentId; readonly by: StudentId; readonly at: string }[];
}

export interface Teams {
  /** The groups students made that stand in a class, the first to ask first. */
  list(classId: ClassId): readonly Team[];
  /** A No takes the group off the piece. Everyone keeps what they handed in. Null, and nothing is done: it no longer stands. */
  answer(classId: ClassId, id: TeamId, said: 'ok' | 'no'): string | null;
  /** The teacher's groups, and then students' own of two or more. */
  on(classId: ClassId, work: AssessmentId): readonly Grouped[];
  /** Those in a group students made themselves, with someone else in it. */
  byStudents(classId: ClassId, work: AssessmentId): readonly StudentId[];
  /** Whether students' own groups can come or change without the teacher: they may make them, or have. */
  mayMake(classId: ClassId, work: AssessmentId): boolean;
  /** Whether something was given back on a student's work, or is waiting to be: Change Groups leaves them where they are. */
  isBegun(classId: ClassId, student: StudentId, work: AssessmentId): boolean;
  /** Change Groups. A student whose marking has begun stays with those they were with: `stayed`. A group of students' own
      that is left as it was stays theirs. */
  regroup(
    classId: ClassId,
    work: AssessmentId,
    groups: readonly Group[],
  ): { readonly change: string; readonly stayed: readonly StudentId[] } | null;
}

type Kept = Pick<Fields<'team'>, 'members' | 'needsOk' | 'askedAt' | 'answer'>;
const isIn = ({ left }: Kept['members'][number]): boolean => left === null;

function stateOf({ members, answer, askedAt, needsOk }: Kept): 'ended' | 'asking' | 'ok' | 'no' | 'changed' {
  if (!members.some(isIn)) return 'ended';
  if (answer && answer.of === askedAt) return answer.said;
  return needsOk ? 'asking' : 'ok';
}

/** Who is in each of these that stands: every student is in the one they joined last. */
function standing<T extends Kept>(teams: readonly T[], isOnRoster: (student: StudentId) => boolean) {
  const joined = (student: StudentId): string =>
    teams
      .flatMap(({ members }) => members.filter(each => each.student === student).map(each => each.joined))
      .reduce((last, each) => (each > last ? each : last), '');
  return teams.flatMap(team => {
    const state = stateOf(team);
    if (state !== 'asking' && state !== 'ok') return [];
    const members = team.members
      .filter(each => isIn(each) && isOnRoster(each.student) && each.joined === joined(each.student))
      .map(({ student }) => student);
    return [{ team, state, members }];
  });
}

/** The groups on a piece of work, from what is kept of it and of the teams on it. */
export function groupsOn(
  piece: Pick<Fields<'assessment'>, 'way' | 'groups' | 'groupWork'>,
  teams: readonly Kept[],
  isOnRoster: (student: StudentId) => boolean,
): readonly Grouped[] {
  const own = standing(teams, isOnRoster).filter(({ members }) => members.length > 1);
  const inOwn = new Set(own.flatMap(({ members }) => members));
  const theirs = (piece.way === 'alone' ? [] : piece.groups)
    .map(group => group.filter(student => isOnRoster(student) && !inOwn.has(student)))
    .filter(group => group.length > 0);
  return [
    ...theirs.map(members => ({ members, isTogether: piece.groupWork === 'group' })),
    ...own.map(({ members }) => ({ members, isTogether: true })),
  ];
}

/** The others in a student's group, as one key. */
const matesIn = (groups: readonly Group[], student: StudentId): string =>
  (groups.find(group => group.includes(student)) ?? [])
    .filter(each => each !== student)
    .sort()
    .join();

const areSame = (one: Group, other: Group): boolean =>
  one.length === other.length && one.every(student => other.includes(student));

/** The groups a teacher asked for, with nobody in two, and each student `isHeld` back with those they were with. */
export function planned(was: readonly Group[], asked: readonly Group[], isHeld: (student: StudentId) => boolean) {
  const seen = new Set<StudentId>();
  let groups = asked.map(group => group.filter(student => !seen.has(student) && seen.add(student)));
  const everyone = new Set([...was, ...groups].flat());
  const stayed = [...everyone].filter(student => {
    if (!isHeld(student) || matesIn(was, student) === matesIn(groups, student)) return false;
    const mates = was.find(group => group.includes(student)) ?? [];
    groups = groups.map(group => group.filter(each => each !== student));
    const shared = groups.map(group => group.filter(each => mates.includes(each)).length);
    const best = shared.indexOf(Math.max(1, ...shared));
    groups = best < 0 ? [...groups, [student]] : groups.map((each, at) => (at === best ? [...each, student] : each));
    return true;
  });
  return { groups: groups.filter(group => group.length > 1), stayed };
}

interface Needs {
  readonly changes: Changes;
  readonly things: Things;
}

class OpenTeams implements Teams {
  readonly #needs: Needs;
  readonly #keep: Keep;

  constructor(needs: Needs) {
    this.#needs = needs;
    this.#keep = openKept(needs.changes);
  }

  list = (classId: ClassId): readonly Team[] =>
    this.#needs.things
      .list(classId, 'assessment')
      .flatMap(({ id: work }) =>
        this.#standing(classId, work).map(({ team, state, members }) => {
          const { id, code, startedBy, askedAt } = team;
          const removed = team.members.flatMap(({ student, by, left }) =>
            by && left ? [{ student, by, at: left }] : [],
          );
          return { id, work, code, state, startedBy, askedAt, members, removed };
        }),
      )
      .sort((one, other) => one.askedAt.localeCompare(other.askedAt) || one.id.localeCompare(other.id));

  on = (classId: ClassId, work: AssessmentId): readonly Grouped[] =>
    this.#keep(classId, `on ${work}`, () => {
      const piece = this.#needs.things.read(classId, 'assessment', work);
      return piece ? groupsOn(piece, this.#madeOn(classId, work), this.#isOnRoster(classId)) : [];
    });

  byStudents = (classId: ClassId, work: AssessmentId): readonly StudentId[] =>
    this.#standing(classId, work).flatMap(({ members }) => (members.length > 1 ? members : []));

  mayMake = (classId: ClassId, work: AssessmentId): boolean =>
    (this.#needs.things.read(classId, 'assessment', work)?.selfGroups ?? 'no') !== 'no' ||
    this.#madeOn(classId, work).length > 0;

  answer(classId: ClassId, id: TeamId, said: 'ok' | 'no'): string | null {
    const team = this.list(classId).find(each => each.id === id);
    return team ? this.#needs.changes.add(classId, editsOf('team', id, { answer: { said, of: team.askedAt } })) : null;
  }

  regroup(classId: ClassId, work: AssessmentId, asked: readonly Group[]): ReturnType<Teams['regroup']> {
    if (!this.#needs.things.read(classId, 'assessment', work)) return null;
    const was = this.on(classId, work).map(({ members }) => members);
    const { groups, stayed } = planned(was, asked, student => this.isBegun(classId, student, work));
    const own = this.#standing(classId, work);
    const isKept = ({ members }: { readonly members: Group }): boolean =>
      members.length < 2
        ? !groups.flat().some(student => members.includes(student))
        : groups.some(group => areSame(group, members));
    const taken = own.filter(each => !isKept(each));
    const theirs = groups.filter(group => !own.some(each => isKept(each) && areSame(group, each.members)));
    // Those who handed in as one still do.
    const isTogether = taken.some(({ members }) => members.length > 1);
    const change = this.#needs.changes.add(classId, [
      ...this.#toldApart(classId, work),
      ...editsOf('assessment', work, {
        way: theirs.length ? 'group' : 'alone',
        groups: theirs,
        ...(isTogether && { groupWork: 'group' }),
      }),
      ...taken.flatMap(({ team }) => editsOf('team', team.id, { answer: { said: 'changed', of: team.askedAt } })),
    ]);
    return { change, stayed };
  }

  /** Whose words are whose in the groups students made, noted before the teacher's take their place. */
  #toldApart(classId: ClassId, work: AssessmentId): readonly MarkEdit[] {
    const { changes, things } = this.#needs;
    const { eachStudent = [] } = things.read(classId, 'assessment', work) ?? {};
    return this.#standing(classId, work).flatMap(({ members }) =>
      notesApart({ groups: [members], byStudents: members, eachStudent }, work, student =>
        changes.read(classId, markKey({ student, work })),
      ),
    );
  }

  isBegun(classId: ClassId, student: StudentId, work: AssessmentId): boolean {
    const { changes, things } = this.#needs;
    const mark = changes.read(classId, markKey({ student, work }));
    const own = things.list(classId, 'handin').filter(each => each.student === student && each.work === work);
    const isInked = things.list(classId, 'markup').some(({ handin }) => own.some(({ id }) => id === handin));
    return mark.returned.given !== undefined || copyOf(mark).length > 0 || isInked;
  }

  #isOnRoster = (classId: ClassId) => (student: StudentId) =>
    this.#needs.things.read(classId, 'student', student) !== null;

  #madeOn = (classId: ClassId, work: AssessmentId) =>
    this.#needs.things.list(classId, 'team').filter(team => team.work === work);

  #standing = (classId: ClassId, work: AssessmentId) =>
    standing(this.#madeOn(classId, work), this.#isOnRoster(classId));
}

export const openTeams = (needs: Needs): Teams => new OpenTeams(needs);
