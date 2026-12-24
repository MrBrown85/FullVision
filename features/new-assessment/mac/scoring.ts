// How the work on the form is scored: the ways, its Factor and share, and its rubric.
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { shareOf } from '../../../data-api/categoryShare.ts';
import { readChoosable } from '../../../data-api/choosable.ts';
import type { Choosable } from '../../../data-api/choosable.ts';
import { wordsFor } from '../../../data-api/levelWording.ts';
import { readFormStart, readRubrics } from '../../../data-api/newAssessment.ts';
import { readOtherClasses } from '../../../data-api/otherClasses.ts';
import type { RubricUse, WholeRubric } from '../../../data-api/wholeRubric.ts';
import { readRubricUses } from '../../../data-api/wholeRubric.ts';
import type { AssessmentDraft } from '../model/draft.ts';
import { needsCategory, workOf } from '../model/draft.ts';
import { eachTicks } from '../model/each.ts';
import { shareWords } from '../model/factor.ts';
import type { AssessmentForm } from '../model/form.ts';
import { countOf, LABELS } from '../model/labels.ts';
import { pointsFrom } from '../model/points.ts';
import { chosenRubric, isBlankSaved, rubricMeta, withBlankKept } from '../model/rubricChosen.ts';
import { competencyRubric } from '../model/rubricEdit.ts';
import type { ScoringWay } from '../model/scoring.ts';
import { scoringWays } from '../model/scoring.ts';
import { factorTip, rubricTip } from '../model/tips.ts';
import { tipText } from './choices.ts';
import type { EditorShown } from './editor.ts';
import { editorOf } from './editor.ts';
import type { RubricLook } from './rubricLook.ts';
import { lookOf } from './rubricLook.ts';

interface SharePiece {
  readonly name: string;
  readonly isThis: boolean;
  /** From 0 to 1, for how wide to draw it. */
  readonly size: number;
}

interface RubricStartShown {
  readonly id: string;
  readonly name: string;
  /** What it does, or why it can't be used. */
  readonly about: string;
  readonly isOff: boolean;
}

interface RubricNamed {
  readonly id: string;
  readonly name: string;
}

export interface ScoringShown {
  readonly way: string;
  readonly ways: readonly ScoringWay[];
  readonly isAsLast: boolean;
  /** What a reading benchmark or Competencies does. '' for the others. */
  readonly about: string;
  readonly points: string;
  /** The common maximum it is on. '' for another. */
  readonly common: string;
  /** As typed. '' where it has none. */
  readonly factor: string;
  readonly factorTip: string;
  /** "≈ 25% of", then what of. */
  readonly share: string;
  readonly shareOf: string;
  readonly parts: readonly SharePiece[];
  /** The rubric chosen, whole. */
  readonly rubric: RubricLook | null;
  readonly rubricMeta: string;
  readonly rubricTip: string;
  /** Made here, and not saved yet: it opens on the form, and any other in a window. */
  readonly isRubricMade: boolean;
  readonly starts: readonly RubricStartShown[];
  /** Offered again while none is chosen. */
  readonly last: RubricNamed | null;
  /** The one being written on the form. */
  readonly blank: EditorShown | null;
  /** The ticked competencies' own words, while there is no rubric. */
  readonly byCompetency: RubricLook | null;
}

/** Its share of its category. A rubric being written counts already, and the foot says when it needs a category. */
function worthOf(classId: ClassId, draft: AssessmentDraft) {
  if (needsCategory(classId, draft)) return { share: '', shareOf: '', parts: [] };
  const settled = isBlankSaved(draft) ? withBlankKept(draft) : draft;
  const share = shareOf(classId, workOf(settled), chosenRubric(classId, settled));
  const words = shareWords(share);
  const own = draft.title.trim() || LABELS.thisAssessment;
  return {
    share: words.share,
    shareOf: words.of,
    parts:
      share.kind === 'share'
        ? share.parts.map(({ title, isThis, size, words: worth }) => ({
            name: `${isThis ? own : title || LABELS.untitled}: ${worth}`,
            isThis,
            size,
          }))
        : [],
  };
}

