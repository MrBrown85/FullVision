// A piece's rows and their levels: read, drawn and saved as the phone page does (teacher-mobile/tab-grade.ts). A tap
// goes to the Grader's own functions; normalizeScoreMod says which + and − exist.
import { first, levelName, pieceOf, studentOf } from './parts.mjs';

/** The piece's own rubric, when it is scored by level. */
export function rubricOf(cid, a) {
  if (!a || !a.rubricId || isPointsScored(a) || isCompletionScored(a)) return null;
  return getRubricById(cid, a.rubricId) || null;
}
const sixOf = rubric => (RubricScale.has(rubric) ? rubric : null);
export const critOf = (cid, a, id) => ((rubricOf(cid, a) || {}).criteria || []).find(c => c.id === id) || null;
const entryOf = (cid, sid, aid, key) =>
  (getScores(cid)[sid] || []).filter(e => e.assessmentId === aid && e.tagId === key).pop();

/** A criterion's level and ±: saved under one key, so never mixed. */
function critState(cid, sid, aid, crit) {
  const e = entryOf(cid, sid, aid, rubricCriterionScoreKeys(crit)[0]);
  if (!e || !(e.score > 0)) return { level: 0, mod: 0, mixed: false };
  return { level: e.score, mod: normalizeScoreMod(e.score, e.mod), mixed: false };
}

/** A competency's level and ±: its own, or on rubric work the one its criteria make. */
function tagState(cid, sid, a, tid) {
  const crits = rubricOf(cid, a) ? rubricCriteriaForTag(cid, a, tid) : [];
  if (crits.length) {
    const lv = competencyLevelFromCriteria(cid, sid, a, tid, crits);
    if (!lv) return { level: 0, mod: 0, mixed: false };
    return { level: roundLevel(lv.score), exact: lv.score, mod: lv.mixed ? 0 : lv.mod, mixed: !!lv.mixed };
  }
  const e = entryOf(cid, sid, a.id, tid);
  if (!e || !(e.score > 0)) return { level: 0, mod: 0, mixed: false };
  return { level: roundLevel(e.score), exact: e.score, mod: normalizeScoreMod(e.score, e.mod), mixed: false };
}

const sixNow = (six, s) => (s.level ? RubricScale.fromStored(six, s.level, s.mod) : 0);

/* The level buttons, in the class's order. `value` is what a tap sends back. */
function buttons(cid, six, state) {
  if (six) {
    const now = sixNow(six, state);
    return RubricScale.keys(six, levelOrderFor(cid)).map(k => {
      const s = RubricScale.toStored(six, k);
      const said = RubricScale.label(six, k) + ', counts as ' + scoreLevelText(s.level, s.mod);
      return { value: k, code: String(k), tone: RubricScale.tone(six, k), on: now === k, said };
    });
  }
  return levelOrderFor(cid).map(k => {
    const on = state.level === k;
    const mod = on && !state.mixed ? state.mod : 0;
    return { value: k, code: levelCode(k) + scoreModSuffix(mod), tone: k, on, said: scoreLevelText(k, mod) };
  });
}

/* − and +: whether each is on, or can't be; none on a Six-Point row, or while no level is chosen. */
function mods(six, state) {
  if (six || state.mixed || !state.level) return [];
  return [-1, 1].map(m => ({
    value: m,
    on: state.mod === m,
    can: normalizeScoreMod(state.level, m) === m,
    said: 'Fine-tune ' + scoreLevelText(state.level) + ', ' + (m > 0 ? 'Plus' : 'Minus'),
  }));
}

const look = (cid, six, state) => ({
  buttons: buttons(cid, six, state),
  mods: mods(six, state),
  mixed: !!state.mixed,
  now: six && state.level ? RubricScale.label(six, sixNow(six, state)) : '',
});

/* ── A criterion's checklist, and what each level looks like ── */

function checklist(cid, sid, aid, crit, six, state) {
  const ticked = getRubricCheckIds(cid, sid, aid);
  const suggested = RubricChecks.suggestedLevel(crit, ticked);
  const name = lv => (six ? RubricScale.label(six, lv) : levelName(lv));
  const cur = six ? sixNow(six, state) : state.level;
  const keys = six ? RubricScale.keys(six, levelOrderFor(cid)) : levelOrderFor(cid);
  return {
    ticked: RubricChecks.tickedCount(crit, ticked).ticked,
    suggested: suggested ? 'Suggested: ' + name(suggested) : '',
    tone: suggested ? (six ? RubricScale.tone(six, suggested) : suggested) : 0,
    hint: !suggested
      ? 'Tick what you saw. A level is suggested when all of its boxes are ticked.'
      : cur && cur !== suggested
        ? 'You picked ' + name(cur) + '. Ticks keep your choice until you clear the level.'
        : '',
    levels: keys
      .map(lv => ({
        name: name(lv),
        tone: six ? RubricScale.tone(six, lv) : lv,
        checks: RubricChecks.checksAt(crit, lv).map(c => ({ id: c.id, label: c.label, on: ticked.includes(c.id) })),
      }))
      .filter(l => l.checks.length),
  };
}

