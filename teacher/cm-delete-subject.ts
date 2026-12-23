/* cm-delete-subject.ts: Class Settings › Competencies, deleting a subject. The server deletes the subject's
   competencies with it, the ones removed from the class earlier too, and every score, comment, set level, goal and
   reflection on them. Nothing brings them back, so the question says what goes. */
import { _classFresh } from '../shared/data-class-bundle.ts';
import { courseLoadFailed } from '../shared/data-class-loading.ts';
import {
  _saveRemovedSections,
  ensureCustomLearningMap,
  getLearningMap,
  getRemovedSections,
  mergeRemovedSectionsFromServer,
  resolveLearningMapId,
  saveLearningMap,
} from '../shared/data-learning-map.ts';
import { getWithdrawnStudents } from '../shared/data-withdrawn.ts';

const count = (n: number, one: string, many = one + 's') => n + ' ' + (n === 1 ? one : many);

/* The levels under these competencies. A points or rubric score is kept by its assessment, so it stays. */
function scoresOn(cid: string, sections: FvSection[]) {
  const tags = new Set(sections.flatMap(s => s.tags.map(t => t.id)));
  const points = new Set(getAssessments(cid).flatMap((a: FvAssessment) => (isPointsScored(a) ? a.id : [])));
  const withdrawn = getWithdrawnStudents(cid).map(w => (w.records?.scores || []) as FvScoreEntry[]);
  const perStudent = Object.values(getScores(cid) as Record<string, FvScoreEntry[]>)
    .concat(withdrawn)
    .map(own => own.filter(e => tags.has(e.tagId) && Number(e.score) > 0 && !points.has(e.assessmentId)).length)
    .filter(Boolean);
  return { scores: perStudent.reduce((sum, n) => sum + n, 0), students: perStudent.length };
}

export async function deleteSubject(cid: string, subId: string, render: () => void) {
  // One removed on another device is known only to the server.
  const asked = await window.v2.listRemovedSections(cid);
  mergeRemovedSectionsFromServer(cid, asked.data);
  // Read again on Delete: a new subject may have its server id by then.
  const inSubject = (s: FvSection) =>
    resolveLearningMapId(cid, 'subject', s.subject) === resolveLearningMapId(cid, 'subject', subId);
  const removed = getRemovedSections(cid).flatMap(r => (inSubject(r.section) ? r.section : []));
  const all = getLearningMap(cid).sections.filter(inSubject).concat(removed);
  const remove = () => {
    const map: FvLearningMap = ensureCustomLearningMap(cid);
    map.subjects = map.subjects.filter(s => s.id !== resolveLearningMapId(cid, 'subject', subId));
    map.sections = map.sections.filter(s => !inSubject(s));
    _saveRemovedSections(
      cid,
      getRemovedSections(cid).filter(r => !inSubject(r.section)),
    );
    saveLearningMap(cid, map);
    render();
  };
  // Not all here (offline, or a load that failed): said without a number.
  const whole = !asked.error && !courseLoadFailed(cid) && (!_useSupabase || _classFresh[cid]);
  if (whole && !all.length) return remove();
  // A withdrawn student's scores go too; after a reload only the server has them.
  const counted = whole && getWithdrawnStudents(cid).every(w => w.records);
  const { scores, students } = scoresOn(cid, all);
  const id = resolveLearningMapId(cid, 'subject', subId);
  const name = getLearningMap(cid).subjects.find((s: FvSubject) => s.id === id)?.name;
  const what = all.length
    ? ' and its ' +
      count(all.length, 'competency', 'competencies') +
      (removed.length ? ' (' + removed.length + ' removed from the class earlier)' : '')
    : ' and any competencies removed from it earlier';
  const marks = !counted
    ? ', and every score on them'
    : scores
      ? ', with ' + count(scores, 'score') + ' for ' + count(students, 'student')
      : '';
  showConfirm(
    'Delete Subject',
    'This deletes ' +
      name +
      what +
      marks +
      '. Comments, set levels, goals and reflections on them go too. This can’t be undone.',
    'Delete Subject',
    'danger',
    remove,
  );
}
