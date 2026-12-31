/**
 * The Term Questionnaire's Comment Bank (shared/comment-bank-engine.ts, the bank
 * in shared/comment-bank.js). Ported from auto-narrative-grammar.test.js:
 * the old generator's grammar cases ("a student who are capable", singular
 * they) now hold for every bank sentence, and nothing is generated.
 */
import './setup.js';
import { describe, expect, it } from 'vitest';
import { CommentBank } from '../shared/comment-engine.ts';
import { COMMENT_BANK } from '../shared/comment-bank.js';

const P = {
  she: { subj: 'she', obj: 'her', poss: 'her', refl: 'herself' },
  he: { subj: 'he', obj: 'him', poss: 'his', refl: 'himself' },
  they: { subj: 'they', obj: 'them', poss: 'their', refl: 'themselves' },
};

/* Every slot with a value, for the grammar checks. */
function fullContext(p, habits) {
  return {
    _p: p,
    _habits: habits || {},
    name: 'Noor',
    course: 'Science 8',
    picture: 'steady',
    standing: 'a Proficient level',
    letterStanding: 'a B (78%)',
    gradeLetter: 'a B',
    gradeStanding: 'very good',
    gradeNext: 'an A',
    gradeWord: 'Proficient',
    missingWork: 'Fifteen assignments are not handed in, including six Current Events assignments.',
    markedMine: 'four',
    markedClass: '28',
    ieDeadline: 'December 18',
    strengths: 'Evaluating',
    growthAreas: 'Communicating',
    even: 'yes',
    rise: 'Evaluating',
    fall: 'Planning',
    focusLow: 'Evaluating',
    fellCount: 'two',
    assignment: 'Energy Lab',
    level: 'Extending',
    assignment2: 'Map Quiz',
    level2: 'Developing',
    strongWorks: 'the Energy Lab',
    weakWorks: 'the Map Quiz',
    evidence: 'a solid grasp of the material',
    selfGood: '“Labs.”',
    selfHard: '“Deadlines.”',
    selfStrong: 'Evaluating',
    selfLow: 'Communicating',
    goal: '“Finish on time.”',
    plan: '“Start early.”',
    focus: 'Evaluating',
    nextStep: 'I can identify sources of error.',
    seeWork: 'Energy Lab',
    aboutWork: 'Map Quiz',
    whose: p.poss,
    habitsExcellent: 'yes',
    habitsGood: 'yes',
    habitsAllSeen: 'yes',
    habitToBuild: 'taking part in class',
    habitsToBuild: 'using feedback and taking part in class',
    habitStrengths: 'Noor comes to class ready.',
    absent: '4',
    attendance: 'missed four classes and been late twice',
    late: '2',
    absentClasses: 'four classes',
    lateTimes: 'twice',
    absentOnly: 'yes',
    lateOnly: 'yes',
    strongHabits: 'comes to class ready',
    habitsStrong: 'hands in her work on time and comes to class ready to start',
    habitsUsually: 'joins in class discussions',
    habitsUsuallyShort: 'yes',
    habitsSteady: 'works well with others in a group',
    habitsSomeDays: 'comes to class ready',
    habitsStrongMore: 'listens to others',
    habitsUsuallyMore: 'joins in class discussions',
    habitsUsuallyMoreShort: 'yes',
    habitHelpOne: 'using feedback to improve her work',
    habitsHelpTwo: 'using feedback to improve her work, and sharing her ideas in class discussions',
    missingTitle: '“Energy Lab”',
    missingTitles: '“Energy Lab” and “Poster”',
    missingMany: 'yes',
    missingGroup: 'six Current Events assignments',
    bestPiece: 'Her best piece was “Energy Lab”, where she measured every trial.',
  };
}

