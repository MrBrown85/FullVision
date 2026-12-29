// What the new data layer holds of students' work, the teacher's marks on it and the teacher's own words, as today's app would
// have kept them (to-today.js).
import { fieldsIn, isSame } from './small.js';

const [here, keyed] = [row => !row.goneAt, rows => new Map((rows ?? []).map(row => [`${row.thing}/${row.id}`, row]))];
const TAKES = { photos: 'takes_photos', writing: 'takes_writing', recording: 'takes_recording', link: 'takes_link' };
const SENDS = [
  ['after_due', 'afterDue'],
  ['accept_until', 'acceptUntil'],
  ['group_work', 'groupWork'],
  ['students_see_markup', 'showsMarkup'],
];

const pageOf = (had, { id, fields }, at) => ({
  ...had,
  id,
  page: at + 1,
  bytes: fields.bytes,
  width: fields.width,
  height: fields.height,
  rotation: fields.rotation ?? 0,
  sha256: fields.sha256,
  added_by: fields.isByStudent ? 'student' : 'teacher',
});

/** @param {object} at a class's own names @param {object} now @param {object | undefined} was */
export function patchSent(at, now, was) {
  const [new_, old] = [keyed(now.things), keyed(was?.things)];
  const isChanged = ({ thing, id }) => !isSame(new_.get(`${thing}/${id}`), old.get(`${thing}/${id}`));
  const all = kind => now.things.filter(({ thing }) => thing === kind);
  const work = at.read('student-work', {});
  const [asked, sent] = [[...(work.assessments ?? [])], [...(work.submissions ?? [])]];
  const put = (list, id, change) => {
    const place = list.findIndex(each => each.id === id);
    if (change === null) return void (place >= 0 && list.splice(place, 1));
    list.splice(place < 0 ? list.length : place, 1, { ...list[place], id, ...change });
  };
  for (const { id, goneAt, fields } of all('assessment').filter(isChanged)) {
    const had = old.get(`assessment/${id}`)?.fields ?? {};
    const news = Object.fromEntries(
      SENDS.flatMap(([name, own]) => (own in fields && !isSame(had[own], fields[own]) ? [[name, fields[own]]] : [])),
    );
    if (fields.takes && !isSame(had.takes, fields.takes))
      Object.assign(
        news,
        Object.fromEntries(Object.entries(TAKES).map(([own, name]) => [name, fields.takes.includes(own)])),
        {
          students_send: fields.takes.length ? (fields.takes.includes('files') ? 'photos_files' : 'photos') : 'nothing',
        },
      );
    if (goneAt) put(asked, id, null);
    else if (Object.keys(news).length || !old.has(`assessment/${id}`)) put(asked, id, news);
  }
  const files = all('file').filter(({ fields }) => fields.handin);
  const moved = new Set([
    ...all('handin')
      .filter(isChanged)
      .map(({ id }) => id),
    ...files.filter(isChanged).map(each => each.fields.handin),
  ]);
  for (const id of moved) {
    const { goneAt, madeAt, fields } = new_.get(`handin/${id}`) ?? { goneAt: 'gone' };
    if (goneAt) {
      put(sent, id, null);
      continue;
    }
    const had = sent.find(each => each.id === id);
    const pages = files
      .filter(each => here(each) && each.fields.handin === id && each.fields.kind === 'page')
      .sort((one, other) => one.fields.position - other.fields.position);
    put(sent, id, {
      assessment_id: fields.work,
      enrollment_id: fields.student,
      version: fields.version,
      state: 'sent',
      sent_by: fields.isByStudent ? 'student' : 'teacher',
      on_paper: fields.onPaper === true,
      is_late: fields.isLate === true,
      note: fields.note ?? null,
      sent_at: had?.sent_at ?? madeAt,
      files: pages.map((page, place) =>
        pageOf(
          had?.files?.find(each => each.id === page.id),
          page,
          place,
        ),
      ),
    });
  }
  if (moved.size || all('assessment').some(isChanged))
    at.write('student-work', { ...work, assessments: asked, submissions: sent });
  patchMarkups(at, new_, all('markup'), all('markup').filter(isChanged));
  patchFeedback(at, all('feedback').filter(isChanged));
}

