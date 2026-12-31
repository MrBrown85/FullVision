/* Demo Mode's sample of handing in: what each piece takes, and the `work` reply made from it on the device. */

/* ── Demo Mode's sample: what each piece takes ───────────────
   Science 8's three pieces still to do: the Science Fair Proposal takes
   photos or files and is open; the Disease Research Poster takes photos
   and is past its due date (late work is taken and marked Late, ruling
   85); the Immune System Quick Check stops taking work on its due day.
   The poster already has a draft grade, so work sent for it is locked at
   once (ruling 84). */
const DEMO_TAKES = {
  'demo-fair': { students_send: 'photos_files', after: 'keep' },
  'demo-poster': { students_send: 'photos', after: 'keep', graded: true },
  'demo-quick': { students_send: 'photos', after: 'stop' },
  // #demo-card-group only (S12-F1): a group piece; a group-mate's pages are in, Cece's are not.
  'demo-cell-model': { students_send: 'photos', after: 'keep' },
  // #demo-card-rec (s/rec.js): a piece that takes a recording.
  'demo-rec-1': { students_send: 'photos_files', after: 'keep' },
} as Record<string, StudentDemoTakes>;

/* The `work` reply for Demo Mode's class on `day`, as the contract gives it, or null with Send Work off. */
export function demoWorkOf(state: StudentPageState, day: string) {
  if (!state.demoSend || !state.reply) return null;
  const sentFor = state.demoSent || {};
  // #demo-card-revise (S11-F2): the pieces returned for revision (s/feedback.js).
  const revs =
    typeof (StudentPage as StudentPageFull).demoRevisions === 'function'
      ? (StudentPage as StudentPageFull).demoRevisions(state)
      : null;
  // Returned pieces with pages in (s/feedback.js), as the server's `work` lists a returned piece's work.
  const handed =
    typeof (StudentPage as StudentPageFull).demoHandedIn === 'function'
      ? (StudentPage as StudentPageFull).demoHandedIn(state)
      : {};
  return {
    ok: true,
    v: 1,
    send_work: true,
    assessments: (state.reply.assessments || [])
      .filter(function (a: StudentPageAssessment) {
        return a && (DEMO_TAKES[a.id] || sentFor[a.id] || (revs && revs[a.id]) || handed[a.id]);
      })
      .map(function (a: StudentPageAssessment) {
        if (revs && revs[a.id]) return revisionWork(a, revs[a.id], day);
        if (handed[a.id] && !DEMO_TAKES[a.id] && !sentFor[a.id]) return handedWork(a, handed[a.id]);
        return takenWork(a, sentFor[a.id] || null, day);
      }),
  };
}

/* A piece the sample takes work for, or `rec`, what has been handed in for it. */
function takenWork(a: StudentPageAssessment, rec: StudentPageState['demoSent'][string] | null, day: string) {
  const takes = DEMO_TAKES[a.id] || {};
  const due = a.due_date ? String(a.due_date).slice(0, 10) : '';
  const closes = takes.after === 'stop' && due ? due : null;
  const open = !closes || day <= closes;
  return {
    id: a.id,
    students_send: takes.students_send || 'nothing',
    open: open,
    closes_on: closes,
    late_now: !!due && day > due,
    sent: rec
      ? {
          submission_id: rec.id,
          sent_at: rec.at,
          sent_by: rec.teacherOnly ? 'teacher' : 'student',
          on_paper: false,
          is_late: rec.late,
          note: rec.note,
          pages: rec.pages.length + (rec.teacherPages || 0),
          grading: !!takes.graded || !!rec.grading,
          can_change: open && !takes.graded && !rec.grading && !rec.teacherOnly,
          thumbs: rec.pages.map(function (pg: { url: string; thumbUrl: string }) {
            return pg.thumbUrl || pg.url;
          }),
          teacher_pages: rec.teacherPages || 0, // Demo Mode's own, as thumbs are
          writing: rec.writing ? rec.writing.chars : 0,
        }
      : null,
    sending: null,
  };
}

/* A returned piece whose pages are in, in `work`'s shape: it takes no
   more work, and its work in is being graded (it came back), so nothing
   of it can be changed. */
function handedWork(a: StudentPageAssessment, h: StudentDemoHandedIn) {
  return {
    id: a.id,
    students_send: 'nothing',
    open: false,
    closes_on: null,
    late_now: false,
    sent: {
      submission_id: 'demo-in-' + a.id,
      sent_at: h.sent_at,
      sent_by: h.sent_by,
      on_paper: false,
      is_late: false,
      note: null,
      pages: h.pages,
      grading: true,
      can_change: false,
      thumbs: [],
      teacher_pages: h.sent_by === 'teacher' ? h.pages : 0,
    },
    sending: null,
  };
}

/* A piece returned for revision, in `work`'s shape (S11-F2): it takes
   photos while the request is open, and what is in is the newest version,
   as the contract's `sent` is: the revision once sent, the first version
   until then. The first version is being graded (it has its grade), so it
   can't be changed; a revision can be until the teacher starts grading it.
   Late is judged by Revise By. */
function revisionWork(a: StudentPageAssessment, r: StudentDemoRevision, day: string) {
  const rec = r.revision;
  const open = !r.returned;
  return {
    id: a.id,
    students_send: 'photos',
    open: open,
    closes_on: null,
    late_now: !!r.revise_by && day > r.revise_by,
    sent: rec
      ? {
          submission_id: 'demo-rev-' + a.id,
          sent_at: rec.at,
          sent_by: 'student',
          on_paper: false,
          is_late: !!rec.late,
          note: rec.note,
          pages: rec.pages.length,
          grading: !!rec.grading || !open,
          can_change: open && !rec.grading,
          thumbs: rec.pages.map(function (pg: { url: string; thumbUrl: string }) {
            return pg.thumbUrl || pg.url;
          }),
          teacher_pages: 0,
        }
      : {
          submission_id: 'demo-sub-' + a.id,
          sent_at: r.first_sent_at,
          sent_by: 'student',
          on_paper: false,
          is_late: false,
          note: null,
          pages: r.first_thumbs.length,
          grading: true,
          can_change: false,
          thumbs: [],
          teacher_pages: 0,
        },
    sending: null,
  };
}
