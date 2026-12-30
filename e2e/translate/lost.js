// What a test put in the class, or took out, that isn't so once it was planted. The test would run on something other than it asked
// for, so page.js fails it. What is excused here on purpose is written on the test's own record ("not carried").
import { fieldsIn } from './small.js';

/** What the page keeps for itself under these names, in either layer, and the old app's note of the copy it kept here. */
export const NOT_A_CLASS = /^gb-(demo|owner|data-wiped|report-zoom|nav|sidebar|bundle-meta)/;

/** What the old app worked out for itself (from a quiz's answers too), the moments it wrote things at, and where it kept a
    picture. A hand-in comes in here at the moment it is planted, whenever the test says it was sent. A test that looks for one of
    these fails by itself. Those that could matter to what a test proves are written on its own record as "not carried". */
const ITS_OWN =
  /^(created|created_at|modified|updated_at|sent_at|saved_at|posted_at|returned_at|rev|given_rev|sortName|id|shortName|path|thumb_path|thumb_bytes|chars|start|grades_visible|quizAssessing|quizDroppedPoints|_\w+)$/;
/** Kept by the old app and read by none of the new one's pages: what was rated on a report before its habits, a kind of work before
    its categories, and a student's email. When a student joined, and who they are in
    every class, is the server's own to say, and a follow-up's day is
    when it was added. A competency that is a section by itself has the section's name, and a note's work its own title. */
const RETIRED =
  /^gb-(?:term-ratings-.+\.dims|(?:assessments|scores)-.+\.type|students-.+\.(?:email|enrolledDate|personId)|learningmap-.+\.family|quizzes-.+\.seeded|learningmap-.+\.([^.]+)\.tags\.\1\.name|quick-obs-.+\.(?:followUps\.[^.]+\.date|assignmentContext\.assessmentTitle))$/;
/** A copy of the whole of Science 8 to stand beside it comes without its students' work and what is said to its families. */
const LEFT_BEHIND =
  /^gb-(?:bulletins|student-|quiz-(?:tries|written|extras|pictures)|questionnaires|responses|teams|core-self|grade-returns)/;
/** Names alone, and stamps no page shows. */
const ONLY_NAMES =
  /^(id|created|modified|updated_at|sortName|shortName|path|thumb_path|thumb_bytes|chars|start|rev|given_rev|_\w+)$/;
const isNone = put =>
  put === undefined ||
  put === null ||
  put === '' ||
  put === false ||
  (typeof put === 'object' && Object.entries(put).every(([name, each]) => ITS_OWN.test(name) || isNone(each)));
/** What a field that isn't there reads as. */
const UNSAID = {
  mod: 0,
  uses: 0,
  after_due: 'keep',
  students_see_markup: true,
  recording_minutes_per: 'all',
  self_groups: 'no',
  group_work: 'group',
};
/** What a test changed, taking away counted, that isn't so once it was planted. This can't carry it, and the test would run
    on something other than it asked for. */
