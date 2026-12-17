// What shared/student-records-sync.ts sets for other files to use through its bridge, as the type check sees it:
// each name has its own module's type.
declare var StudentRecordsSync: typeof import('../../../shared/student-records-sync.ts').StudentRecordsSync;
