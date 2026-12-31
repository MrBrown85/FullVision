// How a class's report choices are kept: read from what is stored, and stored again.
import type { Fields } from './check.ts';
import type { ClassSetup, LeftOff, OptionValue, SavedSetup, Statement, Wording } from './reportSetup.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';

export type Named<T> = Readonly<Record<string, T>>;

const namedOf = <T>(value: unknown, read: (each: unknown) => T): Named<T> =>
  Object.fromEntries(Object.entries(fieldsOf(value)).map(([key, each]) => [key, read(each)]));

const textsOf = (value: unknown): readonly string[] => listOf(value).map(textOf).filter(Boolean);

const optionsOf = (value: unknown): Named<OptionValue> =>
  Object.fromEntries(
    Object.entries(fieldsOf(value)).flatMap(([key, each]) =>
      typeof each === 'string' || typeof each === 'number' || typeof each === 'boolean' ? [[key, each]] : [],
    ),
  );

const leftOffOf = (row: Fields): LeftOff => ({
  removed: namedOf(row['removed'], textsOf),
  removedIds: namedOf(row['removedIds'], textsOf),
});

function statementOf(value: unknown): Statement {
  if (typeof value === 'string') return { label: value, prompt: '', group: '' };
  const { label, prompt, group } = fieldsOf(value);
  return { label: textOf(label), prompt: textOf(prompt), group: textOf(group) };
}

function wordingOf(value: unknown): Wording {
  const row = fieldsOf(value);
  const words = (key: string) => (typeof row[key] === 'string' ? { [key]: textOf(row[key]) } : {});
  const list = (key: string) => (Array.isArray(row[key]) ? { [key]: listOf(row[key]).map(textOf) } : {});
  return {
    ...words('title'),
    ...words('intro'),
    ...list('scale'),
    ...(Array.isArray(row['items']) && { items: listOf(row['items']).map(statementOf) }),
    ...words('checkHead'),
    ...list('checks'),
    ...list('fields'),
    ...list('open'),
  };
}

function setupOf(value: unknown): SavedSetup {
  const row = fieldsOf(value);
  const feedback = fieldsOf(row['feedback']);
  return {
    setup: textOf(row['setup']),
    parts: textsOf(row['parts']),
    feedback: {
      rubrics: Boolean(feedback['rubrics']),
      comments: Boolean(feedback['comments']),
      observations: Boolean(feedback['observations']),
    },
    options: namedOf(row['options'], optionsOf),
    lines: namedOf(row['lines'], each => numberOf(each) ?? 0),
    titles: namedOf(row['titles'], textOf),
    wording: namedOf(row['wording'], wordingOf),
    perStudent: namedOf(row['perStudent'], each => {
      const student = fieldsOf(each);
      return { on: textsOf(student['on']), off: textsOf(student['off']), ...leftOffOf(student) };
    }),
    ...leftOffOf(row),
  };
}

const fieldsOrNull = (value: unknown): Fields | null =>
  typeof value === 'object' && value !== null ? fieldsOf(value) : null;

/** From all that is kept of a class's reports. */
export function classSetupIn(config: Fields): ClassSetup {
  const [quick, form] = [fieldsOrNull(config['gradeReport']), fieldsOrNull(config['form'])];
  const mode = config['progressMode'];
  const isBuilt = form !== null && (mode === 'build' || (mode !== 'grade' && !quick));
  return {
    saved: config['one'] ? setupOf(config['one']) : null,
    old: { quick, form: isBuilt ? form : null },
  };
}

/** All that is to be kept of them once the setup is this one. */
export function withSetup(config: Fields, setup: SavedSetup | null): Fields {
  const { one: _was, ...others } = config;
  // `v`: today's app has it on every setup it saves.
  return setup ? { ...others, one: { v: 1, ...setup } } : others;
}
