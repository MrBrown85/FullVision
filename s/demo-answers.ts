/* Demo Mode's answers: the sample card, class and pages, made on the device in the shapes the student-submit
   function answers with. */
import { StudentDemoLearning } from './demo-learning.ts';
import { demoScienceRubrics } from './demo-rubrics.ts';
import type { StudentAppState } from './app.ts';

const demoLearning = StudentDemoLearning.demoLearning;

/** The page's state, handed over by s/app.ts as it loads. */
let pageState: StudentAppState;
export function shareDemoState(state: StudentAppState) {
  pageState = state;
}

// The sample card's code is a card's eight characters, shown P3R8-WDK4.
export const DEMO = { code: 'P3R8WDK4', number: '1234567', password: '4821', tries: 5 };
/* Demo Mode stays signed in across a refresh until Sign Out (Colin, Dec 5 2026: "it should stay logged in
   until we manually log out of it"): the sample’s address is kept in this tab only, and opening
   that address again goes straight to Cece's page. Only the address: what was seen, reacted or sent starts
   again, and the device's own storage keeps nothing, as Demo Mode always has. Closing the tab ends it. */
const DEMO_IN_KEY = 'fv-s-demo-in';
export function demoKept() {
  try {
    return sessionStorage.getItem(DEMO_IN_KEY) || '';
  } catch (e) {
    return '';
  }
}
export function keepDemo(hash: string) {
  try {
    if (hash) sessionStorage.setItem(DEMO_IN_KEY, hash);
    else sessionStorage.removeItem(DEMO_IN_KEY);
  } catch (e) {
    /* storage off: the sample signs in again after a refresh */
  }
}
export function isoDay(offset: number) {
  const t = new Date();
  t.setDate(t.getDate() + offset);
  return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
}

// Cece is in Grade 8.
export function demoBirthday() {
  return new Date().getFullYear() - 13 + '-03-14';
}

/* The sample class as the server holds it: each piece of work with the
   teacher's working copy and its Draft or Returned record (grade_return,
   plan 1.2). Some work is returned, some is a draft, one returned grade
   has a newer draft over it, and some is not graded. */
