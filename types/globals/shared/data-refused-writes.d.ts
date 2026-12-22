// What shared/data-refused-writes.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _baselineUndo: typeof import('../../../shared/data-refused-writes.ts')._baselineUndo;
declare var _dismissOverriddenScoreWrites: typeof import('../../../shared/data-refused-writes.ts')._dismissOverriddenScoreWrites;
declare var _dismissOverriddenStatusWrites: typeof import('../../../shared/data-refused-writes.ts')._dismissOverriddenStatusWrites;
declare var _writeRefusals: typeof import('../../../shared/data-refused-writes.ts')._writeRefusals;
declare var _onWriteRefused: typeof import('../../../shared/data-refused-writes.ts')._onWriteRefused;
