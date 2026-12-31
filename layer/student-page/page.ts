// A student's page for one class, as the server's `page` route sends it (database/functions/student-page.sql): the class, its
// work and what was given back to this student.
import type { Json } from '../change.ts';
import type { Listed, Parts, Whose } from './listed.ts';
import { PageOf } from './listed.ts';
import { countsBy, gradeGiven, rubricOf } from './grade.ts';
import type { Rubric } from './grade.ts';
import { learningOf } from './learning.ts';

type Reply = Readonly<Record<string, Json>>;

/** The Ministry's seven, in its order. */
const CORE = [
  ['COM', 'Communicating'],
  ['COL', 'Collaborating'],
  ['CT', 'Creative Thinking'],
  ['CRT', 'Critical & Reflective Thinking'],
  ['PPI', 'Personal & Cultural Identity'],
  ['PAR', 'Personal Awareness & Responsibility'],
  ['SAR', 'Social Awareness & Responsibility'],
] as const;

const boxesOf = ({ boxes }: Rubric['rows'][number]): readonly Json[] =>
  [...boxes].sort((one, other) => one.level - other.level).map(({ id, level, label }) => ({ id, level, label }));

const rubricReply = (page: PageOf, rubric: Rubric): Reply => ({
  id: rubric.id,
  name: rubric.name,
  style: rubric.style,
  scale: rubric.levels && rubric.levels.map(({ sign, ...level }) => ({ ...level, mod: sign })),
  criteria: rubric.rows.map(row => ({
    id: row.id,
    name: row.name,
    weight: row.weight,
    tag_ids: page.competencies(row.competencies),
    checks: boxesOf(row),
    ...Object.fromEntries([1, 2, 3, 4, 5, 6].map(level => [`level_${level}_descriptor`, row.words[level] ?? null])),
    ...Object.fromEntries([1, 2, 3, 4].map(level => [`level_${level}_value`, row.points?.[level] ?? level])),
  })),
});

const TYPES: Readonly<Record<string, string>> = {
  'text/html': 'html',
  'text/plain': 'txt',
  'application/epub+zip': 'epub',
};
/** Handouts and links, once every file of each is stored. */
const handoutsOf = ({ parts, classId }: PageOf, { id: work }: Listed): readonly Json[] =>
  parts.handouts.on(classId, work).flatMap(({ id, kind, type, title, url, pages, isStored }) => {
    const as = kind === 'link' ? 'link' : (TYPES[type] ?? 'pdf');
    if (as !== 'link' && (!isStored || (as === 'pdf' && !pages.length))) return [];
    return [{ id, kind: as, title, url, page_count: as === 'pdf' ? pages.length : null }];
  });

/** What its type counts for in the grade, only where a percent would be true. */
function percentOf({ parts, classId, course }: PageOf, { category, scoring }: Listed): number | null {
  const all = parts.things.list(classId, 'category');
  const weight = all.find(({ id }) => id === category)?.weight;
  if (weight === undefined || scoring === 'reading') return null;
  const isWhole = all.reduce((sum, each) => sum + each.weight, 0) === 100;
  return weight === 0 || (course.gradingStyle !== 'proficiency' && isWhole) ? weight : null;
}

/** On work done together, the rows marked for this student alone. */
function rowsAlone(page: PageOf, work: Listed): Reply {
  const { parts, classId, student } = page;
  const isGrouped = parts.teams.on(classId, work.id).some(({ members }) => members.includes(student));
  const apart = Object.values(page.mark(work.id).parts).filter(({ part, put }) => part === 'separate' && put === true);
  const isApart = apart.some(({ criterion, competency }) => !criterion && !competency);
  if (work.scoring !== 'levels' || work.leftOut.includes(student) || !isGrouped || isApart) return {};
  const own = [...work.eachStudent, ...apart.flatMap(({ criterion, competency }) => criterion ?? competency ?? [])];
  const rows = (rubricOf(page, work)?.rows ?? []).flatMap(({ id, origin }) => (own.includes(origin) ? [id] : []));
  const mine = [...rows, ...page.competencies(own)].sort();
  return mine.length ? { row_owner: { mine } } : {};
}

const SCORING = { levels: 'proficiency', reading: 'dibels', points: 'points', complete: 'complete' } as const;

function workReply(page: PageOf, work: Listed, showsOverall: boolean): Reply {
  const { parts, classId } = page;
  const dropped = parts.work
    .questions(classId, work.id)
    .questions.filter(({ forEveryone }) => forEveryone === 'dropped');
  const named = (thing: 'unit' | 'category', of: string | null) =>
    parts.things.list(classId, thing).find(({ id }) => id === of) ?? null;
  const category = named('category', work.category);
  return {
    id: work.id,
    title: work.title,
    date: work.assigned || null,
    due_date: work.due,
    score_mode: SCORING[work.scoring],
    max_points: work.outOf,
    weight: work.factor,
    students_see_factored: work.showsFactored,
    quiz_dropped_points: dropped.length ? dropped.reduce((sum, { points }) => sum + points, 0) : null,
    rubric_id: rubricOf(page, work)?.id ?? null,
    created_at: work.madeAt,
    tag_ids: page.competencies(work.competencies),
    description: work.description || null,
    module_name: named('unit', work.unit)?.name ?? null,
    category_name: category?.name ?? null,
    category_percent: percentOf(page, work),
    core_competencies: CORE.filter(([id]) => work.core.includes(id)).map(([id, name]) => ({ id, name })),
    resources: handoutsOf(page, work),
    ...(showsOverall && { category_id: category?.id ?? null, ...countsBy(page, work) }),
    ...gradeGiven(page, work),
    ...rowsAlone(page, work),
  };
}

/** `learning`: with My Learning, whether or not the class shows it. Null: the class or the student is not here. */
export function pageReply(parts: Parts, whose: Whose, learning?: 'learning') {
  const page = PageOf.open(parts, whose);
  const student = parts.students.list(whose.classId).find(({ id }) => id === whose.student);
  if (!page || !student) return null;
  const { course, classId } = page;
  const showsOverall = Boolean(learning) || (student.showOverall ?? course.showOverall);
  const rubrics = new Map(page.work.flatMap(work => rubricOf(page, work) ?? []).map(each => [each.id, each]));
  const competencies = parts.things.list(classId, 'competency');
  return {
    ok: true,
    v: 1,
    student: { enrollment_id: student.id, first_name: student.preferred.trim() || student.firstName },
    course: {
      name: course.name,
      block: course.block,
      grading_system: course.gradingStyle,
      grading_scale: course.scale,
      level_order: course.levelOrder,
      round_percent: course.roundPercent,
    },
    tags: Object.fromEntries(competencies.map(({ id, name, code, iCan }) => [id, { label: name, code, i_can: iCan }])),
    rubrics: [...rubrics.values()]
      .sort((one, other) => (one.id < other.id ? -1 : 1))
      .map(each => rubricReply(page, each)),
    assessments: page.work.map(work => workReply(page, work, showsOverall)),
    ...(showsOverall && { show_my_learning: true, learning: learningOf(page) }),
  };
}
