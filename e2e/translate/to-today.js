// What the new data layer holds, as today's app would have kept it in localStorage, for a test that looks there. It starts from
// what today's Demo Mode keeps, and writes over that only what has changed since.
import { fieldsIn, isSame, without } from './small.js';
import { patchQuizzes } from './quizzes.js';
import { patchMap } from './to-today-map.js';
import { patchOwn, patchSent } from './to-today-work.js';

const CODES = { missing: 'NS', excused: 'EXC', late: 'LATE' };
const MODES = { levels: undefined, points: 'points', complete: 'complete', reading: 'dibels' };
const keyed = rows => new Map(rows.map(row => [`${row.thing}/${row.id}`, row]));
const cellsOf = marks => new Map(marks.map(mark => [`${mark.student}/${mark.work}`, mark]));
/** Fields of today's by their name there, from a thing's: [today's name, ours, how it reads]. */
const written = (fields, names) =>
  Object.fromEntries(names.flatMap(([name, own, as = put => put]) => (own in fields ? [[name, as(fields[own])]] : [])));

const STUDENT = [['designations', 'designations']];
const PERSON = [
  ['firstName', 'firstName'],
  ['lastName', 'lastName'],
  ['preferred', 'preferred'],
  ['pronouns', 'pronouns'],
  ['studentNumber', 'schoolNumber'],
  ['dateOfBirth', 'born', put => put ?? ''],
];
const WORK = [
  ['title', 'title'],
  ['date', 'assigned', put => put ?? ''],
  ['dateAssigned', 'assigned', put => put ?? ''],
  ['dueDate', 'due', put => put ?? ''],
  ['tagIds', 'competencies'],
  ['evidenceType', 'kind'],
  ['notes', 'description', put => put ?? ''],
  ['description', 'description', put => put ?? ''],
  ['coreCompetencyIds', 'core'],
  ['rubricId', 'rubric', put => put ?? undefined],
  ['moduleId', 'unit'],
  ['categoryId', 'category'],
  ['category_id', 'category'],
  ['weight', 'factor'],
  ['maxPoints', 'outOf', put => put ?? undefined],
  ['scoreMode', 'scoring', put => MODES[put]],
  ['isDraft', 'isDraft', put => put || undefined],
  ['display_order', 'position'],
  ['excludedStudents', 'leftOut'],
  ['eachStudent', 'eachStudent'],
  ['groupCount', 'groupCount'],
  ['copyGroup', 'copyGroup'],
];
const WAYS = { alone: 'individual', pair: 'pair', group: 'group' };
const PERIODS = { start: 'boy', middle: 'moy', end: 'eoy' };
const COURSE = [
  ['name', 'name'],
  ['block', 'block', put => put ?? ''],
  ['description', 'description', put => put ?? ''],
  ['gradeLevel', 'grade', put => put ?? ''],
  ['gradingSystem', 'gradingStyle'],
  ['calcMethod', 'method'],
  ['decayWeight', 'decay'],
  ['archived', 'isArchived'],
  ['curriculumTags', 'courses'],
  ['color', 'colour'],
  ['lateWorkPolicy', 'lateWork', put => put ?? ''],
  ['levelOrder', 'levelOrder'],
  ['timezone', 'timeZone'],
];
const CONFIG = [
  [
    'reportingTerms',
    'terms',
    put => put?.map(each => ({ ordinal: each.number, label: each.name, starts_on: each.starts, ends_on: each.ends })),
  ],
  ['student_page_enabled', 'studentPage'],
  ['return_grades', 'returns'],
  ['reflect_on_feedback', 'reflect'],
  ['show_my_learning', 'showOverall'],
  ['recentScoreLimit', 'recentLimit'],
  ['levelOrder', 'levelOrder'],
  ['calcMethod', 'method'],
  ['decayWeight', 'decay'],
  ['categoryWeights', 'typeWeights'],
  ['gradingScale', 'scale'],
  ['roundPercent', 'roundPercent'],
  ['foldersCountAsOne', 'foldersAsOne'],
  ['coursesCountEqually', 'coursesEqual'],
  ['cards_work_until', 'cardsWorkUntil'],
  ['keep_photos_until', 'keepPhotos'],
];
const REPORT = [
  ['narrative', 'words'],
  ['draftMeta', 'record'],
  ['absences', 'absences'],
  ['lates', 'lates'],
  ['reportingBasis', 'basis'],
  ['ieDeadline', 'deadline'],
  ['mentionObs', 'quotes'],
  ['approvedAt', 'approved', put => put?.at ?? null],
];
const OBSERVED = [
  ['text', 'words'],
  ['dims', 'tags'],
  ['sentiment', 'type'],
  ['context', 'context'],
  ['date', 'day'],
];
const HABITS = ['completes', 'ready', 'others', 'part', 'feedback', 'devices'];