function words(cid, crit, six) {
  return (six ? RubricScale.keys(six, levelOrderFor(cid)) : levelOrderFor(cid))
    .map(k => ({
      name: six ? RubricScale.label(six, k) : levelName(k),
      tone: six ? RubricScale.tone(six, k) : k,
      text: String((crit.levels || {})[k] || '').trim(),
    }))
    .filter(w => w.text);
}

/* ── The rows ── */

export function critRow(cid, sid, a, crit, more) {
  const rubric = rubricOf(cid, a);
  const six = sixOf(rubric);
  const state = critState(cid, sid, a.id, crit);
  const checks = rubricStyle(rubric) === 'advanced' && RubricChecks.hasChecks(crit);
  return {
    id: crit.id,
    sid,
    criterion: true,
    name: crit.name || 'Criterion',
    color: null,
    ...look(cid, six, state),
    checks: checks ? checklist(cid, sid, a.id, crit, six, state) : null,
    words: checks ? [] : words(cid, crit, six),
    comment: getRubricCriterionComment(cid, sid, a.id, crit) || '',
    suggest: localStorage.getItem(lastKey(cid, crit.id)) || '',
    own: ownLines(cid, sid, a, crit),
    more: more || null,
  };
}

export function tagRow(cid, sid, a, tid, more) {
  const tag = getTagById(cid, tid);
  const key = tag ? null : scoreKeyInfo(cid, a, tid);
  const sec = getSectionForTag(cid, tid);
  return {
    id: tid,
    sid,
    criterion: false,
    name: tag
      ? tag.label || tag.name || tag.shortName || tag.code || ''
      : key
        ? key.label
        : 'No longer in the learning map',
    color: sec ? cssColor(sec.color) : null,
    ...look(cid, null, tagState(cid, sid, a, tid)),
    checks: null,
    words: [],
    comment: '',
    suggest: '',
    own: [],
    more: more || null,
  };
}

/** The rows of one student's piece: its criteria, or its competencies when there are none or `byTag` asks for them. */
export function rowsOf(cid, sid, a, byTag) {
  const rubric = byTag ? null : rubricOf(cid, a);
  if (rubric) return (rubric.criteria || []).map(c => critRow(cid, sid, a, c));
  return rubricCompetencyRowKeys(cid, a).map(t => tagRow(cid, sid, a, t));
}

/* ── The line for one student alone (teacher-mobile/crit-own.ts) ── */

function ownLines(cid, sid, a, crit) {
  const box = (m, label) => ({
    sid: m,
    name: first(studentOf(cid, m)),
    label,
    text: getRubricCriterionOwn(cid, m, a.id, crit) || '',
  });
  if (!isLinkedGroupMember(cid, a.id, sid)) return [box(sid, only(cid, sid))].filter(l => l.text);
  if (isRowForEachStudent(cid, a, crit.id) || isApartOnRow(cid, a, sid, crit.id)) return [box(sid, '')];
  const group = getCollabGroupOf(a, sid);
  return ((group && group.members) || [])
    .filter(m => isLinkedGroupMember(cid, a.id, m) && !isGroupWithheld(cid, m, a.id))
    .filter(m => !isApartOnRow(cid, a, m, crit.id))
    .map(m => box(m, only(cid, m)));
}
const only = (cid, sid) => displayNameWithLast(studentOf(cid, sid)) + ' Only';

/* ── Saving ── */

function writeKeys(cid, sid, aid, keys, level, mod, fineTune, note) {
  keys.forEach(k => {
    if (fineTune) Grader.setPlusMinusOnPhone(cid, sid, aid, k, level, mod, note || '');
    else Grader.setLevelOnPhone(cid, sid, aid, k, level, mod);
  });
}

/* Where a row is saved, and its level as it stands. */
function target(cid, sid, a, id) {
  const crit = critOf(cid, a, id);
  if (crit)
    return { crit, six: sixOf(rubricOf(cid, a)), keys: rubricCriterionScoreKeys(crit), state: critState(cid, sid, a.id, crit) };
  const fed = rubricOf(cid, a) && rubricCriteriaForTag(cid, a, id).length;
  const e = fed ? null : entryOf(cid, sid, a.id, id);
  return { keys: fed ? rubricRowScoreKeys(cid, a, id) : [id], state: tagState(cid, sid, a, id), note: e && e.note };
}