export function demoClass() {
  const cls = demoScience();
  // #demo-card-group: one more piece, sent by Cece's group (S12-F1); every other demo is as it was.
  if (pageState.demo && pageState.demo.group) {
    cls.work.unshift({
      id: 'demo-cell-model',
      title: 'Cell Model Project',
      date: isoDay(-3),
      due_date: isoDay(5),
      tag_ids: ['demo-com'],
      unit: 'Unit 1: Cells',
      category: 'Projects',
      about: 'With your group, build a model of a plant or animal cell. Label every part.',
    } as (typeof cls.work)[number]);
  }
  /* #demo-card-revise (S11-F2): one more piece, whose revision has come
     back: its first version was Developing + and Proficient, the revision
     is Proficient and Proficient (s/feedback.js keeps the request and the
     first version's grade). The Cell Microscope Lab is returned for
     revision there too. */
  if (pageState.S && pageState.S.demoRec && window.RecStudent) cls.work.unshift(window.RecStudent.demoPiece(isoDay));
  // #demo-card-feed: a long list still to do, the last with a handout (s/handouts.js demoFeed).
  if (pageState.demo && pageState.demo.feed && (StudentPage as StudentPageFull).demoFeed)
    cls.work = cls.work.concat((StudentPage as StudentPageFull).demoFeed(isoDay));
  // The sample quiz (s/quiz.js), only with the quizzes switch on.
  if ((StudentPage as StudentPageFull).demoQuiz)
    cls.work = cls.work.concat((StudentPage as StudentPageFull).demoQuiz(isoDay));
  if (pageState.demo && pageState.demo.revise) {
    cls.work.unshift({
      id: 'demo-vaccine',
      title: 'How Vaccines Work',
      date: isoDay(-15),
      due_date: isoDay(-10),
      tag_ids: ['demo-com', 'demo-qp'],
      unit: 'Unit 2: Body Systems',
      category: 'Projects',
      working: {
        score: { value: null, comment: 'Your third example makes the explainer complete.' },
        tag_scores: [
          { tag_id: 'demo-com', value: 3, modifier: 0, comment: null },
          { tag_id: 'demo-qp', value: 3, modifier: 0, comment: null },
        ],
      },
      ret: { is_draft: false, returned_at: isoDay(-2) + 'T20:15:00Z', returned_copy: null },
    });
  }
  return cls;
}
function demoScience(): StudentDemoClass {
  function level(tagId: string, value: number, modifier?: number) {
    return { tag_id: tagId, value: value, modifier: modifier || 0, comment: null };
  }
  function criterion(id: string, value: number, modifier: number, comment: string) {
    return { criterion_id: id, value: value, modifier: modifier || 0, comment: comment || null };
  }
  function at(offset: number) {
    return isoDay(offset) + 'T20:15:00Z';
  }
  return {
    student: { enrollment_id: 'demo-cece', first_name: 'Cece' },
    // teacher_name as the server sends it: named over bulletins (Dec 5 2026).
    course: { id: 'demo-science-8', name: 'Science 8', block: 'B', grading_scale: null, teacher_name: 'Ms. Rivera' },
    // The class's categories and what each weighs (category_percent is worked out from them as the server does).
    categories: [
      { name: 'Labs and Investigations', weight: 50 },
      { name: 'Quizzes', weight: 30 },
      { name: 'Projects', weight: 20 },
      { name: 'Practice', weight: 0 },
    ],
    rubrics: demoScienceRubrics(),
    work: [
      {
        id: 'demo-fair',
        title: 'Science Fair Proposal',
        date: isoDay(-1),
        due_date: isoDay(4),
        tag_ids: ['demo-qp', 'demo-pc'],
        rubric_id: 'demo-rubric-proposal',
        unit: 'Unit 2: Body Systems',
        category: 'Projects',
        about: 'Choose a question you can test. Write your question, what you predict, and the steps you will follow.',
        core: ['CT', 'CRT'],
        // Two handouts, so the card's carousel shows one after the other (s/page-carousel.js);
        // their pages are the site's own pictures (s/handouts.js). No link: the sample names no other host.
        resources: [
          { id: 'demo-res-planner', kind: 'pdf', title: 'Proposal Planner', url: null, page_count: 2 },
          { id: 'demo-res-safety', kind: 'pdf', title: 'Lab Safety Checklist', url: null, page_count: 1 },
        ],
      },
      {
        // A draft, never returned: the student sees the piece and its date only.
        id: 'demo-poster',
        title: 'Disease Research Poster',
        date: isoDay(-9),
        due_date: isoDay(-2),
        tag_ids: ['demo-pa', 'demo-com'],
        unit: 'Unit 2: Body Systems',
        category: 'Projects',
        about: 'Make a poster about one disease: what causes it, how it spreads, and how the body fights it.',
        core: ['COM', 'CRT'],
        // A handout the teacher attached (Handouts and Links): its pages are the site's own pictures (s/handouts.js).
        resources: [{ id: 'demo-res-checklist', kind: 'pdf', title: 'Poster Checklist', url: null, page_count: 2 }],
        working: {
          score: { value: null, comment: 'Draft: two of your sources are missing.' },
          tag_scores: [level('demo-pa', 1), level('demo-com', 1)],
        },
        ret: { is_draft: true, returned_at: null, returned_copy: null },
      },
      {
        id: 'demo-quick',
        title: 'Immune System Quick Check',
        date: isoDay(-7),
        due_date: isoDay(-5),
        unit: 'Unit 2: Body Systems',
        category: 'Quizzes',
        score_mode: 'points',
        max_points: 12,
        status: 'NS',
        // Missing, with the teacher's handout: its pages show on the card to swipe through.
        resources: [{ id: 'demo-res-study', kind: 'pdf', title: 'Study Guide', url: null, page_count: 2 }],
      },
      {
        id: 'demo-energy',
        title: 'Energy Transfer Investigation',
        date: isoDay(-13),
        due_date: isoDay(-8),
        tag_ids: ['demo-pa'],
        unit: 'Unit 1: Cells',
        category: 'Labs and Investigations',
        working: {
          score: { value: null, comment: 'Your data table shows every transfer. Well done.' },
          tag_scores: [level('demo-pa', 4)],
        },
        ret: { is_draft: false, returned_at: at(-6), returned_copy: null },
      },
      {
        id: 'demo-quiz',
        title: 'Cell Structure Quiz',
        date: isoDay(-11),
        due_date: isoDay(-11),
        unit: 'Unit 1: Cells',
        category: 'Quizzes',
        score_mode: 'points',
        max_points: 10,
        working: { score: { value: 8, comment: '' } },
        ret: { is_draft: false, returned_at: at(-9), returned_copy: null },
      },
      {
        id: 'demo-lab',
        title: 'Cell Microscope Lab',
        date: isoDay(-18),
        due_date: isoDay(-14),
        rubric_id: 'demo-rubric-lab',
        tag_ids: ['demo-qp', 'demo-pc'],
        unit: 'Unit 1: Cells',
        category: 'Labs and Investigations',
        working: {
          score: { value: null, comment: 'Careful focusing. Label the nucleus next time.' },
          // The teacher's comment on each criterion, as Your Rubric shows it under the level.
          rubric_scores: [
            criterion('demo-crit-method', 3, 0, 'Every step is there, in order.'),
            criterion('demo-crit-drawing', 2, 1, 'Label the nucleus and the cell wall.'),
          ],
        },
        ret: { is_draft: false, returned_at: at(-10), returned_copy: null },
      },
      {
        // Returned, then changed: the change waits as a draft and the
        // student keeps the grade that was returned.
        id: 'demo-essay',
        title: 'Ecosystem Connections Essay',
        date: isoDay(-24),
        due_date: isoDay(-17),
        tag_ids: ['demo-com'],
        category: 'Projects',
        working: {
          score: { value: null, comment: 'Draft: much clearer after your rewrite.' },
          tag_scores: [level('demo-com', 3, 1)],
        },
        ret: {
          is_draft: true,
          returned_at: at(-14),
          returned_copy: {
            score: { value: null, comment: 'Explain how the food web changes when one species goes.' },
            tag_scores: [level('demo-com', 2)],
          },
        },
      },
      {
        id: 'demo-kmt',
        title: 'KMT & States of Matter Lab',
        date: isoDay(-27),
        due_date: isoDay(-22),
        tag_ids: ['demo-pc'],
        category: 'Labs and Investigations',
        status: 'LATE',
        working: { score: { value: null, comment: '' }, tag_scores: [level('demo-pc', 3)] },
        ret: { is_draft: false, returned_at: at(-19), returned_copy: null },
      },
      {
        // Returned as Incomplete, then changed and returned again: Updated,
        // until the student has opened it.
        id: 'demo-contract',
        title: 'Lab Safety Contract',
        date: isoDay(-32),
        due_date: isoDay(-30),
        category: 'Practice',
        score_mode: 'complete',
        working: { score: { value: 1, comment: '' } },
        ret: {
          is_draft: false,
          returned_at: at(-3),
          returned_copy: null,
          previous_copy: { score: { value: 0, comment: '' } },
          updated_at: at(-3),
          seen_at: at(-20),
        },
      },
    ],
  };
}

