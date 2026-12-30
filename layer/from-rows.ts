// A class as today's database keeps it, a table at a time, as the changes that make it here. A backup today's app made is
// read this way, and so is the sample class. What no screen shows any more is left behind.
import type { Edit, Json, MarkEdit } from './change.ts';
import type { AssessmentId, ClassId, CompetencyId, StudentId } from './ids.ts';
import { idOfNote } from './new-ids.ts';
import { progressIdOf } from './progress.ts';
import { isFields, list, number, text } from './reads.ts';
import type { Put } from './reads.ts';
import { reportIdOf } from './reports.ts';
import { withFirstName } from './students.ts';
import { editsOf } from './things.ts';
import type { ThingName } from './fields.ts';

export type Row = Readonly<Record<string, Json | undefined>>;
/** By table: `assessments`, `tag_scores`. One left out has no rows. */
export type Rows = Readonly<Record<string, readonly Row[] | undefined>>;

interface About {
  readonly classId: ClassId;
  readonly newId: () => string;
  /** Someone the teacher has already, for a row of `students`. Null: someone new. */
  readonly personOf: (row: Row) => string | null;
  /** The day a moment was, where the class is. */
  readonly dayOf: (moment: string) => string;
  /** For what is kept with no time of its own. */
  readonly now: string;
}

const orNull = (put: Put): Json => (put === undefined || put === '' ? null : put);
const day = (put: Put): string => text(put).slice(0, 10);
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a row's own id, of the kind its table keeps
const as = <T extends string>(put: Put): T => text(put) as T;

/** Those of one table that are about the same thing, by its id. */
function by(rows: readonly Row[] | undefined, key: string): (id: Put) => readonly Row[] {
  const found = new Map<Put, Row[]>();
  for (const row of rows ?? []) found.set(row[key], [...(found.get(row[key]) ?? []), row]);
  return id => found.get(id) ?? [];
}
const idsIn = (rows: readonly Row[], key: string): Json => rows.map(row => text(row[key]));

const make = (thing: ThingName, id: Put, fields: Row): readonly Edit[] =>
  editsOf(thing, text(id), { here: true, ...fields });

/* ── The class ── */

const termOf = (put: Json): readonly Json[] =>
  isFields(put)
    ? [
        {
          number: number(put['ordinal']),
          name: text(put['label']),
          starts: day(put['starts_on']),
          ends: day(put['ends_on']),
        },
      ]
    : [];

function classEdits(rows: Rows, classId: ClassId): readonly Edit[] {
  const own = rows['courses']?.[0] ?? {};
  const terms = own['reporting_terms'];
  return make('class', classId, {
    name: text(own['name']),
    grade: orNull(own['grade_level']),
    block: orNull(own['block']),
    description: orNull(own['description']),
    lateWork: orNull(own['late_work_policy']),
    colour: orNull(own['color']),
    timeZone: text(own['timezone']) || 'America/Vancouver',
    courses: list(own['curriculum_tags']),
    tags: (rows['custom_tags'] ?? []).map(({ label }) => text(label)),
    terms: Array.isArray(terms) ? terms.flatMap(termOf) : null,
    gradingStyle: text(own['grading_system']) || 'proficiency',
    method: text(own['calc_method']) || 'average',
    decay: orNull(own['decay_weight']),
    recentLimit: orNull(own['recent_score_limit']),
    levelOrder: text(own['level_order']) || 'desc',
    foldersAsOne: own['folders_count_as_one'] !== false,
    coursesEqual: own['courses_count_equally'] === true,
    scale: orNull(own['grading_scale']),
    typeWeights: orNull(own['category_weights']),
    roundPercent: orNull(own['round_percent']),
    returns: orNull(own['return_grades']),
    reportSetup: orNull(rows['report_configs']?.[0]?.['blocks_config']),
  });
}