describe('the bank', () => {
  it('has 1799 sentences in four parts, each with a unique id', () => {
    expect(COMMENT_BANK.sentences).toHaveLength(1799);
    expect(COMMENT_BANK.parts.map(p => p.id)).toEqual(['habits', 'now', 'go', 'how']);
    expect(new Set(COMMENT_BANK.sentences.map(s => s.id)).size).toBe(1799);
  });

  it('has wording for every kind of class, and keeps handed-in work out of PE and Arts', () => {
    const fams = ['pe', 'arts', 'math', 'adst', 'ela', 'socials', 'science', 'career'];
    fams.forEach(f => {
      const mine = COMMENT_BANK.sentences.filter(s => s.subjects && s.subjects.indexOf(f) >= 0);
      expect(mine.length, f).toBeGreaterThanOrEqual(6);
    });
    // The habits sentences name a habit only through habitWords, which says
    // Completes Work in PE and Arts their own way. The Not Handed In frames
    // repeat the plan's own "not handed in" (Sentence grammar), as the
    // engine-built m01 prints it for every kind of class, or say "hand in"
    // (Colin's wording, Nov 26).
    COMMENT_BANK.sentences
      .filter(s => s.part === 'habits' && s.group !== 'Not Handed In')
      .forEach(s => expect(s.text, s.id).not.toMatch(/hand/i));
    COMMENT_BANK.sentences
      .filter(s => s.group === 'Not Handed In')
      .forEach(s =>
        expect(
          s.text.replace(/not handed in|not yet handed in|(still )?(needs?|to) (to )?hand in/g, ''),
          s.id,
        ).not.toMatch(/hand/i),
      );
  });

  it('holds only the plan’s parts: no openings, growth, student’s words, even results, revisits or looking ahead', () => {
    const at = (key, lvl) => COMMENT_BANK.sentences.filter(s => s.when && s.when[key] === lvl);
    const gone = ['Openings', 'Growth This Term', "In the Student's Words", 'Looking Ahead', 'Work to Revisit'];
    COMMENT_BANK.sentences.forEach(s => expect(gone, s.id).not.toContain(s.group));
    // The best piece: the frames owning its title (the sample voice, Nov
    // 4), and the plan's sentence n36 and the frames around the same title
    // and note (bank expansion, Nov 1, Browse only since Nov 4), each
    // claiming it.
    const examples = COMMENT_BANK.sentences.filter(s => s.group === 'Examples From Work');
    expect(examples.map(s => s.id)).toEqual(expect.arrayContaining(['bp01', 'n36']));
    examples.forEach(s => {
      expect(s.claims, s.id).toEqual(['bestPiece']);
      expect(s.needs, s.id).toContain(/^bp/.test(s.id) ? 'piece' : s.id === 'n36' ? 'bestPiece' : 'assignment');
      if (!/^bp/.test(s.id)) expect(s.generate, s.id).toBe(false);
    });
    expect(
      COMMENT_BANK.sentences.some(s =>
        /\{(assignment2|level2|strongWorks|weakWorks|even|rise|fall|fellCount|selfGood|selfHard|selfStrong|selfLow|goal|plan|picture)\}/.test(
          s.text,
        ),
      ),
    ).toBe(false);
    COMMENT_BANK.sentences.forEach(s =>
      expect((s.needs || []).concat(Object.keys(s.when || {})), s.id).not.toContain('even'),
    );
    expect(at('picture', 'steady')).toEqual([]);
    // Every strengths sentence prints the skill after "can", never "in {strengths}".
    COMMENT_BANK.sentences
      .filter(s => /\{strengths?\}/.test(s.text))
      .forEach(s => expect(s.text, s.id).toMatch(/\bcan \{strengths?\}/));
    // The standing word is said once, by the grade sentence (DRAFT_STEPS
    // `says`), so no Overall sentence conditions on it: the 44 that did
    // (n114-n125, n201-n239, n300) could never be offered and were cut
    // (2026-11-01). Only the grade frames for one proficiency word
    // (gr39-gr78, round two) condition on it.
    ['Emerging', 'Developing', 'Proficient', 'Extending'].forEach(w =>
      expect(
        at('standing', w).filter(s => s.group !== 'Grade'),
        w,
      ).toEqual([]),
    );
    ['Emerging', 'Developing', 'Proficient', 'Extending'].forEach(w =>
      expect(at('standing', w).filter(s => s.group === 'Grade').length, w).toBe(18),
    );
  });

  it('keeps the old generator’s cut patterns out: no superlatives, no teacher’s feelings', () => {
    const banned =
      /outstanding|joy to have|pleased|proud|excellent|impressive|standout|shines|stay tuned|can't say enough/i;
    // "Work habits are excellent" is the plan's own habits sentence.
    COMMENT_BANK.sentences.forEach(s =>
      expect(s.text.replace(/work habits are excellent/, ''), s.id).not.toMatch(banned),
    );
  });

  it('puts a [singular|plural] verb only after the student as subject, which it agrees with', () => {
    COMMENT_BANK.sentences.forEach(s => {
      const re = /\[[^\]]*\]/g;
      let m;
      while ((m = re.exec(s.text))) expect(s.text.slice(0, m.index), s.id).toMatch(/\{[Hh]e\}/);
    });
  });

  it('claims what its slots and `when` say, and a no-claim sentence has neither', () => {
    const SLOT = {
      standing: 'grade',
      letterStanding: 'grade',
      gradeLetter: 'grade',
      gradeStanding: 'grade',
      gradeNext: 'grade',
      gradeWord: 'grade',
      missingWork: 'notHandedIn',
      markedMine: 'marks',
      markedClass: 'marks',
      ieDeadline: 'deadline',
      evidence: 'grade',
      even: 'even',
      strengths: 'strength',
      strength: 'strength',
      growthAreas: 'growthArea',
      focusLow: 'growthArea',
      rise: 'improved',
      fall: 'slipped',
      fellCount: 'slipped',
      assignment: 'bestPiece',
      level: 'bestPiece',
      strongWorks: 'bestPiece',
      bestPiece: 'bestPiece',
      bestNote: 'bestPiece',
      // The story slots (bank expansion, Nov 1): needed, never printed.
      climb: 'improved',
      split: 'split',
      hidden: 'strength',
      newcomer: 'newcomer',
      assignment2: 'weakPiece',
      level2: 'weakPiece',
      weakWorks: 'weakPiece',
      seeWork: 'focusWork',
      aboutWork: 'focusWork',
      focus: 'nextStep',
      nextStep: 'nextStep',
      nextSkill: 'nextStep',
      levelStep: 'nextStep',
      // The strongest skill's key and the even-results slots (round two, lane
      // G): needed, the skill printed, the word only where the class shows it.
      strongSkill: 'strength',
      topSkill: 'strength',
      evenResults: 'evenResults',
      evenSkill: 'evenResults',
      evenWord: 'evenResults',
      // The highest-marked skill (strengths for a staircase, Nov 2).
      highestSkill: 'strength',
      highestTop: 'strength',
      // The first strength at its level now (Nov 2).
      strengthNow: 'strength',
      // Progress in levels over the term (Nov 2).
      progressFrom: 'improved',
      progressTo: 'improved',
      progressSkill: 'improved',
      // The sample voice (Nov 4): the best piece owning its title and what
      // it shows, the strength on its own, the tentative next step and the
      // marks spread thinly.
      piece: 'bestPiece',
      pieceWork: 'bestPiece',
      pieceTest: 'bestPiece',
      pieceSkill: 'bestPiece',
      pieceComp: 'bestPiece',
      hiSkill: 'highest',
      hiComp: 'highest',
      tentStep: 'nextStep',
      altSkill: 'altStrength',
      altComp: 'altStrength',
      spread: 'spread',
      spreadAll: 'spread',
      habitsExcellent: 'habits',
      habitsGood: 'habits',
      habitsAllSeen: 'habits',
      habitToBuild: 'habits',
      habitsToBuild: 'habits',
      habitStrengths: 'habits',
      strongHabits: 'habits',
      habitsStrong: 'habits',
      habitsUsually: 'habits',
      habitsUsuallyShort: 'habits',
      habitsSteady: 'habits',
      habitsSomeDays: 'habits',
      habitsStrongMore: 'habits',
      habitsUsuallyMore: 'habits',
      habitsUsuallyMoreShort: 'habits',
      habitHelpOne: 'habits',
      habitsHelpTwo: 'habits',
      absent: 'attendance',
      attendance: 'attendance',
      late: 'attendance',
      absentClasses: 'attendance',
      lateTimes: 'attendance',
      absentOnly: 'attendance',
      lateOnly: 'attendance',
      missingTitle: 'notHandedIn',
      missingTitles: 'notHandedIn',
      missingMany: 'notHandedIn',
      missingGroup: 'notHandedIn',
      missingCount: 'notHandedIn',
      selfGood: 'studentWords',
      selfHard: 'studentWords',
      selfStrong: 'studentWords',
      selfLow: 'studentWords',
      goal: 'studentWords',
      plan: 'studentWords',
    };
    COMMENT_BANK.sentences.forEach(s => {
      const slots = (s.text.match(/\{(\w+)\}/g) || []).map(x => x.slice(1, -1)).concat(s.needs || []);
      slots.forEach(k => {
        if (SLOT[k]) expect(s.claims, s.id + ' {' + k + '}').toContain(SLOT[k]);
        else expect(['name', 'whose', 'course', 'He', 'he', 'him', 'His', 'his', 'himself'], s.id).toContain(k);
      });
      Object.keys(s.when || {}).forEach(k =>
        expect(s.claims, s.id + ' when ' + k).toContain(
          k === 'picture'
            ? 'picture'
            : k === 'standing' || k === 'grade'
              ? 'grade'
              : k === 'path'
                ? 'ie'
                : k === 'ieProblem'
                  ? { missing: 'notHandedIn', marks: 'marks', noMarks: 'marks', low: 'lowMarks' }[s.when[k]]
                  : k === 'nextSkill'
                    ? 'nextStep'
                    : k === 'strongSkill' ||
                        k === 'topSkill' ||
                        k === 'highestSkill' ||
                        k === 'highestWord' ||
                        k === 'strengthWord'
                      ? 'strength'
                      : k === 'evenWord'
                        ? 'evenResults'
                        : 'habits',
        ),
      );
      if (!s.claims.length) {
        expect(
          slots.filter(k => SLOT[k]),
          s.id,
        ).toEqual([]);
        expect(s.when, s.id).toBeUndefined();
      }
    });
  });

  it('names only habits, levels and skills that exist', () => {
    const keys = CommentBank.HABITS.map(h => h.key);
    COMMENT_BANK.sentences.forEach(s => {
      Object.entries(s.when || {}).forEach(([k, v]) => {
        if (k === 'picture') expect(['strong', 'steady', 'challenge', 'early']).toContain(v);
        else if (k === 'standing') expect(['Emerging', 'Developing', 'Proficient', 'Extending']).toContain(v);
        else if (k === 'grade')
          expect([
            'letter',
            'letterClose',
            'cminus',
            'cminusClose',
            'proficiency',
            'ie',
            'languageGoals',
            'iepGoals',
          ]).toContain(v);
        else if (k === 'path') expect(v).toBe('ie');
        else if (k === 'ieProblem') expect(['missing', 'marks', 'noMarks', 'low']).toContain(v);
        else if (k === 'nextSkill') {
          // A sentence for one skill: the key is in the table for its one
          // kind of class. A Next Step frame needs the slot verify() checks;
          // a For the Family sentence helps with the skill without naming it.
          expect(s.subjects, s.id).toHaveLength(1);
          expect(
            (CommentBank.SKILLS[s.subjects[0]] || []).map(r => r.key),
            s.id,
          ).toContain(v);
          if (s.group !== 'For the Family') expect(s.needs, s.id).toContain('nextSkill');
        } else if (k === 'strongSkill' || k === 'topSkill') {
          // A strengths frame for one skill (the strongest, or a strength
          // among a tie at the top): the key is in the table for its one
          // kind of class, and it needs the slot verify() checks.
          expect(s.subjects, s.id).toHaveLength(1);
          expect(
            (CommentBank.SKILLS[s.subjects[0]] || []).map(r => r.key),
            s.id,
          ).toContain(v);
          expect(s.needs, s.id).toContain(k);
        } else if (k === 'evenWord') {
          expect(['Emerging', 'Developing', 'Proficient', 'Extending']).toContain(v);
          expect(s.claims, s.id).toContain('evenResults');
        } else if (k === 'highestWord') {
          // The student's own highest-marked skill, at its proficiency word:
          // the frame needs the skill verify() checks.
          expect(['Emerging', 'Developing', 'Proficient', 'Extending']).toContain(v);
          expect(s.needs, s.id).toContain('highestSkill');
        } else if (k === 'strengthWord') {
          // The first strength at its level now: the frame needs the phrase
          // verify() checks.
          expect(['Emerging', 'Developing', 'Proficient', 'Extending']).toContain(v);
          expect(s.needs, s.id).toContain('strengthNow');
        } else {
          expect(keys, s.id).toContain(k);
          expect(v).toBeGreaterThanOrEqual(1);
          expect(v).toBeLessThanOrEqual(4);
        }
      });
    });
  });
});

