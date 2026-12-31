/* What has to be true of a student's work, habits and record for a sentence to say so. */
import { isUnderPass } from '../../layer/grades/scale.ts';
import { bestPieceSentence, noteSlot } from './best-piece-sentence.ts';
import { _maxTenths } from './claims-of-skills.ts';
import { deadlineText } from './deadline.ts';
import { HABIT_SLOTS, HC, _planPart, habitPlan } from './habits-part.ts';
import { CONSISTENTLY, HABITS, habitSummary } from './habits.ts';
import { _byId, _has, _ids } from './lookups.ts';
import { _missingCount, attendanceSlots, attendanceText, missingSlots, notHandedInSentence } from './not-handed-in.ts';
import { pictureOf, workMark } from './overall-words.ts';
import { _maxMark, bestPieceSkillOf, markRank, pieceIsTest, pieceTitle, stepSkillOf, tentSkillOf } from './pieces.ts';
import { _unmarkedIe, ieProblemOf, reportPath } from './report-path.ts';
import { levelStepOf, nextSkillOf } from './strengths.ts';
import { _ended, _quote, numberIn, tenths } from './words.ts';

/* The named items are at the top: none left out is higher than the
   lowest named. */
function _atTop<T>(named: (T | undefined)[], all: T[], key: keyof T) {
  if (!named.length || !named.every(Boolean)) return false;
  const floor = Math.min.apply(
    null,
    (named as T[]).map(function (x) {
      return tenths(x[key]);
    }),
  );
  return all.every(function (x) {
    return named.indexOf(x) >= 0 || tenths(x[key]) <= floor;
  });
}

/* Whether a sentence says the student completes work on time: matched
   on Completes Work at Consistently, naming it among the strong habits,
   or calling every habit excellent with it among them. Only on the IE
   path (claim checks). */
function _completesClaim(pv: CbProv, eff: Record<string, number> | undefined) {
  const v = (pv && pv.values) || {};
  if (!pv || !v) return false;
  if (Number(v['when.completes']) === CONSISTENTLY) return true;
  const names = function (slot: string) {
    return _has(pv, slot) && _ids(pv, slot, 'habit').indexOf('completes') >= 0;
  };
  if (names('habitStrengths') || names('strongHabits')) return true;
  return _has(pv, 'habitsExcellent') && (eff || {}).completes === CONSISTENTLY;
}

