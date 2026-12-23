/**
 * The new Write Comments (data-api/reportComments.ts) against today's page, really drawn
 * (teacher/page-reports.ts): made-up classes, every student in every report. The same comments, states and order, and
 * nobody else's words. It goes when the old page does.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { runInThisContext } from 'node:vm';
import { parseHTML } from 'linkedom';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import {
  keepLastStudent,
  readComments,
  readLastStudent,
  readReports,
  readReportShown,
  readSupports,
  showReport,
} from '../data-api/reportComments.ts';
import { readRoster } from '../data-api/roster.ts';

for (const file of ['teacher/report-one-head.ts', 'teacher/page-reports.ts'])
  runInThisContext(appSource(file), { filename: file });

const CID = 'made-up';
const SHELL =
  '<html><body><div id="page-layout"><div id="sidebar-mount"></div><button id="sidebar-toggle"></button><div id="main"></div></div></body></html>';
const old = {};

beforeAll(() => {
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
  globalThis.document = old.document;
});

/** The same numbers every run, so a failure can be run again. */
function chance(seed) {
  let at = seed;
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
];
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

function makeClass(seed, terms) {
  const next = chance(seed);
  const pick = list => list[Math.floor(next() * list.length)];
  COURSES[CID] = {
    id: CID,
    name: 'Made Up 12',
    gradingSystem: pick(['letter', 'proficiency', 'both']),
    gradeLevel: '12',
  };
  _cache.students[CID] = Array.from({ length: 6 }, (_, i) => ({
    id: `s${i}`,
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
                draftMeta: { note: `Never shown [${id} ${n}]` },
              },
            ];
          }),
      ),
    ]),
  );
  clearProfCache();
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
function drawToday(report) {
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
function readNew(report) {
  const comments = readComments(CID, report);
  const nameOf = number => readReports(CID).find(each => each.number === number)?.name ?? `Report ${number}`;
  return readRoster(CID).map(({ id, pronouns }) => {
    const comment = comments.find(({ studentId }) => studentId === id);
    const isWritten = comment.text.trim() !== '';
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
      canCopy: isWritten,
      tabs: names.length ? ['This Report', ...names] : [],
      earlier: comment.earlier.map(({ text }, i) => ({
        label: `${names[i]} · read only`,
        paragraphs: text.split(/\n\s*\n/).map(each => each.trim()),
      })),
    };
  });
}

beforeEach(() => {
  localStorage.clear();
  showReport(CID, null);
});

const CLASSES = Object.keys(TERMS).flatMap(terms => [11, 22, 33, 44].map(seed => [terms, seed]));

it.each(CLASSES)(
  'terms %s, class %i: the same comments, states and order (A16 B1-B4 D1 D2 D9 D14 K26 K28)',
  (terms, seed) => {
    makeClass(seed, terms);
    PageReports.init({ course: CID, tab: 'questionnaire' });
    try {
      const picker = find('#report-period');
      expect(readReports(CID).map(({ number, name }) => [`Report ${number}`, name])).toEqual(
        [...picker.options].map(option => [option.value, option.textContent]),
      );
      expect(`Report ${readReportShown(CID)}`).toBe(picker.value);
      for (const { number } of readReports(CID)) {
        const today = drawToday(number);
        expect(readNew(number)).toEqual(today);
      }
    } finally {
      PageReports.destroy();
    }
  },
);

it('no student is given another’s words, nor any a draft’s notes', () => {
  for (const [terms, seed] of CLASSES) {
    makeClass(seed, terms);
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

it('opens on the student today’s page was left on, and the other way about (A19)', () => {
  makeClass(11, 'own');
  PageReports._helpers.tqRemember(CID, 's4');
  expect(readLastStudent(CID)).toBe('s4');
  keepLastStudent(CID, 's2');
  expect(PageReports._helpers.tqRemember(CID)).toBe('s2');
});
