/**
 * The new Write Comments (data-api/reportComments.ts) against today's page, really drawn
 * (teacher/page-reports.ts): made-up classes, every student in every report. The same comments, states and order, and
 * nobody else's words. It goes when the old page does.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { runInThisContext } from 'node:vm';
import { parseHTML } from 'linkedom';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import {
  keepLastStudent,
  readComments,
  readLastStudent,
  readReports,
  readReportShown,
  readSupports,
} from '../data-api/reportComments.ts';
import { pronounWords } from '../data-api/pronouns.ts';
import { readRoster } from '../data-api/roster.ts';

for (const file of ['teacher/report-one-head.ts', 'teacher/page-reports.ts'])
  runInThisContext(appSource(file), { filename: file });

const SHELL =
  '<html><body><div id="page-layout"><div id="sidebar-mount"></div><button id="sidebar-toggle"></button><div id="main"></div></div></body></html>';
const old = {};

beforeAll(() => {
  // The deadlines above pass, or not, by this day.
  vi.useFakeTimers({ now: new Date('2026-12-23T19:00:00Z'), toFake: ['Date'] });
  old.document = globalThis.document;
  old.annotate = window.setSidebarAnnotator;
  const { document, window: made } = parseHTML(SHELL);
  // linkedom's select can be read and not set, and its options have no words.
  Object.defineProperty(made.HTMLSelectElement.prototype, 'value', {
    get() {
      return (this.querySelector('option[selected]') ?? this.options[0])?.value ?? '';
    },
    set(value) {
      for (const each of this.options) each.toggleAttribute('selected', each.value === value);
    },
  });
  Object.defineProperty(made.HTMLOptionElement.prototype, 'text', {
    get() {
      return this.textContent;
    },
  });
  globalThis.document = document;
  window.removeEventListener ??= () => {};
});
afterAll(() => {
  vi.useRealTimers();
  globalThis.document = old.document;
});

/** The same numbers every run, so a failure can be run again. A small seed's first number is always near 0. */
function chance(seed) {
  let at = (seed * 48271 ** 2) % 2147483647;
  return () => (at = (at * 48271) % 2147483647) / 2147483647;
}

const SAID = [
  '',
  '   ',
  'Works well in a group.\n\nAsks good questions.\nHands in work.',
  '<p>An old comment &amp; its <b>tags</b>.</p><p>&#8220;Two&#x2019;s&#8221;&nbsp;&lt;3 &amp;lt;</p><ul><li>One</li><li>Two</li></ul>',
  'If a < b then b > a, &amp; no tags.',
  '<script>alert(1)</script>',
  'x'.repeat(1032),
  '<P>Capital <B>letters</B>.</P><P> </P><BR><BR><P>A long way down.</P>',
  'Ana works hard. The IE stands until December 10. Keep going.',
  'Hand it in by [date]. Then “rest.” Well done… The IE ends December 1!',
  'The IE stands until [date].',
  // An emoji typed in is kept. Today's page reads an emoji's code wrongly, and what it shows is what this is held to.
  'A great term 🎉👩🏽‍🔬. Keep going!',
  '<p>A great term 🎉 &#128512; &#x1F600; &#8212; caf&#233; &#39;ok&#39;.</p>',
];
/** Passed, still to come, after the school year, no day at all, and none picked. */
const DEADLINES = ['2026-12-10', '2027-01-15', '2027-08-01', '2026-13-45', null];
/** Its Term 2 has no report. */
const SCHOOL = REPORTING_TERM_PRESETS.schools.find(({ id }) => id === 'earlmarriott').terms;
const TERMS = {
  none: [],
  own: [
    { ordinal: 1, label: 'Fall', starts_on: '2026-09-08', ends_on: '2026-11-27' },
    { ordinal: 2, label: '', starts_on: '2026-11-28', ends_on: '2027-02-26' },
    { ordinal: 3, label: 'Spring', starts_on: '2027-03-01', ends_on: '2027-06-24' },
  ],
  school: SCHOOL.map(({ label, starts_on, ends_on }, i) => ({ ordinal: i + 1, label, starts_on, ends_on })),
};

