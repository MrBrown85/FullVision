// What shared/data-state.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _cache: typeof import('../../../shared/data-state.ts')._cache;
declare var _DATA_KEYS: typeof import('../../../shared/data-state.ts')._DATA_KEYS;
declare var _useSupabase: typeof import('../../../shared/data-state.ts')._useSupabase;
declare var _teacherId: typeof import('../../../shared/data-state.ts')._teacherId;
declare var _initPromise: typeof import('../../../shared/data-state.ts')._initPromise;
declare var _storageFullKeys: typeof import('../../../shared/data-state.ts')._storageFullKeys;
declare var _outboxRefused: typeof import('../../../shared/data-state.ts')._outboxRefused;
declare var _supabaseDegraded: typeof import('../../../shared/data-state.ts')._supabaseDegraded;
declare var _degradedReason: typeof import('../../../shared/data-state.ts')._degradedReason;
declare var _recoveryProbeTimer: typeof import('../../../shared/data-state.ts')._recoveryProbeTimer;
declare var _recoveryProbeInFlight: typeof import('../../../shared/data-state.ts')._recoveryProbeInFlight;
declare var _BOOTSTRAP_RETRY_DELAYS_MS: typeof import('../../../shared/data-state.ts')._BOOTSTRAP_RETRY_DELAYS_MS;
declare var _RECOVERY_PROBE_INTERVAL_MS: typeof import('../../../shared/data-state.ts')._RECOVERY_PROBE_INTERVAL_MS;
declare var _pendingLocalCids: typeof import('../../../shared/data-state.ts')._pendingLocalCids;
declare var _localWrites: typeof import('../../../shared/data-state.ts')._localWrites;
declare var _REFRESH_QUIET_MS: typeof import('../../../shared/data-state.ts')._REFRESH_QUIET_MS;
declare var _markLocalWrite: typeof import('../../../shared/data-state.ts')._markLocalWrite;
declare var _localWriteCount: typeof import('../../../shared/data-state.ts')._localWriteCount;
