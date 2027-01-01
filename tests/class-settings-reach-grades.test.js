/**
 * Every grading setting a teacher can change, saved by the same calls Class Settings makes, on made-up classes: after each,
 * every student's grades are what a second grader makes of the class as the teacher has now set it up
 * (helpers/grade-laws.js, worked from docs/decisions/topics/grades.md and not from layer/grades/).
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { noteChoice, tellPages } from '../data-api/changes.ts';
import { classGrades } from '../data-api/classGrades.ts';
import { copySetup } from '../data-api/copySetup.ts';
import { countSetup, readGradingSetup, saveGradingStyle, saveLevelOrder, saveSetup } from '../data-api/gradingSetup.ts';
import { saveLevelWords } from '../data-api/levelWords.ts';
import { saveMap } from '../data-api/mapChanges.ts';
import { openFor, putTogether } from '../data-api/parts.ts';
import { movesOfPercent, readPercentSetup, savePercent, toScale } from '../data-api/percentSetup.ts';
import { planTerms, saveTerms } from '../data-api/saveTerms.ts';
import { setLevelByHand } from '../data-api/setLevel.ts';
import { demoServer } from '../layer/demo/server.ts';
import { memoryStore } from '../layer/memory-store.ts';
import { fieldsFrom } from '../layer/things.ts';
import { anyScale, anyWeights, secondGrades } from './helpers/grade-laws.js';
import { CID, dice, oddClass, STUDENTS, TODAY } from './helpers/odd-graded-class.js';
import { heldOf } from './helpers/student-beside-teacher.js';

const OTHER = 'other';
let stopTelling = () => undefined;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T12:00:00-08:00`));
});
afterEach(() => {
  stopTelling();
  vi.useRealTimers();
});

/** Each class's marks with the day each was first given, as the server sends it. */
function withFirstDays(changes, classes) {
  const read = (id, key) => {
    const firstDay = classes[id]?.marks[key]?.firstDay;
    return { ...changes.read(id, key), ...(firstDay && { firstDay }) };
  };
  const bound = (target, name) => {
    const value = Reflect.get(target, name);
    return typeof value === 'function' ? value.bind(target) : value;
  };
  return new Proxy(changes, { get: (target, name) => (name === 'read' ? read : bound(target, name)) });
}

/** The classes open as a signed-in teacher's own. */
async function open(classes) {
  const held = new Map(Object.entries(classes).map(([id, odd]) => [id, heldOf(id, STUDENTS, odd)]));
  const nothing = async () => undefined;
  const server = demoServer({
    now: () => Date.now(),
    classIds: () => [...held.keys()],
    classOf: id => held.get(id),
    isOwn: () => false,
  });
  const door = { put: nothing, get: nothing, arrived: async () => [] };
  const parts = putTogether({ teacher: 'teacher', server, store: memoryStore('made-up'), door, changed: noteChoice });
  const own = [...held].map(([id, { things }]) => {
    const { fields } = things.find(({ thing }) => thing === 'class');
    return { ...fieldsFrom('class', field => fields[field]), id, role: 'owner' };
  });
  await parts.changes.open('teacher'); // their own words for a level
  for (const id of held.keys()) {
    await parts.changes.open(id);
    await parts.changes.send([id]);
  }
  openFor({ ...parts, changes: withFirstDays(parts.changes, classes), classes: { read: () => own, refresh: nothing } });
  stopTelling();
  stopTelling = tellPages(parts.changes);
  noteChoice();
}

const paper = value => (value === null ? null : Number(value.toFixed(7)));
const onPaper = ({ course, letter, level, overall, workedOut, shown }) => ({
  ...{ course: paper(course), letter, level: paper(level), overall: paper(overall) },
  ...Object.fromEntries(Object.entries(workedOut).map(([id, value]) => [`${id} worked out`, paper(value)])),
  ...Object.fromEntries(Object.entries(shown).map(([id, value]) => [id, paper(value)])),
});

