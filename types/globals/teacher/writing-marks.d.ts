// What teacher/writing-marks.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var WritingMarks: typeof import('../../../teacher/writing-marks.ts').WritingMarks;
