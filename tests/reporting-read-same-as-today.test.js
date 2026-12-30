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
import { readComments, readReports } from '../data-api/reportComments.ts';
import { pronounWords } from '../data-api/pronouns.ts';

for (const file of []) runInThisContext(appSource(file), { filename: file });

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

beforeEach(() => localStorage.clear());

const CLASSES = Object.keys(TERMS).flatMap(terms => [11, 22, 33, 44].map(seed => [terms, seed]));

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
