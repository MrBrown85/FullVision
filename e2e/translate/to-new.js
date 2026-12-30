// Today's stored class (its gb- names in localStorage) as the new data layer keeps it: every field of every thing, and every part
// of every mark, each under a name of its own. Only what a test changed is sent, so what this doesn't know stays as it was.
import { randomUUID } from 'node:crypto';
import { editsFromRows } from '../../layer/from-rows.ts';
import { partKey } from '../../layer/change.ts';
import { reportIdOf } from '../../layer/reports.ts';
import { slotId } from '../../layer/slot.ts';
import { fieldsIn, isSame } from './small.js';
import { quizzesInto } from './quizzes.js';
import { workInto } from './to-new-work.js';

/** The place that holds what is a teacher's own. A signed-in teacher's goes by their id (door/open.ts, placeOf). */
const DEMO = 'demo';
const SCIENCE = {
  name: 'Science 8',
  block: 'A',
  levelOrder: 'asc',
  gradingSystem: 'proficiency',
  calcMethod: 'average',
  decayWeight: 0.65,
  curriculumTags: ['SCI8'],
};
/** What a backup's reader asks today's app of an assessment (shared/data-assessments.ts), which isn't here in Node. */
const WAYS = { pair: 'pairs', pairs: 'pairs', group: 'groups', groups: 'groups' };
globalThis._canonicalCollabModeFromAssessment ??= each => WAYS[each?.collaboration] ?? 'none';
globalThis._collabConfigFromAssessment ??= each => {
  const { pairs, groups, excludedStudents, groupCount, gradedSeparately, eachStudent, apart } = each;
  return { pairs, groups, excludedStudents, groupCount, gradedSeparately, eachStudent, apart };
};
const PERIODS = { boy: 'start', moy: 'middle', eoy: 'end' };
const TAKES = { takes_photos: 'photos', takes_writing: 'writing', takes_recording: 'recording', takes_link: 'link' };
const ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const dayOf = moment =>
  moment.length === 10
    ? moment
    : new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Vancouver' }).format(new Date(moment));
const nonNull = fields => Object.fromEntries(Object.entries(fields).filter(([, put]) => put !== undefined));

/** What the backup's own reader makes of a class, every id as today has it. */
function rowsOf(file, planRestore) {
  const { payload, ids } = planRestore(file, { name: file.courseInfo.name });
  const was = new Map(Object.entries(ids).map(([old, made]) => [made, old]));
  const rows = JSON.parse(JSON.stringify(payload).replaceAll(ID, id => was.get(id) ?? id));
  rows.assessments ??= [];
  rows.enrollments ??= [];
  for (const row of rows.students ?? [])
    row.id = `${rows.enrollments.find(each => each.student_id === row.id).id}-person`;
  for (const each of rows.enrollments) each.student_id = `${each.id}-person`;
  const drafts = new Map(file.assessments.map(each => [each.id, each.isDraft === true]));
  for (const row of rows.assessments) row.is_draft = drafts.get(row.id) ?? false;
  return rows;
}

