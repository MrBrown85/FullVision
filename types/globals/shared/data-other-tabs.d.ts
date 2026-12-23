// What shared/data-other-tabs.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _initCrossTab: typeof import('../../../shared/data-other-tabs.ts')._initCrossTab;
declare var _broadcastChange: typeof import('../../../shared/data-other-tabs.ts')._broadcastChange;
declare var _applyingRemoteRekey: typeof import('../../../shared/data-other-tabs.ts')._applyingRemoteRekey;
declare var _applyRemoteRekey: typeof import('../../../shared/data-other-tabs.ts')._applyRemoteRekey;