/** A new class each time, and new students: today's page keeps what it has drawn, and saves as it draws. */
function makeClass(seed, terms) {
  const CID = `made-${terms}-${seed}`;
  const next = chance(seed);
  const pick = list => list[Math.floor(next() * list.length)];
  COURSES[CID] = {
    id: CID,
    name: 'Made Up 12',
    gradingSystem: pick(['letter', 'proficiency', 'both']),
    gradeLevel: '12',
  };
  _cache.students[CID] = Array.from({ length: 6 }, (_, i) => ({
    id: `${CID}-s${i}`,
    firstName: pick(['Ana', 'Ben', 'Cy', 'Dee']),
    lastName: pick(['Reyes', 'Singh', 'Wong']),
    pronouns: pick(['', 'she/her', 'they/them']),
    designations: pick([[], ['ELL'], ['Q'], ['ELL', 'G']]),
  }));
  for (const name of ['categories', 'assessments']) _cache[name][CID] = [];
  for (const name of ['scores', 'statuses', 'overrides', 'observations', 'reflections']) _cache[name][CID] = {};
  _cache.learningMaps[CID] = { sections: [] };
  _cache.courseConfigs[CID] = { reportingTerms: TERMS[terms] };
  // Reports 5 and 7 are in no class's list: a term taken out leaves its comments behind.
  _cache.termRatings[CID] = Object.fromEntries(
    _cache.students[CID].map(({ id }) => [
      id,
      Object.fromEntries(
        [7, 1, 3, 2, 5]
          .filter(() => next() < 0.7)
          .map(n => {
            const said = pick(SAID);
            const isApproved = next() < 0.5;
            return [
              `term-${n}`,
              {
                narrative: said.trim() ? `${said} [${id} ${n}]` : said,
                approvedAt: isApproved ? `2026-1${pick([0, 1, 2])}-0${n}T19:00:00Z` : null,
                ieDeadline: pick(DEADLINES),
                draftMeta: { note: `Never shown [${id} ${n}]` },
              },
            ];
          }),
      ),
    ]),
  );
  clearProfCache();
  return CID;
}

const find = selector => document.querySelector(selector);
const wordsIn = selector => find(selector)?.textContent.trim() ?? '';
const isShown = selector => find(selector) !== null && !find(selector).closest('[hidden]');

/** linkedom leaves a text box's words escaped, which a browser doesn't. */
function typedIn(box) {
  const words = document.createElement('div');
  words.innerHTML = box.textContent;
  return words.textContent;
}

/** What today's page draws for each student in one report. */
function drawToday(CID, report) {
  let annotate;
  window.setSidebarAnnotator = value => (annotate = value ?? annotate);
  find('#report-period').value = `Report ${report}`;
  return ReportQuestionnaire.getTqStudents().map(({ id }, i) => {
    ReportQuestionnaire.tqStudentIndex = i;
    ReportQuestionnaire.tqCommentTab('this');
    const box = find('#tq-narrative');
    const { sub, mark } = annotate(id);
    const tabs = [...document.querySelectorAll('.qn-comment-tabs button')];
    const own = {
      id,
      note: { words: sub, isReady: mark !== '' },
      facts: wordsIn('.qn-head-sub'),
      text: typedIn(box),
      approved: wordsIn('#tq-approved-chip'),
      canCopy: isShown('#tq-copy-btn'),
      tabs: tabs.map(each => each.textContent),
    };
    const earlier = tabs.slice(1).map(({ dataset }) => {
      ReportQuestionnaire.tqCommentTab(dataset.tab);
      return {
        label: wordsIn('.qn-hint').replace('Went home in ', ''),
        paragraphs: [...document.querySelectorAll('.qn-earlier p')].map(p => p.textContent),
      };
    });
    return { ...own, earlier };
  });
}