/** @param {Record<string, string>} kept @param {string} cls @returns {Map<string, { edit: object, put: unknown }>} */
export function newFrom(kept, cls, planRestore, isDemo = true) {
  const all = new Map();
  const read = (name, none) => fieldsIn(kept[`gb-${name}`], none);
  const ours = (name, none = {}) => read(`${name}-${cls}`, none);
  const thing = (kind, id, fields) => {
    for (const [part, put] of Object.entries(nonNull({ here: true, ...fields })))
      all.set(`${kind}/${id}/${part}`, { edit: { thing: kind, id, part }, put });
  };
  const mark = ({ put, ...about }) => all.set(`${about.student}/${about.work}/${partKey(about)}`, { edit: about, put });
  const courses = read('courses', {});
  // Science 8 is not in the list until something of the class itself is changed.
  const info = courses[cls] ?? (isDemo && cls === 'sci8' && !Object.keys(courses).length ? SCIENCE : null);
  if (!info) return all;

  const [students, assessments, config, work] = [
    ours('students', []),
    ours('assessments', []),
    ours('courseconfig', ours('courseConfigs')),
    ours('student-work'),
  ];
  const file = {
    course: cls,
    courseInfo: info,
    students,
    assessments,
    config,
    categories: ours('categories', []),
    scores: ours('scores'),
    learningMap: ours('learningmap', ours('learningMaps', { subjects: [], sections: [] })),
    modules: ours('modules', []),
    rubrics: ours('rubrics', []),
    rubricChecks: ours('rubric-checks'),
    statuses: ours('statuses'),
    observations: ours('quick-obs', ours('observations')),
    termRatings: ours('term-ratings', ours('termRatings')),
    reportConfig: ours('report-config', ours('reportConfig', null)),
    notes: ours('notes'),
    goals: ours('goals'),
    reflections: ours('reflections'),
    overrides: ours('overrides'),
    flags: ours('flags'),
    customTags: ours('custom-tags', ours('customTags', [])),
  };
  const about = { classId: cls, newId: randomUUID, personOf: () => null, dayOf, now: '2026-01-01T00:00:00.000Z' };
  for (const edit of editsFromRows(rowsOf(file, planRestore), about, words => words)) {
    if ('thing' in edit)
      all.set(`${edit.thing}/${edit.id}/${edit.part}`, {
        edit: { thing: edit.thing, id: edit.id, part: edit.part },
        put: edit.put,
      });
    else mark(edit);
  }
  thing('class', cls, {
    isArchived: info.archived === true,
    timeZone: info.timezone ?? 'America/Vancouver',
    levelOrder: config.levelOrder ?? file.courseInfo.levelOrder ?? 'desc',
    studentPage: config.student_page_enabled === true,
    returns: config.return_grades ?? null,
    reflect: config.reflect_on_feedback === true,
    showOverall: config.show_my_learning === true,
    sendWork: work.course?.send_work === true,
    cardsWorkUntil: config.cards_work_until,
    keepPhotos: config.keep_photos_until,
  });
  // A backup has only when a note was written. One written up later says the day it was noticed too.
  for (const { id, date } of Object.values(file.observations ?? {}).flat()) {
    const day = all.get(`observation/${id}/day`);
    if (day && date) day.put = date;
  }
  for (const each of students)
    thing('student', each.id, {
      showOverall: each.show_overall_grade ?? null,
      pagePaused: Boolean(each.page_paused_at),
    });
  assessments.forEach(each => {
    thing('assessment', each.id, {
      assigned: each.date || null,
      position: each.display_order ?? 0,
      isDraft: each.isDraft === true,
      description: each.description ?? each.notes ?? '',
      copyGroup: each.copyGroup ?? null,
    });
    for (const [student, day] of Object.entries(each.quizLater ?? {}))
      mark({ student, work: each.id, part: 'writeOn', put: day });
  });
  for (const { id, copyGroup } of file.rubrics) thing('rubric', id, { copyGroup: copyGroup ?? null });
  for (const [cell, by] of Object.entries(ours('dibels'))) {
    const [student, assessment] = cell.split(':');
    for (const [period, { orfWrc, orfErrors, mazeCorrect, mazeIncorrect }] of Object.entries(by))
      mark({
        student,
        work: assessment,
        part: 'reading',
        period: PERIODS[period],
        put: [orfWrc, orfErrors, mazeCorrect, mazeIncorrect].map(count => count ?? null),
      });
  }
  for (const each of work.assessments ?? []) {
    const takes =
      each.students_send === 'nothing' ? [] : Object.entries(TAKES).flatMap(([own, name]) => (each[own] ? [name] : []));
    if (each.students_send === 'photos_files') takes.push('files');
    if (all.has(`assessment/${each.id}/here`))
      thing('assessment', each.id, {
        takes,
        afterDue: each.after_due ?? 'keep',
        acceptUntil: each.accept_until ?? null,
        groupWork: each.group_work,
        showsMarkup: each.students_see_markup !== false,
        recordingMinutes: each.recording_minutes ?? null,
        recordingPer: each.recording_minutes_per ?? 'all',
        selfGroups: each.self_groups ?? 'no',
        selfGroupMax: each.self_group_max ?? null,
      });
  }
  workInto(ours, thing, mark);
  quizzesInto(ours, thing);
  for (const [student, terms] of Object.entries(ours('term-ratings', ours('termRatings'))))
    for (const [term, rating] of Object.entries(terms)) {
      const report = Number(/^term-(\d)$/.exec(term)?.[1]);
      if (report)
        thing('report', reportIdOf({ student, report }), {
          student,
          report,
          // Restoring a backup leaves these out, and a report with nothing else in it.
          words: rating.narrative ?? '',
          basis: rating.reportingBasis ?? 'grade',
          absences: rating.absences ?? null,
          lates: rating.lates ?? null,
        });
    }
  for (const each of ours('bulletins', { bulletins: [] }).bulletins ?? [])
    thing('bulletin', each.id, {
      kind: each.kind,
      words: each.body,
      link: each.link_url,
      linkTitle: each.link_title,
      isPinned: each.pinned,
      pinnedUntil: each.pinned_until,
      work: each.assessment_id,
      reactionsOn: each.reactions_on,
      editedAt: each.edited_at,
    });
  for (const [work_, by] of Object.entries(ours('grade-returns')))
    for (const [student, row] of Object.entries(by))
      all.set(`${student}/${work_}/given`, {
        edit: { student, work: work_, part: 'return' },
        put: row.is_draft !== true,
      });
  return all;
}

