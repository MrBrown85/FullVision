// @ts-check
/* comment-bank-habits.ts — the teacher's choice of which work habits a comment
   names (the Work Habits switches on Write Comments, Colin, Nov 27). The
   choice is { on: [habit keys], off: [habit keys] }, kept with the comment's
   record (draft_meta.habit_choice). The bank's habit plan (habitPlan in
   comment-bank.js) follows it, and the page adds or takes out one habit with
   habitAdd and habitRemove on the sentences' parts ({ slot, keys }). Nothing
   here words a grade or writes a sentence: the words are the bank's frames
   and the realiser's, through the tokens comment-bank.js hands in. It reads
   the bank's own tables through make(), so it loads before comment-bank.js. */
/** What comment-bank.ts hands CommentBankHabits.make. */
interface HabitDeps {
  habits: { key: string }[];
  slots: Record<string, { form: string }>;
  fit(keys: string[], form: string, family: string, most: number, words: number): string[];
  tokens(keys: string[], form: string, family: string): CbTok[];
  text(toks: CbTok[] | null, f: CbFacts | Partial<CbFacts>): string;
}

export const CommentBankHabits = (function () {
  'use strict';

  /* The habits a sentence names at most, and the words a list of them may run to (a Generate
     sentence keeps within 20 words). */
  const SOME_MOST = 2;
  const LIST_WORDS = 17;
  /* What comment-bank.js keeps: d.fit (habitsThatFit), d.tokens (habitListTokens) and
     d.text (the list as text), and its tables: d.habits (HABITS) and d.slots (HABIT_SLOTS). */
  let d = null as HabitDeps | null; // set by make(), called at load
  function make(deps: HabitDeps) {
    d = deps;
    return API;
  }

  /* ── The teacher's choice of which habits the comment names ─────────── */

  /* The habits a sentence names are the teacher's to choose (Nov 27): a
     switch on each habit's row adds it to the comment or takes it out.
     The choice is { on: [keys], off: [keys] }, kept with the comment's
     record (draft_meta.habit_choice). The plan with a choice names every
     habit switched on that a sentence can hold and none switched off. */
  const HABIT_FORM_SLOTS: Record<string, string[]> = {
    well: ['habitsStrong', 'habitsStrongMore'],
    usual: ['habitsUsually', 'habitsUsuallyMore'],
    some: ['habitsSomeDays'],
    help: ['habitHelpOne'],
  };
  // The forms a habit at a rating can be named in, the first that has room.
  const HABIT_FORMS_AT: Record<number, string[]> = { 4: ['well'], 3: ['usual'], 2: ['help', 'some'], 1: ['help'] };
  const HABIT_MOST: Record<string, number> = { well: 3, usual: 3, some: SOME_MOST, help: 2 };
  function habitChoiceOf(c: unknown): import('../types/strict/L0-06').HabitChoice {
    const ok = function (xs: unknown) {
      return (Array.isArray(xs) ? xs : []).filter(function (k) {
        return d!.habits.some(function (h) {
          return h.key === k;
        });
      });
    };
    return {
      on: ok(c && (c as { on?: unknown }).on),
      off: ok(c && (c as { off?: unknown }).off),
    };
  }
  function habitChosen(c: unknown) {
    const x = habitChoiceOf(c);
    return x.on.length + x.off.length > 0;
  }
  function _formOfSlot(slot: string) {
    return d!.slots[slot] ? d!.slots[slot].form : '';
  }
  function _inGridOrder(keys: string[]) {
    return d!.habits
      .map(function (h) {
        return h.key;
      })
      .filter(function (k) {
        return keys.indexOf(k) >= 0;
      });
  }
  /* Parts ({ slot, keys }) with a habit named in one of them, else with a
     part of its own; null when no sentence can hold it (the forms for its
     rating are full or it is unrated). */
  function habitAdd(
    parts: import('../types/strict/L0-06').HabitPart[] | null | undefined,
    habits: Record<string, number> | null | undefined,
    family: string,
    key: string,
    taken: string[],
  ): import('../types/strict/L0-06').HabitPart[] | null {
    const out = (parts || []).map(function (p) {
      return Object.assign({}, p, { keys: p.keys.slice() });
    });
    // `taken`: the slots other sentences (the teacher's own) already hold.
    const held = taken || [];
    const named = out.some(function (p) {
      return p.keys.indexOf(key) >= 0;
    });
    if (named) return out;
    const forms = HABIT_FORMS_AT[(habits || {})[key]];
    if (!forms) return null;
    const fit = function (form: string, keys: string[]) {
      return (
        form === 'help' ||
        d!.fit(keys, d!.slots[HABIT_FORM_SLOTS[form][0]].form, family, HABIT_MOST[form], LIST_WORDS).length ===
          keys.length
      );
    };
    for (let i = 0; i < forms.length; i++) {
      const p = out.find(function (x) {
        return _formOfSlot(x.slot) === forms[i] && x.keys.length < HABIT_MOST[forms[i]];
      });
      const ks = p ? _inGridOrder(p.keys.concat(key)) : null;
      if (p && fit(forms[i], ks as string[])) {
        p.keys = ks as string[];
        if (forms[i] === 'help') p.slot = 'habitsHelpTwo';
        return out;
      }
    }
    for (let j = 0; j < forms.length; j++) {
      const slot = HABIT_FORM_SLOTS[forms[j]].find(function (sl) {
        return !(out as { slot: string }[])
          .concat(
            held.map(function (h) {
              return { slot: h };
            }),
          )
          .some(function (x) {
            return x.slot === sl || (sl === 'habitsUsually' && x.slot === 'habitsSteady');
          });
      });
      if (slot && fit(forms[j], [key])) {
        out.push({ slot: slot, keys: [key] });
        return out;
      }
    }
    return null;
  }
  /* Parts with a habit taken out of the one that names it; a part left
     with none goes, and the help sentence changes its slot with its count. */
  function habitRemove(
    parts: import('../types/strict/L0-06').HabitPart[] | null | undefined,
    key: string,
  ): import('../types/strict/L0-06').HabitPart[] {
    return (parts || [])
      .map(function (p) {
        const keys = p.keys.filter(function (k) {
          return k !== key;
        });
        const slot = _formOfSlot(p.slot) === 'help' ? (keys.length === 1 ? 'habitHelpOne' : 'habitsHelpTwo') : p.slot;
        return Object.assign({}, p, { slot: slot, keys: keys });
      })
      .filter(function (p) {
        return p.keys.length;
      });
  }
  const LEAD_SLOTS: Record<string, number> = { habitsStrong: 1, habitsUsually: 1, habitsSteady: 1, habitsSomeDays: 1 };
  const MORE_SLOTS: Record<string, number> = { habitsStrongMore: 1, habitsUsuallyMore: 1 };
  const LEAD_OF_MORE: Record<string, string> = { habitsStrongMore: 'habitsStrong', habitsUsuallyMore: 'habitsUsually' };
  function chosenPlan(
    plan: import('../types/strict/L0-06').HabitPlan,
    habits: Record<string, number> | null | undefined,
    family: string,
    choice: unknown,
  ): import('../types/strict/L0-06').HabitPlan {
    const c = habitChoiceOf(choice);
    if (!c.on.length && !c.off.length) return plan;
    let parts = ([plan.lead, plan.more].filter(Boolean) as import('../types/strict/L0-06').HabitPart[]).map(
      function (p) {
        return { slot: p.slot, keys: p.keys.slice() };
      },
    );
    if (plan.help.length)
      parts.push({ slot: plan.help.length === 1 ? 'habitHelpOne' : 'habitsHelpTwo', keys: plan.help });
    c.off.forEach(function (k) {
      parts = habitRemove(parts, k);
    });
    // A habit switched on gets its own sentence from the page (reconcile), never a place in another's.
    const help = parts.find(function (p) {
      return _formOfSlot(p.slot) === 'help';
    });
    const rest = parts.filter(function (p) {
      return p !== help;
    });
    let lead = rest.find(function (p) {
      return LEAD_SLOTS[p.slot];
    });
    let more = rest.find(function (p) {
      return MORE_SLOTS[p.slot];
    });
    // A second sentence needs a first: with none, it takes the first's place.
    if (!lead && more && LEAD_OF_MORE[more.slot]) {
      lead = { slot: LEAD_OF_MORE[more.slot], keys: more.keys };
      more = undefined;
    }
    return {
      lead: lead || null,
      more: more || null,
      extra: rest.filter(function (p) {
        return p !== lead && p !== more;
      }),
      help: help ? help.keys : [],
      ie: plan.ie,
    };
  }
  /* A context with one habit slot said for these habits (a sentence
     rewritten to name another habit, or a new one for it): the slot's
     words, tokens and facts, as the context builds them for the plan. */
  function withHabitPart(ctx: CbCtx, slot: string, keys: string[]): CbCtx {
    const def = d!.slots[slot];
    if (!def) return ctx;
    const f: Partial<CbFacts> = ctx._f || {};
    const toks = d!.tokens(keys, def.form, f.family || '');
    const out = Object.assign({}, ctx);
    (out as Slots<CbCtx>)[slot] = d!.text(toks, f);
    out._toks = Object.assign({}, ctx._toks);
    out._toks[slot] = toks;
    out._facts = Object.assign({}, ctx._facts);
    out._facts[slot] = keys.map(function (k) {
      return 'habit:' + k;
    });
    if (slot === 'habitsUsually' || slot === 'habitsUsuallyMore') {
      const short = keys.length <= 2 ? 'yes' : '';
      (out as Slots<CbCtx>)[slot + 'Short'] = short;
      out._facts[slot + 'Short'] = out._facts[slot];
    }
    return out;
  }
  /* The habit slot a sentence is made for ('' for any other sentence): a {slot} in its words
     or a slot it needs. */
  function habitSlotOf(s: { text?: string; needs?: string[] } | null | undefined) {
    const slots = ((s && s.text && String(s.text).match(/\{\w+\}/g)) || [])
      .map(function (t) {
        return t.slice(1, -1);
      })
      .concat((s && s.needs) || []);
    return (
      slots.find(function (k) {
        return !!d!.slots[k];
      }) || ''
    );
  }
  /* The step a habit slot's sentence fills. */
  function habitStepOf(slot: string) {
    return /More$/.test(slot) ? 'habitsMore' : _formOfSlot(slot) === 'help' ? 'habitsBuild' : 'habits';
  }
  /* The most habits a sentence of this slot names. */
  function habitMostOf(slot: string) {
    return HABIT_MOST[_formOfSlot(slot)] || 3;
  }

  /* Whether a sentence names the habits the plan has, each at the rating its slot
     says. With the teacher's choice (the Work Habits switches) it names any
     habits at that rating that are not switched off. */
  function ok(ids: string[], ok: number[], want: string[], eff: Record<string, number>, choice: unknown) {
    const off = habitChoiceOf(choice).off;
    return (
      ids.length > 0 &&
      (habitChosen(choice) || ids.join() === want.join()) &&
      ids.every(function (k) {
        return ok.indexOf(eff[k]) >= 0 && off.indexOf(k) < 0;
      })
    );
  }

  const API = {
    SOME_MOST: SOME_MOST,
    LIST_WORDS: LIST_WORDS,
    chosenPlan: chosenPlan,
    add: habitAdd,
    remove: habitRemove,
    of: habitChoiceOf,
    chosen: habitChosen,
    slotOf: habitSlotOf,
    stepOf: habitStepOf,
    mostOf: habitMostOf,
    withPart: withHabitPart,
    formOf: _formOfSlot,
    ok: ok,
    partOf: function (plan: Partial<import('../types/strict/L0-06').HabitPlan>, slot: string) {
      return (
        (plan.extra || []).find(function (p) {
          return p.slot === slot;
        }) || null
      );
    },
  };

  return { make: make };
})();

globalThis.CommentBankHabits = CommentBankHabits; // bridge until the classic files that read it import it