/** The same, from what the door says. */
function readNew(CID, report) {
  const comments = readComments(CID, report);
  const nameOf = number => readReports(CID).find(each => each.number === number)?.name ?? `Report ${number}`;
  return readRoster(CID).map(({ id, pronouns }) => {
    const comment = comments.find(({ studentId }) => studentId === id);
    const { isWritten } = comment;
    const names = comment.earlier.map(each => nameOf(each.report));
    return {
      id,
      note: {
        words: isWritten ? (comment.isApproved ? '' : 'Needs Approval') : 'No Comment',
        isReady: comment.isApproved,
      },
      facts: [pronouns, ...readSupports(CID, id), 'Student Dashboard ›'].filter(Boolean).join(' · '),
      text: comment.text,
      approved: comment.isApproved ? `Approved ${comment.approvedOn}` : '',
      canCopy: comment.text.trim() !== '',
      tabs: names.length ? ['This Report', ...names] : [],
      earlier: comment.earlier.map(({ text }, i) => ({
        label: `${names[i]} · read only`,
        paragraphs: text.split(/\n\s*\n/).map(each => each.trim()),
      })),
    };
  });
}

beforeEach(() => localStorage.clear());

const CLASSES = Object.keys(TERMS).flatMap(terms => [11, 22, 33, 44].map(seed => [terms, seed]));

it.each(CLASSES)(
  'terms %s, class %i: the same comments, states and order (A16 B1-B4 D1 D2 D9 D14 K26 K28)',
  (terms, seed) => {
    const CID = makeClass(seed, terms);
    // First, and all of it: today's page saves some of what it draws.
    const read = readReports(CID).map(({ number }) => readNew(CID, number));
    PageReports.init({ course: CID, tab: 'questionnaire' });
    try {
      const picker = find('#report-period');
      expect(readReports(CID).map(({ number, name }) => [`Report ${number}`, name])).toEqual(
        [...picker.options].map(option => [option.value, option.textContent]),
      );
      expect(`Report ${readReportShown(CID)}`).toBe(picker.value);
      expect(read).toEqual(readReports(CID).map(({ number }) => drawToday(CID, number)));
    } finally {
      PageReports.destroy();
    }
  },
);

it('no student is given another’s words, nor any a draft’s notes', () => {
  for (const [terms, seed] of CLASSES) {
    const CID = makeClass(seed, terms);
    for (const { number } of readReports(CID)) {
      for (const comment of readComments(CID, number)) {
        for (const { report, text } of [{ report: number, text: comment.text }, ...comment.earlier]) {
          if (text.trim()) expect(text).toContain(`[${comment.studentId} ${report}]`);
        }
        expect(JSON.stringify(comment)).not.toContain('Never shown');
      }
    }
  }
});

it('opens on the student today’s page was left on, until another is opened here (A19)', () => {
  const CID = makeClass(11, 'own');
  PageReports._helpers.tqRemember(CID, 'left-on');
  expect(readLastStudent(CID)).toBe('left-on');
  keepLastStudent(CID, 'opened-here');
  expect(readLastStudent(CID)).toBe('opened-here');
});

it('reads an emoji, and an old code for one, as today’s page does', () => {
  const CID = makeClass(11, 'own');
  const students = getStudents(CID);
  const said = [
    'Great 🎉👩🏽‍🔬',
    '<p>Great 🎉</p>',
    '<p>&#8212; caf&#233; &#x2019;</p>',
    '<p>&#128512;</p>',
    '<p>&#x1F600;</p>',
  ];
  const all = said.map((narrative, i) => [students[i].id, { 'term-1': { narrative } }]);
  saveTermRatings(CID, Object.fromEntries(all));
  const read = readComments(CID, 1);
  PageReports.init({ course: CID, tab: 'questionnaire' });
  const today = drawToday(CID, 1);
  PageReports.destroy();
  const textOf = (list, key) => said.map((_, i) => list.find(each => each[key] === students[i].id).text);
  expect(textOf(read, 'studentId')).toEqual(textOf(today, 'id'));
  // The last two are not the emoji: today's page cuts the code short (report-questionnaire.ts, plainComment).
  expect(textOf(read, 'studentId')).toEqual(['Great 🎉👩🏽‍🔬', 'Great 🎉', '— café ’', '\uF600', '\uF600']);
});

/** The first student's comment in report 2, by the door and then by today's page, which must say the same. */
function shown(CID, narrative, ieDeadline, approvedAt = null) {
  const [{ id }] = getStudents(CID);
  saveTermRatings(CID, { [id]: { 'term-2': { narrative, ieDeadline, approvedAt } } });
  const { text } = readComments(CID, 2).find(({ studentId }) => studentId === id);
  PageReports.init({ course: CID, tab: 'questionnaire', student: id });
  const row = drawToday(CID, 2).find(each => each.id === id);
  PageReports.destroy();
  expect(text).toBe(row.text);
  return text;
}