/** One student's scores on one piece of work, as today keeps them: one for each row, with the comment on every one. */
function scoresOf({ student, work, parts, firstDay, had = [], under }, piece) {
  const said = parts.find(({ part }) => part === 'comment')?.put ?? '';
  const reportNote = parts.find(({ part }) => part === 'note')?.put;
  const base = {
    assessmentId: work,
    date: piece.assigned ?? firstDay ?? '',
    categoryId: piece.category ?? null,
    category_id: piece.category ?? null,
    note: said,
    ...(reportNote && { reportNote }),
    created: `${piece.assigned ?? '2026-01-01'}T00:00:00.000Z`,
  };
  const rows = new Map();
  const row = key =>
    rows.get(key) ?? rows.set(key, { id: `${student}:${work}:${key}`, tagId: key, score: 0, ...base }).get(key);
  for (const { part, put, criterion, competency } of parts) {
    const key = criterion ?? competency ?? 'overall';
    if (put === null || put === undefined) continue;
    if (part === 'level') Object.assign(row(key), { score: put.level, ...(put.sign && { mod: put.sign }) });
    if (part === 'score')
      Object.assign(row(under ?? piece.competencies?.[0] ?? 'overall'), {
        score: put.points ?? Number(put.complete),
        ...(put.outOf && { outOf: put.outOf }),
      });
    if (part === 'line') row(key).critNote = put;
    if (part === 'beyond') row(key).critBeyond = put;
    if (part === 'own') row(key).critOwn = put;
  }
  // A level taken off one row of several is kept there as a 0.
  if (rows.size)
    for (const { part, criterion, competency } of had) if (part === 'level') row(criterion ?? competency ?? 'overall');
  if (!rows.size && (said || reportNote)) row(piece.competencies?.[0] ?? 'overall');
  return [...rows.values()];
}

const contextOf = (things, work) =>
  work ? { assessmentId: work, assessmentTitle: things.get(`assessment/${work}`)?.fields.title } : null;

/** An observation's follow-ups are kept in it. */
function patchFollowUps(at, now, was) {
  const of = whole => (whole?.things ?? []).filter(({ thing }) => thing === 'followup');
  if (isSame(of(now), of(was))) return;
  const by = at.read('quick-obs', {});
  for (const list of Object.values(by))
    for (const each of list) {
      const mine = of(now).filter(({ goneAt, fields }) => !goneAt && fields.observation === each.id);
      if (mine.length || each.followUps)
        each.followUps = mine.map(({ id, madeAt, fields: { kind, words } }) => ({
          ...each.followUps?.find(had => had.id === id),
          id,
          kind,
          text: words ?? '',
          ...(madeAt && { created: madeAt, date: madeAt.slice(0, 10) }),
        }));
    }
  at.write('quick-obs', by);
}

