// What shared/data-sync-status.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var getSaveProblem: typeof import('../../../shared/data-sync-status.ts').getSaveProblem;
declare var _syncStatus: typeof import('../../../shared/data-sync-status.ts')._syncStatus;
declare var _pendingSyncs: typeof import('../../../shared/data-sync-status.ts')._pendingSyncs;
declare var _lastSyncedAt: typeof import('../../../shared/data-sync-status.ts')._lastSyncedAt;
declare var getSyncStatus: typeof import('../../../shared/data-sync-status.ts').getSyncStatus;
declare var getLastSyncedAt: typeof import('../../../shared/data-sync-status.ts').getLastSyncedAt;
declare var waitForPendingSyncs: typeof import('../../../shared/data-sync-status.ts').waitForPendingSyncs;
declare var _trackPendingSync: typeof import('../../../shared/data-sync-status.ts')._trackPendingSync;
declare var _trackWriteSync: typeof import('../../../shared/data-sync-status.ts')._trackWriteSync;
declare var _withTimeout: typeof import('../../../shared/data-sync-status.ts')._withTimeout;
declare var _updateSyncIndicator: typeof import('../../../shared/data-sync-status.ts')._updateSyncIndicator;
declare var retryFromSyncDot: typeof import('../../../shared/data-sync-status.ts').retryFromSyncDot;
declare var isSupabaseDegraded: typeof import('../../../shared/data-sync-status.ts').isSupabaseDegraded;
