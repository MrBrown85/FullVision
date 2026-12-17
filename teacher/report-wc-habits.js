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
import { ReportWcBoxes } from './report-wc-boxes.js';
import { ReportWcParts } from './report-wc-parts.js';

export const ReportWcHabits = (function () {
  'use strict';

  var P = ReportWcParts;
  var B = ReportWcBoxes;
  var H = /** @type {any} */ (null);
  var mk = /** @type {any} */ (null);
  var redraw = /** @type {any} */ (null);
  /**
   * @param {unknown} host
   * @param {(st: FvStudent, f: CbFacts) => import('../types/strict/L2-24').WcEnv} makeEnv
   * @param {() => void} draw
   */
  function configure(host, makeEnv, draw) {
    H = host;
    mk = makeEnv;
    redraw = draw;
  }

  function CB() {
    return /** @type {any} */ (window).CommentBank;
  }

  /* ── What a row says about the habits ─────────────────────── */

  /* The habits a row names, in the grid's order. */
  /** @param {QnRow} row */
  function keysOf(row) {
    var named = P.factKeys(row)
      .filter(function (k) {
        return /^habit:/.test(k);
      })
      .map(function (k) {
        return k.slice(6);
      });
    return CB()
      .HABITS.map(function (/** @type {CbHabit} */ h) {
        return h.key;
      })
      .filter(function (/** @type {string} */ k) {
        return named.indexOf(k) >= 0;
      });
  }
  /* Whether the bank wrote this row for one habit slot and the teacher has not
     made it theirs: only such a row is worded again or dropped. */
  /**
   * @param {QnRow | null | undefined} row
   * @returns {row is QnRow & { s: QnSentence }}
   */
  function habitMine(row) {
    return !!row && !!row.s && !row.edited && !row.kept && !row.earlier && !row.classLine && !!row.prov;
  }
  /* Whether the bank wrote this row for one habit alone (a Habit Ratings frame). */
  /** @param {QnRow} row */
  function singleOf(row) {
    return habitMine(row) && !!row.s.habit && !row.s.mine;
  }
  /** @param {QnRow} row */
  function slotOf(row) {
    return habitMine(row) ? CB().habitChoice.slotOf(row.s) : '';
  }
  /**
   * @param {import('../types/strict/L2-24').WcEnv} env
   * @param {QnRow} row
   */
  function inBox(env, row) {
    return !env.required(row) && P.boxOf(row, env.isBest(row)) === 'habits';
  }

  /* Each habit's switch: on when a sentence names it; locked (on, not to be
     turned off) while a sentence the teacher wrote, or one the bank wrote
     for something other than one slot, names it. The habits box's rows are
     the `mine` the box is built from: { ri, row }. */
  /**
   * @param {import('../types/strict/L0-08').WcMine[]} mineRows
   * @param {Record<string, number>} ratings
   */
  function habitState(mineRows, ratings) {
    var out = /** @type {Record<string, import('../types/strict/L2-24').WcHabitSwitch>} */ ({});
    CB().HABITS.forEach(function (/** @type {CbHabit} */ h) {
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

  /** @param {FvStudent} st */
  function ratingOf(st) {
    return getStudentTermRating(H.cid(), st.id, ReportBlocks.getTermId()) || {};
  }
  /* Which habits the teacher put in the comment or took out (draft_meta.habit_choice). */
  /** @param {FvStudent} st */
  function choiceOf(st) {
    return CB().habitChoice.of((ratingOf(st).draftMeta || {}).habit_choice);
  }
  /**
   * @param {FvStudent} st
   * @param {unknown} choice
   */
  function saveChoice(st, choice) {
    var meta = Object.assign({ v: 1, sentences: [] }, ratingOf(st).draftMeta, { habit_choice: choice });
    upsertTermRating(H.cid(), st.id, ReportBlocks.getTermId(), { draftMeta: meta });
  }

  /**
   * @param {FvStudent} st
   * @param {string[]} keys
   * @param {boolean} on
   */
  function habitSave(st, keys, on) {
    var c = CB().habitChoice.of(choiceOf(st));
    keys.forEach(function (k) {
      c.on = c.on.filter(function (/** @type {string} */ x) {
        return x !== k;
      });
      c.off = c.off.filter(function (/** @type {string} */ x) {
        return x !== k;
      });
      (on ? c.on : c.off).push(k);
    });
    saveChoice(st, c);
  }

  /* ── Turning a switch on or off ──────────────────────────── */

  /* The habit parts the comment holds: { ri, slot, keys } for each sentence the bank wrote for
     a habit slot, and the slots the teacher's own sentences hold. */
  /** @param {import('../types/strict/L2-24').WcEnv} env */
  function partsOf(env) {
    var /** @type {{ ri: number, slot: string, keys: string[] }[]} */ parts = [];
    var /** @type {string[]} */ held = [];
    env.rows.forEach(function (row, ri) {
      if (!inBox(env, row)) return;
      var slot = slotOf(row);
      var keys = keysOf(row);
      if (slot && keys.length) parts.push({ ri: ri, slot: slot, keys: keys });
      else if (row.s && CB().habitChoice.slotOf(row.s)) held.push(CB().habitChoice.slotOf(row.s));
    });
    return { parts: parts, held: held };
  }

  /** @param {FvStudent} st */
  function ratingsOf(st) {
    return CB().effectiveHabits(H.habitsStored(st));
  }

  /* A habit's own sentence from the bank (one habit at its rating), as a row; null when none fits. */
  /**
   * @param {import('../types/strict/L2-24').WcEnv} env
   * @param {FvStudent} st
   * @param {string} key
   * @param {Record<string, boolean>} taken
   */
  function singleRow(env, st, key, taken) {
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
  /**
   * @param {import('../types/strict/L2-24').WcEnv} env
   * @param {FvStudent} st
   * @param {string} key
   * @param {boolean} on
   * @returns {{ rows: QnRow[], added: QnRow | null } | null}
   */
  function habitChange(env, st, key, on) {
    var rows = env.rows.slice();
    var /** @type {Record<string, boolean>} */ taken = {};
    rows.forEach(function (r) {
      taken[r.id] = true;
    });
    var /** @type {QnRow[]} */ fresh = [];
    var /** @type {Record<number, boolean>} */ drop = {};
    if (on) {
      var row = singleRow(env, st, key, taken);
      if (!row) return null;
      fresh.push(row);
    } else {
      var bad = false;
      rows.forEach(function (r, ri) {
        if (!inBox(env, r) || !habitMine(r) || keysOf(r).indexOf(key) < 0) return;
        drop[ri] = true;
        keysOf(r).forEach(function (/** @type {string} */ k) {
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
    var /** @type {QnRow | null} */ added = null;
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
  /** @param {import('../types/strict/L2-24').WcEnv} env */
  function namedNow(env) {
    var /** @type {string[]} */ out = [];
    env.rows.forEach(function (r) {
      if (inBox(env, r)) out = out.concat(keysOf(r));
    });
    return CB()
      .HABITS.map(function (/** @type {CbHabit} */ h) {
        return h.key;
      })
      .filter(function (/** @type {string} */ k) {
        return out.indexOf(k) >= 0;
      });
  }

  /**
   * @param {string} key
   * @param {boolean} on
   */
  function habitToggle(key, on) {
    var st = H.current();
    if (!st) return;
    var was = choiceOf(st);
    // Every habit the switches show on stays on when Generate writes the comment again.
    habitSave(
      st,
      namedNow(mk(st, H.facts(st, true))).filter(function (/** @type {string} */ k) {
        return k !== key;
      }),
      true,
    );
    habitSave(st, [key], on);
    var env = mk(st, H.facts(st, true));
    var named = env.rows.some(function (/** @type {QnRow} */ r) {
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
      made.rows.every(function (/** @type {QnRow} */ r, /** @type {number} */ i) {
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
  /** @param {FvStudent} st */
  function reconcile(st) {
    var c = CB().habitChoice.of(choiceOf(st));
    if (!c.on.length && !c.off.length) return;
    var changed = false;
    var run = function (/** @type {string} */ key, /** @type {boolean} */ on) {
      var env = mk(st, H.facts(st, true));
      var named = env.rows.some(function (/** @type {QnRow} */ r) {
        return inBox(env, r) && keysOf(r).indexOf(key) >= 0;
      });
      if (named === on) return;
      var made = habitChange(env, st, key, on);
      if (!made) return;
      H.putRows(st, made.rows);
      changed = true;
    };
    c.off.forEach(function (/** @type {string} */ k) {
      run(k, false);
    });
    c.on.forEach(function (/** @type {string} */ k) {
      if (c.off.indexOf(k) < 0) run(k, true);
    });
    return changed;
  }

  /* The Work Habits box: the six habits with their switches, each sentence under the first habit it names. */
  /**
   * @param {import('../types/strict/L1-17').WcBoxesEnv} env
   * @param {import('../types/strict/L0-08').WcMine[]} mine
   */
  function habitBox(env, mine) {
    var /** @type {Record<number, boolean>} */ taken = {};
    var keys = CommentBank.HABITS.map(function (h) {
      return h.key;
    });
    // A sentence sits under the first habit it names; the others it names show it by their switch.
    var firstOf = function (/** @type {QnRow} */ row) {
      for (var i = 0; i < keys.length; i++) if (P.has(row, 'habit:' + keys[i])) return i;
      return -1;
    };
    var sw = ReportWcHabits.state(mine, env.habitRatings);
    var /** @type {Record<number, string>} */ rkOf = {};
    var facts = CommentBank.HABITS.map(function (h, i) {
      var lines = B.takeLines(env, mine, taken, '', function (r) {
        return firstOf(r) === i;
      });
      lines.forEach(function (l) {
        rkOf[l.ri] = l.rk;
      });
      var v = env.habitValue(h.key);
      var f = /** @type {import('../types/strict/L2-24').WcHabitFact} */ (
        B.fact({
          id: 'habit:' + h.key,
          name: h.name,
          tip: /** @type {any} */ (h).desc || /** @type {any} */ (h).hint,
          slider: h.key,
          val: v ? CommentBank.SCALE[v - 1] : 'Not Rated',
        })
      );
      f.lines = lines;
      f.sw = sw[h.key];
      return f;
    });
    // Each habit's row is lit with every sentence that names it.
    facts.forEach(function (f) {
      f.cover = f.sw.held
        .map(function (/** @type {number} */ ri) {
          return rkOf[ri];
        })
        .filter(Boolean);
    });
    var left = mine.filter(function (x) {
      return !taken[x.ri];
    });
    var more = !mine.length || left.length ? null : B.candidate(env, 'habits', '', env.ctx);
    var /** @type {import('../types/strict/L0-08').WcBtn[]} */ foot = [];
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
