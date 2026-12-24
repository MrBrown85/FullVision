// The words of the two reflections and the Parent / Guardian Response: FullVision's own, a class's over them, and each way
// a teacher can change them on the page. Each answers with new words.
import type { Statement, Wording } from '../../../data-api/reportSetup.ts';
import type { WordedKey } from './partList.ts';

/** Every field, with nothing left out. What a form has no use for is empty. */
export type Words = Required<Wording>;
/** The lists a teacher adds to, moves and takes from one at a time. Statements have headings, so they move by their own. */
export type WordList = 'checks' | 'fields' | 'open';

const said = (label: string, prompt: string, group: string): Statement => ({ label, prompt, group });
const NOTHING: Words = {
  title: '',
  intro: '',
  scale: [],
  items: [],
  checkHead: '',
  checks: [],
  fields: [],
  open: [],
};
const DISPOSITIONS = 'Learning Dispositions';
const IDENTITY = 'Relational & Identity';

/** Colin's own words (docs/DECISIONS.md, "Report forms" 5). */
const FIRST: Readonly<Record<WordedKey, Words>> = {
  'student-reflection-learning': {
    ...NOTHING,
    title: 'How I See Myself as a Learner',
    intro: '{name}, rate yourself honestly on each learning disposition. Fill in one circle per row.',
    scale: ['Rarely', 'Sometimes', 'Usually', 'Consistently'],
    items: [
      said('Engagement', 'I participate actively and stay focused on my learning', DISPOSITIONS),
      said(
        'Curiosity & Exploration',
        'I explore new ideas, take risks in my thinking, and connect learning to the world around me',
        DISPOSITIONS,
      ),
      said(
        'Self-Regulation & Reflection',
        'I manage my time, reflect on my learning, and understand my own growth',
        DISPOSITIONS,
      ),
      said('Resilience', 'I keep trying when things are difficult and learn from setbacks', DISPOSITIONS),
      said(
        'Belonging & Connection',
        'I feel part of our learning community and connected to the people and places around me',
        IDENTITY,
      ),
      said(
        'Identity & Self-Knowledge',
        'I know my strengths, explore who I am, and bring my whole self to learning',
        IDENTITY,
      ),
      said('Collaboration', 'I work well with others and support my group', IDENTITY),
      said('Respect', 'I show care for my classmates and our community', IDENTITY),
      said(
        'Responsibility & Reciprocity',
        'I think about how my actions affect others and give back to my community',
        IDENTITY,
      ),
    ],
    open: ['My biggest strength as a learner:', 'One thing I want to work on:', 'What helps me learn best:'],
  },
  'student-reflection-habits': {
    ...NOTHING,
    title: 'My Classroom Habits & Responsibilities',
    intro: '{name}, think honestly about your habits this term. Fill in one circle per row.',
    scale: ['Needs Work', 'Getting There', 'Good', 'Great'],
    items: [
      'I arrive to class on time',
      'I come prepared with materials',
      'I participate in class discussions',
      'I hand in assignments on time',
      'When I miss class, I check in and catch up',
      'I am respectful to classmates and teachers',
      'I manage distractions (phone, talking, etc.)',
      'I put my best effort into my work',
    ].map(label => said(label, '', '')),
    checkHead: 'This term, I…',
    checks: [
      'Missed more than 3 classes',
      'Was late more than 3 times',
      'Had missing assignments',
      'Asked for help when I needed it',
      'Used feedback to improve my work',
      'Set a goal and worked toward it',
    ],
    open: ["One habit I'm proud of:", 'One habit I want to improve:'],
  },
  'parent-response': {
    ...NOTHING,
    title: 'Parent / Guardian Response',
    intro: 'Please review this report with your child and return this section to the school.',
    fields: ['Signature', 'Date', 'Phone', 'Email'],
    checks: [
      'I have reviewed this report with my child',
      'I would like to schedule a meeting with the teacher',
      "I have questions about my child's progress",
    ],
    open: ['Comments or Questions'],
  },
};

export const firstWords = (key: WordedKey): Words => FIRST[key];

/** The class's words over FullVision's, field by field. */
export const wordsOf = (key: WordedKey, own: Wording | undefined): Words => ({ ...FIRST[key], ...own });

const hasWords = (text: string) => text.trim() !== '';

/** A statement with no words is kept only as the one statement under a heading, so the heading stays. */
const tidied = (items: readonly Statement[]): readonly Statement[] =>
  items.filter(({ label, group }, i) => {
    if (hasWords(label)) return true;
    const { from, to } = runAt(items, i);
    return group !== '' && to - from === 1;
  });

/** What is saved: no blank lines, and FullVision's own words where the heading or the instructions are blank. Null when
 * they are all FullVision's own again. */
export function savedWords(key: WordedKey, words: Words): Wording | null {
  const first = FIRST[key];
  const list = (field: WordList) => words[field].filter(hasWords);
  const clean: Words = {
    title: hasWords(words.title) ? words.title : first.title,
    intro: hasWords(words.intro) ? words.intro : first.intro,
    scale: words.scale,
    items: tidied(words.items),
    checkHead: hasWords(words.checkHead) ? words.checkHead : first.checkHead,
    checks: list('checks'),
    fields: list('fields'),
    open: list('open'),
  };
  return JSON.stringify(clean) === JSON.stringify(first) ? null : clean;
}

/** The statements under one heading: from the first up to, not with, the last. */
export interface Run {
  readonly from: number;
  readonly to: number;
  readonly heading: string;
}

