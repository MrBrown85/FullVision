/* The value of each slot a bank sentence can name. */
import { bestPieceSentence, noteSlot } from './best-piece-sentence.ts';
import type { Readings } from './context-readings.ts';
import { _deadlineOf } from './deadline.ts';
import { strengthsSentence, strongHabitsPhrase } from './habits-part.ts';
import { HABITS } from './habits.ts';
import { _missingCount, attendanceSlots, attendanceText, missingSlots, notHandedInSentence } from './not-handed-in.ts';
import { evidenceOf, workMark } from './overall-words.ts';
import { ieProblemOf, reportPath } from './report-path.ts';
import { strengthText, strengthsText } from './strengths.ts';
import { evenSkillText } from './top-skills.ts';
import { NUM, _quote, aOrAn, list, numberIn } from './words.ts';

export function gradeSlotsOf(r: Readings) {
  const { f, picture, gslots } = r;
  return {
    name: f.name,
    course: f.course,
    picture: picture,
    standing: f.standing ? aOrAn(f.standing) + ' level' : '',
    letterStanding: f.letter,
    gradeLetter: gslots.gradeLetter,
    gradeStanding: gslots.gradeStanding,
    gradeNext: gslots.gradeNext,
    gradeWord: gslots.gradeWord,
    // The IE path: the work not handed in as one sentence, the marks
    // against the class's, and the deadline ('' until it is picked, so
    // no Deadline frame fits and none is drafted).
    // The work not handed in as one sentence: the IE path's problem, and
    // the Not Handed In sentence on the others.
    missingWork: _missingCount(f) > 0 ? notHandedInSentence(f.notHandedIn) : '',
    markedMine: ieProblemOf(f) === 'marks' ? numberIn(f.grade.marked.mine) : '',
    markedClass: /^(marks|noMarks)$/.test(ieProblemOf(f)) ? numberIn(f.grade.marked.all) : '',
    // Whether the class has marked several assignments or one: "the one assignments" is never said.
    markedMany: /^(marks|noMarks)$/.test(ieProblemOf(f)) && f.grade.marked.all > 1 ? 'yes' : '',
    markedOne: ieProblemOf(f) === 'noMarks' && f.grade.marked.all === 1 ? 'yes' : '',
    ieDeadline: reportPath(f) === 'ie' ? _deadlineOf(f) : '',
  };
}
export function skillSlots(r: Readings) {
  const { f, strongSkills, nowSk, prog, topSk, evenNow, hiSk, hiTop, lowest, withLevels, nowWords } = r;
  const { rises, fallen, fell } = r;
  return {
    // One or two skills in plain words from the table, as the next step
    // is: "{He} can {strengths}." Never a bare competency label.
    strengths: strengthsText(f),
    strength: strengthText(f),
    // The strongest skill's key, needed and never printed: the frames
    // written for one skill say it in their own words.
    strongSkill: strongSkills[0] ? strongSkills[0].key : '',
    // The first strength in the bank's phrase, said at its level by the
    // frame (`when.strengthWord`): "{He} can consistently {strengthNow}."
    strengthNow: nowSk ? nowSk.skill : '',
    // "{He} rose from {progressFrom} to {progressTo} in {his} ability to {progressSkill}."
    progressFrom: prog ? prog.from : '',
    progressTo: prog ? prog.to : '',
    progressSkill: prog ? prog.skill : '',
    topSkill: topSk ? topSk.key : '',
    // Even results (evenComps): 'yes' while they hold; the highest even
    // competency as a skill; and the proficiency word as the class shows
    // it (f.standing: '' in a Letter class, so no frame prints it there).
    evenResults: evenNow.length ? 'yes' : '',
    evenSkill: evenSkillText(f),
    evenWord: evenNow.length ? f.standing || '' : '',
    // The highest-marked skill in the table's words, and 'yes' when no
    // competency with a level sits above it (the frames that say
    // "where {his} marks are highest" need it).
    highestSkill: hiSk[0] ? hiSk[0].skill : '',
    highestTop: hiTop ? 'yes' : '',
    growthAreas: list(
      lowest.map(function (c) {
        return c.name;
      }),
    ),
    even:
      withLevels.length > 1 &&
      nowWords.every(function (w) {
        return w === nowWords[0];
      })
        ? 'yes'
        : '',
    rise: rises.length ? rises[0].name : '',
    fall: fallen ? fallen.name : '',
    fellCount: fell.length > 1 ? NUM[fell.length] || String(fell.length) : '',
  };
}
export function workSlots(r: Readings) {
  const { f, p, top, topSkillText, topPieceSkill, pieceName, pieceTest, hiFall, alt, tent, spread } = r;
  const { af, hiddenNow } = r;
  return {
    assignment: top ? top.title : '',
    level: top ? workMark(f, top) : '',
    // The teacher's Note for the Report on the best piece, as a slot
    // after "where {he}": the best-piece frames with a note need it.
    bestNote: top ? noteSlot(top.note) : '',
    climb: af.climb ? 'yes' : '',
    split: af.split ? 'yes' : '',
    hidden: hiddenNow ? 'yes' : '',
    newcomer: af.joinedLate ? 'yes' : '',
    // The whole best-piece sentence, with the teacher's note when there is one.
    bestPiece: top
      ? bestPieceSentence({
          title: top.title,
          note: top.note,
          skill: topSkillText,
          name: f.name,
          pronouns: p,
          onFile: f.pronounsOnFile,
        })
      : '',
    // The best piece's title, which the frames own ("{his} {piece}": "her
    // Biodiversity Field Journal"), so a change of pronouns is not a
    // change of marks. pieceWork
    // or pieceTest ('yes') picks the frames that call it a best piece or
    // say it scored highest; pieceSkill (a skill phrase) or pieceComp (a
    // competency's plain label) is what it shows (bestPieceSkillOf).
    piece: pieceName,
    pieceWork: pieceName && !pieceTest ? 'yes' : '',
    pieceTest: pieceTest ? 'yes' : '',
    pieceSkill: topPieceSkill && topPieceSkill.skill ? topPieceSkill.skill : '',
    pieceComp: topPieceSkill && topPieceSkill.label ? topPieceSkill.label : '',
    // The strength on its own (highestFallbackOf), by skill or label, and
    // another skill at Proficient or above (altStrengthOf).
    hiSkill: hiFall && hiFall.skill ? hiFall.skill : '',
    hiComp: hiFall && hiFall.label ? hiFall.label : '',
    altSkill: alt && alt.skill ? alt.skill : '',
    altComp: alt && alt.label ? alt.label : '',
    // The tentative next step (tentSkillOf), and the marks spread thinly.
    tentStep: tent ? tent.text : '',
    spread: spread ? 'yes' : '',
    spreadAll: spread && spread.all ? 'yes' : '',
  };
}
export function nextStepSlots(r: Readings) {
  const { f, selfStrong, selfLow, focus, lowest, iCan, next, lstep, support, goal, lines, seeWork, aboutWork } = r;
  const { weak, best, weakTwo, the } = r;
  return {
    assignment2: weak ? weak.title : '',
    level2: weak ? workMark(f, weak) : '',
    strongWorks: list(best.slice(0, 2).map(the)),
    weakWorks: list(weakTwo.slice(0, 2).map(the)),
    evidence: evidenceOf(f),
    selfGood: _quote(f.voice.good),
    selfHard: _quote(f.voice.hard),
    selfStrong: selfStrong ? selfStrong.name : '',
    selfLow: selfLow ? selfLow.name : '',
    goal: _quote(f.voice.goal),
    plan: _quote(f.voice.plan),
    focus: focus ? focus.name : '',
    // The Focus Area only when it is one of the two lowest now, for
    // sentences that call it the area to build (the report's Focus Area
    // can be the biggest change, rising or falling).
    focusLow:
      focus &&
      lowest.some(function (c) {
        return c.id === focus.id;
      })
        ? focus.name
        : '',
    nextStep: iCan,
    // One skill in plain words for the next step, never the bare label.
    nextSkill: next ? next.skill : '',
    // The next step toward the level above, from the bank (levelStepOf).
    levelStep: lstep ? lstep.text : '',
    // The teacher's own text, exactly as typed: the support line for this
    // student, the class's closing sentence and its late-work line.
    supportLine: support ? support.line.text : '',
    // The Language Goals line the teacher picked for this student (a
    // template, filled like a bank sentence), on that path only.
    languageGoalLine: goal ? goal.line.text : '',
    closingLine: lines.closing || '',
    lateLine: lines.late || '',
    seeWork: seeWork,
    aboutWork: aboutWork,
  };
}
export function habitSlots(r: Readings) {
  const { f, hsum, buildWords, strongThree, hslot, hslotKeys } = r;
  return {
    habitsExcellent: hsum.excellent ? 'yes' : '',
    habitsGood: hsum.good ? 'yes' : '',
    // All six habits carry a rating (none Not Seen): the frames that say
    // "all six" or "every one" need it (review of #595).
    habitsAllSeen: hsum.seen.length === HABITS.length ? 'yes' : '',
    habitToBuild: buildWords.length === 1 ? buildWords[0] : '',
    habitsToBuild: buildWords.length === 2 ? list(buildWords) : '',
    habitStrengths: strengthsSentence(f, strongThree),
    strongHabits: strongHabitsPhrase(f, strongThree),
    // The habits part for families (habitPlan): each a list of what the
    // student does, after the student as subject ("hands in her work on
    // time and comes to class ready to start"), or of the habits that
    // would help ("getting started as soon as class begins, and …").
    habitsStrong: hslot.habitsStrong,
    habitsUsually: hslot.habitsUsually,
    habitsSteady: hslot.habitsSteady,
    habitsSomeDays: hslot.habitsSomeDays,
    habitsStrongMore: hslot.habitsStrongMore,
    habitsUsuallyMore: hslot.habitsUsuallyMore,
    habitHelpOne: hslot.habitHelpOne,
    habitsHelpTwo: hslot.habitsHelpTwo,
    // The Usually lists of one or two habits: only those take "most
    // days" at the end, where a third would leave it unclear.
    habitsUsuallyShort: hslot.habitsUsually && hslotKeys.habitsUsually.length <= 2 ? 'yes' : '',
    habitsUsuallyMoreShort: hslot.habitsUsuallyMore && hslotKeys.habitsUsuallyMore.length <= 2 ? 'yes' : '',
  };
}
export function recordSlots(r: Readings) {
  const { f } = r;
  const missingN = _missingCount(f);
  const absentN = Math.floor(Number(f.absent)) || 0;
  const att = attendanceSlots(f.absent, f.late);
  const ms = missingN > 0 ? missingSlots(f.notHandedIn) : { title: '', titles: '', many: '', group: '' };
  return {
    // "missed three classes and been late once", either half left out
    // when its field is empty or zero (plan, Sentence grammar).
    attendance: attendanceText(f.absent, f.late),
    // The same counts as slots: "three classes", "once"; absentOnly and
    // lateOnly ('yes') when the other count is empty or zero.
    absentClasses: att.absentClasses,
    lateTimes: att.lateTimes,
    absentOnly: att.absentOnly,
    lateOnly: att.lateOnly,
    // The work not handed in as slots: the one title, the two titles,
    // the count of three or more with no group, and the group.
    missingTitle: ms.title,
    missingTitles: ms.titles,
    missingMany: ms.many,
    missingGroup: ms.group,
    // How many pieces are labelled Missing, and classes missed, as numbers
    // (the realiser spells them by place), and the overall proficiency
    // word: slots for a teacher's own sentences (plan PR 10).
    missingCount: missingN > 0 ? String(missingN) : '',
    absentCount: absentN > 0 ? String(absentN) : '',
    standingWord: f.standing || '',
  };
}
