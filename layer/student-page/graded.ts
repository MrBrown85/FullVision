// A student's page read back as a class to grade: its settings, its work and the marks they were given, from what the page is
// sent (page.ts here, database/functions/student-page.sql). So their own phone, the student-submit function and Preview work
// a grade out as the teacher's screens do, from no more than the student may have.
import type { Held, Json, MarkState } from '../change.ts';
import { GRADING_FIELDS as READ } from '../grading-fields.ts';
import type { AssessmentId, CategoryId, CompetencyId, CourseId, CriterionId, FolderId, StudentId } from '../ids.ts';
import { amount, idOf, idsOf, isFields, isOnUnlessOff, number, oneOf, text, whole } from '../reads.ts';
import type { GradedClass, Piece } from '../grades/graded-class.ts';
import type { Kept } from '../grades/grades.ts';
import { dayAt, madeFirst, pieceFrom, settingsOf } from '../grades/set-up.ts';

type Fields = Readonly<Record<string, Json>>;
type Put = Json | undefined;

const rowsIn = (put: Put): readonly Fields[] => (Array.isArray(put) ? put.filter(isFields) : []);
const competencyId = idOf<CompetencyId>();
const competencyIds = idsOf<CompetencyId>();

/** The page is one student's, whoever they are. */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the page never says which student it is of
export const THEM = 'them' as StudentId;

const SCORING = { points: 'points', complete: 'complete', dibels: 'reading' } as const;
const scoringOf = ({ score_mode: mode }: Fields): Piece['scoring'] =>
  mode === 'points' || mode === 'complete' || mode === 'dibels' ? SCORING[mode] : 'levels';

/* ── The class ── */

/** The page has each competency as a section of its course, and names work and marks by the tag in it. */
function competenciesOf(learning: Fields) {
  return rowsIn(learning['subjects']).flatMap(subject =>
    rowsIn(subject['sections']).flatMap(section => {
      const id = competencyId(section['id']);
      const tags = rowsIn(section['tags']).map(tag => text(tag['id']));
      const folder = idOf<FolderId>()(section['competency_group_id']);
      // Those in no course come under the class's own name.
      const course = subject['no_course'] === true ? null : idOf<CourseId>()(subject['id']);
      return id ? [{ id, tags, folder, course }] : [];
    }),
  );
}

function settingsIn(course: Fields, learning: Fields): ReturnType<typeof settingsOf> {
  const own = whole(learning['course']) ?? {};
  return settingsOf({
    grade: READ.grade(own['grade_level']),
    timeZone: READ.timeZone(own['timezone']),
    terms: rowsIn(own['reporting_terms']).map(({ ordinal, name, starts_on, ends_on }) => ({
      number: number(ordinal),
      name: text(name),
      starts: text(starts_on),
      ends: text(ends_on),
    })),
    gradingStyle: READ.gradingStyle(course['grading_system']),
    method: READ.method(own['calc_method']),
    decay: READ.decay(own['decay_weight']),
    recentLimit: READ.recentLimit(own['recent_score_limit']),
    foldersAsOne: READ.foldersAsOne(own['folders_count_as_one']),
    coursesEqual: READ.coursesEqual(own['courses_count_equally']),
    scale: READ.scale(course['grading_scale']),
    typeWeights: READ.typeWeights(own['category_weights']),
    roundPercent: READ.roundPercent(own['round_percent']),
  });
}

/* ── Its work ── */

type Named = (put: Put) => readonly CompetencyId[];

type RubricTold = Parameters<typeof pieceFrom>[0]['rubric'];

const rowsOf = (rubric: Fields, named: Named): NonNullable<RubricTold>['rows'] =>
  rowsIn(rubric['criteria']).map(row => ({
    key: text(row['id']),
    weight: amount(row['weight']),
    points: Object.fromEntries([1, 2, 3, 4].map(level => [level, amount(row[`level_${level}_value`]) ?? undefined])),
    competencies: named(row['tag_ids']),
  }));

const pieceOf = (work: Fields, rubrics: ReadonlyMap<string, RubricTold>, named: Named): Piece =>
  pieceFrom({
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- as in idOf (reads.ts); one with no id is left out below
    id: text(work['id']) as AssessmentId,
    date: text(work['date']),
    isDraft: false,
    scoring: scoringOf(work),
    outOf: amount(work['max_points']),
    dropped: number(work['quiz_dropped_points']),
    factor: number(work['weight']),
    category: idOf<CategoryId>()(work['category_id']),
    competencies: named(work['tag_ids']),
    rubric: rubrics.get(text(work['rubric_id'])) ?? null,
  });

/* ── What they were given ── */

const STATUS: Readonly<Record<string, string>> = { NS: 'missing', EXC: 'excused', LATE: 'late' };
const levelPut = ({ value, modifier }: Fields): Json => ({ level: number(value), sign: number(modifier) });

/** A returned grade as marks: a score, or a level on each row or competency, or one for the whole of it. */
function heldIn(put: Put, { scoring }: Pick<Piece, 'scoring'>, named: Named): readonly Held[] {
  const grade = whole(put);
  if (!grade) return [];
  const value = amount(grade['value']);
  if (scoring === 'points' || scoring === 'complete')
    return value === null ? [] : [{ part: 'score', put: { points: value, outOf: grade['out_of'] ?? null } }];
  const on = (parts: Put, about: (id: string) => Partial<Held>): readonly Held[] =>
    Object.entries(whole(parts) ?? {}).flatMap(([id, part]) =>
      isFields(part) && amount(part['value']) !== null ? [{ part: 'level', ...about(id), put: levelPut(part) }] : [],
    );
  return [
    ...on(grade['criteria'], id => {
      const criterion = idOf<CriterionId>()(id);
      return criterion ? { criterion } : {};
    }),
    ...on(grade['tags'], id => {
      const [competency] = named([id]);
      return competency ? { competency } : {};
    }),
    ...(value === null ? [] : [{ part: 'level' as const, put: levelPut(grade) }]),
  ];
}