function patchThings(at, cls, now, was) {
  const list = (name, id, change) => {
    const all = at.read(name, []);
    const found = all.find(each => each.id === id);
    if (change === null)
      return at.write(
        name,
        all.filter(each => each.id !== id),
      );
    at.write(
      name,
      found ? all.map(each => (each === found ? { ...each, ...change } : each)) : [...all, { id, ...change }],
    );
  };
  const [new_, old] = [keyed(now.things), keyed(was?.things ?? [])];
  // What was deleted for good is in the class no more, not even as gone.
  const forGood = [...old]
    .filter(([key]) => !new_.has(key))
    .map(([, row]) => ({ ...row, goneAt: row.goneAt ?? 'gone' }));
  const inOrder = [...new_.values(), ...forGood];
  for (const row of inOrder) {
    const { thing, id, goneAt, fields } = row;
    const before = old.get(`${thing}/${id}`);
    if (before && isSame(before.fields, fields) && isSame(before.goneAt ?? null, goneAt ?? null)) continue;
    // What is empty is left out of a row, so one that was emptied is here as null.
    const all = { ...Object.fromEntries(Object.keys(before?.fields ?? {}).map(name => [name, null])), ...fields };
    const news = Object.fromEntries(
      Object.entries(all).filter(([name, put]) => !before || !isSame(before.fields[name] ?? null, put ?? null)),
    );
    const isGone = Boolean(goneAt);
    if (thing === 'class' && id === cls) {
      const courses = at.readAny('gb-courses', {});
      const { [id]: own, ...rest } = courses;
      const course = written(news, COURSE);
      if (isGone) at.writeAny('gb-courses', rest);
      else if (Object.keys(course).length)
        at.writeAny('gb-courses', {
          ...courses,
          [id]: { ...own, id, ...(own ? {} : written(fields, COURSE)), ...course },
        });
      at.write('courseconfig', { ...at.read('courseconfig', {}), ...written(news, CONFIG) });
      if ('sendWork' in news)
        at.write('student-work', {
          ...at.read('student-work', {}),
          course: { ...at.read('student-work', {}).course, send_work: news.sendWork },
        });
      if ('tags' in news) at.write('custom-tags', news.tags ?? []);
      if ('reportSetup' in news) at.write('report-config', news.reportSetup);
    } else if (thing === 'person') {
      const student = inOrder.find(each => each.thing === 'student' && each.fields.person === id);
      if (student && !student.goneAt)
        list('students', student.id, {
          ...written(news, PERSON),
          sortName: `${fields.lastName ?? ''} ${fields.firstName ?? ''}`.trim(),
        });
    } else if (thing === 'student') {
      const { [`person/${fields.person}`]: who } = Object.fromEntries(new_);
      list(
        'students',
        id,
        isGone
          ? null
          : { ...(before && !before.goneAt ? {} : written(who?.fields ?? {}, PERSON)), ...written(news, STUDENT) },
      );
      if ('isFlagged' in news) {
        const others = without(at.read('flags', {}), id);
        at.write('flags', news.isFlagged ? { ...others, [id]: true } : others);
      }
      if ('note' in news) at.write('notes', { ...at.read('notes', {}), [id]: news.note });
    } else if (thing === 'category')
      list(
        'categories',
        id,
        isGone
          ? null
          : written(news, [
              ['name', 'name'],
              ['weight', 'weight'],
              ['displayOrder', 'position'],
              ['calcMode', 'counting'],
            ]),
      );
    else if (thing === 'unit')
      list(
        'modules',
        id,
        isGone
          ? null
          : written(news, [
              ['name', 'name'],
              ['color', 'colour'],
              ['sortOrder', 'position'],
            ]),
      );
    else if (thing === 'assessment') {
      const way = 'way' in news ? { collaboration: WAYS[news.way] } : {};
      const groups =
        'groups' in news || 'way' in news
          ? { pairs: [], groups: [], [fields.way === 'pair' ? 'pairs' : 'groups']: fields.groups }
          : {};
      list('assessments', id, isGone ? null : { ...written(news, WORK), ...way, ...groups });
    } else if (thing === 'rubric' || thing === 'criterion' || thing === 'checkbox')
      at.touched.add(
        thing === 'rubric'
          ? id
          : (new_.get(`criterion/${thing === 'criterion' ? id : fields.criterion}`)?.fields.rubric ?? ''),
      );
    else if (thing === 'observation') {
      const by = at.read('quick-obs', {});
      const mine = by[fields.student] ?? [];
      const found = mine.find(each => each.id === id);
      const about = {
        ...('work' in news && { assignmentContext: contextOf(new_, news.work) }),
        ...('competency' in news && news.competency && { tagIds: [news.competency], competencyId: news.competency }),
      };
      const next = { ...written(news, OBSERVED), ...about, ...(found ? {} : { created: row.madeAt }) };
      by[fields.student] = isGone
        ? mine.filter(each => each.id !== id)
        : found
          ? mine.map(each => (each === found ? { ...each, ...next } : each))
          : [{ id, ...next }, ...mine];
      at.write('quick-obs', by);
    } else if (thing === 'report') {
      const by = at.read('term-ratings', {});
      const term = `term-${fields.report}`;
      const habits = Object.fromEntries(HABITS.filter(name => name in news).map(name => [name, news[name]]));
      const had = by[fields.student]?.[term];
      if (isGone) {
        delete by[fields.student]?.[term];
        at.write('term-ratings', by);
        continue;
      }
      by[fields.student] = {
        ...by[fields.student],
        [term]: {
          ...had,
          ...written(news, REPORT),
          ...('piece' in news && { mentionAssessments: news.piece ? [news.piece] : [] }),
          ...(Object.keys(habits).length && { habits: { ...had?.habits, ...habits } }),
        },
      };
      at.write('term-ratings', by);
    } else if (thing === 'bulletin') {
      const all = at.read('bulletins', { bulletins: [] });
      const rest = all.bulletins.filter(each => each.id !== id);
      const own = all.bulletins.find(each => each.id === id);
      const next = written(news, [
        ['kind', 'kind'],
        ['body', 'words'],
        ['link_url', 'link'],
        ['link_title', 'linkTitle'],
        ['pinned', 'isPinned'],
        ['pinned_until', 'pinnedUntil'],
        ['assessment_id', 'work'],
        ['reactions_on', 'reactionsOn'],
        ['posted_at', 'postedAt'],
        ['edited_at', 'editedAt'],
      ]);
      const [seen, reactions] = [all.seen, all.reactions].map(by => by && (isGone ? without(by, id) : by));
      at.write('bulletins', {
        ...all,
        ...(seen && { seen }),
        ...(reactions && { reactions }),
        bulletins: isGone ? rest : [...rest, { id, files: [], ...own, ...next }],
      });
    }
  }
  patchFollowUps(at, now, was);
  for (const id of at.touched) {
    const rubric = new_.get(`rubric/${id}`);
    if (!rubric || rubric.goneAt) list('rubrics', id, null);
    else {
      const on = (thing, field, own) =>
        inOrder
          .filter(each => each.thing === thing && !each.goneAt && each.fields[field] === own)
          .sort((a, b) => a.fields.position - b.fields.position);
      const criteria = on('criterion', 'rubric', id).map(({ id: row, fields: f }) => ({
        id: row,
        name: f.name,
        tagIds: f.competencies ?? [],
        weight: f.weight ?? 1,
        levels: Object.fromEntries(Object.entries(f.words ?? {}).map(([level, words]) => [level, words])),
        comments: f.comments ?? [],
        levelValues: f.points ?? undefined,
        checks: on('checkbox', 'criterion', row).map(({ id: box, fields: b }) => ({
          id: box,
          level: b.level,
          label: b.label,
          displayOrder: b.position,
        })),
      }));
      list('rubrics', id, {
        name: rubric.fields.name,
        ...(rubric.fields.copyGroup && { copyGroup: rubric.fields.copyGroup }),
        style: rubric.fields.style,
        tagIds: rubric.fields.competencies ?? [],
        overallComments: rubric.fields.comments ?? [],
        criteria,
        ...(rubric.fields.levels && {
          scale: rubric.fields.levels.map(({ sign, ...level }) => ({ ...level, mod: sign })),
        }),
      });
    }
  }
}

