// What shared/data-bulletins-queue.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _bltQueuedPost: typeof import('../../../shared/data-bulletins-queue.ts')._bltQueuedPost;
declare var _bltQueuedSeenAll: typeof import('../../../shared/data-bulletins-queue.ts')._bltQueuedSeenAll;
declare var _bltQueuedView: typeof import('../../../shared/data-bulletins-queue.ts')._bltQueuedView;
declare var _bltQueuedEvent: typeof import('../../../shared/data-bulletins-queue.ts')._bltQueuedEvent;
declare var _bltQueuedTakeBack: typeof import('../../../shared/data-bulletins-queue.ts')._bltQueuedTakeBack;