function startsOf(classId: ClassId): readonly RubricStartShown[] {
  const count = readRubrics(classId).length;
  const others = readOtherClasses(classId).length;
  const from = count ? `From this class’s ${countOf(count, 'rubric')}.` : LABELS.noRubrics;
  return [
    { id: 'blank', name: LABELS.blankRubric, about: LABELS.fromNothing, isOff: false },
    { id: 'choose', name: LABELS.chooseRubric, about: from, isOff: !count },
    { id: 'copy', name: LABELS.copyFrom, about: others ? LABELS.anyClass : LABELS.noClasses, isOff: !others },
  ];
}

/** The work besides this one on a rubric. */
export const otherUses = (classId: ClassId, rubric: WholeRubric, own: AssessmentId | undefined): readonly RubricUse[] =>
  readRubricUses(classId, rubric.id).filter(({ id }) => id !== own);

/** The ticked competencies as a rubric, each row with the teacher's words for it. */
export function competencyWords(
  { classId, draft }: AssessmentForm,
  name: string,
  isShown: boolean,
): WholeRubric | null {
  const chosen = readChoosable(classId).filter(({ id }) => draft.competencyIds.includes(id));
  if (!chosen.length) return null;
  const named = ({ code, name: short }: Choosable) => (isShown ? `${code} · ${short}` : short || code);
  return competencyRubric(
    chosen.map(one => ({ tagId: one.storedAs, name: named(one), words: wordsFor(classId, one.storedAs) })),
    name,
    isShown,
  );
}

function rubricOf(form: AssessmentForm) {
  const { classId, draft, editing } = form;
  const isRubric = draft.scoring === 'rubric';
  const chosen = isRubric ? chosenRubric(classId, draft) : null;
  const others = chosen ? otherUses(classId, chosen, editing?.id) : [];
  const isMade = chosen !== null && draft.made?.rubric.id === chosen.id;
  const last = readRubrics(classId).find(({ id }) => id === readFormStart(classId).lastRubricId);
  const blank = isRubric ? draft.blank : null;
  const ticks = eachTicks(form, blank?.now ?? null);
  const showsWords = draft.scoring === 'competencies' || (isRubric && !draft.rubricId);
  const words = showsWords ? competencyWords(form, LABELS.competencyRubric, true) : null;
  return {
    rubric: chosen && lookOf(classId, chosen, ticks),
    rubricMeta: chosen ? rubricMeta(chosen, isMade, others) : '',
    rubricTip: chosen ? tipText(rubricTip(classId, chosen, others)) : '',
    isRubricMade: isMade,
    starts: isRubric ? startsOf(classId) : [],
    last: isRubric && !chosen && last ? { id: last.id, name: last.name } : null,
    blank: blank && editorOf(classId, blank.now, ({ id }) => ticks.find(tick => tick.id === id)?.isOn ?? null),
    byCompetency: words && lookOf(classId, words, ticks),
  };
}

const ABOUT: Readonly<Record<string, string>> = { competencies: LABELS.eachScored, dibels: LABELS.aboutDibels };

export function scoringOf(form: AssessmentForm): ScoringShown {
  const { classId, draft } = form;
  const { scoring, points, factor, factorTyped } = draft;
  const common = String(pointsFrom(points) ?? '');
  const isBenchmark = scoring === 'dibels';
  return {
    way: scoring,
    ways: scoringWays(classId, scoring),
    isAsLast: draft.isAsLast,
    about: ABOUT[scoring] ?? '',
    points,
    common: ['10', '25', '50', '100'].includes(common) ? common : '',
    factor: isBenchmark ? '' : (factorTyped ?? String(factor)),
    factorTip: isBenchmark ? '' : tipText(factorTip(classId, factor)),
    ...worthOf(classId, draft),
    ...rubricOf(form),
  };
}