/** A section and its first competency are one here. Any more it had are competencies of their own under its name. */
function mapEdits(rows: Rows): readonly Edit[] {
  const tagsOf = by(rows['tags'], 'section_id');
  const placed = (thing: ThingName, table: string, more: (row: Row) => Row = () => ({})) =>
    (rows[table] ?? []).flatMap(row => {
      const { id, name, color, display_order: position } = row;
      return make(thing, id, { name: text(name), colour: orNull(color), position: number(position), ...more(row) });
    });
  return [
    ...placed('course', 'subjects'),
    ...placed('folder', 'competency_groups', ({ counts_as_one: isOne }) => ({ isOne: isOne !== false })),
    ...placed('unit', 'modules'),
    ...(rows['sections'] ?? []).flatMap(section =>
      tagsOf(section['id']).flatMap(tag =>
        make('competency', tag['id'], {
          name: text(tag['label']),
          code: orNull(tag['code']),
          words: orNull(tag['i_can_text']),
          source: orNull(tag['source_text']),
          iCan: list(tag['i_can_statements']),
          heading: orNull(section['name']),
          bankId: orNull(tag['bank_id']),
          colour: orNull(section['color']),
          course: orNull(section['subject_id']),
          folder: orNull(section['competency_group_id']),
          position: number(section['display_order']),
        }),
      ),
    ),
  ];
}

const categoryEdits = (rows: Rows): readonly Edit[] =>
  (rows['categories'] ?? []).flatMap(row =>
    make('category', row['id'], {
      name: text(row['name']),
      weight: number(row['weight']),
      counting: text(row['calc_mode']) || 'points',
      position: number(row['display_order']),
    }),
  );

/* ── Rubrics ── */

const ownLevel = (put: Json): Json =>
  isFields(put) ? { k: put['k'], name: put['name'], level: put['level'], sign: number(put['mod']) } : null;

function criterionEdits(rows: Rows, row: Row, isOwn: boolean): readonly Edit[] {
  const checks = by(rows['criterion_checks'], 'criterion_id')(row['id']);
  const said = [1, 2, 3, 4, 5, 6].flatMap(level => {
    const words = text(row[`level_${level}_descriptor`]);
    return words ? [[String(level), words] as const] : [];
  });
  const worth = [1, 2, 3, 4].map(level => [String(level), number(row[`level_${level}_value`])] as const);
  const isUsual = worth.every(([level, points]) => Number(level) === points);
  return [
    ...make('criterion', row['id'], {
      rubric: text(row['rubric_id']),
      name: text(row['name']),
      words: Object.fromEntries(said),
      points: isUsual || isOwn ? null : Object.fromEntries(worth),
      weight: row['weight'] ?? 1,
      competencies: idsIn(by(rows['criterion_tags'], 'criterion_id')(row['id']), 'tag_id'),
      comments: row['comments'] ?? [],
      isEach: row['grade_individually'] === true,
      position: number(row['display_order']),
    }),
    ...checks.flatMap(({ id, level, label, display_order: position }) =>
      make('checkbox', id, {
        criterion: text(row['id']),
        level: number(level),
        label: text(label),
        position: number(position),
      }),
    ),
  ];
}

function rubricEdits(rows: Rows): readonly Edit[] {
  const criteriaOf = by(rows['criteria'], 'rubric_id');
  const tagsOf = by(rows['rubric_tags'], 'rubric_id');
  return (rows['rubrics'] ?? []).flatMap((row, position) => {
    const { id, name, style, scale, overall_comments: comments } = row;
    const levels = Array.isArray(scale) ? scale.map(ownLevel) : null;
    return [
      ...make('rubric', id, {
        name: text(name),
        style: text(style) || 'standard',
        levels,
        competencies: idsIn(tagsOf(id), 'tag_id'),
        comments: list(comments),
        position,
      }),
      ...criteriaOf(id).flatMap(criterion => criterionEdits(rows, criterion, levels !== null)),
    ];
  });
}

/* ── Students ── */

function studentEdits(rows: Rows, { personOf }: About): readonly Edit[] {
  const people = new Map((rows['students'] ?? []).map(row => [row['id'], row]));
  const notes = new Map((rows['notes'] ?? []).map(({ enrollment_id: id, body }) => [id, body]));
  return (rows['enrollments'] ?? []).flatMap((row, at) => {
    const who = people.get(row['student_id']) ?? {};
    const known = personOf(who);
    const named = withFirstName({
      firstName: text(who['first_name']),
      lastName: text(who['last_name']),
      preferred: text(who['preferred_name']),
      pronouns: text(who['pronouns']),
      schoolNumber: text(who['student_number']),
      born: orNull(who['date_of_birth']),
    });
    return [
      ...(known ? [] : make('person', row['student_id'], named)), // someone they have already keeps the name they have
      ...make('student', row['id'], {
        person: known ?? text(row['student_id']),
        position: number(row['roster_position'] ?? at),
        designations: list(row['designations']),
        isFlagged: row['is_flagged'] === true,
        note: text(notes.get(row['id'])),
      }),
    ];
  });
}