/** What a student sent, and what they have of the marks on it, comes in by a door of its own, never as a teacher's change. */
const isStudents = ({ thing }) => thing === 'handin' || thing === 'file' || thing === 'markup';
const tookOf = (edits, after) =>
  [...new Set(edits.map(({ thing, id }) => `${thing}/${id}`))].map(key => {
    const [thing, ...id] = key.split('/');
    const fields = [...after].flatMap(([own, { edit, put }]) =>
      own === `${key}/${edit.part}` ? [[edit.part, put]] : [],
    );
    return {
      thing,
      id: id.join('/'),
      fields: fields.length
        ? Object.fromEntries(fields)
        : thing === 'markup'
          ? { here: false, given: null }
          : { here: false },
    };
  });

/** The teacher's own sentence starters. */
const startersIn = kept =>
  new Map(
    fieldsIn(kept['gb-obs-templates-teacher'], []).flatMap(({ id, text, sentiment, context, dims }, position) =>
      Object.entries({
        here: true,
        words: text,
        type: sentiment ?? null,
        context: context ?? null,
        tags: dims ?? [],
        position,
      }).map(([part, put]) => [`${id}/${part}`, { thing: 'starter', id, part, put }]),
    ),
  );

/** The changes that make the first into the second, a class at a time. */
/** The changes that make it, a list for each time it is sent. New notes and follow-ups that say when they were written go
    apart, each at its own time, once what they are about is there. What quotes them, and a follow-up with no time, comes after. */
function inTurn(edits, kept) {
  const at = new Map();
  const timeOf = ({ created, created_at: madeAt }) => Date.parse(created ?? madeAt);
  // The list has the newest first, two of one moment too.
  for (const note of Object.values(kept ?? {}).flatMap(own => own.toReversed())) {
    at.set(`observation/${note.id}`, timeOf(note));
    for (const each of note.followUps ?? []) at.set(`followup/${each.id}`, Math.max(timeOf(each), timeOf(note)));
  }
  const keyOf = ({ thing, id }) => `${thing}/${id}`;
  const isNew = new Set(edits.filter(({ thing, part, put }) => thing && part === 'here' && put === true).map(keyOf));
  const isApart = edit => isNew.has(keyOf(edit)) && at.get(keyOf(edit)) > 0;
  const own = Map.groupBy(edits.filter(isApart), keyOf);
  const notes = [...at]
    .filter(([key]) => own.has(key))
    .map(([key, madeAt]) => ({ edits: own.get(key), madeAt }))
    .sort((one, other) => one.madeAt - other.madeAt); // one device's changes are each later than the last
  if (!notes.length) return [[{ edits }]];
  const rest = Map.groupBy(
    edits.filter(edit => !isApart(edit)),
    ({ thing }) => /^(report|followup)$/.test(thing),
  );
  return [[{ edits: rest.get(false) ?? [] }], notes, [{ edits: rest.get(true) ?? [] }]].filter(
    ([{ edits: some }]) => some.length,
  );
}

