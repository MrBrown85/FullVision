/* The facts behind each slot of a sentence, for where it came from (provenance) and its check (verify). */
import type { Readings } from './context-readings.ts';

/* The facts behind each slot, for the draft's provenance and verify():
   'comp:<section id>', 'work:<assessment id>',
   'habit:<key>', 'confidence:<section id>', or a field of the facts. */
const keys = function (kind: string, xs: ({ id?: string } | string | null | undefined)[]) {
  return (xs.filter(Boolean) as ({ id?: string } | string)[]).map(function (x) {
    return kind + ':' + ((x as { id?: string }).id != null ? (x as { id?: string }).id : x);
  });
};
const habitKeys = function (ks: string[]) {
  return keys('habit', ks);
};

// The competency names behind each competency slot, for a teacher's own
// sentence bound to one ("Offered when Evidence is a strength").
const names = function (xs: ({ name: string } | null | undefined)[]) {
  return (xs.filter(Boolean) as { name: string }[]).map(function (c) {
    return c.name;
  });
};

const _behindGrade = ({ f, top }: Readings): Record<string, string[]> => ({
  climb: ['grade.pieces'],
  split: keys('comp', f.comps),
  hidden: ['notHandedIn', 'work'],
  newcomer: ['enrolled'],
  bestNote: keys('work', [top]),
  gradeLetter: ['grade.letter'],
  gradeStanding: ['grade.letter'],
  gradeNext: ['grade.pct', 'grade.pieces'],
  gradeWord: ['overall'],
  missingWork: ['notHandedIn'],
  markedMine: ['grade.marked'],
  markedClass: ['grade.marked'],
  markedMany: ['grade.marked'],
  markedOne: ['grade.marked'],
  ieDeadline: ['grade.ieDeadline'],
  standing: ['overall'],
  letterStanding: ['letter'],
  evidence: ['overall', 'work'],
});
function _behindSkills(r: Readings): Record<string, string[]> {
  const { strongSkills, nowSk, prog, topSk, evenNow, evenSk, hiSk, levelled, lowest, withLevels, rises } = r;
  const { fallen, fell } = r;
  return {
    strengths: keys(
      'comp',
      strongSkills.map(function (x) {
        return x.comp;
      }),
    ),
    strength: keys('comp', [strongSkills[0] && strongSkills[0].comp]),
    // The strongest skill's key (`when.strongSkill`, the per-skill
    // strengths frames): the competency behind the first strength.
    strongSkill: keys('comp', [strongSkills[0] && strongSkills[0].comp]),
    // The first strength at its level now (`when.strengthWord`).
    strengthNow: keys('comp', [nowSk && nowSk.comp]),
    progressFrom: keys('comp', [prog && prog.comp]),
    progressTo: keys('comp', [prog && prog.comp]),
    progressSkill: keys('comp', [prog && prog.comp]),
    // The strength as one skill (`when.topSkill`): the strongest, or one
    // of a tie at the top.
    topSkill: keys('comp', [topSk && topSk.comp]),
    // Even results (evenComps): every competency the claim rests on, the
    // one named as a skill, and the proficiency word the frame is for.
    evenResults: keys('comp', evenNow),
    evenSkill: keys('comp', [evenSk[0] && evenSk[0].comp]),
    evenWord: ['overall'].concat(keys('comp', evenNow)),
    // The highest-marked skill (highestSkills): the competency named;
    // "highest" over every competency with a level rests on them all.
    highestSkill: keys('comp', [hiSk[0] && hiSk[0].comp]),
    highestTop: keys('comp', levelled),
    growthAreas: keys('comp', lowest),
    even: keys('comp', withLevels),
    rise: keys('comp', [rises[0]]),
    fall: keys('comp', [fallen]),
    fellCount: keys('comp', fell),
  };
}
function _behindWork(r: Readings): Record<string, string[]> {
  const { top, topPieceSkill, hiFall, alt, tent, spread, weak, best, weakTwo } = r;
  return {
    assignment: keys('work', [top]),
    level: keys('work', [top]),
    bestPiece: keys('work', [top]).concat(keys('comp', [topPieceSkill && topPieceSkill.comp])),
    piece: keys('work', [top]),
    pieceWork: keys('work', [top]),
    pieceTest: keys('work', [top]),
    pieceSkill: keys('work', [top]).concat(keys('comp', [topPieceSkill && topPieceSkill.comp])),
    pieceComp: keys('work', [top]).concat(keys('comp', [topPieceSkill && topPieceSkill.comp])),
    hiSkill: keys('comp', [hiFall && hiFall.comp]),
    hiComp: keys('comp', [hiFall && hiFall.comp]),
    altSkill: keys('comp', [alt && alt.comp]),
    altComp: keys('comp', [alt && alt.comp]),
    tentStep: keys('comp', [tent && tent.comp]),
    spread: keys('comp', spread ? spread.ids : []),
    spreadAll: keys('comp', spread ? spread.ids : []),
    assignment2: keys('work', [weak]),
    level2: keys('work', [weak]),
    strongWorks: keys('work', best.slice(0, 2)),
    weakWorks: keys('work', weakTwo.slice(0, 2)),
  };
}
function _behindNextStep(r: Readings): Record<string, string[]> {
  const { selfStrong, selfLow, next, lstep, seeId, aboutId } = r;
  const focusKeys = keys('comp', [r.focus]);
  return {
    selfGood: ['voice.good'],
    selfHard: ['voice.hard'],
    selfStrong: keys('confidence', [selfStrong]),
    selfLow: keys('confidence', [selfLow]),
    goal: ['voice.goal'],
    plan: ['voice.plan'],
    focus: focusKeys,
    focusLow: focusKeys,
    nextStep: focusKeys,
    nextSkill: keys('comp', [next && next.comp]),
    levelStep: keys('comp', [lstep && lstep.comp]),
    seeWork: focusKeys.concat(keys('work', [seeId])),
    aboutWork: focusKeys.concat(keys('work', [aboutId])),
  };
}
function _behindHabits(r: Readings): Record<string, string[]> {
  const { hsum, strongThree, hslotKeys } = r;
  return {
    habitsExcellent: habitKeys(hsum.seen),
    habitsGood: habitKeys(hsum.seen),
    habitsAllSeen: habitKeys(hsum.seen),
    habitToBuild: habitKeys(hsum.build),
    habitsToBuild: habitKeys(hsum.build),
    habitStrengths: habitKeys(strongThree),
    strongHabits: habitKeys(strongThree),
    habitsStrong: habitKeys(hslotKeys.habitsStrong),
    habitsUsually: habitKeys(hslotKeys.habitsUsually),
    habitsSteady: habitKeys(hslotKeys.habitsSteady),
    habitsSomeDays: habitKeys(hslotKeys.habitsSomeDays),
    habitsStrongMore: habitKeys(hslotKeys.habitsStrongMore),
    habitsUsuallyMore: habitKeys(hslotKeys.habitsUsuallyMore),
    habitHelpOne: habitKeys(hslotKeys.habitHelpOne),
    habitsHelpTwo: habitKeys(hslotKeys.habitsHelpTwo),
    habitsUsuallyShort: habitKeys(hslotKeys.habitsUsually),
    habitsUsuallyMoreShort: habitKeys(hslotKeys.habitsUsuallyMore),
  };
}
const BEHIND_RECORD: Record<string, string[]> = {
  attendance: ['attendance.absent', 'attendance.late'],
  // The attendance frames (bank h61-h78): the classes missed, the times
  // late, and whether only one of the two is entered.
  absentClasses: ['attendance.absent'],
  lateTimes: ['attendance.late'],
  absentOnly: ['attendance.absent', 'attendance.late'],
  lateOnly: ['attendance.absent', 'attendance.late'],
  // The Not Handed In frames (bank m02-m21).
  missingTitle: ['notHandedIn'],
  missingTitles: ['notHandedIn'],
  missingMany: ['notHandedIn'],
  missingGroup: ['notHandedIn'],
  // The counts and the proficiency word a teacher's own sentence can
  // hold as slots (plan PR 10, shared/comment-personal.ts).
  missingCount: ['notHandedIn'],
  absentCount: ['attendance.absent'],
  standingWord: ['overall'],
};
export const factsBehind = (r: Readings): Record<string, string[]> => ({
  ..._behindGrade(r),
  ..._behindSkills(r),
  ..._behindWork(r),
  ..._behindNextStep(r),
  ..._behindHabits(r),
  ...BEHIND_RECORD,
});

export function competencyNames(r: Readings) {
  const { strongest, strongSkills, nowSk, prog, topSk, evenSk, hiSk, lowest, rises, fallen, focus, next, lstep } = r;
  return {
    strengths: names(strongest),
    strongSkill: names([strongSkills[0] && strongSkills[0].comp]),
    strengthNow: names([nowSk && nowSk.comp]),
    progressFrom: names([prog && prog.comp]),
    progressTo: names([prog && prog.comp]),
    progressSkill: names([prog && prog.comp]),
    topSkill: names([topSk && topSk.comp]),
    evenSkill: names([evenSk[0] && evenSk[0].comp]),
    highestSkill: names([hiSk[0] && hiSk[0].comp]),
    growthAreas: names(lowest),
    rise: names([rises[0]]),
    fall: names([fallen]),
    focus: names([focus]),
    focusLow: names(
      focus &&
        lowest.some(function (c) {
          return c.id === focus.id;
        })
        ? [focus]
        : [],
    ),
    nextStep: names([focus]),
    nextSkill: names([next && next.comp]),
    levelStep: names([lstep && lstep.comp]),
  };
}
