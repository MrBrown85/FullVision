// Shapes for the strict-typing batch 22: teacher-mobile/sweep.js, split-scan.js, add-work.js,
// teacher/add-work-tray.js, gradebook-chrome.js, dash-student-cards.js, grader-view.js,
// s/assignments.js, s/reflect.js and shared/obs-card.js.

/** A sentence starter as MObserve.quickStarters hands it out (a bank row plus its key). */
interface SweepStarter {
  key: string;
  text: string;
  sentiment: string | null;
  context?: string | null;
  dims?: string[];
}

/** What the sweep would save for the student on screen. */
interface SweepDraft {
  text: string;
  sentiment: string | null;
  context: string | null;
  dims: string[];
}

/** Options for MSweep.refresh. */
interface SweepRefreshOpts {
  scroll?: boolean;
  focusText?: boolean;
}

/** Options for MSweep.render. */
interface SweepRenderOpts {
  keep?: boolean;
}

/** A set of student ids, true for each member. */
type SweepIdMap = Record<string, boolean>;