const DEMO_TAGS = {
  'demo-qp': {
    label: 'Questioning and Predicting',
    code: 'QP',
    i_can: ['I can ask a question that can be tested and say what I expect to happen.'],
  },
  'demo-pc': {
    label: 'Planning and Conducting',
    code: 'PC',
    i_can: ['I can plan a fair test and carry it out safely.'],
  },
  'demo-pa': {
    label: 'Processing and Analyzing Data',
    code: 'PA',
    i_can: ['I can find patterns in my data and explain what they show.'],
  },
  'demo-com': { label: 'Communicating', code: 'COM', i_can: ['I can share what I found in words and diagrams.'] },
  'demo-hum-evidence': {
    label: 'Evidence',
    code: 'EV',
    i_can: ['I can use evidence from sources to back up what I say.'],
  },
};
StudentDemoLearning.configure({ DEMO_TAGS: DEMO_TAGS });

// The Core Competencies by the names the server sends (shared/constants.js's labels, in its order).
const DEMO_CORE = [
  ['COM', 'Communicating'],
  ['COL', 'Collaborating'],
  ['CT', 'Creative Thinking'],
  ['CRT', 'Critical & Reflective Thinking'],
  ['PPI', 'Personal & Cultural Identity'],
  ['PAR', 'Personal Awareness & Responsibility'],
  ['SAR', 'Social Awareness & Responsibility'],
];
function demoCore(ids: string[] | undefined) {
  return DEMO_CORE.filter(function (c) {
    return (ids || []).indexOf(c[0]) >= 0;
  }).map(function (c) {
    return { id: c[0], name: c[1] };
  });
}