function appSays(classId, view, student, ids) {
  const grades = classGrades(classId, view.until, view.which);
  const { percent: course, letter, level } = grades.course(student);
  const all = read => Object.fromEntries(ids.map(id => [id, read(id)]));
  return onPaper({
    ...{ course, letter, level, overall: grades.overall(student) },
    ...{ workedOut: all(id => grades.workedOut(student, id)), shown: all(id => grades.competency(student, id)) },
  });
}

function agree(odd, what, classId = CID) {
  const ids = odd.settings.competencies.map(({ id }) => id);
  for (const until of [null, ...odd.settings.terms.map(({ ends }) => ends)])
    for (const which of ['all', 'returned'])
      for (const student of STUDENTS)
        expect(appSays(classId, { which, until }, student, ids), `${what}, ${student}, ${which} to ${until}`).toEqual(
          onPaper(secondGrades(odd, { which, until }, student)),
        );
}

const nothingElse = { categories: null, moves: [], isWhole: null, scale: null };
const saved = change => savePercent(CID, { ...nothingElse, ...change });
const listed = categories => categories.map(({ id, weight, counting }) => ({ id, name: id, weight, mode: counting }));

/** Each: what the teacher does, and what that makes of the class. */
const SETTINGS = {
  'Grading System': (d, { settings }) =>
    saveGradingStyle(CID, (settings.style = d.of(['proficiency', 'letter', 'both']))),
  'Calculation Method': (d, { settings }) =>
    saveSetup(CID, {
      method: (settings.method = d.of(['mostRecent', 'highest', 'decayingAvg', 'average', 'median', 'mode'])),
    }),
  'How Much Newer Work Counts': (d, { settings }) => {
    const newer = 10 + 5 * d.below(18);
    settings.decay = newer / 100;
    return saveSetup(CID, { newer });
  },
  'Count Only the Most Recent': (d, { settings }) =>
    saveSetup(CID, { recent: (settings.recentLimit = d.of([null, 3, 5])) }),
  'Each Course Counts Equally': (d, { settings }) =>
    saveSetup(CID, { areCoursesEqual: (settings.coursesEqual = d.chance(50)) }),
  'Level Order': d => saveLevelOrder(CID, d.of(['asc', 'desc'])),
  'Points to Proficiency and Counts As': (d, odd) => {
    odd.scale = anyScale(d);
    return saved({ scale: toScale(odd.scale) });
  },
  'Whole Percent': (d, { settings }) => saved({ isWhole: (settings.isWholePercent = d.chance(50)) }),
  'Category Weights': (d, { settings }) => {
    const weights = anyWeights(d, settings.categories.length);
    settings.categories = settings.categories.map((each, at) => ({ ...each, weight: weights[at] }));
    return settings.categories.length ? saved({ categories: listed(settings.categories) }) : true;
  },
  'Category Calculation': (d, { settings }) => {
    settings.categories = settings.categories.map(each => ({ ...each, counting: d.of(['points', 'percent']) }));
    return settings.categories.length ? saved({ categories: listed(settings.categories) }) : true;
  },
  'Folders Count as One': (d, { settings }) =>
    saveMap(CID, [{ kind: 'folders', areOne: (settings.foldersAsOne = d.chance(50)), only: null }]),
  'One Folder Counts as One': (d, { settings }) => {
    const folder = d.of(settings.folders);
    folder.isOne = d.chance(50);
    return saveMap(CID, [{ kind: 'folder', id: folder.id, to: { isOne: folder.isOne } }]);
  },
  'What a Level Means': (d, { settings }) => {
    saveLevelWords(CID, d.of(settings.competencies).id, [{ level: 1 + d.below(4), words: `Words ${d.below(99)}` }]);
    return true;
  },
  'A Level Set by Hand': (d, { settings, set }) => {
    const [student, { id }] = [d.of(STUDENTS), d.of(settings.competencies)];
    const level = d.of([null, 1, 2, 3, 4]);
    if (level) set[`${student}/${id}`] = { level, day: TODAY };
    else delete set[`${student}/${id}`];
    return setLevelByHand(CID, student, id, level && { level, reason: 'Seen in class' });
  },
  'Reporting Terms': async (d, { settings }) => {
    const ends = d.of(['2026-12-14', '2026-12-15', '2026-12-16', '2027-01-29']);
    settings.terms = [settings.terms[0], { ...settings.terms[1], ends }];
    const terms = settings.terms.map(({ number, ...term }) => ({ name: `Report ${number}`, ...term }));
    const { saved: classes } = saveTerms(await planTerms(CID, terms, []));
    return classes.includes(CID);
  },
};

