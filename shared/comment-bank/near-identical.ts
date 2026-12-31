/* Pairs of comments in a class that read alike. */
import { CommentRealiser as R } from '../comment-realiser.ts';
import { _lateLine, classSettings, languageGoalsChecklist, supportChecklist } from './class-lines.ts';
import { familyOf } from './facts.ts';
import { _holds } from './read-back.ts';
import { DRAFT_STEPS } from './steps.ts';

/* A comment's sentences, as the realiser splits them (a title such as
   Ms., e.g. or an initial never ends one). */
/** @type {(text: string) => string[]} */
function _sentencesOf(text: string | null | undefined): string[] {
  return R.sentences(text);
}

/* A sentence's runs of four words, as a set: lower case, punctuation
   out, the student's own name as one word so classmates' sentences
   compare. */
const RUN = 4;

function _runs(sentence: string, names: (string | null | undefined)[] | undefined) {
  let t = String(sentence).toLowerCase();
  (names || []).forEach(function (n: string | null | undefined) {
    const name = String(n || '')
      .trim()
      .toLowerCase();
    if (!name) return;
    t = t.replace(new RegExp('\\b' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'g'), ' \u0001 ');
  });
  const words = t
    .replace(/[’']s\b/g, ' s')
    .replace(/[^a-z0-9\u0001%+\- ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const out: Record<string, boolean> = {};
  for (let i = 0; i + RUN <= words.length; i++) out[words.slice(i, i + RUN).join(' ')] = true;
  return out;
}

function _sharesRun(a: Record<string, boolean>, b: Record<string, boolean>) {
  for (const k in a) if (b[k]) return true;
  return false;
}

/* Sentences every student must get, which say nothing about how alike
   two comments read: the grade sentence (any wording of the bank's Grade
   group, the IE and goals statements too) and the class's own lines,
   used exactly as typed (the closing sentence, the support lines, the
   late-work line). A class line is matched whole, case, quotes and
   spacing aside. */
function _lineKey(t: string | null | undefined) {
  return String(t || '')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?…]+$/, '')
    .toLowerCase();
}

function _classLineKeys(cid: string, lines: string[] | undefined) {
  const texts: (string | null | undefined)[] = (lines || []).slice();
  if (cid != null) {
    const cs = classSettings(cid);
    texts.push(cs.closing);
    supportChecklist(cid, familyOf(cid)).forEach(function (l) {
      texts.push(l.text);
    });
    languageGoalsChecklist(cid).forEach(function (l) {
      texts.push(l.text);
    });
    texts.push(_lateLine(cid));
  }
  const out: Record<string, boolean> = {};
  texts.forEach(function (t) {
    _sentencesOf(t).forEach(function (x: string) {
      const k = _lineKey(x);
      if (k) out[k] = true;
    });
  });
  return out;
}

function _gradeSentences(bank: CbBank) {
  const step = DRAFT_STEPS[0] as { part: string; groups: string[] };
  // With the grade frames as worded before Nov 4 (COMMENT_BANK.retired),
  // so a saved comment that holds one still has its grade sentence set
  // aside.
  return bank.sentences.concat(bank.retired || []).filter(function (s) {
    return s.part === step.part && step.groups.indexOf(s.group) >= 0;
  });
}

/* After the drafts exist for a class: the pairs of comments that read
   alike, each sharing five or more sentences, a sentence shared when it
   has a run of four words in common with a sentence of the other comment
   (each sentence paired once). Sentences every student must get (the
   grade sentence, the class's closing, support and late-work lines) are
   set aside and never count as shared. comments: [{ sid, name, text }],
   `name` (or a list, `names`) the student's names to set aside. Returns
   [{ a, b, shared, pairs: [[sentence in a, sentence in b]] }] by sid,
   most shared first, positions counting every sentence. opts: { min: 5,
   cid: the class, whose lines are set aside; lines: more teacher text to
   set aside; bank }. */
const NEAR_MIN = 5;

export function nearIdentical(comments: CbComment[] | undefined, opts: CbOpts) {
  opts = opts || {};
  const min = opts.min || NEAR_MIN;
  const bank = opts.bank || (globalThis.COMMENT_BANK as CbBank);
  const grades = _gradeSentences(bank);
  const lineKeys = _classLineKeys(opts.cid as string, opts.lines);
  const mustGet = function (sentence: string) {
    if (lineKeys[_lineKey(sentence)]) return true;
    const lower = sentence.toLowerCase();
    return grades.some(function (s) {
      return _holds(s, sentence, lower);
    });
  };
  const docs = (comments || [])
    .filter(function (c) {
      return c && String((c as CbComment).text || '').trim();
    })
    .map(function (c) {
      const names = (c.names || []).concat(c.name ? [c.name] : []);
      return {
        sid: c.sid,
        runs: _sentencesOf(c.text).map(function (s) {
          return mustGet(s) ? {} : _runs(s, names);
        }),
      };
    });
  const out = [];
  for (let i = 0; i < docs.length; i++) {
    for (let j = i + 1; j < docs.length; j++) {
      const a = docs[i];
      const b = docs[j];
      const taken: Record<number, boolean> = {};
      const pairs: [number, number][] = [];
      a.runs.forEach(function (ra: Record<string, boolean>, x: number) {
        for (let y = 0; y < b.runs.length; y++) {
          if (taken[y] || !_sharesRun(ra, b.runs[y])) continue;
          taken[y] = true;
          pairs.push([x, y]);
          return;
        }
      });
      if (pairs.length >= min) out.push({ a: a.sid, b: b.sid, shared: pairs.length, pairs: pairs });
    }
  }
  return out.sort(function (x, y) {
    return y.shared - x.shared;
  });
}