it('leaves out a draft’s passed deadline, puts in a picked one, and changes no approved comment (N39)', () => {
  const CID = makeClass(11, 'own');
  const passed = 'Ana works hard. The IE stands until December 10. Keep going.';
  expect(shown(CID, passed, '2026-12-10')).toBe('Ana works hard. Keep going.');
  expect(shown(CID, passed, '2026-12-10', '2026-12-01T19:00:00Z')).toBe(passed);
  const unpicked = 'Hand it in by [date]. Keep going.';
  expect(shown(CID, unpicked, null)).toBe('Keep going.');
  expect(shown(CID, unpicked, '2027-01-15')).toBe('Hand it in by January 15. Keep going.');
  expect(shown(CID, 'The IE stands until [date].', null)).toBe('');
  // The date without "IE" beside it, "IE" in another word, and December 1, which is not in December 18.
  for (const [kept, deadline] of [
    ['Come December 10. An IE is open.', '2026-12-10'],
    ['The DIET ends December 10.', '2026-12-10'],
    ['The IE of December 18.', '2026-12-01'],
  ]) {
    expect(shown(CID, kept, deadline)).toBe(kept);
  }
});

it('lets a deadline stand from today, by the class’s clock, to the last school day (N39)', () => {
  const [own, none] = [makeClass(11, 'own'), makeClass(11, 'none')];
  const at = (moment, CID, deadline) => {
    vi.setSystemTime(new Date(moment));
    return shown(CID, 'By [date].', deadline);
  };
  const noon = '2026-12-23T20:00:00Z';
  try {
    expect(at(noon, own, '2026-12-23')).toBe('By December 23.');
    expect(at('2026-12-24T03:00:00Z', own, '2026-12-23')).toBe('By December 23.'); // still the 23rd in BC
    expect(at('2026-12-24T20:00:00Z', own, '2026-12-23')).toBe('');
    expect(at(noon, own, '2027-06-24')).toBe('By June 24.');
    expect(at(noon, own, '2027-06-25')).toBe('');
    // With no terms, September to June, on both sides of the new year.
    for (const moment of [noon, '2027-02-01T20:00:00Z']) {
      expect(at(moment, none, '2027-06-30')).toBe('By June 30.');
      expect(at(moment, none, '2027-07-01')).toBe('');
    }
  } finally {
    vi.setSystemTime(new Date('2026-12-23T19:00:00Z'));
  }
});

it('reads the pronouns on file as today’s page does', () => {
  const on = [
    '',
    'not set',
    'she',
    'He/Him',
    ' she / her ',
    'she/hers',
    'they/theirs',
    'she/they',
    'he/they',
    'they/she',
  ];
  on.push(
    'xe/xem',
    'xe/xem/xyr',
    'xe/they',
    'ze/hir/hir',
    'ze/hir',
    'ey/em',
    'fae/faer',
    'it/its',
    'co/they',
    'co/cos',
  );
  on.push('he/hym', 'she/she', 'a/b', 'he/him/his/x', 'they/him');
  for (const each of on) {
    const { subj, obj, poss, refl } = ReportBlocks.getPronouns({ pronouns: each });
    expect([each, ...pronounWords(each)]).toEqual([each, subj, obj, poss, refl]);
  }
});

