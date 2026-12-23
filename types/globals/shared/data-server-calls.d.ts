// What shared/data-server-calls.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _callRpcWithAuthGuard: typeof import('../../../shared/data-server-calls.ts')._callRpcWithAuthGuard;
declare var _writesEnabled: typeof import('../../../shared/data-server-calls.ts')._writesEnabled;
declare var _isDemoSession: typeof import('../../../shared/data-server-calls.ts')._isDemoSession;
declare var _outboxConfigured: typeof import('../../../shared/data-server-calls.ts')._outboxConfigured;
declare var _outbox: typeof import('../../../shared/data-server-calls.ts')._outbox;
declare var _writeRpc: typeof import('../../../shared/data-server-calls.ts')._writeRpc;
declare var _rpcOrNoop: typeof import('../../../shared/data-server-calls.ts')._rpcOrNoop;
declare var submitSupportReport: typeof import('../../../shared/data-server-calls.ts').submitSupportReport;