function lost(before, wanted, got, { points, silent, now }, path = []) {
  const name = path.join('.');
  const excused = () => {
    if (!ONLY_NAMES.test(path.at(-1)) && !isNone(wanted) && JSON.stringify(wanted) !== JSON.stringify(got))
      silent.add(name.replace(/(?<=\.)[^.]+(?=\.)/g, '*'));
    return [];
  };
  // When a note was written: to the second, and no further back than a change can wait (layer/demo/server.ts, OLDEST). One from
  // later than the page's own clock is from now.
  const age = now - Date.parse(wanted);
  if (/^gb-quick-obs-.+\.created$/.test(name) && before !== wanted && age <= 0) return excused();
  if (/^gb-quick-obs-.+\.created$/.test(name) && before !== wanted && age > 0 && age < 170 * 86_400_000)
    return Math.abs(Date.parse(got) - Date.parse(wanted)) < 2000 ? [] : [`${name}: ${wanted} is ${got}`];
  if (JSON.stringify(before) === JSON.stringify(wanted)) return [];
  if (ITS_OWN.test(path.at(-1)) || RETIRED.test(name)) return excused();
  // A list with no order said is in its own.
  if (path.at(-1) === 'displayOrder' && wanted === undefined) return excused();
  // A note says which work it is about by the work's id. One with only a title comes without it.
  if (path.at(-1) === 'assignmentContext' && wanted && !wanted.assessmentId) return excused();
  if (typeof wanted === 'object' && wanted !== null && typeof got === 'object' && got !== null) {
    // A score goes by what it is on: its id is the old app's own. One in points is on the whole of the work.
    // A section goes by its one competency, which is all the live layer has of it.
    const nameOf = each => {
      if (each?.tags?.length === 1) return each.tags[0].id;
      if (!each?.assessmentId || each.tagId === undefined) return each?.id;
      return `${each.assessmentId}/${points.has(each.assessmentId) ? 'whole' : each.tagId}`;
    };
    // A level of 0 is a row with none, there only for the comment on the whole of the work. Where another row of that work has a
    // level the comment is on that one too, and else it goes by the work: today's layer keeps it under no row.
    const hasNone = each =>
      each?.tagId !== undefined &&
      !points.has(each.assessmentId) &&
      !(each.score || each.critNote || each.critBeyond || each.reportNote);
    const byId = list => {
      if (!Array.isArray(list) || !list.every(nameOf)) return list;
      const rated = new Set(list.filter(each => !hasNone(each)).map(({ assessmentId }) => assessmentId));
      return Object.fromEntries(
        list
          .filter(each => !hasNone(each) || (each.note && !rated.has(each.assessmentId)))
          .map(each => [hasNone(each) ? `${each.assessmentId}/comment` : nameOf(each), each]),
      );
    };
    const [had, put, is] = [before, wanted, got].map(byId);
    const all = new Set([...(typeof had === 'object' && had ? Object.keys(had) : []), ...Object.keys(put)]);
    return [...all].flatMap(key =>
      (key === 'tagId' && (points.has(wanted.assessmentId) || hasNone(wanted))) ||
      (key === 'maxPoints' && (wanted.scoreMode === 'complete' || !wanted.maxPoints))
        ? []
        : lost(had?.[key], put[key], is[key], { points, silent, now }, [...path, key]),
    );
  }
  const [asked, there] = [wanted, got].map(put => JSON.stringify(isNone(put) ? (UNSAID[path.at(-1)] ?? null) : put));
  return asked === there ? [] : [`${name}: ${asked.slice(0, 80)} is ${there.slice(0, 80)}`];
}
/** @param {number} now the page's clock */
export const notCarried = (before, after, kept, silent = new Set(), now = Date.now()) =>
  [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter(name => before[name] !== after[name] && !NOT_A_CLASS.test(name) && name !== 'gb-config')
    .filter(name => {
      const its = name.replace(/-[^-]+$/, '-sci8');
      const isLeft = name !== its && LEFT_BEHIND.test(name) && after[name] === after[its];
      if (isLeft) silent.add(`${name}, of a copied class`);
      return !isLeft;
    })
    .flatMap(name => {
      const works = fieldsIn(after[name.replace(/^gb-scores-/, 'gb-assessments-')], []);
      const points = new Set(
        Array.isArray(works)
          ? works.filter(({ scoreMode }) => /points|complete/.test(scoreMode)).map(({ id }) => id)
          : [],
      );
      const [had, wanted, got] = [before, after, kept].map(all => fieldsIn(all[name], null));
      // A piece of work names only competencies its class has.
      if (name.startsWith('gb-assessments-')) {
        const map = fieldsIn(after[name.replace('gb-assessments-', 'gb-learningmap-')], null);
        const known = new Set(
          (map?.sections ?? []).flatMap(({ id, tags }) => [id, ...(tags ?? []).map(tag => tag.id)]),
        );
        for (const all of [had, wanted, got])
          for (const each of Array.isArray(all) ? all : [])
            if (each?.tagIds) {
              if (all === wanted && each.tagIds.some(id => !known.has(id)))
                silent.add(`${name}.*.tagIds the class hasn’t`);
              each.tagIds = each.tagIds.filter(id => known.has(id));
            }
      }
      return lost(had, wanted, got, { points, silent, now }, [name]);
    });
