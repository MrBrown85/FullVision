/* The sentences written for a course's own competencies. */
import { isProficient } from '../../layer/grades/scale.ts';
import { _byId } from './lookups.ts';
import { _pieceSkill, stepSkillOf, tentSkillOf } from './pieces.ts';
import { isSensitive, setEntry } from './skills.ts';
import { nextSkillOf, nextStepOf, STRONGEST_PIECES, strengthSkills } from './strengths.ts';
import { tenths, word } from './words.ts';

/* Every value a bank sentence can ask for, from the facts and the
   teacher's picks { habits, focus, ican }. An empty value means the
   sentences that need it are not offered. */
/* The course-set sentences for one student's competencies (Colin, Nov
   4): for each competency from a course set (not a sensitive one), its
   two strength sentences while it is at Proficient or above, its next-step
   sentence at the level it is at now, and its home line. Each needs its
   own slot (sets_, setn_, seth_ and the competency id), which the context
   fills with the set's key (and the level for a next step), so verify()
   proves the competency, its set and its level. Generate drafts only the
   ones for the competency the comment names (`browse` false): the
   strength for the strength's competency (setStrengthCompOf), the next
   step for the settled next step's, the home line for the next step's;
   Browse Sentences offers every one under its competency's name. */
const SET_NEXT: Record<string, string> = {
  Emerging: 'Developing',
  Developing: 'Developing',
  Proficient: 'Proficient',
  Extending: 'Extending',
};

export function _setLevel(c: CbComp) {
  return SET_NEXT[word(c.level)] || '';
}

/** @type {(f: CbFacts) => CbComp | null} */
function setStrengthCompOf(f: CbFacts): CbComp | null {
  const ok = function (c: CbComp | null | undefined) {
    return !!c && !!c.bankId && !!setEntry(c.bankId) && !isSensitive(c) && isProficient(c.level);
  };
  const first = strengthSkills(f)[0];
  if (first && ok(first.comp)) return first.comp;
  // Else the highest competency at Proficient or above, on the pieces a
  // strength needs (Colin, 2026-12-31: one lab had become "over weeks"),
  // that is not the next step's or the one the best piece shows (its sentences say what
  // it looks like in the work, whatever its phrase's length).
  const step = nextStepOf(f.comps) || (tentSkillOf(f) || {}).comp;
  const piece = _pieceSkill(f);
  let pick = null as CbComp | null;
  (f.comps || []).forEach(function (c: CbComp) {
    if (!ok(c) || (c.scores || []).length < STRONGEST_PIECES || c === step || (piece && piece.comp === c)) return;
    if (!pick || tenths(c.level) > tenths(pick.level)) pick = c;
  });
  return pick;
}

export function setSentencesFor(f: CbFacts) {
  const out: CbSentence[] = [];
  const strong = setStrengthCompOf(f);
  const next = nextSkillOf(f);
  const step = stepSkillOf(f);
  (f.comps || []).forEach(function (c) {
    const e = c.bankId ? setEntry(c.bankId) : null;
    if (!e || !(c.level > 0)) return;
    const tag = String(c.id);
    // A sensitive set's sentences are Browse only, and it has no home
    // line (Colin, Nov 4).
    const only = e.sensitive;
    const label = String(c.name || '');
    if (isProficient(c.level))
      e.strength.forEach(function (t, i) {
        out.push({
          id: 'set:' + tag + ':s' + i,
          part: 'now',
          group: 'Overall',
          text: t,
          needs: ['sets_' + tag],
          claims: ['setStrength'],
          setCase: 'comp:' + label,
          setComp: label,
          specific: 1,
          browse: only || !strong || strong !== c,
          src: 'set ' + (e as { key: string }).key,
        });
      });
    const lv = _setLevel(c);
    if (lv && e.next[lv])
      out.push({
        id: 'set:' + tag + ':n',
        part: 'go',
        group: 'Next Step',
        text: e.next[lv],
        needs: ['setn_' + tag],
        claims: ['setNext'],
        setCase: 'comp:' + label,
        setComp: label,
        browse: only || !next || next.comp !== c,
        src: 'set ' + e.key,
      });
    if (e.home && !only)
      out.push({
        id: 'set:' + tag + ':h',
        part: 'how',
        group: 'For the Family',
        text: e.home,
        needs: ['seth_' + tag],
        claims: ['setHome'],
        setCase: 'comp:' + label + ':home',
        setComp: label + ' · For the Family',
        specific: 1,
        browse: !step || step.comp !== c,
        src: 'set ' + e.key,
      });
  });
  return out;
}

/* A saved course-set sentence by its id ("set:<competency id>:s0"), for a
   comment whose student no longer has it among their own: the same slot
   and claim, so verify() says what changed. null when the set file has
   not loaded or the competency has no set. */
export function setSentenceById(f: CbFacts, id: string) {
  const m = String(id || '').match(/^set:(.+):(s0|s1|n|h)$/);
  if (!m) return null;
  const c = _byId((f && f.comps) || [], m[1]);
  const e = c && c.bankId ? setEntry(c.bankId) : null;
  if (!e) return null;
  const kind = m[2].charAt(0);
  const text =
    kind === 's' ? e.strength[Number(m[2].charAt(1))] : kind === 'n' ? e.next[_setLevel(c as CbComp)] : e.home;
  const slot = (kind === 's' ? 'sets_' : kind === 'n' ? 'setn_' : 'seth_') + (c as CbComp).id;
  return {
    id: id,
    part: kind === 's' ? 'now' : kind === 'n' ? 'go' : 'how',
    group: kind === 's' ? 'Overall' : kind === 'n' ? 'Next Step' : 'For the Family',
    text: text || '',
    needs: [slot],
    claims: [kind === 's' ? 'setStrength' : kind === 'n' ? 'setNext' : 'setHome'],
    browse: true,
  };
}