/* What a sample piece's category counts, by the server's rule
   (migrations/local-test/s4-m1-contract.md, "category_percent"). */
function demoPercent(cls: StudentDemoClass, w: StudentDemoWork, system: string) {
  const cats = cls.categories || [];
  const k = cats.filter(function (c: { name: string; weight: number }) {
    return c.name === w.category;
  })[0];
  if (!k || w.score_mode === 'dibels') return null;
  if (k.weight === 0) return 0;
  const total = cats.reduce(function (sum: number, c: { name: string; weight: number }) {
    return sum + c.weight;
  }, 0);
  return system !== 'proficiency' && total === 100 ? k.weight : null;
}

/* How many pieces wait for the student in a sample class, by the
   server's rule (to_do): not a reading benchmark, and Missing, or not
   Excused and never returned. */
function demoToDo(cls: StudentDemoClass) {
  return cls.work.filter(function (w: StudentDemoWork) {
    if (w.score_mode === 'dibels') return false;
    return w.status === 'NS' || (w.status !== 'EXC' && !returnedGrade(w));
  }).length;
}

/* The second sample class, for Add Card (Switching Classes): one
   piece returned, one a draft, one not graded yet. */
const DEMO_SECOND = 'demo-cece-hum';
function demoSecondClass(): StudentDemoClass {
  return {
    student: { enrollment_id: DEMO_SECOND, first_name: 'Cece' },
    course: {
      id: 'demo-humanities-8',
      name: 'Humanities 8',
      block: 'A',
      grading_scale: null,
      teacher_name: 'Mr. Okafor',
    },
    rubrics: [],
    work: [
      {
        id: 'demo-hum-worldview',
        title: 'Thinking It Through: A Changing Worldview',
        date: isoDay(-2),
        due_date: isoDay(3),
        tag_ids: ['demo-hum-evidence'],
        unit: 'Unit 1: Medieval Europe',
      },
      {
        // A draft, never returned: the date only.
        id: 'demo-hum-feudal',
        title: 'Feudalism Paragraph',
        date: isoDay(-8),
        due_date: isoDay(-4),
        tag_ids: ['demo-hum-evidence'],
        working: {
          score: { value: null, comment: 'Draft: add one more piece of evidence.' },
          tag_scores: [{ tag_id: 'demo-hum-evidence', value: 2, modifier: 0, comment: null }],
        },
        ret: { is_draft: true, returned_at: null, returned_copy: null },
      },
      {
        id: 'demo-hum-map',
        title: 'Medieval Europe Map',
        date: isoDay(-15),
        due_date: isoDay(-12),
        tag_ids: ['demo-hum-evidence'],
        working: {
          score: { value: null, comment: 'Clear labels and a careful key.' },
          tag_scores: [{ tag_id: 'demo-hum-evidence', value: 3, modifier: 0, comment: null }],
        },
        ret: { is_draft: false, returned_at: isoDay(-10) + 'T20:15:00Z', returned_copy: null },
      },
    ],
  };
}

// The sample class an enrollment opens.
function demoClassFor(enrollment: string) {
  return enrollment === DEMO_SECOND ? demoSecondClass() : demoClass();
}

/* Demo Mode's stand-in for the server's one reader of a student's grade
   (student_submit._returned_grade, plan 1.2): nothing for a grade never
   returned, the returned copy while a newer draft waits, the working copy
   otherwise. */
