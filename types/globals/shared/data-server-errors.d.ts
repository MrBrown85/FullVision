// What shared/data-server-errors.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _isMissingRpcError: typeof import('../../../shared/data-server-errors.ts')._isMissingRpcError;
declare var _reportMissingRpc: typeof import('../../../shared/data-server-errors.ts')._reportMissingRpc;
