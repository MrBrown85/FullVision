// Shapes shared by teacher/cm-competency-import.js and teacher/cm-curriculum.js (strict batch L1-13). Types only.

import type { CmState } from '../../teacher/dash-class-manager.js';

/** An incoming competency: a CSV row (code, label, text, icans, folder) or a curriculum one (which also has the rest). */
export interface CmCand {
  code: string;
  label: string;
  text: string;
  icans: string[];
  folder: string;
  source_text?: string;
  bank_id?: string;
  section?: FvSection;
  subject?: FvSubject;
}

/** What opens the review: where the competencies came from. */
export interface CmReviewOpts {
  kind: string;
  fileName?: string;
  tags?: string[];
}

/** The review's pairing of incoming competencies (by index) with class sections (by index). */
export interface CmPairing {
  pairs: Record<string, number>;
  used: Record<string, boolean>;
}

/** What the crosswalk says: section index to replacing candidate indexes, exact rows, and wording matches. */
export interface CmCrosswalkPairs {
  by: Record<string, number[]>;
  exact: Record<string, boolean>;
  match: Record<string, number>;
}

/** One way to match an incoming competency to a section: the key of each side. */
export interface CmMatchKey {
  cand: (c: CmCand) => string;
  sec: (s: FvSection) => string[];
}

export interface CmAddItem {
  cand: CmCand;
  removed: FvSection | null;
  on: boolean;
}
export interface CmChangedItem {
  sec: FvSection;
  cand: CmCand;
  pick: string;
}
export interface CmReplacedItem {
  sec: FvSection;
  cands: CmCand[];
  pick: string;
}
export interface CmFillItem {
  sec: FvSection;
  cand: CmCand;
}
export interface CmOnlyMineItem {
  sec: FvSection;
  pick: string;
}
export interface CmSameItem {
  sec: FvSection;
}

/** The review the teacher is looking at (state.cmCompReview). */
export interface CmReview {
  cid: string;
  kind: string;
  fileName: string;
  tags: string[];
  add: CmAddItem[];
  changed: CmChangedItem[];
  replaced: CmReplacedItem[];
  fill: CmFillItem[];
  onlyMine: CmOnlyMineItem[];
  same: CmSameItem[];
  showSame: boolean;
  cands?: CmCand[];
  opts?: CmReviewOpts;
}

/** The class manager's state, with the review typed. */
export type CmReviewState = Omit<CmState, 'cmCompReview'> & { cmCompReview: CmReview | null };