const AT_A_TIME = 25;
it.each(Object.keys(SETTINGS))('%s, by itself, on made-up classes', async name => {
  const d = dice(20261231 + name.length * 7919);
  for (let i = 0; i < AT_A_TIME; i++) {
    const odd = oddClass(d);
    await open({ [CID]: odd });
    agree(odd, `class ${i} as it was`);
    expect(await SETTINGS[name](d, odd)).not.toBe(false);
    agree(odd, `class ${i} after ${name}`);
  }
});

it('one setting after another, any of them in any order', async () => {
  const d = dice(8675309);
  for (let i = 0; i < Number(process.env.SETTINGS_CLASSES ?? 40); i++) {
    const odd = oddClass(d);
    await open({ [CID]: odd });
    const done = [];
    for (let step = 0; step < 12; step++) {
      const name = d.of(Object.keys(SETTINGS));
      done.push(name);
      expect(await SETTINGS[name](d, odd), done.join(', ')).not.toBe(false);
      agree(odd, `class ${i}: ${done.join(', ')}`);
    }
  }
});

it('what a teacher is told a change would do is what it does', async () => {
  const d = dice(5551212);
  for (let i = 0; i < 40; i++) {
    const odd = oddClass(d);
    await open({ [CID]: odd });
    const figures = () => STUDENTS.map(student => classGrades(CID).overall(student).toFixed(7));
    const change = d.of([{ method: 'decayingAvg' }, { method: 'median' }, { recent: 3 }, { newer: 30 }]);
    const [before, { changed }] = [figures(), countSetup(CID, change)];
    saveSetup(CID, change);
    if (changed) expect(figures()).not.toEqual(before);
    if (String(figures()) === String(before)) expect(changed).toBe(0);
    const scale = toScale(anyScale(d));
    const moves = movesOfPercent(CID, { ...nothingElse, scale });
    const courses = () => STUDENTS.map(student => JSON.stringify(classGrades(CID).course(student)));
    const [had] = [courses(), saved({ scale })];
    if (String(had) === String(courses()) && odd.settings.style === 'letter')
      expect(moves.filter(({ term }) => term === null)).toEqual([]);
  }
});

it('Copy Grading Setup gives another class the same settings, and its grades follow them', async () => {
  const d = dice(4242);
  const parts = ['gradingSystem', 'calcMethod', 'gradingScale', 'roundPercent', 'levelOrder', 'reportingTerms'];
  for (let i = 0; i < 40; i++) {
    const [from, to] = [oddClass(d), oddClass(d)];
    from.scale = anyScale(d);
    await open({ [CID]: from, [OTHER]: to });
    expect(await copySetup({ from: CID, to: OTHER, parts, categories: [], removed: [], moves: [] })).toBe(true);
    const { style, method, decay, recentLimit, foldersAsOne, coursesEqual, isWholePercent, terms } = from.settings;
    Object.assign(to.settings, {
      style,
      method,
      decay,
      recentLimit,
      foldersAsOne,
      coursesEqual,
      isWholePercent,
      terms,
    });
    to.scale = from.scale;
    expect(readGradingSetup(OTHER)).toMatchObject({ style, method, recent: recentLimit });
    expect(readPercentSetup(OTHER).scale).toEqual(readPercentSetup(CID).scale);
    agree(to, `copy ${i}`, OTHER);
  }
});
