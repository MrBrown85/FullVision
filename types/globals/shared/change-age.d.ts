// What shared/change-age.ts sets for other files to use through its bridge, as the type check sees it:
// each name has its own module's type.
declare var ChangeAge: typeof import('../../../shared/change-age.ts').ChangeAge;