export function returnedGrade(work: StudentDemoWork) {
  const ret = work.ret;
  if (!ret || !ret.returned_at || !work.working) return null;
  const grade = ret.is_draft ? ret.returned_copy : work.working;
  if (!grade) return null;
  return demoRows(grade);
}

/* A grade's rows as the copy the server sends (migrations/
   2026110902_grade_return.sql, 3): the score, its + or −, the Overall
   Comment, a level per competency, a level per criterion, the ticks. */
function copyOf(rows: StudentDemoGrade | null) {
  if (!rows) return null;
  const score = rows.score || {};
  function level(r: StudentDemoScoreRow, criterion: boolean) {
    const out: StudentDemoLevel = { value: r.value, modifier: r.modifier || 0, comment: r.comment || null };
    if (criterion) out.beyond = r.beyond || null;
    // The line for this student alone on group work, only when there is one.
    if (criterion && r.own) out.own = r.own;
    return out;
  }
  const copy = {
    v: 1,
    value: score.value == null ? null : score.value,
    modifier: score.value == null ? 0 : score.modifier || 0,
    comment: score.comment || null,
    tags: {} as Record<string, StudentDemoLevel>,
    criteria: {} as Record<string, StudentDemoLevel>,
    checks: [],
  };
  (rows.tag_scores || []).forEach(function (r: StudentDemoScoreRow & { tag_id: string }) {
    copy.tags[r.tag_id] = level(r, false);
  });
  (rows.rubric_scores || []).forEach(function (r: StudentDemoScoreRow & { criterion_id: string }) {
    copy.criteria[r.criterion_id] = level(r, true);
  });
  return copy;
}

function demoRows(grade: StudentDemoGrade) {
  return {
    score: grade.score || { value: null, comment: '' },
    tag_scores: grade.tag_scores || [],
    rubric_scores: grade.rubric_scores || [],
  };
}

function demoKlass(cls: StudentDemoClass) {
  return {
    enrollment_id: cls.student.enrollment_id,
    student: { first_name: cls.student.first_name },
    course: { name: cls.course.name, block: cls.course.block },
    to_do: demoToDo(cls),
  };
}

