// A student's results, worked out here instead of on their device
// (docs/plans/student-results-on-server-design.md).
//
// A request with `shape: 2` gets the route's reply as it always was, and
// beside it `results`: what each piece came to, in words ready to show, and
// My Learning. The math is the app's own (layer/grades/ through
// layer/student-page/ and shared/student-view.ts), packed into one file by
// scripts/build-student-math.mjs and handed in by index.ts. Nothing here
// works out or words a grade.
//
// ONE STUDENT AT A TIME. That math keeps the student it is working on in
// shared memory, and one running copy of this function answers many students
// at once. So a student is put in, worked out and cleared inside view(),
// which must never wait on anything: no async, no await, no callback that
// runs later. tests/student-results.test.js fails if it does.
//
// Kept free of Deno and database imports, as handler.ts is.

type Json = Record<string, unknown>;

/** The packed math (supabase/functions/_shared/student-math.gen.js). */
export type StudentMath = {
  FINGERPRINT: string;
  StudentData: { fromServer: (reply: Json) => unknown; use: (page: unknown) => void };
  StudentView: {
    fromPage: (reply: Json, page: unknown, work: null, feedback: Json | null, groups: null) => unknown;
  };
};

const isObject = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v);
const object = (v: unknown): Json => (isObject(v) ? v : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** The named fields of one object, where it has them. */
function only(from: unknown, keys: string[]): Json {
  const src = object(from);
  const out: Json = {};
  for (const k of keys) if (src[k] !== undefined) out[k] = src[k];
  return out;
}

// What a piece's entry holds. `kind` is as the page alone knows it: work handed in comes from other routes.
const PIECE = ['kind', 'feedbackOnly', 'updated', 'updatedAt', 'unseen', 'result', 'comment', 'competencies', 'rubric'];
// My Learning names its pieces by id: each is in `pieces` already.
const idsOf = (v: unknown): unknown[] => list(v).map(p => object(p).id);

/* One student in, their page worked out, and the student out again, in one
   uninterrupted step. Not async, and it must stay so (see the top). */
function view(math: StudentMath, page: Json, feedback: Json | null): Json {
  try {
    const p = math.StudentData.fromServer(page);
    math.StudentData.use(p);
    return object(math.StudentView.fromPage(page, p, null, feedback, null));
  } finally {
    math.StudentData.use(null);
  }
}

/** `results` for a good `page` reply, already through its field list (card-routes.ts). Throws when the math does. */
export function pageResults(math: StudentMath, page: Json): Json {
  const v = view(math, page, null);
  const pieces: Json = {};
  for (const p of list(v.work)) pieces[String(object(p).id)] = only(p, PIECE);
  const learning = isObject(v.learning) ? v.learning : null;
  // StudentView answers null when My Learning would not work out. That is a fault, never "off".
  if (page.show_my_learning === true && !learning) throw new Error('my learning');
  return {
    math: math.FINGERPRINT,
    pieces,
    learning: learning && { ...learning, work: idsOf(learning.work), missing: idsOf(learning.missing) },
  };
}

/** Whether a good `feedback` reply holds a returned revision, whose Before is a result. */
export function hasBefore(feedback: Json): boolean {
  return list(feedback.assessments).some(a => {
    const rv = object(object(a).revision);
    return rv.state === 'returned' && isObject(rv.first_grade);
  });
}

/** `results` for a good `feedback` reply: each returned revision's Before and After, by piece. */
export function feedbackResults(math: StudentMath, feedback: Json, page: Json): Json {
  const before: Json = {};
  for (const p of list(view(math, page, feedback).work)) {
    const b = object(object(p).revision).before;
    if (isObject(b)) before[String(object(p).id)] = b;
  }
  return { math: math.FINGERPRINT, before };
}
