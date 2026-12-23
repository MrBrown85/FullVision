// What shared/data-created.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _onCreateLanded: typeof import('../../../shared/data-created.ts')._onCreateLanded;
declare var _onCreateAbandoned: typeof import('../../../shared/data-created.ts')._onCreateAbandoned;
declare var _onOutboxEvent: typeof import('../../../shared/data-created.ts')._onOutboxEvent;
declare var _prunePendingCreates: typeof import('../../../shared/data-created.ts')._prunePendingCreates;
declare var _registerLocalRows: typeof import('../../../shared/data-created.ts')._registerLocalRows;
