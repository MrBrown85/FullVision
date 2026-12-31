/* The order a draft's parts run in, with the class's lines, what is kept and the teacher's own order. */
import { DRAFT_STEPS, stepOf } from './steps.ts';

/* The habits part's later sentences (habitsMore, habitsBuild) go right
   after its first wherever a story puts the habits. */
export const HABIT_PART_STEPS: Record<string, boolean> = { habits: true, habitsMore: true, habitsBuild: true };

export function _withHabitSteps(order: string[] | undefined) {
  const out: string[] = [];
  (order || []).forEach(function (k) {
    if (k === 'habitsMore' || k === 'habitsBuild') return;
    out.push(k);
    if (k === 'habits') out.push('habitsMore', 'habitsBuild');
  });
  return out;
}

/* The steps a draft runs, in order: the grade, then the angle's order;
   a kept step the angle leaves out goes back where DRAFT_STEPS has it;
   then the teacher's order (step keys) over the steps it names, the
   others keeping their places. */
export function _sequence(order: string[], keptSteps: string[], teacherOrder: string[]) {
  const seq = ['grade'].concat(order);
  const all = DRAFT_STEPS.map(function (s) {
    return s.key;
  });
  keptSteps.forEach(function (k) {
    if (seq.indexOf(k) >= 0 || all.indexOf(k) < 0) return;
    let at = 0;
    seq.forEach(function (x, i) {
      if (all.indexOf(x) < all.indexOf(k)) at = i + 1;
    });
    seq.splice(at, 0, k);
  });
  const named = (teacherOrder || []).filter(function (k, i, xs) {
    return seq.indexOf(k) >= 0 && xs.indexOf(k) === i;
  });
  const slots = named
    .map(function (k) {
      return seq.indexOf(k);
    })
    .sort(function (x, y) {
      return x - y;
    });
  slots.forEach(function (at, i) {
    seq[at] = named[i];
  });
  return seq;
}

/* Every story's steps with the class's lines in place (plan PR 8): the
   Not Handed In sentence and the late-work line after the habits, the
   support line before the home sentence (else after the next step), and
   the closing sentence last. The IE story states its own problem and
   plan, so it takes no late-work line; its support line comes before
   the meeting sentence (the IEPath mockup). */
const HABIT_KEYS = ['habits', 'habitsMore', 'habitsBuild', 'strongHabits', 'attendance'];

export function _withClassSteps(order: string[] | undefined, ie: boolean) {
  const seq = (order || []).slice();
  const at = function (keys: string[]) {
    return keys.reduce(function (m, k) {
      return Math.max(m, seq.indexOf(k));
    }, -1);
  };
  const put = function (k: string, i: number) {
    if (seq.indexOf(k) < 0) seq.splice(Math.max(0, Math.min(i, seq.length)), 0, k);
  };
  if (!ie) {
    const h = at(HABIT_KEYS);
    put('notHandedIn', h >= 0 ? h + 1 : Math.max(0, at(['nextStep', 'home', 'closer'])));
    put('lateWork', seq.indexOf('notHandedIn') + 1);
    const home = seq.indexOf('home');
    const go = at(['nextStep']);
    const close = seq.indexOf('closer');
    put('support', home >= 0 ? home : go >= 0 ? go + 1 : close >= 0 ? close : seq.length);
    // The language goal line goes before the Next Step sentence, never
    // between it and the family line that follows it (#632).
    put('languageGoals', go >= 0 ? seq.indexOf('nextStep') : seq.indexOf('support'));
  } else {
    const meet = seq.indexOf('ieMeeting');
    put('support', meet >= 0 ? meet : seq.indexOf('closer') >= 0 ? seq.indexOf('closer') : seq.length);
  }
  if (seq.indexOf('closer') < 0) seq.push('closer');
  return seq;
}

/* The teacher's kept sentences as { step: { id, text, s } }: opts.kept
   maps a step key or a sentence id (from an earlier draft) to the text
   the teacher wants kept, as written. */
function _isStep(k: string) {
  return DRAFT_STEPS.some(function (x) {
    return x.key === k;
  });
}

export function _bankSentence(bank: CbBank, id: string) {
  return (
    bank.sentences.find(function (x) {
      return x.id === id;
    }) || _setSentenceNamed(id)
  );
}

/* A course-set sentence by id, as a kept sentence's step reads it: its
   part and group are fixed by its kind. */
function _setSentenceNamed(id: string) {
  const m = String(id || '').match(/^set:.+:(s0|s1|n|h)$/);
  if (!m) return undefined;
  const k = m[1].charAt(0);
  return {
    id: id,
    part: k === 's' ? 'now' : k === 'n' ? 'go' : 'how',
    group: k === 's' ? 'Overall' : k === 'n' ? 'Next Step' : 'For the Family',
    text: '',
    claims: [],
  };
}

export function _kept(kept: Record<string, string>, bank: CbBank) {
  const out: Record<string, CbKept> = {};
  Object.keys(kept || {}).forEach(function (k) {
    const text = String(kept[k] == null ? '' : kept[k]).trim();
    if (!text) return;
    const s = _isStep(k) ? null : _bankSentence(bank, k);
    const step = s ? stepOf(s) : _isStep(k) ? k : null;
    if (step) out[step] = { id: s ? s.id : 'kept:' + step, text: text, s: s || null };
  });
  return out;
}

/* The teacher's order (step keys or sentence ids) as step keys. */
export function _orderSteps(order: string[] | undefined, bank: CbBank) {
  return (order || [])
    .map(function (k) {
      return _isStep(k) ? k : stepOf(_bankSentence(bank, k));
    })
    .filter(Boolean) as string[];
}
