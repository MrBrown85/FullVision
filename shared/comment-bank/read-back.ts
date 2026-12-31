/* A bank sentence found in a comment that was written, and the values it was filled with. */
import { SkillWords } from '../comment-skill-words.ts';
import { PRONOUN_SETS } from '../pronoun-sets.ts';
import { PRONOUN_SLOTS } from './steps.ts';

/* A sentence as a pattern with its slots as wildcards, to find it in a
   classmate's comment. A sentence that is mostly slots ("{name}
   {strengthHabits}.") would match any comment, so one with fewer than
   four words of its own has none. Cached by id and wording, with the
   wording's own pieces (_literals), which a comment must hold before the
   pattern is tried: a pattern with several wildcards is slow on a long
   comment that does not hold it. */
const _patterns: Record<string, RegExp | null> = {};

const _literals: Record<string, string[]> = {};

export function pattern(s: CbSentence) {
  var key = s.id + '\u0000' + s.text;
  if (key in _patterns) return _patterns[key];
  var fixed = String(s.text)
    .replace(/\{\w+\}/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .split(/\s+/)
    .filter(function (w) {
      return /[a-z]{2}/i.test(w);
    });
  var re = null as RegExp | null;
  var lits: string[] = [];
  if (fixed.length >= 4) {
    var src = String(s.text)
      .split(/(\{\w+\}|\[[^\]]*\])/)
      .map(function (part) {
        if (/^\{\w+\}$/.test(part)) return '.+?';
        var alt = part.match(/^\[([^|\]]*)\|([^\]]*)\]$/);
        if (alt) return '(?:' + alt[1] + '|' + alt[2] + ')';
        var lit = part.trim().toLowerCase();
        if (lit.length >= 3) lits.push(lit);
        return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      })
      .join('');
    re = new RegExp(src, 'i');
  }
  _patterns[key] = re;
  _literals[key] = lits;
  return re;
}

/* Whether a comment holds the sentence: its pattern found in the text.
   lower: the text in lower case, for the quick check of its pieces. */
export function _holds(s: CbSentence, text: string, lower: string) {
  var re = pattern(s);
  if (!re) return false;
  var lits = _literals[s.id + '\u0000' + s.text];
  for (var i = 0; i < lits.length; i++) if (lower.indexOf(lits[i]) < 0) return false;
  return re.test(text);
}

/* A classmate's comment as { sid, text }: the screen passes { sid, text };
   a plain string has no sid. */
export function _comment(c: CbCommentIn) {
  if (c && typeof c === 'object') return { sid: c.sid != null ? String(c.sid) : null, text: String(c.text || '') };
  return { sid: null, text: String(c == null ? '' : c) };
}

/* The values a bank sentence was filled with, read back from a sentence
   of a saved comment (the rows recovered after a reload): each slot as
   the text has it, when the whole sentence is that bank sentence's
   wording with its slots filled; null otherwise. A wording of fewer than
   four words of its own holds too many sentences to read back (pattern),
   except the Not Handed In sentence, whose wording is the app's own.
   Pronouns are not slots; a value is read as written, so a sentence whose
   values changed since fails verify(). */
const READ_SHAPES: Record<string, RegExp> = {
  missingWork: /^(?:One assignment is|[A-Z][a-z]+(?:-[a-z]+)? assignments are) not handed in[:,.]/,
};

function _reEsc(t: string) {
  return String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/* A skill read back from a comment, in the bank's words (SkillWords.asInBank). */
function _skillAsBank(slot: string, text: string) {
  const b = globalThis.BANK_SETS;
  return SkillWords.asInBank(slot, text, (b && b.rows) || undefined, PRONOUN_SETS);
}

const _anchored: Record<string, { re: RegExp; keys: string[] }> = {};

export function valuesIn(s: CbSentence, text: string | null | undefined) {
  var t = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  var src = String((s && s.text) || '');
  var whole = src.match(/^\{(\w+)\}$/);
  if (whole) {
    var shape = READ_SHAPES[whole[1]];
    if (!shape || !shape.test(t)) return null;
    var one: Record<string, string> = {};
    one[whole[1]] = t;
    return one;
  }
  // The quick check first: the wording's own pieces are in the text.
  if (!_holds(s, t, t.toLowerCase())) return null;
  var key = s.id + '\u0000' + src;
  var a = _anchored[key];
  if (!a) {
    var keys: string[] = [];
    var re = new RegExp(
      '^' +
        src
          .split(/(\{\w+\}|\[[^\]]*\])/)
          .map(function (part) {
            var m = part.match(/^\{(\w+)\}$/);
            if (m) {
              keys.push(m[1]);
              // A pronoun or the name is a word or two, never a run of
              // the teacher's own words.
              if (PRONOUN_SLOTS[m[1]]) return '([^\\s]+)';
              if (m[1] === 'name') return '([^\\s]+(?: [^\\s]+)?)';
              return '(.+?)';
            }
            var alt = part.match(/^\[([^|\]]*)\|([^\]]*)\]$/);
            if (alt) return '(?:' + _reEsc(alt[1]) + '|' + _reEsc(alt[2]) + ')';
            return _reEsc(part);
          })
          .join('') +
        '$',
      'i',
    );
    a = _anchored[key] = { re: re, keys: keys };
  }
  // A title that ends the sentence carries the period inside its closing
  // quote, or its own ? or ! in place of it (the realiser).
  var u = t.replace(/\.”$/, '”.').replace(/([?!])”$/, '$1”.');
  var hit = u.match(a.re) || (u !== t ? t.match(a.re) : null);
  if (!hit) return null;
  var out: Record<string, string> = {};
  a.keys.forEach(function (k, i) {
    if (PRONOUN_SLOTS[k] || k in out) return;
    out[k] = _skillAsBank(k, (hit as RegExpMatchArray)[i + 1]);
  });
  return out;
}

/* How many classmates' comments this term hold the sentence. */
export function usedBy(s: CbSentence, comments: CbCommentIn[] | undefined) {
  var re = pattern(s);
  if (!re) return 0;
  return (comments || []).filter(function (c) {
    var t = _comment(c).text;
    return _holds(s, t, t.toLowerCase());
  }).length;
}

/* Whether a sentence starts with the word the draft's last one did (Generate
   orders its own picks by it). */
export function repeatsLast(sentence: string, last: string | null | undefined) {
  return !!last && String(sentence).split(/\s+/)[0] === last;
}