/** Who is graded apart from their group, on all of it or on some rows. */
function apartOn(piece, student, parts) {
  const apart = parts.filter(({ part, put }) => part === 'separate' && put);
  const isWhole = apart.some(({ criterion, competency }) => !criterion && !competency);
  const others = (piece.gradedSeparately ?? []).filter(id => id !== student);
  const rows = apart.map(({ criterion, competency }) => criterion ?? competency).filter(Boolean);
  const rest = without(piece.apart ?? {}, student);
  if (isWhole || others.length) piece.gradedSeparately = [...others, ...(isWhole ? [student] : [])];
  else delete piece.gradedSeparately;
  if (rows.length || Object.keys(rest).length) piece.apart = { ...rest, ...(rows.length && { [student]: rows }) };
  else delete piece.apart;
}

/** The day a student writes a quiz they missed. */
function laterOn(piece, student, day) {
  const later = { ...without(piece.quizLater ?? {}, student), ...(day && { [student]: day }) };
  if (Object.keys(later).length) piece.quizLater = later;
  else delete piece.quizLater;
}

function patchMarks(at, now, was) {
  const pieces = new Map(
    now.things.filter(({ thing }) => thing === 'assessment').map(({ id, fields }) => [id, fields]),
  );
  const [new_, old] = [cellsOf(now.marks), cellsOf(was?.marks ?? [])];
  const [scores, statuses, ticks] = [at.read('scores', {}), at.read('statuses', {}), at.read('rubric-checks', {})];
  const readings = at.read('dibels', {});
  const works = at.read('assessments', []);
  let isChanged = false;
  for (const key of new Set([...new_.keys(), ...old.keys()])) {
    if (isSame(new_.get(key)?.parts, old.get(key)?.parts)) continue;
    isChanged = true;
    const [student, work] = key.split('/');
    const parts = new_.get(key)?.parts ?? [];
    const put = (all, own) =>
      own && (!Array.isArray(own) || own.length) ? (all[`${student}:${work}`] = own) : delete all[`${student}:${work}`];
    put(statuses, CODES[parts.find(({ part }) => part === 'status')?.put]);
    put(
      ticks,
      parts.filter(({ part, put: isOn }) => part === 'tick' && isOn).map(({ checkbox }) => checkbox),
    );
    const read = parts.filter(({ part, put: counts }) => part === 'reading' && counts);
    if (read.length)
      readings[`${student}:${work}`] = Object.fromEntries(
        read.map(({ period, put: [orfWrc, orfErrors, mazeCorrect, mazeIncorrect] }) => [
          PERIODS[period],
          { orfWrc, orfErrors, mazeCorrect, mazeIncorrect },
        ]),
      );
    else delete readings[`${student}:${work}`];
    const piece = works.find(each => each.id === work);
    if (piece) apartOn(piece, student, parts);
    if (piece) laterOn(piece, student, parts.find(({ part }) => part === 'writeOn')?.put);
    scores[student] = [
      ...(scores[student] ?? []).filter(each => each.assessmentId !== work),
      ...scoresOf(
        {
          student,
          work,
          parts,
          firstDay: new_.get(key)?.firstDay,
          had: old.get(key)?.parts,
          under: scores[student]?.find(each => each.assessmentId === work)?.tagId,
        },
        pieces.get(work) ?? {},
      ),
    ];
  }
  if (isChanged)
    for (const [name, all] of Object.entries({
      scores,
      statuses,
      'rubric-checks': ticks,
      dibels: readings,
      assessments: works,
    }))
      at.write(name, all);

  const given = at.read('grade-returns', {});
  const before = new Map((was?.returns ?? []).map(each => [`${each.student}/${each.work}`, each]));
  let isGiven = false;
  for (const each of now.returns) {
    if (
      isSame(each, before.get(`${each.student}/${each.work}`)) &&
      isSame(new_.get(`${each.student}/${each.work}`)?.parts, old.get(`${each.student}/${each.work}`)?.parts)
    )
      continue;
    isGiven = true;
    (given[each.work] ??= {})[each.student] = {
      ...given[each.work][each.student],
      is_draft: each.isDraft,
      returned_at: each.returnedAt ?? null,
    };
  }
  if (isGiven) at.write('grade-returns', given);
}

