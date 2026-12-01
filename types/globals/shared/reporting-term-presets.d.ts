// What shared/reporting-term-presets.js sets for other files to use, as the type check sees it.
// shared/reporting-term-presets.js (not checked yet): the school whose preset
// a class's terms come from, or null.
declare function reportingTermsSchoolMatch(terms: unknown): {
  school: { id: string; terms: { label?: string; starts_on: string; ends_on: string; report?: string }[] };
} | null;
// The same file's other members, as teacher/cm-terms.js uses them.
declare var REPORTING_TERM_PRESETS: { schoolYear: string; defaultSchool: string };
declare function reportingTermSchools(): { id: string; name: string; assumed: unknown; notes: string }[];
declare function reportingTermPreset(
  schoolId: string | null,
  date?: string,
): { ordinal: number; label: string; starts_on: string; ends_on: string }[] | null;
declare function reportingTermReportNames(terms: unknown): string[] | null;
