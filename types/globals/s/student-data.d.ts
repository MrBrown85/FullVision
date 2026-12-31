declare var StudentData: typeof import('../../../s/student-data.ts').StudentData;

/** What s/student-data.ts puts on the page while its class shows My Learning, for shared/student-view.ts. */
declare function courseToday(cid: string): string;
declare function getSubjects(cid: string): SdSubject[];
declare function getGroupedSections(cid: string): {
  groups: { group: SdGroup; sections: FvSection[] }[];
  ungrouped: FvSection[];
};
declare function getCategories(cid: string): SdCategory[];
interface Window {
  /** Set by teacher-mobile/index.html. */
  __MOBILE?: boolean;
}
