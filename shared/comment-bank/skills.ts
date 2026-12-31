/* The skill a comment names a competency by: its course set's wording, the bank's, or the table's. */
import { BANK_COMMENT } from '../bank-comment.js';
import { SkillWords } from '../comment-skill-words.ts';
import { NO_SKILL_SET } from './skill-names.ts';
import { SKILLS } from './skill-table.ts';

/* The skill a competency stands for in this kind of class: { key, name,
   skill }, or null when the table has none for its label. */
/** @type {(family: string, label: string) => CbSkillRow | null} */
export function skillOf(family: string, label: string): CbSkillRow | null {
  const rows = SKILLS[family] || [];
  const t = String(label || '');
  if (NO_SKILL_SET[family] && NO_SKILL_SET[family][t.toLowerCase()]) return null;
  for (let i = 0; t && i < rows.length; i++)
    if (rows[i].match.test(t)) return { key: rows[i].key, name: rows[i].name, skill: rows[i].skill };
  return null;
}

/* The bank's comment entry for a competency imported from the BC bank
   (tag.bank_id): its cluster's phrase, SKILLS key and next steps by level
   (data/bc-curriculum-comment.json, shipped as shared/bank-comment.js).
   A cluster with no SKILLS key gets its own key, so no line written for a
   table skill is bound to it. null when the id is not in the bank. */
export function bankEntry(bankId: string) {
  const i = BANK_COMMENT.ids[bankId];
  const row = i != null ? BANK_COMMENT.clusters[i] : null;
  if (!row) return null;
  return {
    key: row[1] || 'bank.' + i,
    phrase: row[0],
    steps: { Emerging: row[2], Developing: row[3], Proficient: row[4] },
  };
}

/* The per-course-set wording for a competency from the BC bank (Colin,
   Nov 4: "each set of courses gets its own wording";
   data/bc-curriculum-sets.json, shipped as shared/bank-sets.js and loaded
   late): its set's phrase, next steps by level, two strength sentences,
   next-step sentences by level and home line, for the competency's own
   grade band. A sensitive set (abuse and exploitation) is never drafted
   from (isSensitive). null when the id has no set or the file has not
   loaded. */
/** @type {(bankId: string) => CbSetEntry | null} */
export function setEntry(bankId: string): CbSetEntry | null {
  const b = globalThis.BANK_SETS;
  const i = b && b.ids && bankId ? b.ids[bankId] : null;
  const r = i != null && b && b.rows ? b.rows[i] : null;
  if (!r) return null;
  return {
    key: r[0],
    phrase: r[1],
    steps: { Emerging: r[2], Developing: r[3], Proficient: r[4], Extending: r[5] },
    strength: [r[6], r[7]],
    next: { Developing: r[8], Proficient: r[9], Extending: r[10] },
    home: r[11] || '',
    sensitive: !!r[12],
  };
}

export function isSensitive(c: Pick<CbComp, 'bankId'> | null | undefined) {
  const e = c && c.bankId ? setEntry(c.bankId) : null;
  return !!(e && e.sensitive);
}

/* Starts loading shared/bank-sets.js once, after the page is up: Generate
   uses the cluster wording until it lands. With no page, loadWording. */
let _setsLoading = false;

export function loadSets() {
  const page = globalThis.document;
  if (_setsLoading || globalThis.BANK_SETS || !page || !page.head || !page.createElement) return;
  _setsLoading = true;
  _fetchSets().then(function (ok) {
    if (!ok) _setsLoading = false;
  });
}

/* True once the course wording is here, false if it couldn't be loaded. */
function _fetchSets(): Promise<boolean> {
  // A module, by its own import(): a literal path, so a build that follows imports finds it.
  return import('../bank-sets.js').then(
    function () {
      return !!globalThis.BANK_SETS;
    },
    function () {
      return false;
    },
  );
}

/* The skill a comment names a competency by: its course set's phrase
   (setEntry) first, then the bank's phrase for its
   cluster when it came from the bank (Colin, 2026-11-02: one phrase per
   cluster, by bank id), else the table's skill for its label (skillOf),
   for classes not re-linked to the bank. { key, name, skill, steps? } or
   null. */
/** @type {(f: CbFacts, c: CbComp | null | undefined) => CbSkillRow | null} */
export function skillFor(f: CbFacts, c: CbComp | null | undefined): CbSkillRow | null {
  if (!c || isSensitive(c)) return null;
  const se = c.bankId ? setEntry(c.bankId) : null;
  // A course set's own key, so no line written for a table skill (a
  // History frame for an Ethics competency) is bound to it.
  const said = SkillWords.sayable;
  if (se && !SkillWords.canSay(se.phrase)) return null;
  if (se) return { key: 'set:' + se.key, name: c.name, skill: se.phrase, steps: said(se.steps), set: se };
  const e = c.bankId ? bankEntry(c.bankId) : null;
  if (e && !SkillWords.canSay(e.phrase)) return null;
  if (e) return { key: e.key, name: c.name, skill: e.phrase, steps: said(e.steps) };
  return skillOf(f.family, c.name);
}