const RENAMED = { criterion: 'crit' };
const drawn = ({ id, fields }, which) => {
  const { place: _place, ...own } = fields[which];
  return { id, ...Object.fromEntries(Object.entries(own).map(([name, value]) => [RENAMED[name] ?? name, value])) };
};
/** What is there, and what the student has. */
function listsOf(markups) {
  const inPlace = [...markups].sort((one, other) => (one.fields.put?.place ?? 0) - (other.fields.put?.place ?? 0));
  const given = inPlace.flatMap(each => {
    const which = each.fields.wasGiven && each.fields.isGiven ? 'put' : 'givenBefore';
    return each.fields[which] ? [drawn(each, which)] : [];
  });
  return { marks: inPlace.filter(each => here(each) && each.fields.put).map(each => drawn(each, 'put')), given };
}

function patchMarkups(at, things, markups, changed) {
  const feedback = at.read('student-feedback', {});
  const writing = at.read('student-writing', {});
  const recordings = at.read('student-recordings', { items: [] });
  for (const { fields } of changed) {
    const { file, handin } = fields;
    const { marks, given } = listsOf(
      markups.filter(each => each.fields.handin === handin && (each.fields.file ?? null) === (file ?? null)),
    );
    if (file) {
      const put = list => ({ v: 1, marks: list });
      (feedback.markup ??= {})[file] = {
        ...feedback.markup[file],
        marks: put(marks),
        given: given.length ? put(given) : null,
      };
      continue;
    }
    const { student, work } = things.get(`handin/${handin}`)?.fields ?? {};
    const recording = recordings.items.find(each => each.sid === student && each.aid === work);
    if (recording) recording.comments = marks.filter(each => 'at' in each).sort((one, other) => one.at - other.at);
    const written = marks.filter(each => 'start' in each);
    if (written.length || writing[handin])
      writing[handin] = { ...writing[handin], comments: written, given: given.filter(each => 'start' in each) };
  }
  if (!changed.length) return;
  at.write('student-feedback', feedback);
  at.write('student-writing', writing);
  at.write('student-recordings', recordings);
}

function patchFeedback(at, changed) {
  if (!changed.length) return;
  const feedback = at.read('student-feedback', {});
  for (const { id, fields } of changed) {
    const all = Object.values(feedback.reflections ?? {}).flatMap(by => (by.id ? [by] : Object.values(by)));
    const own = all.find(each => each.id === id);
    if (own)
      Object.assign(own, {
        answer: fields.answer?.words ?? null,
        follow_up_answer: fields.followUpAnswer?.words ?? null,
      });
  }
  at.write('student-feedback', feedback);
}

/** The teacher's own, in no class. */
export function patchOwn(kept, now, was) {
  const list = (kind, whole) => (whole?.things ?? []).filter(({ thing }) => thing === kind);
  const save = (name, kind, make) => {
    if (isSame(list(kind, now), list(kind, was))) return;
    const had = fieldsIn(kept[name], []);
    const rows = list(kind, now).filter(here);
    kept[name] = JSON.stringify(rows.map(row => ({ ...had.find(each => each.id === row.id), ...make(row) })));
  };
  const placed = rows => [...rows].sort((one, other) => (one.fields.position ?? 0) - (other.fields.position ?? 0));
  save('gb-obs-templates-teacher', 'starter', ({ id, fields }) => ({
    id,
    text: fields.words,
    sentiment: fields.type ?? null,
    context: fields.context ?? null,
    dims: fields.tags ?? [],
  }));
  if (kept['gb-obs-templates-teacher']) {
    const order = placed(list('starter', now)).map(({ id }) => id);
    const all = fieldsIn(kept['gb-obs-templates-teacher'], []);
    if (order.length)
      kept['gb-obs-templates-teacher'] = JSON.stringify(
        all.sort((one, other) => order.indexOf(one.id) - order.indexOf(other.id)),
      );
  }
  save('gb-comment-templates-demo', 'sentence', ({ id, fields }) => ({ id, text: fields.words, slots: fields.slots }));
}
