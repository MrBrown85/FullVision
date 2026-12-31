// @ts-check
/* rubric-draft.js — a rubric criterion drafted from a curricular competency.
 *
 * "From competency" in the rubric editor builds a criterion for a competency:
 * named after it, linked to it, with the four level descriptors written from
 * its I-can statements and the BC proficiency scale (initial, partial,
 * complete and sophisticated understanding). The Proficient column is the
 * I-can statements themselves, since they describe meeting the expectation;
 * the other three put the first statement into the scale's words. Everything
 * is in the student's voice, because the descriptors print on the rubric
 * handout. A teacher's own wording for a competency, saved from earlier
 * rubrics (competency_descriptor), replaces the drafted text level by level.
 * Pure functions: no data is read or written here.
 */
export const RubricDraft = (function () {
  'use strict';

  // The Proficient column keeps at most this many statements, so a drafted
  // rubric still fits the half and quarter sheet handouts.
  const MAX_PROFICIENT = 3;

  function _clean(s: unknown) {
    return String(s == null ? '' : s)
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/[.;:,]+$/, '');
  }

  /* A competency's I-can statements: the list when the class has it (built
     from the curriculum index), else the newline-separated text the server
     keeps in tag.i_can_text. */
  function statementsOf(tag: Partial<FvTag> | null | undefined) {
    if (!tag) return [];
    let list = tag.i_can_statements || tag.iCanStatements;
    if (!Array.isArray(list) || !list.length) {
      const text = tag.i_can_text || tag.iCanText || tag.text || '';
      list = String(text).split(/\n+/);
    }
    return list.map(_clean).filter(Boolean);
  }

  /* "I can design for welding." → "design for welding". A statement that
     doesn't start with "I can" is kept as written. */
  function actionOf(statement: unknown) {
    const s = _clean(statement);
    const m = s.match(/^i\s+(?:can|am able to)\s+(.+)$/i);
    return m ? m[1] : s;
  }

  function _sentence(s: string) {
    s = _clean(s);
    if (!s) return '';
    return s.charAt(0).toUpperCase() + s.slice(1) + '.';
  }

  /* Overlay a teacher's saved wording ({ 1..4: text }) on drafted levels. */
  function _withSaved(
    draft: import('../types/strict/L0-04').LevelDraft,
    saved: import('../types/strict/L0-04').SavedWording | null | undefined,
  ) {
    let used = false;
    if (saved) {
      [1, 2, 3, 4].forEach(function (l) {
        const t = String(saved[l] || '').trim();
        if (t) {
          draft.levels[l] = t;
          used = true;
        }
      });
    }
    draft.fromSaved = used;
    return draft;
  }

  /* The four descriptors for a competency, keyed 4 (Extending) to 1
     (Emerging). `generic` is true when the competency has no I-can
     statements and the draft could only use the scale's words; `fromSaved`
     when the teacher's own wording replaced any level. */
  function draftLevels(
    tag: FvTag | null | undefined,
    saved: import('../types/strict/L0-04').SavedWording | null | undefined,
  ) {
    return _withSaved(_drafted(tag), saved);
  }

  function _drafted(tag: Partial<FvTag> | null | undefined): import('../types/strict/L0-04').LevelDraft {
    const statements = statementsOf(tag);
    if (!statements.length) {
      return {
        generic: true,
        levels: {
          4: 'Independently and in new situations, I can show this competency, and I can explain my thinking to others.',
          3: 'I can show this competency on my own in most situations.',
          2: 'In familiar situations and with some help, I can show this competency.',
          1: 'With support, I am beginning to show this competency.',
        },
      };
    }
    const first = actionOf(statements[0]);
    const proficient = statements
      .slice(0, MAX_PROFICIENT)
      .map(function (s: string) {
        return _sentence('I can ' + actionOf(s));
      })
      .join(' ');
    return {
      generic: false,
      levels: {
        4: 'Independently and in new situations, I can ' + first + ', and I can explain my thinking to others.',
        3: proficient,
        2: 'In familiar situations and with some help, I can ' + first + '.',
        1: 'With support, I am beginning to ' + first + '.',
      },
    };
  }

  function _tagName(tag: FvTag | null | undefined) {
    return _clean((tag && (tag.label || tag.name || tag.code)) || '') || 'Criterion';
  }

  /* A new criterion for one competency. `newId` makes the id (uid() in the
     app) so this stays pure. */
  function draftCriterion(
    tag: FvTag | null | undefined,
    newId: () => string,
    saved: import('../types/strict/L0-04').SavedWording | null | undefined,
  ) {
    const d = draftLevels(tag, saved);
    return {
      id: newId(),
      name: _tagName(tag),
      tagIds: tag && tag.id ? [tag.id] : [],
      levels: d.levels,
      weight: 1,
      levelValues: null,
    };
  }

  /* "Criterion 2", "Unnamed" or nothing: a name the teacher didn't choose. */
  function isDefaultName(name: unknown) {
    return /^(criterion \d+|unnamed|)$/i.test(_clean(name));
  }

  /* True for a criterion nobody has touched: the default name, no
     competencies, no descriptors and no checkboxes. A new rubric starts
     with one. */
  function isBlankCriterion(crit: FvCriterion | null | undefined) {
    if (!crit) return false;
    return (
      !hasDescriptors(crit) && !(crit.tagIds || []).length && !(crit.checks || []).length && isDefaultName(crit.name)
    );
  }

  function hasDescriptors(crit: FvCriterion | null | undefined) {
    const levels = (crit && crit.levels) || {};
    return [1, 2, 3, 4].some(function (l) {
      return !!String(levels[l] || '').trim();
    });
  }

  function _norm(s: unknown) {
    return _clean(s).toLowerCase();
  }

  // FNV-1a, 32 bits, base 36: short and the same in every browser.
  function _hash(s: string) {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(36);
  }

  /* The key a teacher's wording for a competency is saved under: its short
     label and a hash of its I-can text, so the same competency in another
     section or next year's class finds it, and a same-named competency with
     different statements (Science 8 vs Science 9) doesn't. Never a tag id,
     which differs in every class. */
  function competencyKey(tag: Partial<FvTag> | null | undefined) {
    const label = _norm((tag && (tag.label || tag.name || tag.code)) || '');
    if (!label) return '';
    const statements = statementsOf(tag).map(_norm);
    return (label + (statements.length ? '#' + _hash(statements.join('|')) : '')).slice(0, 400);
  }

  /* What saving `rubric` teaches the bank: for each criterion with exactly
     one competency, every level whose text is the teacher's own (not the
     plain draft, not already saved). `getTag(id)` and `getSaved(key)` look
     things up so this stays pure. Returns [{ key, level, text }]. */
  function savedEntries(
    rubric: FvRubric | null | undefined,
    getTag: (id: string) => Partial<FvTag> | null | undefined,
    getSaved: (key: string) => import('../types/strict/L0-04').SavedWording | null | undefined,
  ) {
    const out: { key: string; level: number; text: string }[] = [];
    // A Six-Point rubric's levels are scores, not the four proficiency levels.
    if (rubric && Array.isArray(rubric.scale) && rubric.scale.length) return out;
    ((rubric && rubric.criteria) || []).forEach(function (crit) {
      if (!crit || (crit.tagIds || []).length !== 1) return;
      const tag = getTag((crit.tagIds as string[])[0]);
      const key = competencyKey(tag);
      if (!key) return;
      const plain = _drafted(tag).levels;
      const saved = getSaved(key) || {};
      [1, 2, 3, 4].forEach(function (l) {
        const text = String((crit.levels && crit.levels[l]) || '').trim();
        if (!text || text === plain[l] || text === String(saved[l] || '').trim()) return;
        out.push({ key: key, level: l, text: text });
      });
    });
    return out;
  }

  return {
    MAX_PROFICIENT: MAX_PROFICIENT,
    competencyKey: competencyKey,
    savedEntries: savedEntries,
    statementsOf: statementsOf,
    actionOf: actionOf,
    draftLevels: draftLevels,
    draftCriterion: draftCriterion,
    isDefaultName: isDefaultName,
    isBlankCriterion: isBlankCriterion,
    hasDescriptors: hasDescriptors,
  };
})();

window.RubricDraft = RubricDraft; // bridge until the classic files that read it import it