/** Under Missing the page has no grade, only what the work is out of for them, when that is their own. */
function missedIn({ missing_out_of: outOf }: Fields): readonly Held[] {
  return amount(outOf) === null ? [] : [{ part: 'score', put: { points: null, outOf: outOf ?? null } }];
}

/** With `grade` as what it came back with. One sent under Missing, by mistake, is not theirs to see. */
function markOf(work: Fields, piece: Piece, named: Named, grade: Put): MarkState {
  const status = STATUS[text(work['status'])];
  return {
    parts: status ? { 'status/': { part: 'status', put: status } } : {},
    returned: { given: status === 'missing' ? missedIn(work) : heldIn(grade, piece, named) },
    firstDay: text(work['first_graded_on']),
  };
}

const NOTHING: MarkState = { parts: {}, returned: {} };

/* ── All of it ── */

/** `learning`: what My Learning needs. Without it, only each piece's own result can be worked out. */
interface Sent {
  readonly page: Fields;
  readonly learning: Fields | null;
  readonly named: Named;
}

function sentIn(put: Json): Sent {
  const page = whole(put) ?? {};
  const learning = page['show_my_learning'] === true ? whole(page['learning']) : null;
  const sections = new Map(competenciesOf(learning ?? {}).flatMap(({ id, tags }) => tags.map(tag => [tag, id])));
  return { page, learning, named: ids => [...new Set(competencyIds(ids).map(id => sections.get(id) ?? id))] };
}

function rubricsOf({ page, learning, named }: Sent): ReadonlyMap<string, RubricTold> {
  const wholes = whole(learning?.['rubric_tags']) ?? {};
  return new Map(
    rowsIn(page['rubrics']).map(rubric => {
      const id = text(rubric['id']);
      return [id, { rows: rowsOf(rubric, named), competencies: named(wholes[id]) }];
    }),
  );
}

const categoriesOf = (learning: Fields): GradedClass['categories'] =>
  rowsIn(learning['categories']).flatMap(({ id: put, weight, calc_mode: counting }) => {
    const id = idOf<CategoryId>()(put);
    return id ? [{ id, weight: number(weight), counting: oneOf('points', 'percent')(counting) }] : [];
  });

const foldersOf = (learning: Fields): GradedClass['folders'] =>
  rowsIn(learning['competency_groups']).flatMap(({ id: put, counts_as_one: isOne }) => {
    const id = idOf<FolderId>()(put);
    return id ? [{ id, isOne: isOnUnlessOff(isOne) }] : [];
  });

/** Vancouver's, for one this device can't read. */
function timeZoneOf({ learning }: Sent): string {
  const timeZone = READ.timeZone(whole(learning?.['course'])?.['timezone']);
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone }).resolvedOptions().timeZone;
  } catch {
    return READ.timeZone(null);
  }
}

/** The levels their teacher set by hand, each from its day where the class is. */
function setLevelIn(sent: Sent): Kept['setLevel'] {
  const levels = whole(sent.learning?.['section_overrides']) ?? {};
  return (_, competency) => {
    const set = whole(levels[competency]);
    const at = text(set?.['date']);
    return set && { level: number(set['level']), day: at && dayAt(at, timeZoneOf(sent)) };
  };
}

/** One student's page as the grade math is told of a class. */
export function classOnPage(put: Json) {
  const sent = sentIn(put);
  const { page, named } = sent;
  const [learning, rubrics] = [sent.learning ?? {}, rubricsOf(sent)];
  const work = rowsIn(page['assessments'])
    .filter(({ id }) => text(id))
    .map(told => ({ told, madeAt: text(told['created_at']) || null, piece: pieceOf(told, rubrics, named) }))
    .sort((one, other) => madeFirst({ ...one, id: one.piece.id }, { ...other, id: other.piece.id }));
  const told = new Map(work.map(({ told: its, piece }) => [piece.id, its]));
  /** What they have on a piece that came back with `grade`: its own, the one from before, or a first version's. */
  const given = (piece: Piece, grade: Put): MarkState => markOf(told.get(piece.id) ?? {}, piece, named, grade);
  const marks = new Map(
    work.map(({ told: { returned_at: isBack, grade }, piece }) => [piece.id, given(piece, isBack ? grade : null)]),
  );
  const of: GradedClass = {
    ...settingsIn(whole(page['course']) ?? {}, learning),
    today: dayAt(new Date().toISOString(), timeZoneOf(sent)),
    categories: categoriesOf(learning),
    folders: foldersOf(learning),
    competencies: competenciesOf(learning),
    work: work.map(({ piece }) => piece),
  };
  const kept: Kept = { mark: (_, id) => marks.get(id) ?? NOTHING, setLevel: setLevelIn(sent) };
  const showsFactored = new Set(
    work.flatMap(({ told, piece }) => (told['students_see_factored'] === true ? [piece.id] : [])),
  );
  return { of, kept, given, showsFactored, hasLearning: sent.learning !== null };
}
