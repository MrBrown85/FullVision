// What shared/data-bulletins-queue.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _bltQueueWired: typeof import('../../../shared/data-bulletins-queue.ts')._bltQueueWired;
declare var _bltPlacing: typeof import('../../../shared/data-bulletins-queue.ts')._bltPlacing;
declare var _bltCommitting: typeof import('../../../shared/data-bulletins-queue.ts')._bltCommitting;
declare var _bltSigningOut: typeof import('../../../shared/data-bulletins-queue.ts')._bltSigningOut;
declare var _bltEntryChange: typeof import('../../../shared/data-bulletins-queue.ts')._bltEntryChange;
declare var _bltAllQueued: typeof import('../../../shared/data-bulletins-queue.ts')._bltAllQueued;
declare var _bltSweepOrphans: typeof import('../../../shared/data-bulletins-queue.ts')._bltSweepOrphans;
declare var _bltQueuedDrop: typeof import('../../../shared/data-bulletins-queue.ts')._bltQueuedDrop;
declare var _bltQueuedPost: typeof import('../../../shared/data-bulletins-queue.ts')._bltQueuedPost;
declare var _bltQueuedSeenAll: typeof import('../../../shared/data-bulletins-queue.ts')._bltQueuedSeenAll;
declare var _bltQueuedView: typeof import('../../../shared/data-bulletins-queue.ts')._bltQueuedView;
declare var _bltQueuedEvent: typeof import('../../../shared/data-bulletins-queue.ts')._bltQueuedEvent;
declare var bulletinTakeBackState: typeof import('../../../shared/data-bulletins-queue.ts').bulletinTakeBackState;
declare var _bltQueuedTakeBack: typeof import('../../../shared/data-bulletins-queue.ts')._bltQueuedTakeBack;
declare var getBulletinWaitingPicture: typeof import('../../../shared/data-bulletins-queue.ts').getBulletinWaitingPicture;
declare var releaseBulletinWaitingPictures: typeof import('../../../shared/data-bulletins-queue.ts').releaseBulletinWaitingPictures;
declare var resumeBulletinUploads: typeof import('../../../shared/data-bulletins-queue.ts').resumeBulletinUploads;