/* ── Assignments ── */

const SCORING: Readonly<Record<string, string>> = { points: 'points', complete: 'complete', dibels: 'reading' };
const WAYS: Readonly<Record<string, string>> = { pairs: 'pair', groups: 'group' };
const setupOf = ({ collab_config: put }: Row) => (isFields(put) ? put : {});

function workEdits(rows: Rows): readonly Edit[] {
  const tagsOf = by(rows['assessment_tags'], 'assessment_id');
  return (rows['assessments'] ?? []).flatMap(row => {
    const setup = setupOf(row);
    const way = WAYS[text(row['collab_mode'])] ?? 'alone';
    const groups = way === 'pair' ? setup['pairs'] : setup['groups'];
    return make('assessment', row['id'], {
      title: text(row['title']),
      description: text(row['description']),
      category: orNull(row['category_id']),
      unit: orNull(row['module_id']),
      assigned: day(row['date_assigned']),
      due: day(row['due_date']) || null,
      isDraft: row['is_draft'] === true,
      position: number(row['display_order']),
      scoring: SCORING[text(row['score_mode'])] ?? 'levels',
      outOf: orNull(row['max_points']),
      rubric: orNull(row['rubric_id']),
      competencies: idsIn(tagsOf(row['id']), 'tag_id'),
      core: list(row['core_competency_ids']),
      kind: text(row['evidence_type']),
      factor: row['weight'] ?? 1,
      way,
      groups: way !== 'alone' && Array.isArray(groups) ? groups : [],
      groupCount: orNull(setup['groupCount']),
      leftOut: list(setup['excludedStudents']),
      eachStudent: list(setup['eachStudent']),
    });
  });
}

/* ── Marks ── */

const STATUSES: Readonly<Record<string, string>> = { NS: 'missing', EXC: 'excused', LATE: 'late' };
type Held = Omit<MarkEdit, 'student' | 'work'>;

function heldOn(row: Row, scoring: string): readonly Held[] {
  const { value = null, modifier, status, comment, report_note: note, out_of: outOf } = row;
  const isPoints = scoring === 'points' || scoring === 'complete';
  const score = scoring === 'complete' ? { complete: number(value) > 0 } : { points: value, outOf: outOf ?? null };
  return [
    ...(value !== null && isPoints ? [{ part: 'score' as const, put: score }] : []),
    ...(value !== null && !isPoints ? [{ part: 'level' as const, put: levelIn(value, modifier) }] : []),
    ...(STATUSES[text(status)] ? [{ part: 'status' as const, put: STATUSES[text(status)] ?? null }] : []),
    ...(text(comment) ? [{ part: 'comment' as const, put: text(comment) }] : []),
    ...(text(note) ? [{ part: 'note' as const, put: text(note) }] : []),
  ];
}
const levelIn = (value: Put, sign: Put): Json => ({ level: number(value), sign: number(sign) });

/** A level on a row, and what was written on it. */
function onRow(row: Row, about: Pick<Held, 'criterion' | 'competency'>): readonly Held[] {
  const { value, modifier, comment, beyond, own_comment: own } = row;
  const said = [['line', comment] as const, ['beyond', beyond] as const, ['own', own] as const];
  return [
    ...(value ? [{ part: 'level' as const, ...about, put: levelIn(value, modifier) }] : []),
    ...said.flatMap(([part, words]) => (text(words) ? [{ part, ...about, put: text(words) }] : [])),
  ];
}

/** Those graded apart from their group, on the whole work or on some rows of it. */
function apartIn(rows: Rows): readonly MarkEdit[] {
  const criteria = new Set((rows['criteria'] ?? []).map(({ id }) => id));
  return (rows['assessments'] ?? []).flatMap(row => {
    const { gradedSeparately, apart = null } = setupOf(row);
    const work = as<AssessmentId>(row['id']);
    const alone = (id: string) => ({ student: as<StudentId>(id), work, part: 'separate' as const, put: true });
    return [
      ...list(gradedSeparately).map(alone),
      ...Object.entries(isFields(apart) ? apart : {}).flatMap(([id, each]) =>
        list(each).map(key => ({ ...alone(id), ...(criteria.has(key) ? { criterion: key } : { competency: key }) })),
      ),
    ];
  });
}