/** A grade put on since, where students see one only once it is returned, and never returned: the live layer has no row for it. */
function heldBack(whole, was, isDraftOf) {
  const { things, marks, returns } = whole;
  const holds = things.some(
    ({ thing, fields }) => thing === 'class' && fields.studentPage && fields.returns === 'on_return',
  );
  if (!holds) return [];
  const nameOf = ({ student, work }) => `${student}/${work}`;
  const returned = new Set(returns.map(nameOf));
  const before = cellsOf(was?.marks ?? []);
  return marks
    .filter(mark => !returned.has(nameOf(mark)) && !isSame(before.get(nameOf(mark))?.parts, mark.parts))
    .map(({ student, work }) => ({ student, work }))
    .filter(each => isDraftOf(whole, each));
}

/** @param {Record<string, string>} base what today's Demo Mode keeps @param {Record<string, object>} now by class @param {Record<string, object>} first */
export function todayFrom(base, now, first, isDraftOf) {
  const kept = { ...base };
  for (const [cls, whole] of Object.entries(now)) {
    if (cls === 'demo') {
      patchOwn(kept, whole, first[cls]);
      continue;
    }
    const at = {
      touched: new Set(),
      readAny: (name, none) => fieldsIn(kept[name], none),
      writeAny: (name, put) => void (kept[name] = JSON.stringify(put)),
      read: (name, none) => fieldsIn(kept[`gb-${name}-${cls}`], none),
      write: (name, put) => void (kept[`gb-${name}-${cls}`] = JSON.stringify(put)),
    };
    patchThings(at, cls, whole, first[cls]);
    patchMap(at, whole, first[cls]);
    patchSent(at, whole, first[cls]);
    patchQuizzes(at, whole, first[cls]);
    const returns = [...whole.returns, ...heldBack(whole, first[cls], isDraftOf)];
    patchMarks(
      at,
      { ...whole, returns: returns.map(each => ({ ...each, isDraft: isDraftOf(whole, each) })) },
      first[cls],
    );
  }
  return kept;
}
