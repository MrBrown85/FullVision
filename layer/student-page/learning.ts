// My Learning: what the page needs to work out a student's own grade as their teacher's screens do
// (database/functions/student-learning.sql). Of a level the teacher set by hand, the level and its day, never the reason.
import type { Json } from '../change.ts';
import type { CourseId } from '../ids.ts';
import type { PageOf } from './listed.ts';
import { rubricOf } from './grade.ts';

type Reply = Readonly<Record<string, Json>>;

/** A course's competencies as the page has them: each a section holding itself. Null: those in none, or in one since deleted. */
function sectionsIn({ parts, classId }: PageOf, course: CourseId | null): readonly Json[] {
  const courses = new Set(parts.things.list(classId, 'course').map(({ id }) => id));
  const folders = parts.things.list(classId, 'folder').map(({ id }) => id);
  return parts.things
    .list(classId, 'competency')
    .filter(each => (each.course && courses.has(each.course) ? each.course : null) === course)
    .map(({ id, heading, name, position, folder, code, words, iCan, bankId }) => ({
      id,
      name: heading ?? name,
      display_order: position,
      competency_group_id: folder && folders.includes(folder) ? folder : null,
      tags: [{ id, code, label: name, i_can_text: words, i_can_statements: iCan, bank_id: bankId, display_order: 0 }],
    }))
    .sort((one, other) => one.display_order - other.display_order || one.name.localeCompare(other.name));
}

function courseReply({ course }: PageOf): Reply {
  return {
    grading_system: course.gradingStyle,
    calc_method: course.method,
    decay_weight: course.decay,
    recent_score_limit: course.recentLimit,
    grading_scale: course.scale,
    category_weights: course.typeWeights,
    round_percent: course.roundPercent,
    level_order: course.levelOrder,
    timezone: course.timeZone,
    reporting_terms:
      course.terms?.map(({ number, name, starts, ends }) => ({
        ordinal: number,
        name,
        starts_on: starts,
        ends_on: ends,
      })) ?? null,
    folders_count_as_one: course.foldersAsOne,
    courses_count_equally: course.coursesEqual,
    grade_level: course.grade,
  };
}

const position = <T extends { readonly position: number; readonly name: string }>(all: readonly T[]): readonly T[] =>
  [...all].sort((one, other) => one.position - other.position || one.name.localeCompare(other.name));

export function learningOf(page: PageOf): Reply {
  const { parts, classId, student, course } = page;
  const rubrics = page.work.flatMap(work => rubricOf(page, work) ?? []);
  const tags = rubrics.map(({ id, competencies }) => [id, page.competencies(competencies)] as const);
  const levels = parts.things.list(classId, 'competency').flatMap(({ id }) => {
    const { level } = parts.progress.read(classId, { student, competency: id });
    return level ? [[id, { level: level.level, date: level.at }] as const] : [];
  });
  const loose = sectionsIn(page, null);
  return {
    course: courseReply(page),
    rubric_tags: Object.fromEntries(tags.filter(([, ids]) => ids.length)),
    categories: parts.things.list(classId, 'category').map(({ id, name, weight, position: place, counting }) => ({
      id,
      name,
      weight,
      display_order: place,
      calc_mode: counting,
    })),
    section_overrides: Object.fromEntries(levels),
    competency_groups: position(parts.things.list(classId, 'folder')).map(
      ({ id, name, colour, position: place, isOne }) => ({
        id,
        name,
        color: colour,
        display_order: place,
        counts_as_one: isOne,
      }),
    ),
    subjects: [
      ...position(parts.things.list(classId, 'course')).map(({ id, name, position: place }) => ({
        id,
        name,
        display_order: place,
        sections: sectionsIn(page, id),
      })),
      ...(loose.length
        ? [{ id: classId, name: course.name, display_order: 999, no_course: true, sections: loose }]
        : []),
    ],
  };
}