describe('fill', () => {
  for (const [who, p] of Object.entries(P)) {
    it(`fills every sentence for ${who}, with no slot left and a capital first`, () => {
      const ctx = fullContext(p);
      COMMENT_BANK.sentences.forEach(s => {
        const t = CommentBank.fill(s, ctx);
        expect(t, s.id).not.toMatch(/[{}[\]]/);
        expect(t[0], s.id).toBe(t[0].toUpperCase());
        expect(t, s.id).not.toMatch(/ {2}/);
      });
    });
  }

  it('conjugates for singular they', () => {
    const ie04 = COMMENT_BANK.sentences.find(s => s.id === 'ie04');
    expect(CommentBank.fill(ie04, fullContext(P.they))).toBe('To earn a grade, they need to submit the missing work.');
    expect(CommentBank.fill(ie04, fullContext(P.she))).toBe('To earn a grade, she needs to submit the missing work.');
  });

  it('puts a habit phrase in as the context gives it', () => {
    const hf34 = COMMENT_BANK.sentences.find(s => s.id === 'hf34');
    expect(CommentBank.fill(hf34, fullContext(P.he))).toBe(
      'Two habits would help him most: using feedback to improve her work, and sharing her ideas in class discussions.',
    );
  });
});

describe('fill takes values as written', () => {
  it('never reads a slot or a verb choice inside a value', () => {
    const quoted = {
      id: 'x-quote',
      part: 'now',
      group: 'Overall',
      text: 'In {his} own words, {he} [is|are] good at this: {selfGood}',
    };
    const ctx = { ...fullContext(P.she), selfGood: '“I like [math|science] and {name} games.”' };
    expect(CommentBank.fill(quoted, ctx)).toBe(
      'In her own words, she is good at this: “I like [math|science] and {name} games.”',
    );
  });

  it('gives nothing for a slot the context does not own', () => {
    const s = { id: 'x', text: '{name} and {constructor}.' };
    expect(CommentBank.fill(s, fullContext(P.he))).toBe('Noor and .');
  });
});

