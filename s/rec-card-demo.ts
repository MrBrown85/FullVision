// @ts-check
/* rec-card-demo.js — Demo Mode's half of the recording cards and feedback (slice A4), layered on
   s/rec-data.js and s/rec.js without editing them. Loads after s/rec.js. Only Demo Mode (an address that
   starts #demo-card) is changed; a signed-in page reads what the database returns.

   What it adds, and what the live routes must return for the same screens:
   - The sample piece's dates and grade by preset (-rec-returned, -rec-revise, -rec-late, -rec-closed):
     a returned piece carries a returned grade (Communicating, Questioning and Predicting) so My Learning
     opens Your Feedback; revise, late and closed pieces are past due; closed is also marked Missing.
   - The recording's own dates, from now: a preset's parts were last recorded hours ago, a sent one
     yesterday, so "Today, 8:14 p.m." reads true on any day.
   - rec.revise = { sendBy: 'YYYY-MM-DD', fix: string, returnedAt: ISO }  (rec-load must return this when
     status is 'revise'; `fix` may be empty)
   - rec.closesOn = 'YYYY-MM-DD' when window is 'closed'
   - rec-feedback must return the teacher's level-click marks as comments whose id starts 'mk-' (or that carry
     mark:true) with empty text, and criteria whose names are the page's own criterion names. */
(function () {
  'use strict';
  const RS = window.RecStudent;
  const RD = window.RecData;
  if (!RS || !RD) return;
  const H = 3600000;
  let preset = '';

  function day(offset: number) {
    const t = new Date(Date.now() + offset * 86400000);
    return t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2);
  }

  function demoOn() {
    try {
      return /^#demo-card/i.test(location.hash || '');
    } catch (e) {
      return false;
    }
  }

  const PIECE: Record<string, (isoDay: (n: number) => string) => Record<string, unknown>> = {
    returned: function (isoDay) {
      return {
        due_date: isoDay(-4),
        tag_ids: ['demo-com', 'demo-qp'],
        working: {
          score: { value: null, comment: 'You said it in your own words, and it was clear.' },
          tag_scores: [
            { tag_id: 'demo-com', value: 3, modifier: 0, comment: null },
            { tag_id: 'demo-qp', value: 2, modifier: 0, comment: null },
          ],
        },
        ret: { is_draft: false, returned_at: isoDay(-1) + 'T20:15:00Z', returned_copy: null },
      };
    },
    revise: function (isoDay) {
      return { due_date: isoDay(-3) };
    },
    late: function (isoDay) {
      return { due_date: isoDay(-2) };
    },
    closed: function (isoDay) {
      return { due_date: isoDay(-9), status: 'NS' };
    },
  };

  const baseStart = RS.demoStart;
  RS.demoStart = function (state, kind: string) {
    const ok = baseStart(state, kind);
    const m = /^rec(?:-([a-z]+))?$/.exec(kind || '');
    preset = ok && m ? m[1] || 'none' : '';
    // A returned recording has Reflect on Feedback on, as artboard 33 shows it (the page sets demoReflect after this returns).
    if (preset === 'returned')
      Object.defineProperty(state, 'demoReflect', { get: () => true, set: () => {}, configurable: true });
    return ok;
  };
  const basePiece = RS.demoPiece;
  RS.demoPiece = function (isoDay: (n: number) => string) {
    const p = basePiece(isoDay);
    return PIECE[preset] ? Object.assign(p, PIECE[preset](isoDay)) : p;
  };

  /** The preset's dates, moved to now.*/
  function redate(rec: Recording) {
    const now = Date.now();
    const back = rec.status === 'returned' || rec.status === 'revise';
    const dp = rec.parts.filter((p: RecPart) => /^dp-/.test(p.id));
    const end = back ? now - 74 * H : rec.status === 'sent' ? now - 22 * H : now - H;
    dp.forEach(function (p: RecPart, i: number) {
      p.at = new Date(end - (dp.length - 1 - i) * 3 * H).toISOString();
    });
    if (rec.status === 'sent' || back) rec.sentAt = new Date(back ? now - 72 * H : now - 20 * H).toISOString();
    if (rec.status === 'revise') {
      rec.revise = {
        sendBy: day(3),
        fix: 'Say more about why the 1944 crisis mattered, then send it again.',
        returnedAt: new Date(now - 12 * H).toISOString(),
      };
    }
    if (rec.window === 'closed') rec.closesOn = day(-2);
    return rec;
  }

  const baseLoad = RD.load;
  RD.load = function () {
    return baseLoad
      .apply(RD, arguments as ArrayLike<unknown> as [string])
      .then((rec: Recording) => (demoOn() ? redate(rec) : rec));
  };

  const baseFeedback = RD.feedback;
  RD.feedback = function () {
    return baseFeedback.apply(RD, arguments as ArrayLike<unknown> as [string]).then(function (fb: {
      comments: RecComment[];
      criteria: RecCriterion[];
    }) {
      if (!demoOn() || !fb.criteria.length) return fb;
      const crit = fb.criteria.map(c =>
        c.id === 'creative' ? { id: 'creative', name: 'Questioning and Predicting', level: 2 } : c,
      );
      const marks = fb.comments.map(c => ({ id: 'mk-' + c.id, at: c.at, crit: c.crit, text: '' }));
      return { criteria: crit, comments: fb.comments.concat(marks) };
    });
  };
})();

// A module that offers nothing: what it sets on window it sets from inside, as before (rules.mjs, OFFERS_NOTHING).
export {};