export function changesFrom(was, now, planRestore, isDemo = true, ownPlace = DEMO) {
  const names = new Set([
    ...(isDemo ? ['sci8'] : []),
    ...[was, now].flatMap(kept => Object.keys(fieldsIn(kept['gb-courses'], {}))),
  ]);
  const byClass = [...names].map(cls => {
    const [before, after] = [was, now].map(kept => newFrom(kept, cls, planRestore, isDemo));
    if (before.size && !after.size)
      return { classId: cls, edits: [{ thing: 'class', id: cls, part: 'here', put: false }], took: [], returned: [] };
    const notes = fieldsIn(now[`gb-quick-obs-${cls}`], fieldsIn(now[`gb-observations-${cls}`], {}));
    const same = key => JSON.stringify(before.get(key)?.put) === JSON.stringify(after.get(key)?.put);
    const put = [...after]
      .filter(([key, { put: is }]) => !same(key) && !(is === null && !before.has(key)))
      .map(([, { edit, put: is }]) => ({ ...edit, put: is }));
    const goneThings = new Set(
      [...before.keys()].filter(key => key.endsWith('/here') && !after.has(key)).map(key => key.slice(0, -5)),
    );
    const gone = [...before].flatMap(([key, { edit, put: is }]) => {
      if (after.has(key) || is === null || edit.part === 'return') return [];
      if (!('thing' in edit)) return [{ ...edit, put: null }];
      if (goneThings.has(`${edit.thing}/${edit.id}`)) return edit.part === 'here' ? [{ ...edit, put: false }] : [];
      return [{ ...edit, put: null }];
    });
    // A mark put there by a test is as it had been given, unless today's own list says it is a Draft.
    const cells = new Map(
      [...put, ...gone]
        .filter(edit => 'student' in edit && edit.part !== 'return' && edit.part !== 'writeOn')
        .map(({ student, work }) => [`${student}/${work}`, { student, work }]),
    );
    const returned = [...cells]
      .filter(([key]) => after.get(`${key}/given`)?.put !== false)
      .map(([, cell]) => ({ ...cell, part: 'return', put: true }));
    const all = [...put, ...gone].filter(edit => !(edit.part === 'return' && edit.put === false));
    return {
      classId: cls,
      edits: all.filter(edit => !isStudents(edit)),
      took: tookOf(all.filter(isStudents), after),
      returned,
      notes,
    };
  });
  const starters = [was, now].map(kept => startersIn(kept));
  const edits = [...starters[1]]
    .filter(([key, edit]) => !isSame(starters[0].get(key)?.put, edit.put))
    .map(([, edit]) => edit)
    .concat(
      [...starters[0]].flatMap(([key, edit]) =>
        edit.part === 'here' && !starters[1].has(key) ? [{ ...edit, put: false }] : [],
      ),
    );
  if (edits.length) byClass.push({ classId: ownPlace, edits, took: [], returned: [] });
  const open = fieldsIn(now['gb-config'], {}).activeCourse;
  if (open && open !== fieldsIn(was['gb-config'], {}).activeCourse) {
    const id = slotId('preference', ownPlace, 'open_class');
    const say = { here: true, key: 'open_class', put: open };
    byClass.push({
      classId: ownPlace,
      edits: Object.entries(say).map(([part, put]) => ({ thing: 'preference', id, part, put })),
      took: [],
      returned: [],
    });
  }
  return byClass
    .filter(({ edits: own, took }) => own.length || took?.length)
    .map(({ notes, edits: own, ...each }) => ({ ...each, sent: own.length ? inTurn(own, notes) : [] }));
}
