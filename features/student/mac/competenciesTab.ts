// The Competencies tab with what is in the rows that are open, in one answer.
import type { AssessmentId, ClassId, CompetencyId, ObservationId, RowId, StudentId } from '../../../data-api/ids.ts';
import type { ObservationType } from '../../../data-api/observations.ts';
import type { LevelByHand } from '../../../data-api/setLevel.ts';
import type { CompetenciesTab, CompetencySort } from '../model/competencies.ts';
import { readCompetenciesTab } from '../model/competencies.ts';
import type { NoteLine, ScoreLine, TypeBar } from '../model/evidence.ts';
import { readCompetencyInside } from '../model/evidence.ts';

/** A score, or an observation. What the other kind has is null here, or ''. */
interface EvidenceLine {
  readonly key: string;
  readonly isNote: boolean;
  /** "Lab 3 · Analysis", or the observation's type. */
  readonly title: string;
  readonly day: string;
  readonly assessmentId: AssessmentId | null;
  readonly score: string;
  readonly level: number;
  readonly noteId: ObservationId | null;
  readonly type: ObservationType | null;
  readonly isPrivate: boolean;
  /** Its words wait for Show. `first` and `text` are '' then. */
  readonly isCovered: boolean;
  readonly first: string;
  readonly text: string;
}

interface OpenCompetency {
  readonly id: CompetencyId;
  readonly mapLineId: RowId | null;
  readonly nowLabel: string;
  readonly canDo: string;
  readonly next: string;
  readonly awaitsWording: boolean;
  readonly byType: readonly TypeBar[];
  readonly explained: string;
  readonly evidence: readonly EvidenceLine[];
  readonly byHand: LevelByHand;
}

interface CompetenciesOpen {
  readonly tab: CompetenciesTab;
  readonly inside: readonly OpenCompetency[];
}

const NOTHING = { score: '', level: 0, assessmentId: null, noteId: null, type: null, first: '', text: '' };

function lineOf(line: ScoreLine | NoteLine): EvidenceLine {
  if (line.kind === 'score') {
    const { key, title, day, assessmentId, score, level } = line;
    return {
      ...NOTHING,
      key,
      title,
      day,
      assessmentId,
      score,
      level,
      isNote: false,
      isPrivate: false,
      isCovered: false,
    };
  }
  const { key, id, type, typeName, isPrivate, isCovered, first, text, day } = line;
  return { ...NOTHING, key, title: typeName, day, noteId: id, type, isPrivate, isCovered, first, text, isNote: true };
}

/** `open`: the rows that are. `uncovered`: the private notes showing, by key. */
export function readCompetenciesOpen(
  classId: ClassId,
  studentId: StudentId,
  sort: CompetencySort,
  open: readonly CompetencyId[],
  uncovered: readonly string[],
  isWhole: boolean,
): CompetenciesOpen {
  const tab = readCompetenciesTab(classId, studentId, sort, isWhole ? 'whole' : '');
  const rows = tab.groups.flatMap(group => group.rows);
  return {
    tab,
    inside: open.flatMap(id => {
      const row = rows.find(each => each.id === id);
      if (!row) return [];
      const { evidence, ...inside } = readCompetencyInside(classId, studentId, id, row.word, ...uncovered);
      return { id, ...inside, evidence: evidence.map(lineOf) };
    }),
  };
}
