/**
 * The vocabulary lint (plan PR 9). Reads every word Generate can write:
 * the whole bank (shared/comment-bank.js), the competency-to-skill table,
 * the built-in support checklist, and the habit and evidence phrases the
 * engine puts into sentences (shared/comment-bank-engine.ts). It fails on any
 * phrasal verb, idiom, person-praise word, comparison with classmates,
 * sentence over 20 words, or evaluative word outside the controlled
 * vocabulary (shared/comment-lint.ts), and on the template rules the
 * realiser relies on.
 *
 * Teacher-typed text (a class's own support lines, closing sentence and
 * late-work line) is used exactly as typed and is not linted. The
 * missing-work sentence is the plan's own fixed wording ("is not handed
 * in") and is built by the engine, not the bank.
 *
 * To add wording: if the lint flags a word that is right for the bank, add
 * it to CONTROLLED in shared/comment-lint.ts with a reason; never to the
 * lists of what is banned.
 */
import './setup.js';
import './helpers/page-names.js';
import { describe, expect, it } from 'vitest';

/* What is banned lives in shared/comment-lint.ts, where the personal bank
   (plan PR 10) runs the same lint on a teacher's own sentences. */
const { EVALUATIVE, CONTROLLED, plain } = CommentLint;

// Claims about the future (plan, Sentence grammar: never written). A
// comment says what the gradebook shows now; what a student "will" do,
// what results "should" show, or what the next term or report will hold
// is not a fact of theirs. The teacher's own support lines say what the
// teacher will do in class ("In class, I will…"); they are not claims
// about the student and are not read for this rule.
const FUTURE = [
  /\b(?<!I )will\b/i,
  /\bshould\b/i,
  /\b(by|before|at) the (end of (the|this) term|next report)\b/i,
  /\bnext (term|report)\b/i,
  /\bfinished the term\b/i,
  /\bthe (next|coming) (few )?weeks\b/i,
];

/* ── What the lint reads ───────────────────────────────────────────────── */

function findings(t) {
  const out = CommentLint.findings(t.text);
  const p = plain(t.text);
  if (!t.support) FUTURE.forEach(re => re.test(p) && out.push('future claim: ' + re));
  return out;
}

describe('the vocabulary lint', () => {
  it('catches each kind of wording it is meant to', () => {
    const f = text => findings({ text });
    expect(f('A regular time for homework would help {him} keep up.')).toContain('phrasal verb: keep up');
    expect(f('{He} [needs|need] to hand in the missing work.')).toContain('phrasal verb: hand in');
    expect(f('{He} caught up on the labs.')).toContain('phrasal verb: catch up');
    expect(f('{He} figured it out.')).toContain('phrasal verb: figure out');
    expect(f('{He} [is|are] working on {focus}.')).toContain('phrasal verb: work on');
    expect(f('Ask {him} to talk it through.')).toContain('phrasal verb: talk through');
    expect(f('There is more room to grow in {focus}.').some(x => x.startsWith('idiom'))).toBe(true);
    expect(f('{He} [is|are] a bright student.')).toContain('person praise: bright');
    expect(f('{He} [is|are] talented.')).toContain('person praise: talented');
    expect(f('{He} [is|are] at the top of the class.').some(x => x.startsWith('comparison'))).toBe(true);
    expect(f('{His} work is stronger than others.').some(x => x.startsWith('comparison'))).toBe(true);
    expect(f('{He} [has|have] finally handed the work in.')).toContain('shame word: finally');
    expect(f('Ask {him} to explain it again.')).toContain('shame word: again');
    expect(f('At least the labs are done.')).toContain('shame word: at least');
    expect(f('{He} [writes|write] insightful essays.')).toContain('evaluative word: insightful');
    expect(f('{He} will finish the unit with the class.').some(x => x.startsWith('future claim'))).toBe(true);
    expect(f('{His} marks should climb by the end of the term.').some(x => x.startsWith('future claim'))).toBe(true);
    expect(f('Next term, {he} will have more to show.').some(x => x.startsWith('future claim'))).toBe(true);
    expect(f('The next report will show more.').some(x => x.startsWith('future claim'))).toBe(true);
    expect(f('Next, {he} can support each claim with evidence from a source.')).toEqual([]);
    expect(findings({ text: 'In class, I will ask about missing work each week.', support: true })).toEqual([]);
    expect(f('{His} work is solid.')).toContain('evaluative word: solid');
    expect(f('{His} work habits are excellent.')).toEqual([]);
    expect(f('{He} [is|are] earning {gradeLetter} this term, which is {gradeStanding} work.')).toEqual([]);
    expect(
      f('One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen.'),
    ).toEqual([]);
    expect(
      f(
        'One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen x y z w.',
      ),
    ).toContain('over 20 words: 21');
  });

  it('counts a quoted title as one word', () => {
    expect(CommentRealiser.wordCount('His best piece was “What Does the Poster Show, and What Does It Hide?”.')).toBe(
      5,
    );
  });

  it('keeps the controlled vocabulary to words the lint knows as evaluative', () => {
    Object.keys(CONTROLLED).forEach(w => expect(EVALUATIVE, w).toContain(w));
  });
});

describe('the bank’s templates follow the realiser’s rules', () => {
  const bank = COMMENT_BANK.sentences;

  it('names the student only through the role slots, never {name}, {whose} or a reflexive (the name has none)', () => {
    bank.forEach(s => expect(s.text, s.id).not.toMatch(/\{(name|whose|himself)\}/));
  });

  it('puts a [singular|plural] verb only after a subject slot in the same sentence', () => {
    bank.forEach(s => {
      const re = /\[[^\]]*\]/g;
      let m;
      while ((m = re.exec(s.text))) expect(s.text.slice(0, m.index), s.id).toMatch(/\{[Hh]e\}/);
    });
  });

  it('is one sentence a template, with curly quotes and apostrophes only', () => {
    bank.forEach(s => {
      expect(plain(s.text), s.id).not.toMatch(/[.!?]\s+[A-Z]/);
      expect(s.text, s.id).not.toMatch(/['"]/);
    });
  });

  it('quotes a title slot itself: no "the" or "his" before one', () => {
    bank.forEach(s =>
      expect(s.text, s.id).not.toMatch(/\b(the|his|her|their|\{his\}) \{(assignment2?|seeWork|aboutWork)\}/i),
    );
  });
});
