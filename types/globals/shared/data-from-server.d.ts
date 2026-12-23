// What shared/data-from-server.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _canonicalRosterRowsToStudents: typeof import('../../../shared/data-from-server.ts')._canonicalRosterRowsToStudents;
declare var _assessmentFromDetail: typeof import('../../../shared/data-from-server.ts')._assessmentFromDetail;
declare var _pushHydratedScore: typeof import('../../../shared/data-from-server.ts')._pushHydratedScore;
declare var _scoreEntryFromCanonical: typeof import('../../../shared/data-from-server.ts')._scoreEntryFromCanonical;
