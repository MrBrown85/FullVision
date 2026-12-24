// How a comment names a skill: a competency's phrase or next step in the bank's own words, or its own label. Those words can
// hold the student's roles and a verb ("form {his} own answers", "use what {he} [has|have] learned"), which are filled as a
// sentence's own are. Nobody reading a comment may see one, nor a standard's code: what can't be said is '', so the
// sentences that need it are left out.
import { SKILL_NEEDS } from './comment-bank-format.ts';

type Pronouns = { subj?: unknown; obj?: unknown; poss?: unknown; refl?: unknown };

const ROLES: Record<string, 'subj' | 'obj' | 'poss' | 'refl'> = {
  He: 'subj',
  he: 'subj',
  him: 'obj',
  His: 'poss',
  his: 'poss',
  himself: 'refl',
};
const THEY = { subj: 'they', obj: 'them', poss: 'their', refl: 'themselves' };
const ROLE = /\{(He|he|him|His|his|himself)\}/g;
const VERB = /\[([^|[\]{}]*)\|([^|[\]{}]*)\]/g;

const isSkill = (slot: string): boolean => (SKILL_NEEDS as readonly string[]).includes(slot);
const hasCode = (text: unknown): boolean =>
  String(text ?? '').search(ROLE) >= 0 || String(text ?? '').search(VERB) >= 0;
/** Whether every code in it is one a student fills. */
const canSay = (text: unknown): boolean =>
  !/[{}[\]|]/.test(
    String(text ?? '')
      .replace(ROLE, '')
      .replace(VERB, ''),
  );

/** As it reads in the middle of a sentence about this student. */
function say(text: unknown, pronouns?: Pronouns | null): string {
  const own = pronouns ?? THEY;
  const isOne = String(own.subj ?? 'they') !== 'they';
  return String(text ?? '')
    .replace(ROLE, (_, role: string) => String(own[ROLES[role]] || THEY[ROLES[role]]))
    .replace(VERB, (_, one: string, many: string) => (isOne ? one : many));
}

/** The next steps that can be said. The skill stands in for one that can't. */
const sayable = (steps: Record<string, string>): Record<string, string> =>
  Object.fromEntries(Object.entries(steps).filter(([, text]) => canSay(text)));

const KEEPS_CAPITAL =
  /^(Indigenous|First|Peoples|Canada|Canadian|Canadians|BC|British|Columbia|English|French|Spanish|Mandarin|Punjabi|Japanese|German|Latin|Aboriginal|Métis|Inuit|Earth|I)$/;
/** "QP2", "7.1.3", "custom_12": a standard's code or an id, alone or among words. */
const LABEL_CODE = /[_{}[\]|]|(?:^|\s)(?:[A-Za-z]{0,5}\d+(?:[.-]\d+)+[a-z]?|[A-Z]{1,5}-?\d+[a-z]?)(?=\s|$)|^\d+$/;

/** A competency's own label as a comment can say it inside a sentence: lower case except names and initialisms
    ("Questioning and Predicting" → "questioning and predicting"; "Indigenous Perspectives" keeps its capital). '' for a label
    that reads as curriculum wording rather than a name: a sentence, longer than six words, or one with a code in it. */
function plainLabel(name: string | null | undefined): string {
  const label = String(name || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.:;]+$/, '');
  if (!label || LABEL_CODE.test(label) || /[.:;?!]/.test(label) || label.split(' ').length > 6) return '';
  const isPlain = (word: string) =>
    !KEEPS_CAPITAL.test(word) && !/^[A-Z0-9]{2,}$/.test(word) && /^[A-Z][a-z’'-]*$/.test(word);
  return label
    .split(' ')
    .map(word => (isPlain(word) ? word.toLowerCase() : word))
    .join(' ');
}

/** The bank's words by how they read with the pronouns left out, for the course sets last read. */
let known: { sets: unknown; pronouns: ReadonlySet<string>; words: Map<string, string> } | null = null;

const without = (text: string, pronouns: ReadonlySet<string>): string =>
  text.toLowerCase().replace(/[a-z]+/g, word => (pronouns.has(word) ? '*' : word));

function wordsKnown(sets: readonly (readonly unknown[])[] | undefined, pronounSets: Record<string, string[]>) {
  if (known?.sets === sets && known) return known;
  const pronouns = new Set(Object.entries(pronounSets).flatMap(([subject, others]) => [subject, ...others]));
  const words = new Map<string, string>();
  for (const row of sets ?? [])
    for (const text of row.slice(1, 6).map(String))
      if (hasCode(text)) for (const who of [{ subj: 'he' }, THEY]) words.set(without(say(text, who), pronouns), text);
  return (known = { sets, pronouns, words });
}

/** A skill read back from a comment ("form her own answers"), as the bank has it ("form {his} own answers"): the pronouns are
    the student's, not part of the skill, so its claim is still checked and new pronouns can go in. Two in one slot are read
    each side of an "and". Any other words stay as they are. `sets`: the course sets' rows. */
function asInBank(
  slot: string,
  text: string,
  sets: readonly (readonly unknown[])[] | undefined,
  pronounSets: Record<string, string[]>,
): string {
  if (!isSkill(slot)) return text;
  const { pronouns, words } = wordsKnown(sets, pronounSets);
  const one = (part: string) => words.get(without(part, pronouns)) ?? part;
  if (one(text) !== text || slot !== 'strengths') return one(text);
  const parts = text.split(' and ');
  const pairs = parts.slice(1).map((_, i) => [parts.slice(0, i + 1).join(' and '), parts.slice(i + 1).join(' and ')]);
  return pairs.map(pair => pair.map(one).join(' and ')).find(pair => pair !== text) ?? text;
}

export const SkillWords = { isSkill, hasCode, canSay, say, sayable, plainLabel, asInBank };