describe('fits', () => {
  it('does not offer a sentence with a missing slot', () => {
    const ctx = fullContext(P.she);
    const bp03 = COMMENT_BANK.sentences.find(s => s.id === 'bp03');
    expect(CommentBank.fits(bp03, { ...ctx, piece: 'Lab', pieceWork: 'yes' })).toBe(true);
    expect(CommentBank.fits(bp03, { ...ctx, piece: '', pieceWork: 'yes' })).toBe(false);
    const h60 = COMMENT_BANK.sentences.find(s => s.id === 'h79');
    expect(CommentBank.fits(h60, { ...ctx, attendance: '' })).toBe(false);
  });

  it('filters by habit level with `when`', () => {
    const byId = id => COMMENT_BANK.sentences.find(s => s.id === id);
    const at = (when, id) => ({ id, part: 'how', group: 'At Home', text: 'Help {name}.', when, claims: ['habits'] });
    const sometimes = at({ completes: 2 }, 'x1');
    const rarely = at({ completes: 1 }, 'x2');
    const both = at({ completes: 2, part: 1 }, 'x3');
    const ctx = fullContext(P.she, { completes: 2, part: 1 });
    expect(CommentBank.fits(sometimes, ctx)).toBe(true);
    expect(CommentBank.fits(rarely, ctx)).toBe(false);
    expect(CommentBank.fits(both, ctx)).toBe(true);
    const notSeen = fullContext(P.she, { completes: 5 });
    expect([sometimes, rarely].some(x => CommentBank.fits(x, notSeen))).toBe(false);
    const steady = { ...at({ picture: 'steady' }, 'x4'), claims: ['picture'] };
    expect(CommentBank.fits(steady, ctx)).toBe(true);
    expect(CommentBank.fits(steady, { ...ctx, picture: 'strong' })).toBe(false);
  });
});
