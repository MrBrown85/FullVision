// Students' work and the teacher's marks on it, from today's stored class, as the new data layer keeps them (to-new.js).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { without } from './small.js';

const pictures = Object.entries(JSON.parse(readFileSync(resolve('data-api/sampleClass.json'), 'utf8')).files);
/** The sample's own picture, by the name today's store has for it. */
const pictureOf = path => pictures.find(([, [whole]]) => path && whole.endsWith(`/${path}`))?.[0];
const RENAMED = { crit: 'criterion' };
const putOf = (own, at) => ({
  ...Object.fromEntries(Object.entries(without(own, 'id')).map(([name, value]) => [RENAMED[name] ?? name, value])),
  place: at + 1,
});

const pageOf = (page, position, sent) => ({
  handin: sent.id,
  kind: 'page',
  position,
  rotation: page.rotation ?? 0,
  type: 'image/jpeg',
  bytes: page.bytes ?? 1,
  smallBytes: page.thumb_bytes ?? 1,
  sha256: page.sha256 ?? 'a'.repeat(64),
  width: page.width ?? 900,
  height: page.height ?? 1200,
  isByStudent: (page.added_by ?? sent.sent_by) === 'student',
  arrivedAt: sent.sent_at,
  // One with its own picture in the sample is found by its id.
  storedAs: pictures.some(([id]) => id === page.id) ? undefined : pictureOf(page.path),
});

const isAgainFor =
  ({ enrollment_id: student, assessment_id: work, first_version: was }) =>
  sent =>
    sent.enrollment_id === student && sent.assessment_id === work && (sent.version ?? 1) > (was ?? 1);

/** What came in for a revision that today's store only calls sent. */
const sentAgain = (submissions, revisions) =>
  revisions
    .filter(each => each.state === 'sent' && !submissions.some(isAgainFor(each)))
    .flatMap(each => {
      const first = submissions.find(({ id }) => id === each.first_submission_id);
      if (!first) return [];
      const id = `${each.id}-again`;
      const files = (first.files ?? []).map(page => ({ ...page, id: `${id}-${page.id}` }));
      return [{ ...first, id, files, note: null, version: (each.first_version ?? 1) + 1 }];
    });

/** @param {(name: string, none?: unknown) => any} ours @param {(kind: string, id: string, fields: object) => void} thing @param {(about: object) => void} mark */
export function workInto(ours, thing, mark) {
  const { submissions = [] } = ours('student-work');
  const feedback = ours('student-feedback');
  const revisions = Object.values(feedback.revisions ?? {});
  for (const sent of [...submissions, ...sentAgain(submissions, revisions)]) {
    thing('handin', sent.id, {
      student: sent.enrollment_id,
      work: sent.assessment_id,
      version: sent.version ?? 1,
      onPaper: sent.on_paper === true,
      isByStudent: sent.sent_by === 'student',
      isLate: sent.is_late === true,
      note: sent.note ?? '',
      writing: sent.writing?.body ?? null,
    });
    (sent.files ?? []).forEach((page, position) => thing('file', page.id, pageOf(page, position, sent)));
  }
  for (const each of revisions)
    if (!each.cancelled_at)
      mark({
        student: each.enrollment_id,
        work: each.assessment_id,
        part: 'revision',
        put: {
          whatToFix: each.what_to_fix ?? '',
          reviseBy: each.revise_by ?? null,
          criteria: each.criterion_ids ?? [],
          version: each.first_version ?? 1,
          first: [],
          isDone: each.state === 'returned',
        },
      });
  const markups = (about, there, given) => {
    const all = new Map(there.map((own, at) => [own.id, { put: putOf(own, at) }]));
    given.forEach((own, at) => all.set(own.id, { ...all.get(own.id), given: putOf(own, at) }));
    for (const [id, both] of all) thing('markup', id, { ...about, ...both });
  };
  for (const sent of submissions)
    for (const page of sent.files ?? []) {
      const { marks, given } = feedback.markup?.[page.id] ?? {};
      const named = own => ({ ...own, id: /^m\d+$/.test(own.id) ? `${page.id}-${own.id}` : own.id });
      markups({ handin: sent.id, file: page.id }, (marks?.marks ?? []).map(named), (given?.marks ?? []).map(named));
    }
  for (const [handin, { comments, given }] of Object.entries(ours('student-writing')))
    markups({ handin }, comments ?? [], given ?? []);
  for (const { sid, aid, comments, given, transcript } of ours('student-recordings').items ?? []) {
    const handin = recordingOf(submissions, sid, aid);
    markups({ handin }, comments ?? [], given ?? []);
    if (transcript) thing('handin', handin, { transcript: { lang: transcript.lang, lines: transcript.lines } });
  }
}

/** Today's store keeps a recording by whose it is and what for. The sample's hand-ins of one are named so. */
export const recordingOf = (submissions, sid, aid) =>
  submissions.find(({ id }) => id === `demo-sub-${sid}-${aid}`)?.id ?? `demo-rec-${aid}-${sid}`;
