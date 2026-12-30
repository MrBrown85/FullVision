// What shared/data-report-notes.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _withOwnLine: typeof import('../../../shared/data-report-notes.ts')._withOwnLine;
declare var _rubricCriterionNoteFor: typeof import('../../../shared/data-report-notes.ts')._rubricCriterionNoteFor;
declare var _rubricCriterionCommentFor: typeof import('../../../shared/data-report-notes.ts')._rubricCriterionCommentFor;
declare var getRubricCriterionComment: typeof import('../../../shared/data-report-notes.ts').getRubricCriterionComment;
declare var getRubricCriterionBeyond: typeof import('../../../shared/data-report-notes.ts').getRubricCriterionBeyond;
declare var getRubricCriterionOwn: typeof import('../../../shared/data-report-notes.ts').getRubricCriterionOwn;
declare var _saveRubricCriterionNote: typeof import('../../../shared/data-report-notes.ts')._saveRubricCriterionNote;
declare var saveRubricCriterionOwn: typeof import('../../../shared/data-report-notes.ts').saveRubricCriterionOwn;
declare var getTagComment: typeof import('../../../shared/data-report-notes.ts').getTagComment;
declare var getScoreComment: typeof import('../../../shared/data-report-notes.ts').getScoreComment;
declare var getScoreReportNote: typeof import('../../../shared/data-report-notes.ts').getScoreReportNote;
declare var saveScoreReportNote: typeof import('../../../shared/data-report-notes.ts').saveScoreReportNote;
declare var clearScoreEntries: typeof import('../../../shared/data-report-notes.ts').clearScoreEntries;
declare var persistScoreDiffToCanonical: typeof import('../../../shared/data-report-notes.ts').persistScoreDiffToCanonical;
declare var upsertCellScore: typeof import('../../../shared/data-report-notes.ts').upsertCellScore;
declare var clearScore: typeof import('../../../shared/data-report-notes.ts').clearScore;
