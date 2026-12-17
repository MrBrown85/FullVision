// What shared/data-writing-comments.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var getWritingComments: typeof import('../../../shared/data-writing-comments.js').getWritingComments;
declare var saveWritingComments: typeof import('../../../shared/data-writing-comments.js').saveWritingComments;
declare var writingCommentsWaiting: typeof import('../../../shared/data-writing-comments.js').writingCommentsWaiting;
declare var writingCommented: typeof import('../../../shared/data-writing-comments.js').writingCommented;
declare var giveWritingComments: typeof import('../../../shared/data-writing-comments.js').giveWritingComments;