function markEdits(rows: Rows): readonly MarkEdit[] {
  const scorings = new Map((rows['assessments'] ?? []).map(row => [row['id'], text(row['score_mode'])]));
  const all = (table: string, held: (row: Row) => readonly Held[]): readonly MarkEdit[] =>
    (rows[table] ?? []).flatMap(row => {
      const cell = { student: as<StudentId>(row['enrollment_id']), work: as<AssessmentId>(row['assessment_id']) };
      return held(row).map(each => ({ ...cell, ...each }));
    });
  return [
    ...all('scores', row => heldOn(row, scorings.get(row['assessment_id']) ?? '')),
    ...all('tag_scores', row => onRow(row, { competency: text(row['tag_id']) })),
    ...all('rubric_scores', row => onRow(row, { criterion: text(row['criterion_id']) })),
    ...all('rubric_check_scores', row => [{ part: 'tick', checkbox: text(row['check_id']), put: true }]),
    ...apartIn(rows),
  ];
}

/* ── What was written about each student ── */

function progressEdits(rows: Rows, now: string): readonly Edit[] {
  const tagsOf = by(rows['tags'], 'section_id');
  const each = (table: string, fields: (row: Row, at: string) => Row): readonly Edit[] =>
    (rows[table] ?? []).flatMap(row => {
      const [tag] = tagsOf(row['section_id']);
      if (!tag) return [];
      const place = { student: as<StudentId>(row['enrollment_id']), competency: as<CompetencyId>(tag['id']) };
      return make('progress', progressIdOf(place), { ...place, ...fields(row, text(row['created_at']) || now) });
    });
  return [
    ...each('goals', ({ body }, at) => ({ goal: { words: text(body), at } })),
    ...each('reflections', ({ body, confidence = null }, at) => ({ said: { words: text(body), confidence, at } })),
    ...each('section_overrides', ({ level, reason }, at) => ({
      level: { level: number(level), reason: text(reason) || '—', at }, // the database keeps none without one
    })),
  ];
}

function observationEdits(rows: Rows, { newId, dayOf, now }: About): readonly Edit[] {
  const all = rows['observations'] ?? [];
  const followUpsOf = by(all, 'follow_up_of');
  return all
    .filter(row => !row['follow_up_of'])
    .flatMap(row =>
      list(row['enrollment_ids']).flatMap((student, at) => {
        const id = idOfNote(row, student);
        return [
          ...make('observation', id, {
            student,
            words: text(row['body']),
            type: orNull(row['sentiment']),
            context: orNull(row['context_type']),
            tags: list(row['dims']),
            day: dayOf(text(row['created_at']) || now),
            work: orNull(row['assessment_id']),
            competency: list(row['tag_ids'])[0] ?? null,
          }),
          ...followUpsOf(row['id']).flatMap(follow =>
            make('followup', at ? newId() : follow['id'], {
              observation: id,
              kind: orNull(follow['follow_up_kind']),
              words: text(follow['body']),
            }),
          ),
        ];
      }),
    );
}

function reportEdits(rows: Rows, plain: (saved: string) => string): readonly Edit[] {
  const noteOf = by(rows['observations'], 'id');
  return (rows['term_ratings'] ?? []).flatMap(row => {
    const place = { student: as<StudentId>(row['enrollment_id']), report: number(row['term']) };
    const words = plain(text(row['narrative_html']));
    const at = text(row['approved_at']);
    return make('report', reportIdOf(place), {
      ...place,
      words,
      approved: at ? { at, words } : null,
      record: orNull(row['draft_meta']),
      basis: text(row['reporting_basis']) || 'grade',
      deadline: orNull(row['ie_deadline']),
      absences: orNull(row['absences']),
      lates: orNull(row['lates']),
      piece: list(row['mention_assessment_ids'])[0] ?? null,
      quotes: list(row['mention_observation_ids'])
        .flatMap(noteOf)
        .map(note => idOfNote(note, place.student)),
      ...(isFields(row['habits']) && row['habits']),
    });
  });
}

/** `plain`: a comment saved as HTML long ago, as its words. */
export const editsFromRows = (rows: Rows, about: About, plain: (saved: string) => string): readonly Edit[] => [
  ...classEdits(rows, about.classId),
  ...categoryEdits(rows),
  ...mapEdits(rows),
  ...rubricEdits(rows),
  ...studentEdits(rows, about),
  ...workEdits(rows),
  ...markEdits(rows),
  ...progressEdits(rows, about.now),
  ...observationEdits(rows, about),
  ...reportEdits(rows, plain),
];