let demo;
/** Four of Demo Mode's students, afresh for each run, with the pronouns asked for. */
function demoClass() {
  if (!demo) {
    window.isDemoMode = () => true;
    runInThisContext(appSource('shared/seed-data.js'), { filename: 'shared/seed-data.js' });
    seedIfNeeded();
    demo = { students: getStudents('sci8').slice(0, 4), scores: _cache.scores.sci8 };
  }
  const { students, scores } = demo;
  // New students each time: today's page remembers the pronouns it last drew.
  return run => {
    const named = id => `${id} ${run}`;
    _cache.scores.sci8 = Object.fromEntries(Object.entries(scores).map(([id, all]) => [named(id), all]));
    clearProfCache();
    return pronouns => {
      saveStudents(
        'sci8',
        students.map(each => ({ ...each, id: named(each.id), pronouns })),
      );
      return getStudents('sci8');
    };
  };
}
/** What the bank writes of a student, a sentence each. */
function bankSentences(student, seed) {
  const context = CommentBank.context(CommentBank.facts('sci8', student, 'term-2'), {});
  return ReportQuestionnaire.rowsFromDraft(CommentBank.draft(context, { seed })).map(({ text }) => text);
}
/** Each student's comment as the door has it, and whether today's page writes it again as it opens. */
function readAndRewrite() {
  const read = readComments('sci8', 2);
  PageReports.init({ course: 'sci8', tab: 'questionnaire' });
  const today = drawToday('sci8', 2);
  PageReports.destroy();
  return read.map(comment => {
    const { text } = today.find(({ id }) => id === comment.studentId);
    return { ...comment, isRewritten: text !== comment.text };
  });
}

it('warns of a one-sentence “they” draft that says “its”, or names a piece titled “Her Story” (F19)', () => {
  const runs = demoClass();
  const assessments = _cache.assessments.sci8;
  _cache.assessments.sci8 = assessments.map(each => ({ ...each, title: 'Her Story' }));
  const found = [];
  for (const [now, says] of [
    ['it/its', /\bits?\b/i],
    ['she/her', /Her Story/],
  ]) {
    for (const seed of [1, 2, 3]) {
      const sentences = runs(`${now} ${seed}`)('they/them').map(student => bankSentences(student, seed));
      const most = Math.max(...sentences.map(({ length }) => length));
      for (let i = 0; i < most; i++) {
        const enrol = runs(`${now} ${seed} ${i}`);
        const drafts = enrol('they/them').map(({ id }, at) => [
          id,
          { 'term-2': { narrative: sentences[at][i] ?? '' } },
        ]);
        saveTermRatings('sci8', Object.fromEntries(drafts));
        enrol(now);
        for (const { text, isRewritten, mayHaveOldPronouns } of readAndRewrite())
          if (isRewritten) found.push({ now, text, mayHaveOldPronouns, isCase: says.test(text) });
      }
    }
  }
  _cache.assessments.sci8 = assessments;
  expect(found.filter(({ mayHaveOldPronouns }) => !mayHaveOldPronouns)).toEqual([]);
  for (const now of ['it/its', 'she/her']) expect(found.some(each => each.now === now && each.isCase)).toBe(true);
}, 120_000);

it('warns of each bank-written draft of these that today’s page writes again, and of none with the same pronouns (F19)', () => {
  const runs = demoClass();
  const WAS = ['he/him', 'she/her', 'they/them', 'xe/xem', 'ey/em'];
  const NOW = [...WAS, '', 'she/they', 'he/they', 'xe/they', 'ze/them'];
  let [changed, warned, kept] = [0, 0, 0];
  for (const was of WAS) {
    for (const now of NOW) {
      const enrol = runs(`${was} ${now}`);
      const drafts = enrol(was).map((student, i) => {
        const narrative = bankSentences(student, 1).join(' ');
        // Two in four keep the pronouns they were written with, one of those its sentences too, as an approval leaves it.
        const sentences = i === 0 ? [{ text: narrative }] : [];
        const draftMeta = i < 2 ? { v: 1, sentences, pronouns: ReportBlocks.getPronouns(student) } : null;
        return [student.id, { 'term-2': { narrative, draftMeta, approvedAt: null } }];
      });
      saveTermRatings('sci8', Object.fromEntries(drafts));
      enrol(now);
      for (const { text, isRewritten, mayHaveOldPronouns } of readAndRewrite()) {
        if (isRewritten) changed++;
        else mayHaveOldPronouns ? warned++ : kept++;
        if (isRewritten) expect(mayHaveOldPronouns, `${was} to ${now}: ${text}`).toBe(true);
        if (was === now) expect(mayHaveOldPronouns, text).toBe(false);
      }
    }
  }
  expect(changed).toBeGreaterThan(100);
  expect(kept).toBeGreaterThan(warned);
}, 60_000);