/** A level tapped; the one already chosen, tapped again, is cleared. */
export function setLevel(cid, aid, sid, id, value) {
  const t = target(cid, sid, pieceOf(cid, aid), id);
  if (t.six) return writeSix(cid, sid, aid, t, sixNow(t.six, t.state) === value ? 0 : value);
  const same = (t.state.exact || t.state.level) === value && !t.state.mixed;
  writeKeys(cid, sid, aid, t.keys, same ? 0 : value, 0);
}

function writeSix(cid, sid, aid, t, key) {
  const s = key ? RubricScale.toStored(t.six, key) : { level: 0, mod: 0 };
  writeKeys(cid, sid, aid, t.keys, s.level, s.mod);
}

/** + or − tapped; the one already on is taken off. */
export function setMod(cid, aid, sid, id, mod) {
  const t = target(cid, sid, pieceOf(cid, aid), id);
  const level = t.state.exact || t.state.level;
  const next = t.state.mod === mod ? 0 : mod;
  if (t.six || !level || t.state.mixed || normalizeScoreMod(level, next) !== next) return;
  writeKeys(cid, sid, aid, t.keys, level, next, true, t.note);
}

/** A box ticked or cleared, and the level its boxes now suggest, unless the teacher picked another. */
export function setTick(cid, aid, sid, critId, checkId, on) {
  const t = target(cid, sid, pieceOf(cid, aid), critId);
  const before = getRubricCheckIds(cid, sid, aid);
  const after = Grader.setTick(cid, sid, aid, checkId, on);
  const now = t.six ? sixNow(t.six, t.state) : t.state.level;
  const next = RubricChecks.levelAfterTick(t.crit, now, before, after);
  if (next === now) return;
  if (t.six) writeSix(cid, sid, aid, t, next);
  else writeKeys(cid, sid, aid, t.keys, next, 0);
}

const lastKey = (cid, critId) => 'fv-crit-last:' + cid + ':' + critId;

export function setCriterionComment(cid, aid, sid, critId, text) {
  const crit = critOf(cid, pieceOf(cid, aid), critId);
  const words = text.trim().slice(0, 500);
  if (!crit || words === (getRubricCriterionComment(cid, sid, aid, crit) || '')) return;
  Grader.setCriterionComment(cid, sid, aid, critId, words);
  if (words) localStorage.setItem(lastKey(cid, critId), words);
}

export function setOwnLine(cid, aid, sid, critId, text) {
  const crit = critOf(cid, pieceOf(cid, aid), critId);
  const words = text.trim().slice(0, 500);
  if (crit && words !== (getRubricCriterionOwn(cid, sid, aid, crit) || ''))
    Grader.setCriterionOwn(cid, sid, aid, critId, words);
}

export function setComment(cid, aid, sid, text) {
  if (text.trim() !== (getScoreComment(cid, sid, aid) || '')) Grader.setOverallComment(cid, sid, aid, text.trim());
}

/** The rubric's kept comments for a criterion, or for the whole piece, filled with the student's name, most used first. */
export function bank(cid, aid, sid, critId) {
  const a = pieceOf(cid, aid);
  const name = first(studentOf(cid, sid));
  const crit = critId ? critOf(cid, a, critId) : null;
  const used = crit ? RubricComments.uses(cid, a.rubricId, crit) : a.rubricId ? RubricComments.overallUses(cid, a.rubricId) : {};
  const kept = crit
    ? RubricComments.all(crit).map(c => ({ text: c.text, level: c.level, uses: used[c.level + '|' + c.text] || 0 }))
    : ((getRubricById(cid, a.rubricId) || {}).overallComments || []).map(t => ({ text: t, level: 0, uses: used[t] || 0 }));
  const six = crit && sixOf(rubricOf(cid, a));
  return kept
    .sort((x, y) => y.uses - x.uses)
    .map(c => ({
      text: RubricComments.fill(c.text, name),
      label: crit ? (six ? RubricScale.label(six, c.level) : levelName(c.level)) + ' · ' + crit.name : 'Overall',
      tone: six ? RubricScale.tone(six, c.level) : c.level,
    }));
}

/** A level held: what it looks like for that competency, what Proficient means, and the next step. */
export async function levelSheet(cid, tid, level) {
  const tag = getTagById(cid, tid);
  if (!tag) return null;
  if (tag.bank_id)
    await Promise.all([import('../../../../shared/bank-proficiency.js'), import('../../../../shared/bank-comment.js')]);
  const l = CompetencyWording.lines(tag, level);
  return {
    title: tag.label || tag.code || '',
    level: [level, levelWord(cid, level)].filter(Boolean).join(' · '),
    tone: level,
    text: l.descriptor,
    means: l.iCans,
    next: l.next,
  };
}