export function runAt(items: readonly Statement[], at: number): Run {
  const heading = items[at]?.group ?? '';
  let [from, to] = [at, at + 1];
  while (from > 0 && items[from - 1]?.group === heading) from--;
  while (to < items.length && items[to]?.group === heading) to++;
  return { from, to, heading };
}

export function runsOf(items: readonly Statement[]): readonly Run[] {
  const runs: Run[] = [];
  for (let at = 0; at < items.length; at = runs.at(-1)?.to ?? items.length) runs.push(runAt(items, at));
  return runs;
}

const put = <T>(list: readonly T[], at: number, ...more: readonly T[]): readonly T[] => [
  ...list.slice(0, at),
  ...more,
  ...list.slice(at),
];
const regroup = (items: readonly Statement[], from: number, to: number, group: string) =>
  items.map((item, i) => (i >= from && i < to ? { ...item, group } : item));
const setItems = (words: Words, items: readonly Statement[]): Words => ({ ...words, items });

/** "New Heading", or "New Heading 2" where that is taken. Two side by side with one name would be one heading. */
function freeName(items: readonly Statement[]): string {
  const taken = new Set(items.map(({ group }) => group));
  const names = ['New Heading', ...items.map((_, i) => `New Heading ${i + 2}`)];
  return names.find(name => !taken.has(name)) ?? 'New Heading';
}

export const addStatement = (words: Words, at: number, group: string, label = ''): Words =>
  setItems(words, put(words.items, at, { label, prompt: '', group }));

/** A heading before statement `at` takes those from there to the end of their run. At a run's end it starts empty. */
export function addHeading(words: Words, at: number): Words {
  const name = freeName(words.items);
  const end = at > 0 ? runAt(words.items, at - 1).to : 0;
  return setItems(
    words,
    at >= end ? put(words.items, at, { label: '', prompt: '', group: name }) : regroup(words.items, at, end, name),
  );
}

/** Its statements join the heading above, or, for the first, the one below. */
export function removeHeading(words: Words, at: number): Words {
  const { from, to } = runAt(words.items, at);
  const group = (from > 0 ? words.items[from - 1] : words.items[to])?.group ?? '';
  return setItems(words, tidied(regroup(words.items, from, to, group)));
}

export const renameHeading = (words: Words, at: number, name: string): Words => {
  const { from, to } = runAt(words.items, at);
  return setItems(words, regroup(words.items, from, to, name));
};

/** Moves a statement to just before another, under this heading. */
export function moveStatement(words: Words, from: number, before: number, group: string): Words {
  const item = words.items[from];
  if (!item) return words;
  const others = words.items.filter((_, i) => i !== from);
  return setItems(words, tidied(put(others, before > from ? before - 1 : before, { ...item, group })));
}

/** One step. Past the edge of its heading it joins the next. */
export function stepStatement(words: Words, at: number, by: 1 | -1): Words {
  const run = runAt(words.items, at);
  const to = at + by;
  if (!words.items[to]) return words;
  if (to >= run.from && to < run.to) return moveStatement(words, at, by < 0 ? to : to + 1, run.heading);
  const next = runAt(words.items, to);
  return moveStatement(words, at, by < 0 ? next.to : next.from, next.heading);
}

/** Moves a heading, with its statements, to just before statement `before`. */
export function moveHeading(words: Words, at: number, before: number): Words {
  const { from, to } = runAt(words.items, at);
  if (before >= from && before <= to) return words;
  const others = [...words.items.slice(0, from), ...words.items.slice(to)];
  const place = before > from ? before - (to - from) : before;
  return setItems(words, put(others, place, ...words.items.slice(from, to)));
}

export function stepHeading(words: Words, at: number, by: 1 | -1): Words {
  const runs = runsOf(words.items);
  const other = runs[runs.findIndex(({ from, to }) => at >= from && at < to) + by];
  return other ? moveHeading(words, at, by < 0 ? other.from : other.to) : words;
}

export const removeStatement = (words: Words, at: number): Words =>
  setItems(words, tidied(words.items.filter((_, i) => i !== at)));

export const setStatement = (words: Words, at: number, change: Partial<Statement>): Words =>
  setItems(
    words,
    words.items.map((item, i) => (i === at ? { ...item, ...change } : item)),
  );

/** A statement for each line pasted: "Focus – I listen" is a statement and the line under it. */
export function pasteStatements(words: Words, at: number, group: string, text: string): Words {
  const lines = text
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => {
      const [label = '', ...prompt] = line.split(/\t|\s+[–—-]\s+/).map(part => part.trim());
      return { label, prompt: prompt.join(' – '), group };
    });
  // One with no words yet gives its place.
  const isBlank = !hasWords(words.items[at]?.label ?? '');
  const others = isBlank ? words.items.filter((_, i) => i !== at) : words.items;
  return setItems(words, put(others, isBlank ? at : at + 1, ...lines));
}

export const setLine = (words: Words, list: WordList | 'scale', at: number, text: string): Words => ({
  ...words,
  [list]: words[list].map((line, i) => (i === at ? text : line)),
});
export const addLine = (words: Words, list: WordList, at: number, text: string): Words => ({
  ...words,
  [list]: put(words[list], at, text),
});
export const removeLine = (words: Words, list: WordList, at: number): Words => ({
  ...words,
  [list]: words[list].filter((_, i) => i !== at),
});
export function stepLine(words: Words, list: WordList, at: number, by: 1 | -1): Words {
  const [line, other] = [words[list][at], words[list][at + by]];
  if (line === undefined || other === undefined) return words;
  return { ...words, [list]: words[list].map((each, i) => (i === at ? other : i === at + by ? line : each)) };
}
