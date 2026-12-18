// What shared/dead-leftovers.ts sets for other files to use through its bridge, as the type check sees it:
// each name has its own module's type.
declare var DeadLeftovers: typeof import('../../../shared/dead-leftovers.ts').DeadLeftovers;
