// Whether a draft may say other pronouns than the student has now. Today's page writes such a draft again as it opens.

/** By the first word: whom, whose, whose (alone) and self. As PRONOUN_SETS (teacher/report-blocks.ts). */
const SETS: Readonly<Record<string, readonly [string, string, string, string]>> = {
  she: ['her', 'her', 'hers', 'herself'],
  he: ['him', 'his', 'his', 'himself'],
  they: ['them', 'their', 'theirs', 'themselves'],
  xe: ['xem', 'xyr', 'xyrs', 'xemself'],
  ze: ['zir', 'zir', 'zirs', 'zirself'],
  zie: ['zir', 'zir', 'zirs', 'zirself'],
  ey: ['em', 'eir', 'eirs', 'emself'],
  fae: ['faer', 'faer', 'faers', 'faerself'],
  ve: ['ver', 'vis', 'vis', 'verself'],
  it: ['it', 'its', 'its', 'itself'],
};
const THEY = ['they', 'them', 'their', 'themselves'];

/** The four words a sentence uses for a student with these on file ("she/they" is she, her, her, herself). They, when
    none are on file or they are no set of pronouns ("not set"). As getPronouns (teacher/report-blocks.ts). */
export function pronounWords(onFile: string): readonly string[] {
  const parts = onFile
    .trim()
    .toLowerCase()
    .split('/')
    .map(part => part.trim());
  const [subject = '', object = '', possessive = object] = parts;
  const isSet = parts.length > 1 && parts.length < 4 && parts.every(part => /^[a-z]{2,}$/.test(part));
  if (!isSet || subject === object) return THEY;
  const own = Object.hasOwn(SETS, subject) ? SETS[subject] : undefined;
  const isAnother = Object.hasOwn(SETS, object);
  if (own && (isAnother || parts.slice(1).every(part => own.includes(part)))) return [subject, own[0], own[1], own[3]];
  if (isAnother) return [subject, 'them', 'their', 'themself'];
  if (own && ['she', 'he', 'they'].includes(subject)) return [subject, object, own[1], own[3]];
  return [subject, object, possessive, `${object}self`];
}

const holds = (text: string, words: readonly string[]) =>
  words.some(word => new RegExp(`(^|[^a-z])${word}($|[^a-z])`, 'i').test(text));

/** Whether a sentence says one of these of the student. "Her" in the middle of a sentence is a title's ("Her Story"). */
function saysOwn(sentence: string, words: readonly string[]): boolean {
  const plain = sentence.replace(/^[\s"“'‘]*[A-Z]/, start => start.toLowerCase());
  return words.some(word => new RegExp(`(^|[^A-Za-z])${word}($|[^A-Za-z])`).test(plain));
}

/** True when the draft holds a word of he, she or they, or of the set kept with it, that isn't the student's now: the
    words writtenWith looks for (teacher/report-questionnaire.ts). It then asks whether the sentence is one of the comment
    bank's, and this can't, so it can say yes to a sentence the teacher typed, which today's page leaves as it is. It says
    no to an old "they" in a sentence that has the student's own word too. `kept`: the four words, or none. */
export function mayHaveOldPronouns(text: string, onFile: string, kept: readonly string[]): boolean {
  const now = pronounWords(onFile);
  // "It" is a word for anything, so it doesn't show that a sentence is up to date.
  const own = now.filter(word => !THEY.includes(word) && !['it', 'its', 'itself'].includes(word));
  return [pronounWords('he/him'), pronounWords('she/her'), THEY, kept].some(set => {
    const old = set.filter(word => /^[a-z]+$/i.test(word) && !now.includes(word.toLowerCase()));
    // "They" is a word for assignments and classmates too: not counted in a sentence that says the student's own.
    const isOld = (sentence: string) => holds(sentence, old) && !(set === THEY && saysOwn(sentence, own));
    return text.split(/(?<=[.!?…]["”]?\s)/).some(isOld);
  });
}
