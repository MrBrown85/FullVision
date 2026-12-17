// @ts-check
/* report-wc-boxes.js — Write Comments: what each box holds for the student
   on screen (docs/plans/write-comments-plan.md, decisions 3 to 6). It turns
   the facts FullVision has and the comment's sentences into the boxes: each
   fact with its mark, the sentence the comment already says about it or a
   Say This for it, and each box's closed line. It draws nothing, saves
   nothing and words no grade: levels and marks come from calc.js through
   env (formatLevel, the piece mark, the grade line). */
import { ReportWcBoxesMore } from './report-wc-boxes-more.js';

export const ReportWcBoxes = (function () {
  'use strict';

  var P = ReportWcParts;
  var M = ReportWcBoxesMore;

  /* A fact row of a box. */
  /**
   * @param {Partial<import('../types/strict/L0-08').WcFact>} o
   * @returns {import('../types/strict/L0-08').WcFact}
   */
  function fact(o) {
    return Object.assign(
      {
        id: '',
        tag: '',
        tagTint: '',
        name: '',
        quote: '',
        up: '',
        chip: '',
        bar: null,
        val: '',
        say: '',
        sayLabel: 'Say This',
        sayData: null,
        extra: [],
        lines: [],
        subs: [],
        slider: '',
        html: '',
        look: '',
        tip: '',
      },
      o,
    );
  }
  /**
   * @param {string} label
   * @param {string} act
   * @param {Record<string, unknown>} [data]
   * @param {boolean} [on]
   * @returns {import('../types/strict/L0-08').WcBtn}
   */
  function btn(label, act, data, on) {
    return { label: label, act: act, data: data || {}, on: !!on };
  }

  /* The rows of the comment sitting in a box, as { ri, row }. */
  function rowsIn(
    /** @type {Pick<import('../types/strict/L1-17').WcBoxesEnv, 'rows' | 'required' | 'isBest'>} */ env,
    /** @type {string} */ key,
  ) {
    var /** @type {import('../types/strict/L0-08').WcMine[]} */ out = [];
    env.rows.forEach(function (row, ri) {
      if (env.required(row)) return;
      if (P.boxOf(row, env.isBest(row)) === key) out.push({ ri: ri, row: row });
    });
    return out;
  }
  /* The lines of a fact: the rows of the box that rest on its key, each
     row under one fact only (the first that claims it). */
  /**
   * @param {Pick<import('../types/strict/L1-17').WcBoxesEnv, 'line'>} env
   * @param {import('../types/strict/L0-08').WcMine[]} mine
   * @param {Record<number, boolean>} taken
   * @param {string} key
   * @param {(row: QnRow) => boolean} [pick]
   */
  function takeLines(env, mine, taken, key, pick) {
    var /** @type {import('../types/strict/L0-08').WcLine[]} */ out = [];
    mine.forEach(function (x) {
      if (taken[x.ri] || !(pick ? pick(x.row) : P.has(x.row, key))) return;
      taken[x.ri] = true;
      out.push(env.line(x));
    });
    return out;
  }

  /* ── Say This: the sentence a fact would add ─────────────── */

  /* The first bank sentence of the box's steps that fits the context, is not
     in the comment, and (with a fact key) rests on that fact; the least
     used in the class first. null when there is none. */
  function _usable(
    /** @type {CbSentence[]} */ pool,
    /** @type {Record<string, boolean>} */ taken,
    /** @type {string | null | undefined} */ factKey,
    /** @type {CbCtx} */ ctx,
  ) {
    return pool.filter(function (s) {
      if (taken[s.id] || !CommentBank.fits(s, ctx)) return false;
      return !factKey || CommentBank.provenance(s, ctx).factKeys.indexOf(factKey) >= 0;
    });
  }
  /* The best tier of the step first; every bank sentence of the step when
     that tier has none that fits. */
  function _poolFor(
    /** @type {string} */ step,
    /** @type {Record<string, boolean>} */ taken,
    /** @type {string | null | undefined} */ factKey,
    /** @type {CbCtx} */ ctx,
  ) {
    var ok = _usable(CommentBank.stepPool(step, ctx) || [], taken, factKey, ctx);
    if (ok.length) return ok;
    var all = COMMENT_BANK.sentences.filter(function (s) {
      return CommentBank.stepOf(s) === step;
    });
    return _usable(all, taken, factKey, ctx);
  }
  function candidate(
    /** @type {Pick<import('../types/strict/L1-17').WcBoxesEnv, 'rows' | 'usage'>} */ env,
    /** @type {string} */ boxKey,
    /** @type {string | null | undefined} */ factKey,
    /** @type {CbCtx} */ ctx,
  ) {
    var /** @type {Record<string, boolean>} */ taken = {};
    env.rows.forEach(function (r) {
      taken[r.id] = true;
    });
    var steps = /** @type {Record<string, string[]>} */ (P.BOX_STEPS)[boxKey] || [];
    for (var i = 0; i < steps.length; i++) {
      var ok = _poolFor(steps[i], taken, factKey, ctx);
      ok.sort(function (a, b) {
        return (env.usage[a.id] || 0) - (env.usage[b.id] || 0);
      });
      if (ok.length) return { s: ok[0], step: steps[i], ctx: ctx };
    }
    return null;
  }
  /* A context that names this skill as the strength or the next step. */
  function ctxFor(
    /** @type {Pick<import('../types/strict/L1-17').WcBoxesEnv, 'f' | 'picks'>} */ env,
    /** @type {string} */ kind,
    /** @type {CbComp | { id: string }} */ comp,
  ) {
    var f = Object.assign({}, env.f);
    if (kind === 'strength') f.strengthPickId = comp.id;
    if (kind === 'best') f.bestPickId = comp.id;
    var ctx = CommentBank.context(f, env.picks);
    if (kind === 'next') {
      var sk = 'scores' in comp ? CommentBank.skillFor(env.f, comp) : null;
      if (!sk) return null;
      var facts = Object.assign({}, ctx._facts || {}, { nextSkill: ['comp:' + comp.id] });
      ctx = Object.assign({}, ctx, { nextSkill: sk.skill, levelStep: '', _facts: facts });
    }
    return ctx;
  }

  /* ── The boxes ───────────────────────────────────────────── */

  function gradeBox(
    /** @type {import('../types/strict/L1-17').WcBoxesEnv} */ env,
    /** @type {import('../types/strict/L0-08').WcMine[]} */ mine,
  ) {
    var /** @type {Record<number, boolean>} */ said = {};
    var g = fact({
      id: 'grade',
      name: 'Grade So Far This Year',
      val: env.gradeText,
      chip: env.gradeNote,
      lines: takeLines(env, mine, said, '', function (r) {
        return !/^close:/.test(String(r.id));
      }),
    });
    if (!g.lines.length && !env.path) g.sayData = { box: 'grade', fact: '' };
    var facts = [g];
    var closeRows = mine.filter(function (x) {
      return /^close:/.test(String(x.row.id));
    });
    if (env.close || closeRows.length) {
      var letter = env.close ? env.close.letter : String(closeRows[0].row.id).slice(6);
      facts.push(
        fact({
          id: 'close',
          name: 'Close to ' + CommentBank.aOrAn(letter),
          lines: closeRows.map(env.line),
          sayData: closeRows.length ? null : { box: 'grade', fact: 'close' },
        }),
      );
    }
    return { facts: facts, head: env.gradeText, foot: [], top: [] };
  }

  function bestBox(
    /** @type {import('../types/strict/L1-17').WcBoxesEnv} */ env,
    /** @type {import('../types/strict/L0-08').WcMine[]} */ mine,
  ) {
    var /** @type {Record<number, boolean>} */ taken = {};
    var order = env.bestOrder;
    var named = mine.length
      ? order.find(function (w) {
          return mine.some(function (x) {
            return P.has(x.row, 'work:' + w.id);
          });
        })
      : null;
    var shown = env.piecesAll ? order : order.slice(0, 6);
    var aim = named || order[0];
    var note = aim ? String(aim.note || '').trim() : '';
    var facts = shown.map(function (w) {
      var lines = takeLines(env, mine, taken, 'work:' + w.id);
      var f = fact({ id: 'work:' + w.id, name: w.title || 'Untitled', val: env.pieceMark(w), lines: lines });
      if (w === aim && note) f.quote = 'Note for the report: “' + note + '”';
      if (!lines.length) {
        f.sayLabel = mine.length ? 'Name This One' : 'Say This';
        f.sayData = { box: 'best', fact: 'work:' + w.id, aid: w.id };
      }
      return f;
    });
    var /** @type {import('../types/strict/L0-08').WcBtn[]} */ foot = [];
    if (order.length > 6)
      foot.push(btn(env.piecesAll ? 'Show Fewer' : 'All ' + order.length + ' Assignments…', 'wcPieces', {}));
    var top = order[0];
    if (aim) {
      foot.push(btn('Open in Grader ›', 'tqOpenGrader', { aid: aim.id }, false));
      if (!note) foot.push(btn('Add a note for the report ›', 'tqAddReportNote', { aid: aim.id }, false));
    }
    var left = mine.filter(function (x) {
      return !taken[x.ri];
    });
    return {
      facts: facts,
      head:
        (
          named ||
          order.find(function (w) {
            return w.id === env.f.bestPickId;
          }) ||
          top ||
          {}
        ).title || '',
      foot: foot,
      top: left.map(env.line),
    };
  }

  function strengthBox(
    /** @type {import('../types/strict/L1-17').WcBoxesEnv} */ env,
    /** @type {import('../types/strict/L0-08').WcMine[]} */ mine,
  ) {
    var /** @type {Record<number, boolean>} */ taken = {};
    var comps = env.comps
      .filter(function (c) {
        return c.level > 0;
      })
      .sort(function (a, b) {
        return b.level - a.level;
      })
      .slice(0, env.open ? 10 : 0);
    var facts = comps.map(function (c) {
      var lines = takeLines(env, mine, taken, 'comp:' + c.id);
      var f = fact({
        id: 'comp:' + c.id,
        name: c.name,
        up: env.upFrom(c),
        chip: env.pieces(c),
        bar: env.barOf(c.level),
        val: formatLevel(env.cid, c.level),
        lines: lines,
      });
      if (!lines.length) f.sayData = { box: 'strength', fact: 'comp:' + c.id, comp: c.id };
      return f;
    });
    var first = mine
      .map(function (x) {
        return env.compOf(x.row);
      })
      .filter(Boolean)[0];
    var strongest = env.strongest;
    var pick = first || strongest;
    var left = mine.filter(function (x) {
      return !taken[x.ri];
    });
    var foot = env.comps.length ? [btn('View All ' + env.comps.length + ' Skills ›', 'tqOpenSkills', {})] : [];
    return {
      facts: facts,
      head: pick ? pick.name + ' · ' + formatLevel(env.cid, pick.level) : '',
      foot: foot,
      top: left.map(env.line),
    };
  }

  var /** @type {Record<string, (env: import('../types/strict/L1-17').WcBoxesEnv, mine: import('../types/strict/L0-08').WcMine[]) => import('../types/strict/L0-08').WcBoxModel>} */ BUILD =
      {
        grade: gradeBox,
        best: bestBox,
        strength: strengthBox,
        habits: (env, mine) => ReportWcHabits.box(env, mine),
        att: M.att,
        voice: M.voice,
        obs: M.obs,
        missing: M.missing,
        next: M.next,
        cls: M.cls,
        yours: M.yours,
      };

  /* Whether a typed search finds this fact or one of its lines. */
  function hit(/** @type {import('../types/strict/L0-08').WcFact} */ f, /** @type {string} */ q) {
    if (!q) return true;
    var has = function (/** @type {unknown} */ t) {
      return (
        String(t || '')
          .toLowerCase()
          .indexOf(q) >= 0
      );
    };
    return (
      has(f.name) ||
      has(f.quote) ||
      f.lines.some(function (l) {
        return has(l.text);
      })
    );
  }

  /* The boxes for the student on screen, each { key, label, tint, icon,
     head, only, said (rows it holds), open, facts, top, foot, note }. */
  /* The Browse Sentences part each box opens ("All N Strength Sentences…"). */
  var /** @type {Record<string, string>} */ BROWSE_PART = {
      grade: 'grade',
      best: 'bestPiece',
      strength: 'strengths',
      habits: 'habits',
      att: 'habits',
      missing: 'notHandedIn',
      next: 'nextStep',
      cls: 'support',
    };

  /* A Say This shows only when the bank has a sentence for the fact; a skill or piece it has none for says so. */
  function settleSay(
    /** @type {Pick<import('../types/strict/L1-17').WcBoxesEnv, 'canSay'>} */ env,
    /** @type {string} */ key,
    /** @type {import('../types/strict/L1-17').WcFactDrawn[]} */ facts,
  ) {
    facts.forEach(function (f) {
      if (f.sayData && !env.canSay(f.sayData)) {
        if (/^(comp|work):/.test(f.sayData.fact)) f.writeBox = key;
        f.sayData = null;
      }
    });
  }

  function build(/** @type {import('../types/strict/L1-17').WcBoxesEnv} */ env) {
    var q = String(env.q || '')
      .trim()
      .toLowerCase();
    return P.BOXES.map(function (b) {
      var mine = rowsIn(env, b.key);
      var requiredHere = env.requiredHtml(b.key);
      // A box that holds something to settle (a sentence that no longer matches, a pronoun to check,
      // a Required part, an earlier comment's sentence) is open.
      var attention = mine.some(function (x) {
        return env.attention(x);
      });
      var openNow = env.openOf(b.key) || !!q || !!requiredHere || attention;
      var model = BUILD[b.key](Object.assign({}, env, { open: true }), mine);
      var float = M.arrange(b.key, model);
      var facts = /** @type {import('../types/strict/L1-17').WcFactDrawn[]} */ (model.facts).filter(function (f) {
        return hit(f, q);
      });
      if (openNow) settleSay(env, b.key, facts);
      var top = (model.top || []).filter(function (l) {
        return !q || String(l.text).toLowerCase().indexOf(q) >= 0;
      });
      M.markMovable(facts, top, float);
      var label = b.key === 'voice' ? env.first + '’s Voice' : b.label;
      var show = b.key === 'yours' ? mine.length > 0 : !q || facts.length > 0 || top.length > 0;
      var part = BROWSE_PART[b.key];
      var count = part && openNow ? env.fitCount(part) : 0;
      return {
        key: b.key,
        label: label,
        tint: b.tint,
        icon: b.icon,
        head: model.head || '',
        only: model.only || '',
        said: mine.length,
        open: openNow,
        float: float,
        facts: facts,
        top: top,
        foot: model.foot || [],
        required: requiredHere,
        writable: b.key !== 'obs' && b.key !== 'yours',
        browse: count ? { part: part, label: 'All ' + count + ' ' + b.label + ' Sentences…' } : null,
        show: show,
      };
    }).filter(function (b) {
      return b.show;
    });
  }

  return {
    build: build,
    candidate: candidate,
    poolFor: _poolFor,
    ctxFor: ctxFor,
    fact: fact,
    btn: btn,
    takeLines: takeLines,
    browsePart: function (/** @type {string} */ key) {
      return BROWSE_PART[key] || '';
    },
  };
})();

window.ReportWcBoxes = ReportWcBoxes; // bridge until the classic files that read it import it
