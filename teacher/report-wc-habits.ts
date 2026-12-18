// @ts-check
/* report-wc-habits.js — Write Comments: the switch on each Work Habits row,
   "In the Comment" (Colin, Nov 27). It says whether the comment names a
   habit, and adds the habit to the comment or takes it out. A sentence the
   bank wrote is worded again from the bank for the habits it now names (or
   dropped when it names none); a sentence the teacher typed or edited is
   never touched. The choice is kept with the comment's record
   (draft_meta.habit_choice), so Generate keeps it (CommentBank.habitPlan
   follows it, and reconcile() puts back what a draft left out). All the
   words come from the bank's own frames and the realiser. No grade math. */
import { ReportWcBoxes } from './report-wc-boxes.ts';
import { ReportWcParts } from './report-wc-parts.ts';

export const ReportWcHabits = (function () {
  'use strict';

  var P = ReportWcParts;
  var B = ReportWcBoxes;
  var H: import('../types/strict/L3-26').WcHost = null!;
  var mk: (st: FvStudent, f: CbFacts) => import('../types/strict/L2-24').WcEnv = null!;
  var redraw: () => void = null!;
  function configure(
    host: import('../types/strict/L3-26').WcHost,
    makeEnv: (st: FvStudent, f: CbFacts) => import('../types/strict/L2-24').WcEnv,
    draw: () => void,
  ) {
    H = host;
    mk = makeEnv;
    redraw = draw;
  }

  function CB() {
    return window.CommentBank;
  }

  /* ── What a row says about the habits ─────────────────────── */

  /* The habits a row names, in the grid's order. */
  function keysOf(row: QnRow) {
    var named = P.factKeys(row)
      .filter(function (k) {
        return /^habit:/.test(k);
      })
      .map(function (k) {
        return k.slice(6);
      });
    return CB()
      .HABITS.map(function (h: CbHabit) {
        return h.key;
      })
      .filter(function (k: string) {
        return named.indexOf(k) >= 0;
      });
  }
  /* Whether the bank wrote this row for one habit slot and the teacher has not
     made it theirs: only such a row is worded again or dropped. */
  function habitMine(row: QnRow | null | undefined): row is QnRow & { s: QnSentence } {
    return !!row && !!row.s && !row.edited && !row.kept && !row.earlier && !row.classLine && !!row.prov;
  }
  /* Whether the bank wrote this row for one habit alone (a Habit Ratings frame). */
  function singleOf(row: QnRow) {
    return habitMine(row) && !!row.s.habit && !row.s.mine;
  }
  function slotOf(row: QnRow) {
    return habitMine(row) ? CB().habitChoice.slotOf(row.s) : '';
  }
  function inBox(env: import('../types/strict/L2-24').WcEnv, row: QnRow) {
    return !env.required(row) && P.boxOf(row, env.isBest(row)) === 'habits';
  }

  /* Each habit's switch: on when a sentence names it; locked (on, not to be
     turned off) while a sentence the teacher wrote, or one the bank wrote
     for something other than one slot, names it. The habits box's rows are
     the `mine` the box is built from: { ri, row }. */
  function habitState(mineRows: import('../types/strict/L0-08').WcMine[], ratings: Record<string, number>) {
    var out = {} as Record<string, import('../types/strict/L2-24').WcHabitSwitch>;
    CB().HABITS.forEach(function (h: CbHabit) {
      var held = mineRows.filter(function (x) {
        return P.has(x.row, 'habit:' + h.key);
      });
      var rated = ratings[h.key] >= 1 && ratings[h.key] < 5;
      out[h.key] = {
        on: held.length > 0,
        locked: held.some(function (x) {
          return !slotOf(x.row) && !singleOf(x.row);
        }),
        disabled: !held.length && !rated,
        held: held.map(function (x) {
          return x.ri;
        }),
      };
    });
    return out;
  }

  /* ── The choice, kept with the comment ───────────────────── */

  function ratingOf(st: FvStudent) {
    return getStudentTermRating(H.cid(), st.id, ReportBlocks.getTermId()) || {};
  }
  /* Which habits the teacher put in the comment or took out (draft_meta.habit_choice). */
  function choiceOf(st: FvStudent) {
    return CB().habitChoice.of((ratingOf(st).draftMeta || {}).habit_choice);
  }
  function saveChoice(st: FvStudent, choice: unknown) {
    var meta = Object.assign({ v: 1, sentences: [] }, ratingOf(st).draftMeta, { habit_choice: choice });
    upsertTermRating(H.cid(), st.id, ReportBlocks.getTermId(), { draftMeta: meta });
  }

  function habitSave(st: FvStudent, keys: string[], on: boolean) {
    var c = CB().habitChoice.of(choiceOf(st));
    keys.forEach(function (k) {
      c.on = c.on.filter(function (x: string) {
        return x !== k;
      });
      c.off = c.off.filter(function (x: string) {
        return x !== k;
      });
      (on ? c.on : c.off).push(k);
    });
    saveChoice(st, c);
  }

  /* ── Turning a switch on or off ──────────────────────────── */

  /* The habit parts the comment holds: { ri, slot, keys } for each sentence the bank wrote for
     a habit slot, and the slots the teacher's own sentences hold. */
  function partsOf(env: import('../types/strict/L2-24').WcEnv) {
    var parts: { ri: number; slot: string; keys: string[] }[] = [];
    var held: string[] = [];
    env.rows.forEach(function (row, ri) {
      if (!inBox(env, row)) return;
      var slot = slotOf(row);
      var keys = keysOf(row);
      if (slot && keys.length) parts.push({ ri: ri, slot: slot, keys: keys });
      else if (row.s && CB().habitChoice.slotOf(row.s)) held.push(CB().habitChoice.slotOf(row.s));
    });
    return { parts: parts, held: held };
  }

  function ratingsOf(st: FvStudent) {
    return CB().effectiveHabits(H.habitsStored(st));
  }

  /* A habit's own sentence from the bank (one habit at its rating), as a row; null when none fits. */
  function singleRow(
    env: import('../types/strict/L2-24').WcEnv,
    st: FvStudent,
    key: string,
    taken: Record<string, boolean>,
  ) {
    var level = ratingsOf(st)[key];
    var all = (window.COMMENT_BANK && window.COMMENT_BANK.sentences) || [];
    var pool = all.filter(function (s) {
      return s.habit === key && s.level === level && !taken[s.id] && CB().fits(s, env.ctx);
    });
    pool.sort(function (a, b) {
      return (env.usage[a.id] || 0) - (env.usage[b.id] || 0);
    });
    return pool[0] ? H.rowFromSentence(pool[0], env.ctx, 'habits', false) : null;
  }

  /* A change to one habit's place in the comment: the rows after it, or null. Each habit gets
     its own sentence, never merged into another's (Colin, Nov 27). Off takes its sentence out;
     a combined sentence naming it is replaced by the single sentences of the habits that stay. */
  function habitChange(
    env: import('../types/strict/L2-24').WcEnv,
    st: FvStudent,
    key: string,
    on: boolean,
  ): { rows: QnRow[]; added: QnRow | null } | null {
    var rows = env.rows.slice();
    var taken: Record<string, boolean> = {};
    rows.forEach(function (r) {
      taken[r.id] = true;
    });
    var fresh: QnRow[] = [];
    var drop: Record<number, boolean> = {};
    if (on) {
      var row = singleRow(env, st, key, taken);
      if (!row) return null;
      fresh.push(row);
    } else {
      var bad = false;
      rows.forEach(function (r, ri) {
        if (!inBox(env, r) || !habitMine(r) || keysOf(r).indexOf(key) < 0) return;
        drop[ri] = true;
        keysOf(r).forEach(function (k: string) {
          if (k === key) return;
          var one = singleRow(env, st, k, taken);
          if (one) {
            taken[one.id] = true;
            fresh.push(one);
          } else bad = true;
        });
      });
      if (bad) return null;
    }
    rows = rows.filter(function (r, ri) {
      return !drop[ri];
    });
    var added: QnRow | null = null;
    fresh.forEach(function (r) {
      var boxes = rows.map(function (x) {
        return P.boxOf(x, env.isBest(x));
      });
      rows = H.insertRow(rows, r, P.insertAt(boxes, 'habits'));
      added = r;
    });
    return { rows: rows, added: added };
  }

  /* The habits the comment names now, in the grid's order. */
  function namedNow(env: import('../types/strict/L2-24').WcEnv) {
    var out: string[] = [];
    env.rows.forEach(function (r) {
      if (inBox(env, r)) out = out.concat(keysOf(r));
    });
    return CB()
      .HABITS.map(function (h: CbHabit) {
        return h.key;
      })
      .filter(function (k: string) {
        return out.indexOf(k) >= 0;
      });
  }

  function habitToggle(key: string, on: boolean) {
    var st = H.current();
    if (!st) return;
    var was = choiceOf(st);
    // Every habit the switches show on stays on when Generate writes the comment again.
    habitSave(
      st,
      namedNow(mk(st, H.facts(st, true))).filter(function (k: string) {
        return k !== key;
      }),
      true,
    );
    habitSave(st, [key], on);
    var env = mk(st, H.facts(st, true));
    var named = env.rows.some(function (r: QnRow) {
      return inBox(env, r) && keysOf(r).indexOf(key) >= 0;
    });
    // On when a sentence already names it, or off when none the bank wrote does: only the choice changes.
    var made = on && named ? { rows: env.rows, added: null } : habitChange(env, st, key, on);
    if (!made) {
      saveChoice(st, was);
      return H.nothingFits();
    }
    if (
      made.rows.length === env.rows.length &&
      made.rows.every(function (r: QnRow, i: number) {
        return r === env.rows[i];
      })
    ) {
      redraw();
      return;
    }
    H.setRows(st, made.rows, made.added, '');
  }

  /* After Generate: every habit switched on is named and none switched off, by the same
     changes the switches make. */
  function reconcile(st: FvStudent) {
    var c = CB().habitChoice.of(choiceOf(st));
    if (!c.on.length && !c.off.length) return;
    var changed = false;
    var run = function (key: string, on: boolean) {
      var env = mk(st, H.facts(st, true));
      var named = env.rows.some(function (r: QnRow) {
        return inBox(env, r) && keysOf(r).indexOf(key) >= 0;
      });
      if (named === on) return;
      var made = habitChange(env, st, key, on);
      if (!made) return;
      H.putRows(st, made.rows);
      changed = true;
    };
    c.off.forEach(function (k: string) {
      run(k, false);
    });
    c.on.forEach(function (k: string) {
      if (c.off.indexOf(k) < 0) run(k, true);
    });
    return changed;
  }

  /* The Work Habits box: the six habits with their switches, each sentence under the first habit it names. */
  function habitBox(env: import('../types/strict/L1-17').WcBoxesEnv, mine: import('../types/strict/L0-08').WcMine[]) {
    var taken: Record<number, boolean> = {};
    var keys = CommentBank.HABITS.map(function (h) {
      return h.key;
    });
    // A sentence sits under the first habit it names; the others it names show it by their switch.
    var firstOf = function (row: QnRow) {
      for (var i = 0; i < keys.length; i++) if (P.has(row, 'habit:' + keys[i])) return i;
      return -1;
    };
    var sw = ReportWcHabits.state(mine, env.habitRatings);
    var rkOf: Record<number, string> = {};
    var facts = CommentBank.HABITS.map(function (h, i) {
      var lines = B.takeLines(env, mine, taken, '', function (r) {
        return firstOf(r) === i;
      });
      lines.forEach(function (l) {
        rkOf[l.ri] = l.rk;
      });
      var v = env.habitValue(h.key);
      var f = B.fact({
        id: 'habit:' + h.key,
        name: h.name,
        tip: h.desc || h.hint,
        slider: h.key,
        val: v ? CommentBank.SCALE[v - 1] : 'Not Rated',
      }) as import('../types/strict/L2-24').WcHabitFact;
      f.lines = lines;
      f.sw = sw[h.key];
      return f;
    });
    // Each habit's row is lit with every sentence that names it.
    facts.forEach(function (f) {
      f.cover = f.sw.held
        .map(function (ri: number) {
          return rkOf[ri];
        })
        .filter(Boolean);
    });
    var left = mine.filter(function (x) {
      return !taken[x.ri];
    });
    var more = !mine.length || left.length ? null : B.candidate(env, 'habits', '', env.ctx);
    var foot: import('../types/strict/L0-08').WcBtn[] = [];
    // Under the six ratings, not beside the first, so the six bars line up.
    if (!mine.length) foot.push(B.btn('+ Say This About Work Habits', 'wcSay', { box: 'habits', fact: '' }));
    else if (more) foot.push(B.btn('+ Say More About Work Habits', 'wcSay', { box: 'habits', fact: '' }));
    return { facts: facts, head: env.habitsText, foot: foot, top: left.map(env.line) };
  }

  return {
    box: habitBox,
    choiceOf: choiceOf,
    configure: configure,
    state: habitState,
    keysOf: keysOf,
    toggle: habitToggle,
    reconcile: reconcile,
  };
})();

window.ReportWcHabits = ReportWcHabits; // bridge until the classic files that read it import it