export const WORK_CLAIMS: Record<string, (pv: CbProv, f: CbFacts, ctx: CbCtx) => boolean> = {
  // The highest-marked work this term, with the proficiency it reached.
  bestPiece: function (pv, f) {
    // The top mark as it prints (markRank): in a Letter class a 90% piece
    // is not the highest beside a 100% one.
    const top = _maxMark(f);
    const checks = [];
    // The whole best-piece sentence: the top piece, said with its note.
    if (_has(pv, 'bestPiece')) {
      const bw = _byId(f.work, _ids(pv, 'bestPiece', 'work')[0]);
      checks.push(
        !!bw &&
          markRank(f, bw) === top &&
          pv.values.bestPiece ===
            bestPieceSentence({
              title: bw.title,
              note: bw.note,
              skill: (bestPieceSkillOf(f, bw) || {}).skill || '',
              name: f.name,
              pronouns: f.pronouns,
              onFile: f.pronounsOnFile,
            }),
      );
    }
    // The best piece owning its title (the sample voice, Nov 4): the top
    // piece, named as the facts name it, a quiz or test only where the
    // frame says it scored highest, and what it shows the competency it
    // scored highest on (bestPieceSkillOf), in its phrase or label.
    if (_has(pv, 'piece')) {
      const pw = _byId(f.work, _ids(pv, 'piece', 'work')[0]);
      checks.push(!!pw && markRank(f, pw) === top && !!pv.values.piece && pv.values.piece === pieceTitle(pw));
      if (_has(pv, 'pieceTest')) checks.push(!!pw && pieceIsTest(pw));
      if (_has(pv, 'pieceWork')) checks.push(!!pw && !pieceIsTest(pw));
      ['pieceSkill', 'pieceComp'].forEach(function (slot) {
        if (!_has(pv, slot)) return;
        const ps = pw ? bestPieceSkillOf(f, pw) : null;
        checks.push(
          !!ps &&
            _ids(pv, slot, 'comp')[0] === String(ps.comp.id) &&
            pv.values[slot] === (slot === 'pieceSkill' ? ps.skill : ps.label),
        );
      });
    }
    ['assignment', 'seeWork'].forEach(function (slot) {
      if (!_has(pv, slot)) return;
      const w = _byId(f.work, _ids(pv, slot, 'work')[0]);
      checks.push(!!w && w.title === pv.values[slot] && markRank(f, w) === top);
      if (w && slot === 'assignment' && _has(pv, 'level')) checks.push(pv.values.level === workMark(f, w));
    });
    // The Note for the Report as a slot: the top piece's note, as written.
    if (_has(pv, 'bestNote')) {
      const bn = _byId(f.work, _ids(pv, 'bestNote', 'work')[0]);
      checks.push(!!bn && markRank(f, bn) === top && !!pv.values.bestNote && pv.values.bestNote === noteSlot(bn.note));
    }
    if (_has(pv, 'strongWorks'))
      checks.push(
        _atTop(
          _ids(pv, 'strongWorks', 'work').map(function (id) {
            return _byId(f.work, id);
          }),
          f.work,
          'v',
        ),
      );
    return checks.length > 0 && checks.every(Boolean);
  },
  // Work marked below the best this term.
  weakPiece: function (pv, f) {
    const top = _maxTenths(f.work, 'v');
    const checks = [];
    if (_has(pv, 'assignment2')) {
      const w = _byId(f.work, _ids(pv, 'assignment2', 'work')[0]);
      checks.push(!!w && w.title === pv.values.assignment2 && tenths(w.v) < top);
      if (w && _has(pv, 'level2')) checks.push(pv.values.level2 === workMark(f, w));
    }
    if (_has(pv, 'weakWorks'))
      checks.push(
        _ids(pv, 'weakWorks', 'work').length > 0 &&
          _ids(pv, 'weakWorks', 'work').every(function (id) {
            const x = _byId(f.work, id);
            return !!x && tenths(x.v) < top;
          }),
      );
    return checks.length > 0 && checks.every(Boolean);
  },
  // Two pieces in the Focus Area: the one to show is marked at least as
  // high there as the one to talk about.
  focusWork: function (pv, f) {
    const compId = _ids(pv, 'seeWork', 'comp').concat(_ids(pv, 'aboutWork', 'comp'))[0];
    const c = _byId(f.comps, compId) as CbComp;
    if (!c) return false;
    const marks = function (slot: string) {
      const id = _ids(pv, slot, 'work')[0];
      return (c.termScores || c.scores)
        .filter(function (sc) {
          return id != null && String(sc.id) === id && sc.title === pv.values[slot];
        })
        .map(function (sc) {
          return sc.v;
        });
    };
    const see = _has(pv, 'seeWork') ? marks('seeWork') : null;
    const about = _has(pv, 'aboutWork') ? marks('aboutWork') : null;
    if ((see && !see.length) || (about && !about.length) || (!see && !about)) return false;
    return !see || !about || Math.max.apply(null, see) >= Math.min.apply(null, about);
  },
  // The Focus Area and its I Can statement.
  nextStep: function (pv, f) {
    // The next step as a skill: the competency nextStepOf() picks, said
    // with the table's skill for it.
    // A sentence bound to one skill without naming it (a For the Family
    // sentence, `when.nextSkill`): that skill is the next step's.
    if (_has(pv, 'when.nextSkill') && !_has(pv, 'nextSkill')) {
      const ns = stepSkillOf(f);
      return !!ns && ns.key === pv.values['when.nextSkill'];
    }
    // A tentative next step from thin evidence (tentSkillOf): the same
    // competency and wording.
    if (_has(pv, 'tentStep')) {
      const tn = tentSkillOf(f);
      return !!tn && _ids(pv, 'tentStep', 'comp')[0] === String(tn.comp.id) && pv.values.tentStep === tn.text;
    }
    // The bank's next step at the student's level (levelStepOf).
    if (_has(pv, 'levelStep')) {
      const ls = levelStepOf(f);
      return !!ls && _ids(pv, 'levelStep', 'comp')[0] === String(ls.comp.id) && pv.values.levelStep === ls.text;
    }
    if (_has(pv, 'nextSkill')) {
      const n = nextSkillOf(f);
      if (!n || _ids(pv, 'nextSkill', 'comp')[0] !== String(n.comp.id) || pv.values.nextSkill !== n.skill) return false;
      // A frame for one skill: the next step is still that skill.
      return !_has(pv, 'when.nextSkill') || pv.values['when.nextSkill'] === n.key;
    }
    const compId = _ids(pv, 'focus', 'comp').concat(_ids(pv, 'nextStep', 'comp'))[0];
    const c = _byId(f.comps, compId);
    if (!c) return false;
    if (_has(pv, 'focus') && pv.values.focus !== c.name) return false;
    if (_has(pv, 'nextStep'))
      return (
        c.iCans
          .map(function (t) {
            return _ended(t);
          })
          .indexOf(pv.values.nextStep as string) >= 0
      );
    return true;
  },
  // The habit ratings the sentence was matched on or names: the habits
  // sentence says what habitSummary gives for the ratings in force.
  habits: function (pv, f, ctx) {
    const eff = ctx._habits || {};
    const sum = habitSummary(eff);
    const checks = [];
    Object.keys(pv.values).forEach(function (k) {
      const m = k.match(/^when\.(\w+)$/);
      if (
        m &&
        [
          'picture',
          'standing',
          'grade',
          'ieProblem',
          'path',
          'nextSkill',
          'strongSkill',
          'topSkill',
          'evenWord',
          'highestSkill',
          'highestWord',
        ].indexOf(m[1]) < 0
      )
        checks.push(eff[m[1]] === pv.values[k]);
    });
    const chose = HC.chosen((ctx._picks || {}).habitChoice);
    const named: (slot: string, ok: number[], want: string[], loose?: boolean) => boolean = function (
      slot,
      ok,
      want,
      loose,
    ): boolean {
      return HC.ok(_ids(pv, slot, 'habit'), ok, want, eff, loose && (ctx._picks || {}).habitChoice);
    };
    if (_has(pv, 'habitsExcellent')) checks.push(sum.excellent);
    if (_has(pv, 'habitsGood')) checks.push(sum.good);
    if (_has(pv, 'habitsAllSeen')) checks.push(sum.seen.length === HABITS.length);
    if (_has(pv, 'habitToBuild')) checks.push(sum.build.length === 1 && named('habitToBuild', [1, 2], sum.build));
    if (_has(pv, 'habitsToBuild')) checks.push(sum.build.length === 2 && named('habitsToBuild', [1, 2], sum.build));
    // The habits part for families and the IE comment's strong habits:
    // each habit named is at the rating its slot says (HABIT_SLOTS:
    // Consistently, Usually, Sometimes, or Sometimes or Rarely for the
    // habits that would help), and they are the ones habitPlan names for
    // today's ratings (the help: habitSummary's one or two to build).
    const plan = habitPlan(eff, f.family || '', ctx._rated || {});
    if (_has(pv, 'habitStrengths')) checks.push(named('habitStrengths', [CONSISTENTLY], plan.ie));
    if (_has(pv, 'strongHabits')) checks.push(named('strongHabits', [CONSISTENTLY], plan.ie));
    Object.keys(HABIT_SLOTS).forEach(function (slot) {
      if (!_has(pv, slot)) return;
      const part = _planPart(plan, slot);
      checks.push((!!part || chose) && named(slot, HABIT_SLOTS[slot].at, part ? part.keys : [], true));
      if (part && !chose && HABIT_SLOTS[slot].form === 'help')
        checks.push(
          part.keys.length === sum.build.length &&
            part.keys.every(function (k: string) {
              return sum.build.indexOf(k) >= 0;
            }),
        );
    });
    // On the IE path, never "completes work on time" beside work not
    // handed in or with no mark yet unless the teacher rated Completes
    // Work: the comment's own problem says otherwise.
    if (
      reportPath(f) === 'ie' &&
      !(ctx._rated || {}).completes &&
      _completesClaim(pv, eff) &&
      (_missingCount(f) > 0 || _unmarkedIe(f))
    )
      return false;
    return checks.length > 0 && checks.every(Boolean);
  },
  lateWork: function (pv, f) {
    return !!f.record && f.record.late > 0;
  },
  notHandedIn: function (pv, f) {
    if (_has(pv, 'missingWork') && pv.values.missingWork !== notHandedInSentence(f.notHandedIn)) return false;
    if (_has(pv, 'missingCount') && pv.values.missingCount !== String(_missingCount(f))) return false;
    // The Not Handed In frames: each slot as the facts give it now, and
    // present (a frame for one title is false once there are two).
    const ms = missingSlots(f.notHandedIn);
    const slots = { missingTitle: 'title', missingTitles: 'titles', missingMany: 'many', missingGroup: 'group' };
    for (const k in slots)
      if (
        _has(pv, k) &&
        (!ms[(slots as Record<string, string>)[k]] || pv.values[k] !== ms[(slots as Record<string, string>)[k]])
      )
        return false;
    return _missingCount(f) > 0;
  },
  // Marks on fewer of the class's marked work: the counts as said.
  marks: function (pv, f) {
    const m = (f.grade && f.grade.marked) || {};
    if (!(m.all > 0 && m.mine < m.all)) return false;
    if (_has(pv, 'markedMine') && pv.values.markedMine !== numberIn(m.mine)) return false;
    if (_has(pv, 'markedClass') && pv.values.markedClass !== numberIn(m.all)) return false;
    return true;
  },
  // A Required part of an IE comment: the comment is on the IE path, and
  // the problem it names is still the problem.
  ie: function (pv, f) {
    if (reportPath(f) !== 'ie') return false;
    return !_has(pv, 'when.ieProblem') || pv.values['when.ieProblem'] === ieProblemOf(f);
  },
  // A course mark under 50%.
  lowMarks: function (pv, f) {
    return !!f.grade && f.grade.pct != null && isUnderPass(Number(f.grade.pct));
  },
  // The IE's deadline as the teacher picked it: never a sentence without
  // a real date ([date], or none picked).
  deadline: function (pv, f) {
    const want = deadlineText(f.grade && f.grade.ieDeadline);
    return reportPath(f) === 'ie' && !!want && _has(pv, 'ieDeadline') && pv.values.ieDeadline === want;
  },
  // The absences and lates as said: "missed three classes and been late
  // once", from the teacher's attendance for the term.
  attendance: function (pv, f) {
    const checks = [];
    if (_has(pv, 'attendance')) {
      const want = attendanceText(f.absent, f.late);
      checks.push(!!want && pv.values.attendance === want);
    }
    // A teacher's own sentence with the classes missed as a number.
    if (_has(pv, 'absentCount')) {
      const a = Math.floor(Number(f.absent)) || 0;
      checks.push(a > 0 && pv.values.absentCount === String(a));
    }
    // The attendance frames: each slot as the counts give it now, and
    // present (an absences-only frame is false once a late is entered).
    const att = attendanceSlots(f.absent, f.late);
    ['absentClasses', 'lateTimes', 'absentOnly', 'lateOnly'].forEach(function (k) {
      if (_has(pv, k)) checks.push(!!att[k] && pv.values[k] === att[k]);
    });
    return checks.length > 0 && checks.every(Boolean);
  },
  // The student's own words and self-assessment.
  studentWords: function (pv, f) {
    const checks: boolean[] = [];
    const said = { selfGood: 'good', selfHard: 'hard', goal: 'goal', plan: 'plan' };
    Object.keys(said).forEach(function (slot) {
      if (_has(pv, slot))
        checks.push(
          !!pv.values[slot] &&
            pv.values[slot] ===
              _quote((f.voice as unknown as Record<string, string>)[(said as Record<string, string>)[slot]]),
        );
    });
    const conf = f.confidence || [];
    (
      [
        ['selfStrong', 1],
        ['selfLow', -1],
      ] as [string, number][]
    ).forEach(function (pair) {
      if (!_has(pv, pair[0])) return;
      const e = _byId(conf, _ids(pv, pair[0], 'confidence')[0]);
      checks.push(
        !!e &&
          conf.length > 1 &&
          e.name === pv.values[pair[0]] &&
          (pair[1] > 0 ? e.c >= 3 : e.c <= 2) &&
          conf.every(function (x) {
            return pair[1] > 0 ? x.c <= (e as { c: number }).c : x.c >= (e as { c: number }).c;
          }),
      );
    });
    return checks.length > 0 && checks.every(Boolean);
  },
  // The picture of the term an opening or closer was written for.
  picture: function (pv, f) {
    return _has(pv, 'when.picture') && pv.values['when.picture'] === pictureOf(f.comps);
  },
  // "Benefits from extra support": nothing in FullVision says so.
  support: function () {
    return false;
  },
};
