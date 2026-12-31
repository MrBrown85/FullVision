// @ts-check
/* What a student has told their teacher through questionnaires
   (docs/STUDENT-VOICE-PLAN.md, PR 8): About Me, the reporting-period
   reflections and the Goal Check-Ins, read for the Learner Profile.

   data-api/ gives the student's submissions, newest first, each with
   every question in order and the answer to it, or none. profile() picks
   out what the Learner Profile places by name: how to say their name, the
   languages, how they learn best, the course goal, the private note. */

export const StudentVoice = (function () {
  'use strict';

  function _has(v: import('../types/strict/L1-09').SvAnswer | null | undefined) {
    if (!v) return false;
    if (v.num != null) return true;
    if (v.text != null && String(v.text).trim() !== '') return true;
    const j = v.json;
    if (Array.isArray(j))
      return j.some(function (x) {
        return String(x || '').trim() !== '';
      });
    return !!(j && typeof j === 'object' && Object.keys(j).length);
  }

  /* The Core Competencies as the student answered them for one reporting
     period: {COL: {level, text, goal, at}}. The step and why come from the
     reflection's self-assessment, the goal from the Goal Check-In's
     competency pick; a newer answer replaces an older one. */
  function coreSelf(
    list: import('../types/strict/L1-09').SvEntry[],
    period: number | null | undefined,
  ): Record<string, import('../types/strict/L1-09').SvCoreSelf> {
    const out: Record<string, import('../types/strict/L1-09').SvCoreSelf> = {};
    const slot = function (k: string, at: string | undefined) {
      if (!out[k]) out[k] = { level: null, text: '', goal: '', at: at, fromStudent: true };
      if (String(at || '') > String(out[k].at || '')) out[k].at = at;
      return out[k];
    };
    list
      .filter(function (e) {
        return e.period === period && (e.kind === 'core_reflection' || e.kind === 'goal_checkin');
      })
      .slice()
      .reverse()
      .forEach(function (e) {
        if (e.kind === 'core_reflection') {
          e.items.forEach(function (it) {
            if (it.q.kind !== 'scale4' || !it.v) return;
            const j = (it.v.json || {}) as import('../types/strict/L1-09').SvJsonObject;
            const levels: Record<string, number | string> = j.levels || {};
            const why: Record<string, string> = j.why && typeof j.why === 'object' ? j.why : {};
            (it.q.core_ids || []).forEach(function (k) {
              if (!levels[k] && !why[k]) return;
              const o = slot(k, e.at);
              if (levels[k]) o.level = Number(levels[k]);
              if (why[k]) o.text = String(why[k]);
            });
          });
        } else {
          const c = _checkin(e);
          const pick = c && c.core && c.core.v ? String(c.core.v.text || '').trim() : '';
          const goal = c && c.coreGoal && c.coreGoal.v ? String(c.coreGoal.v.text || '').trim() : '';
          if (pick && goal) slot(pick, e.at).goal = goal;
        }
      });
    return out;
  }

  function _find(
    items: import('../types/strict/L1-09').SvEntryItem[],
    pred: (q: import('../types/strict/L1-09').SvQuestion) => unknown,
  ) {
    for (let i = 0; i < items.length; i++) if (pred(items[i].q)) return items[i];
    return null;
  }

  /* The Goal Check-In's parts by position, as the phone groups them: the
     goal status and the question after it (the next step); the Core
     Competency pick and the two after it (the goal, this week's step). */
  function _checkin(entry: import('../types/strict/L1-09').SvEntry | null | undefined) {
    if (!entry) return null;
    const items = entry.items;
    const out = {
      at: entry.at,
      status: null as StudentVoiceItem | null,
      next: null as StudentVoiceItem | null,
      core: null as StudentVoiceItem | null,
      coreGoal: null as StudentVoiceItem | null,
      coreStep: null as StudentVoiceItem | null,
    };
    for (let i = 0; i < items.length; i++) {
      const k = items[i].q.kind;
      if (k === 'goal_status') {
        out.status = items[i];
        if (items[i + 1] && items[i + 1].q.kind === 'text') out.next = items[i + 1];
      } else if (k === 'core_pick') {
        out.core = items[i];
        if (items[i + 1] && items[i + 1].q.kind === 'text') out.coreGoal = items[i + 1];
        if (items[i + 2] && items[i + 2].q.kind === 'text') out.coreStep = items[i + 2];
      }
    }
    return out;
  }

  /* What the Learner Profile places by name. Everything else in About Me
     comes back in `about.rest` so no answer goes unshown. */
  function profile(list: import('../types/strict/L1-09').SvEntry[]) {
    const about = list.find(function (e) {
      return e.kind === 'about_me';
    });
    let a: Record<string, unknown> | null = null;
    if (about) {
      const items = about.items;
      const used: Record<string, boolean> = {};
      const take = function (pred: (q: import('../types/strict/L1-09').SvQuestion) => unknown) {
        const it = _find(items, function (q) {
          return !used[q.id] && pred(q);
        });
        if (it) used[it.q.id] = true;
        return it;
      };
      a = {
        at: about.at,
        say: take(function (q) {
          return q.kind === 'text' && /say your name/i.test(q.prompt || '');
        }),
        languages: take(function (q) {
          return q.kind === 'choice' && (q.options || {}).other;
        }),
        learns: take(function (q) {
          return q.kind === 'choice' && (q.options || {}).multiple === false;
        }),
        goodAt: take(function (q) {
          return q.repeated_key === 'good_at';
        }),
        hard: take(function (q) {
          return q.repeated_key === 'hard';
        }),
        goal: take(function (q) {
          return q.repeated_key === 'better_at';
        }),
        outside: take(function (q) {
          return q.kind === 'text' && /outside school/i.test(q.prompt || '');
        }),
        note: take(function (q) {
          return q.teacher_only;
        }),
      };
      a.rest = items.filter(function (it) {
        return !used[it.q.id];
      });
    }
    const checkins = list.filter(function (e) {
      return e.kind === 'goal_checkin';
    });
    return {
      about: a,
      checkin: _checkin(checkins[0]),
      // The Core Competency reflections and the ones a teacher built.
      reflections: list.filter(function (e) {
        return e.kind === 'core_reflection' || e.kind === 'custom';
      }),
      last: list[0] ? list[0].at : null,
    };
  }

  /* ── An answer in words (docs/plans/reflect-plan.md, the data contract) ──
     The reflection a teacher builds asks in kinds the ready-made ones don't:
     a rating, a date, a ranking, a grid of statements. answerText says any
     answer as plain text, one line per part: "4 of 5 (Could Teach It)",
     "November 20, 2026", "1. Labs" on its own line, "statement: choice" per
     statement. A kind it doesn't know says whatever was stored. These are
     the student's own words and self-ratings, never a grade. */

  function dateWords(iso: unknown) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '').trim());
    if (!m) return String(iso || '');
    const t = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
    return isNaN(t as unknown as number)
      ? String(iso)
      : t.toLocaleDateString('en-CA', { month: 'long', day: 'numeric', year: 'numeric' });
  }

  function _str(x: unknown) {
    return x == null ? '' : String(x).trim();
  }

  // The levels a rating has: a whole number 2 to 10, 5 when absent.
  function ratingLevels(q: RfQuestion | null | undefined) {
    const n = Number(((q && q.options) || {}).levels);
    return Number.isInteger(n) && n >= 2 && n <= 10 ? n : 5;
  }

  // A rating's number: value_num, or the stored text when it is one.
  function ratingOf(v: import('../types/strict/L1-09').SvAnswer | null | undefined) {
    if (!v) return null;
    const n = v.num != null ? Number(v.num) : Number(_str(v.text));
    return Number.isInteger(n) && n > 0 ? n : null;
  }

  // A ranking's order: value_json, or "1. A · 2. B" read back.
  function rankingOf(v: import('../types/strict/L1-09').SvAnswer | null | undefined): string[] {
    if (!v) return [];
    if (Array.isArray(v.json)) return v.json.map(_str).filter(Boolean);
    return _str(v.text)
      .split(/\s*·\s*/)
      .map(function (p) {
        return p.replace(/^\d+\.\s*/, '').trim();
      })
      .filter(Boolean);
  }

  // A grid's answers, {statement: choice}: value_json, or "s: c · …" read back.
  function likertOf(v: import('../types/strict/L1-09').SvAnswer | null | undefined): Record<string, unknown> {
    if (!v) return {};
    const j = v.json;
    if (j && typeof j === 'object' && !Array.isArray(j)) return j;
    const out: Record<string, string> = {};
    _str(v.text)
      .split(/\s*·\s*/)
      .forEach(function (p) {
        const at = p.lastIndexOf(':');
        if (at > 0) out[p.slice(0, at).trim()] = p.slice(at + 1).trim();
      });
    return out;
  }

  function _anyText(v: import('../types/strict/L1-09').SvAnswer | null | undefined) {
    if (!v) return '';
    if (v.text != null && _str(v.text)) return String(v.text);
    const j = v.json;
    if (Array.isArray(j)) return j.map(_str).filter(Boolean).join(', ');
    if (j && typeof j === 'object')
      return Object.keys(j)
        .map(function (k) {
          const x = (j as import('../types/strict/L1-09').SvJsonObject)[k];
          return k + ': ' + (x && typeof x === 'object' ? JSON.stringify(x) : _str(x));
        })
        .join('\n');
    return v.num != null ? String(v.num) : '';
  }

  function answerText(
    q: RfQuestion | null | undefined,
    v: import('../types/strict/L1-09').SvAnswer | null | undefined,
  ) {
    if (!v || !q) return '';
    const o = q.options || {};
    switch (q.kind) {
      case 'section':
        return '';
      case 'rating': {
        const n = ratingOf(v);
        if (n == null) return _anyText(v);
        const levels = ratingLevels(q);
        const end = n === levels ? _str(o.high) : n === 1 ? _str(o.low) : '';
        return n + ' of ' + levels + (end ? ' (' + end + ')' : '');
      }
      case 'date':
        return dateWords(_str(v.text));
      case 'ranking':
        return rankingOf(v)
          .map(function (c, i) {
            return i + 1 + '. ' + c;
          })
          .join('\n');
      case 'likert': {
        const got = likertOf(v);
        const order = (Array.isArray(o.statements) ? o.statements : []).filter(function (s) {
          return Object.prototype.hasOwnProperty.call(got, s);
        });
        Object.keys(got).forEach(function (s) {
          if (order.indexOf(s) < 0) order.push(s);
        });
        return order
          .map(function (s) {
            return s + ': ' + _str(got[s]);
          })
          .join('\n');
      }
      case 'choice':
        if (Array.isArray(v.json)) return v.json.map(_str).filter(Boolean).join(', ');
        return _anyText(v);
      default:
        return _anyText(v);
    }
  }

  return {
    hasAnswer: _has,
    answerText: answerText,
    dateWords: dateWords,
    ratingOf: ratingOf,
    rankingOf: rankingOf,
    likertOf: likertOf,
    profile: profile,
    coreSelf: coreSelf,
  };
})();
if (typeof window !== 'undefined') window.StudentVoice = StudentVoice;

/**
 * One answered question in a check-in (only what this file reads).
 */
export type StudentVoiceItem = import('../types/strict/L1-09').SvEntryItem;
