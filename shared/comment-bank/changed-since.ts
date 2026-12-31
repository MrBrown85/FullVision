/* What changed since a comment was approved. */
import { CommentRealiser as R } from '../comment-realiser.ts';
import { CLASS_SENTENCE_STEPS, _pieces, factsHash, marksOf } from './approved-comment.ts';
import { context } from './context.ts';
import { draft } from './draft.ts';
import { fill, sentenceTokens, whoOf } from './fill.ts';
import { fits } from './fits.ts';
import { DRAFT_STEPS, provenance, seedFor } from './steps.ts';
import { _failed, _retiredClaiming, verify } from './verify.ts';

/* The pieces whose mark changed between two marksOf() records, by title,
   each once, in the order they come. */
/* cid (optional): the class, so a piece scored on proficiency or a
   rubric whose mark is the same and only its % differs is not named: the
   % was worked out again from the same marks (a rubric piece's % changed
   with #885), nothing was marked (step 4 batch). Points and
   Complete/Incomplete work's % is its mark. */
function changedPieces(was: CbMarks | null | undefined, now: CbMarks | null | undefined, cid: string) {
  var out: string[] = [];
  was = was || {};
  now = now || {};
  var byId: Record<string, { hasPoints: boolean }> = {};
  if (cid != null) {
    _pieces(cid).forEach(function (a) {
      byId[a.id] = a;
    });
  }
  var sameMark = function (k: string, a: { m: unknown }, b: { m: unknown }) {
    if (k.indexOf('work:') !== 0) return false;
    var piece = byId[k.slice(5)];
    if (!piece || piece.hasPoints) return false;
    return String(a.m).split('|')[0] === String(b.m).split('|')[0];
  };
  Object.keys(was)
    .concat(Object.keys(now))
    .forEach(function (k) {
      var a = was[k];
      var b = now[k];
      if (a && b && (a.m === b.m || sameMark(k, a, b))) return;
      var t = String((b && b.t) || (a && a.t) || '').trim();
      if (t && out.indexOf(t) < 0) out.push(t);
    });
  return out;
}

/* The sentence that is true now in place of sentence i of an approved
   comment (list: its record's sentences): the same bank sentence filled
   with today's values when it still holds; else the sentence a draft
   gives that step today, every other sentence kept as approved; else
   none ({ text: '' }, the step no longer applies). Filled for its place
   (the realiser). Returns { text, id }. */
function _nowTrue(list: CbMetaSentence[], i: number, s: CbSentence, f: CbFacts, ctx: CbCtx, bank: CbBank) {
  var x = list[i];
  if (s && fits(s, ctx) && !_failed(s, provenance(s, ctx), f, ctx).length) {
    var xs = list.map(function (y, j) {
      return j === i
        ? { id: s.id, part: s.part, step: x.step, text: fill(s, ctx), toks: sentenceTokens(s, ctx), who: whoOf(ctx) }
        : { id: y.id, text: y.text };
    });
    return { text: R.realise(xs).sentences[i].text, id: s.id };
  }
  if (!x.step) return { text: '', id: null };
  var kept: Record<string, string> = {};
  var order: string[] = [];
  list.forEach(function (y, j) {
    if (!y.step) return;
    order.push(y.step);
    if (j !== i) kept[y.step] = y.text;
  });
  var d = draft(ctx, { seed: seedFor(String(f.sid)), kept: kept, order: order, bank: bank, quiet: true });
  var hit = d.sentences.find(function (y: CbRaw) {
    return y.step === x.step && !y.kept;
  });
  return hit ? { text: hit.text, id: hit.id } : { text: '', id: null };
}

/* What no longer holds in an approved comment, from its record (meta),
   today's facts (f) and the picks it was drafted with ({ habits, focus }).
   A sentence is flagged when a value it claims no longer holds
   (verify() fails it), whether or not the facts hash changed, or when it
   is a class sentence that has been edited since. Sentences the teacher edited, kept as
   approved, or wrote are never flagged.

   Returns null when nothing changed, else { changes: [{ i, kind:
   'marks'|'class', key (class: closing, support, late_work), before:
   the approved sentence, after: the sentence that is true now ('' when
   no sentence fits now) }], pieces: titles whose mark changed, hasGrade,
   gradeChanged, hash, moved: the facts hash differs from the record's }. opts: { text: the saved comment (a change whose
   sentence is no longer in it is dropped), bank }. */