// A sample category's id, from its name: "Labs and Investigations" is demo-cat-labs-and-investigations.
export function demoCategoryId(name: string) {
  return (
    'demo-cat-' +
    String(name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
  );
}

/* The `page` reply for the sample class, in the server's shape
   (student_submit.page). A draft is in none of it. `system`:
   proficiency, letter or both. The one thing here the server does not
   send is the class's id; the page needs none and gives a real class a
   key of its own. */
export function demoPage(system: string | undefined, enrollment: string) {
  if (enrollment !== DEMO_SECOND && StudentData.demoPaused(localStorage)) return { ok: false, error: 'closed' };
  const cls = demoClassFor(enrollment);
  const seen = (pageState.demo && pageState.demo.seen) || {};
  const learning = StudentData.demoShowsGrade(
    !(pageState.demo && pageState.demo.noLearning),
    enrollment === DEMO_SECOND,
    localStorage,
  );
  return {
    ok: true,
    v: 1,
    // Show My Learning is on in Demo Mode (#demo-card-no-learning: off), so My Learning shows the grade.
    show_my_learning: learning,
    learning: learning ? demoLearning(cls, system || 'proficiency') : null,
    expires_at: null, // no end, as a live session (2026120701)
    student: cls.student,
    course: Object.assign({}, cls.course, {
      grading_system: system || 'proficiency',
      level_order: 'desc',
      round_percent: null,
    }),
    classes: demoClasses(),
    // The sample classes' competencies, by the names a card shows beside each level.
    tags: DEMO_TAGS,
    rubrics: cls.rubrics,
    assessments: cls.work.map(function (w) {
      const rows = returnedGrade(w);
      // Missing and Excused win at once: no grade is sent under either.
      const hidden = w.status === 'NS' || w.status === 'EXC';
      const back = rows ? w.ret : null;
      return {
        id: w.id,
        title: w.title,
        date: w.date,
        due_date: w.due_date || null,
        // When the teacher made it: the morning of its date.
        created_at: w.date + 'T16:00:00+00:00',
        score_mode: w.score_mode || 'proficiency',
        max_points: w.max_points || null,
        weight: 1,
        rubric_id: w.rubric_id || null,
        tag_ids: w.tag_ids || [],
        description: w.about || null,
        module_name: w.unit || null,
        category_name: w.category || null,
        // My Learning's What Makes Up Your Grade groups pieces by it.
        category_id: w.category ? demoCategoryId(w.category) : null,
        category_percent: demoPercent(cls, w, system || 'proficiency'),
        core_competencies: demoCore(w.core),
        resources: w.resources || [],
        // Missing, Excused and Late are never drafts: they show at once.
        status: w.status || null,
        returned_at: back ? back.returned_at : null,
        updated_at: (back && back.updated_at) || null,
        seen_at: seen[w.id] || (back && back.seen_at) || null,
        grade: hidden ? null : copyOf(rows),
        previous: hidden || !back || !back.previous_copy ? null : copyOf(demoRows(back.previous_copy)),
      };
    }),
  };
}

// The classes the sample session has opened, as the server lists them.
function demoClasses() {
  const opened =
    pageState.demo && pageState.demo.classes && pageState.demo.classes.length
      ? pageState.demo.classes
      : [demoClass().student.enrollment_id];
  return opened.map(function (e) {
    return demoKlass(demoClassFor(e));
  });
}

/* The sample card, or, while a card is being added, the second sample
   class's card: HTMLElement code opens it. */
export function demoCard() {
  if (pageState.demo.wrong >= DEMO.tries) return { ok: false, error: 'card_locked' };
  if (!pageState.adding && StudentData.demoPaused(localStorage)) return { ok: false, error: 'closed' }; // paused by the teacher
  const cls = pageState.adding ? demoSecondClass() : demoClass();
  return {
    ok: true,
    kind: 'card',
    student: { first_name: 'Cece' },
    course: { name: cls.course.name, block: cls.course.block },
    check: pageState.demo.check,
    also_password: false,
  };
}

/* Nothing typed goes in: Demo Mode skips the check. Five wrong tries
   lock the card, as the server does. From the start
   screen a right answer starts a new session; Add Card (`add`)
   joins the one sent and gives back no new token. */
export function demoVerify(body: StudentRouteBody, add: boolean) {
  const right =
    pageState.demo.check === 'password'
      ? body.password === DEMO.password
      : (!body.birthday && !body.student_number) ||
        body.birthday === demoBirthday() ||
        body.student_number === DEMO.number;
  if (right) {
    const cls = add ? demoSecondClass() : demoClass();
    const e = cls.student.enrollment_id;
    if (!add) pageState.demo.classes = [];
    if (pageState.demo.classes.indexOf(e) < 0) pageState.demo.classes.push(e);
    return {
      ok: true,
      session_token: add ? null : 'demo',
      expires_at: null,
      enrollment_id: e,
      classes: demoClasses(),
    };
  }
  pageState.demo.wrong += 1;
  if (pageState.demo.wrong >= DEMO.tries) return { ok: false, error: 'card_locked' };
  return { ok: false, error: 'wrong_identity', tries_left: DEMO.tries - pageState.demo.wrong };
}

export const DEMO_ANSWERS: Record<string, (body: StudentRouteBody) => StudentRouteReply> = {
  card: demoCard,
  verify: function (body: StudentRouteBody) {
    return demoVerify(body, false);
  },
  'add-card': function (body: StudentRouteBody) {
    return demoVerify(body, true);
  },
  page: function (body: StudentRouteBody) {
    // Only a class the sample session has opened, as the server answers.
    if (pageState.demo.classes.indexOf(body.enrollment_id as string) < 0) return { ok: false, error: 'not_found' };
    return window.RowOwnerDemo.page(demoPage(pageState.demo.system, body.enrollment_id as string), pageState.demo);
  },
  seen: function (body: StudentRouteBody) {
    const ids = body.assessment_ids || [];
    ids.forEach(function (id: string) {
      pageState.demo.seen[id] = new Date().toISOString();
    });
    return { ok: true, seen: ids.length };
  },
  done: function () {
    return { ok: true };
  },
};