export function staleness(meta: CbMeta | null | undefined, f: CbFacts, picks: CbPicks, opts: CbOpts) {
  opts = opts || {};
  if (!meta || !f || !Array.isArray(meta.sentences) || !meta.sentences.length) return null;
  var bank = opts.bank || (globalThis.COMMENT_BANK as CbBank);
  var list = meta.sentences;
  var ctx = context(f, picks);
  var changes: CbChange[] = [];

  // A class sentence the comment used, edited since (or seen and kept).
  var seen = meta.class_seen || {};
  var cls = meta.class_sentences || {};
  Object.keys(cls).forEach(function (k) {
    var step = CLASS_SENTENCE_STEPS[k];
    var def =
      step &&
      DRAFT_STEPS.find(function (x) {
        return x.key === step;
      });
    if (!def) return;
    var was = String(seen[k] != null ? seen[k] : cls[k]).trim();
    var now = String(ctx[def.line as string] || '').trim();
    if (now === was) return;
    var i = list.findIndex(function (x) {
      return x && x.class_line && x.step === step && !x.edited;
    });
    if (i < 0 || String(list[i].text).trim() === now) return;
    changes.push({ i: i, kind: 'class', key: k, before: list[i].text, after: now });
  });

  // Marks: every sentence's claim checked against today's facts, also
  // when the facts hash is what it was (a comment approved over a draft
  // the marks had already moved past).
  var hash = factsHash(f);
  var moved = !!meta.facts_hash && meta.facts_hash !== hash;
  var byId: Record<string, CbSentence> = {};
  bank.sentences.concat(_retiredClaiming(bank)).forEach(function (s) {
    byId[s.id] = s;
  });
  var at: Record<string, number> = {};
  var d = { sentences: [], provenance: [] } as CbDraftParts;
  list.forEach(function (x, i) {
    var s = byId[x.id];
    var check = !!s && !x.edited && !x.kept && !x.class_line && !!x.values;
    if (check && !(x.id in at)) at[x.id] = i;
    d.sentences.push({ id: x.id, part: x.part, step: x.step, text: x.text });
    d.provenance.push(
      (check
        ? {
            sentenceId: x.id,
            part: s.part,
            claims: (s.claims || []).slice(),
            factKeys: [],
            values: x.values,
            sources: x.sources || {},
          }
        : { sentenceId: x.id, kept: true }) as CbProv,
    );
  });
  var v = verify(d, f, picks, { bank: bank });
  (v.replaced || []).forEach(function (r) {
    var i = at[r.sentenceId];
    if (i == null) return;
    // Over 20 words is not a mark that changed: a long sentence the
    // teacher picked from Other Wording or Browse Sentences still says
    // what is true (Nov 6: "it is true!"). The length count flags it.
    if (
      (r.failed || []).every(function (k) {
        return k === 'length';
      })
    )
      return;
    var now = _nowTrue(list, i, byId[r.sentenceId], f, ctx, bank);
    if (now.text === list[i].text) return;
    changes.push({ i: i, kind: 'marks', before: list[i].text, after: now.text, id: now.id });
  });

  if (opts.text != null) {
    var text = String(opts.text);
    changes = changes.filter(function (c) {
      return text.indexOf(c.before) >= 0;
    });
  }
  if (!changes.length) return null;
  changes.sort(function (a, b) {
    return (a.i as number) - (b.i as number);
  });
  var marks = changes.some(function (c) {
    return c.kind === 'marks';
  });
  return {
    changes: changes,
    pieces: marks && moved ? changedPieces(meta.marks, marksOf(f), f.cid) : [],
    moved: moved,
    hasGrade: list.some(function (x) {
      return x && x.step === 'grade';
    }),
    gradeChanged: changes.some(function (c) {
      return c.kind === 'marks' && list[c.i as number].step === 'grade';
    }),
    hash: hash,
  };
}
