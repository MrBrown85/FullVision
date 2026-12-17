// @ts-check
/* shared/reporting-term-presets.js — BC secondary schools' reporting
   periods, offered as one-click presets in Class Settings
   (docs/DECISIONS.md, "Reporting periods"). Schools are grouped by
   district: Surrey (SD36) and Campbell River (SD72). Grandview Heights is
   the default.

   Surrey: every date comes from the school's published calendar on
   surreyschools.ca (read 2026-10-17) or the district's 2026-27 calendar.
   The rule for turning report dates into terms, for a semester school:

     Term 1  first day of school → the day the Term 1 report is published
     Term 2  the next day → the last day of Semester 1 (completion days included)
     Term 3  the first day of Semester 2 → the day the Term 3 report is published
     Term 4  the next day → the last student day, or the final report date

   Where a school has not published its semester turnaround, the district-wide
   Monday, Feb 1, 2027 is used and `assumed` says so. Terms are consecutive:
   Term 3 starts the day after Term 2 ends, so the weekend before Semester 2
   belongs to Term 3 and no date falls outside every term. Schools with no
   published report dates are not listed; a teacher there picks a generic
   preset or types dates.

   To refresh Surrey for a new school year: each school site serves an iCal
   feed of its "Report Cards" category at
   https://www.surreyschools.ca/<site>/_ci/calendar/subscription/YWzv
   and the whole calendar at the same path with the all-categories id.

   Campbell River: dates come from each school's calendar on sd72.bc.ca and
   the district's 2026-27 calendar (read 2026-12-04). Neither secondary
   school has published 2026-27 report dates, so terms follow the school's
   own term and semester dates, consecutive as above. Timberline runs four
   terms; Carihi publishes only its semesters, so it has two terms, one per
   semester, and `semesterTwoTerm` says Term 2 starts Semester 2. To refresh:
   open https://www.sd72.bc.ca/<carihi|timberline>/calendar and POST the
   calendar's own Search query (EventsAdvancedSerach) to the address in
   `_ciCalOptions.calendarSvc`, with the page's `_ci.siteId`.

   `report` names the report that closes a term, in the school's own words
   and month ("Nov report card", "Apr learning update"). The Term
   Questionnaire's report picker shows it when a class uses that school's
   terms. A term with no published report has none. */

/** @typedef {{ ordinal?: number | string, starts_on?: string, ends_on?: string }} ReportingTermRow */

export var REPORTING_TERM_PRESETS = {
  schoolYear: '2026-2027',
  defaultSchool: 'grandviewheights',
  // In menu order. `termRule` is the line under a class's terms when they
  // are one of the district's schools' dates.
  districts: [
    {
      id: 'surrey',
      name: 'Surrey',
      firstDay: '2026-09-08', // District calendar: "Sept. 8, 2026 Schools open"
      lastDay: '2027-06-24', // District calendar: "June 25, 2027 Administrative day/schools close"
      termRule: 'Each term ends the day its report is published.',
    },
    {
      id: 'campbellriver',
      name: 'Campbell River',
      firstDay: '2026-09-09', // District calendar: "Sept 9 Schools open"
      lastDay: '2027-06-29', // School calendars: "Last Day of School"; June 30 is an administrative day
      termRule: 'Each term ends where the school’s next term or semester begins.',
    },
  ],
  schools: [
    {
      id: 'grandviewheights',
      district: 'surrey',
      name: 'Grandview Heights Secondary',
      terms: [
        { label: 'Term 1', starts_on: '2026-09-08', ends_on: '2026-11-27', report: 'Nov Report Card' },
        { label: 'Term 2', starts_on: '2026-11-28', ends_on: '2027-01-26', report: 'Feb Report Card' },
        { label: 'Term 3', starts_on: '2027-01-27', ends_on: '2027-04-23', report: 'Apr Report Card' },
        { label: 'Term 4', starts_on: '2027-04-24', ends_on: '2027-06-24', report: 'Jun Report Card' },
      ],
      notes: 'Report cards Nov 27, Feb 5, Apr 23, Jun 24. Semester completion Jan 25-26; Semester 2 begins Jan 27.',
    },
    {
      id: 'earlmarriott',
      district: 'surrey',
      name: 'Earl Marriott Secondary',
      terms: [
        { label: 'Term 1', starts_on: '2026-09-08', ends_on: '2026-11-19', report: 'Nov Learning Update' },
        { label: 'Term 2', starts_on: '2026-11-20', ends_on: '2027-01-29' },
        { label: 'Term 3', starts_on: '2027-01-30', ends_on: '2027-04-22', report: 'Apr Learning Update' },
        { label: 'Term 4', starts_on: '2027-04-23', ends_on: '2027-06-24', report: 'Jun Learning Update' },
      ],
      notes:
        'Learning updates Nov 19, Apr 22, Jun 24. Last day of Semester 1 classes Jan 27, completion Jan 28-29, Semester 2 begins Feb 1.',
    },
    {
      id: 'envercreek',
      district: 'surrey',
      name: 'Enver Creek Secondary',
      terms: [
        { label: 'Term 1', starts_on: '2026-09-08', ends_on: '2026-11-18', report: 'Nov Mid-Term Marks' },
        { label: 'Term 2', starts_on: '2026-11-19', ends_on: '2027-01-29', report: 'Feb Semester 1 Final Marks' },
        { label: 'Term 3', starts_on: '2027-01-30', ends_on: '2027-04-14', report: 'Apr Report Card' },
        { label: 'Term 4', starts_on: '2027-04-15', ends_on: '2027-06-24' },
      ],
      notes:
        'Mid-term marks Nov 18, Semester 1 final marks Feb 3, report cards Apr 14. Completion Jan 28-29, Semester 2 begins Feb 1. No final report date published; the district last day is used.',
    },
    {
      id: 'frankhurt',
      district: 'surrey',
      name: 'Frank Hurt Secondary',
      assumed: 'semester turnaround',
      terms: [
        { label: 'Term 1', starts_on: '2026-09-08', ends_on: '2026-11-19', report: 'Nov Report Card' },
        { label: 'Term 2', starts_on: '2026-11-20', ends_on: '2027-01-29', report: 'Feb Report Card' },
        { label: 'Term 3', starts_on: '2027-01-30', ends_on: '2027-04-29', report: 'Apr Report Card' },
        { label: 'Term 4', starts_on: '2027-04-30', ends_on: '2027-06-25', report: 'Jun Report Card' },
      ],
      notes: 'Report cards Nov 19, Feb 4, Apr 29, Jun 25. Semester turnaround not published; Feb 1 assumed.',
    },
    {
      id: 'fraserheights',
      district: 'surrey',
      name: 'Fraser Heights Secondary',
      terms: [
        { label: 'Term 1', starts_on: '2026-09-08', ends_on: '2026-11-23', report: 'Nov Learning Update' },
        { label: 'Term 2', starts_on: '2026-11-24', ends_on: '2027-01-29', report: 'Feb Learning Update' },
        { label: 'Term 3', starts_on: '2027-01-30', ends_on: '2027-04-26', report: 'Apr Learning Update' },
        { label: 'Term 4', starts_on: '2027-04-27', ends_on: '2027-06-25', report: 'Jun Learning Update' },
      ],
      notes: 'Learning updates posted Nov 23, Feb 8, Apr 26, Jun 25. Start of Semester 2 Feb 1.',
    },
    {
      id: 'guildfordpark',
      district: 'surrey',
      name: 'Guildford Park Secondary',
      assumed: 'semester turnaround',
      terms: [
        { label: 'Term 1', starts_on: '2026-09-08', ends_on: '2026-11-06', report: 'Nov Report Card' },
        { label: 'Term 2', starts_on: '2026-11-07', ends_on: '2027-01-29', report: 'Feb Report Card' },
        { label: 'Term 3', starts_on: '2027-01-30', ends_on: '2027-04-16', report: 'Apr Report Card' },
        { label: 'Term 4', starts_on: '2027-04-17', ends_on: '2027-06-25', report: 'Jun Report Card' },
      ],
      notes: 'Report cards Nov 6, Feb 4, Apr 16, Jun 25. Semester turnaround not published; Feb 1 assumed.',
    },
    {
      id: 'panoramaridge',
      district: 'surrey',
      name: 'Panorama Ridge Secondary',
      assumed: 'semester turnaround',
      terms: [
        { label: 'Term 1', starts_on: '2026-09-08', ends_on: '2026-11-20', report: 'Nov Semester 1 Mid-Term Report' },
        { label: 'Term 2', starts_on: '2026-11-21', ends_on: '2027-01-29', report: 'Feb Semester 1 Report' },
        { label: 'Term 3', starts_on: '2027-01-30', ends_on: '2027-04-23', report: 'Apr Semester 2 Mid-Term Report' },
        { label: 'Term 4', starts_on: '2027-04-24', ends_on: '2027-06-25', report: 'Jun Final Report' },
      ],
      notes:
        'Semester 1 mid-term report Nov 20, Semester 1 report Feb 8, Semester 2 mid-term Apr 23, final Jun 25. Semester turnaround not published; Feb 1 assumed.',
    },
    {
      id: 'salish',
      district: 'surrey',
      name: 'Salish Secondary',
      terms: [
        { label: 'Term 1', starts_on: '2026-09-08', ends_on: '2026-11-17', report: 'Nov Learning Update' },
        { label: 'Term 2', starts_on: '2026-11-18', ends_on: '2027-01-29', report: 'Feb Learning Update' },
        { label: 'Term 3', starts_on: '2027-01-30', ends_on: '2027-04-20', report: 'Apr Learning Update' },
        { label: 'Term 4', starts_on: '2027-04-21', ends_on: '2027-06-25', report: 'Jun Semester 2 Summary' },
      ],
      notes:
        'Learning updates Nov 17, Feb 5, Apr 20; Semester 2 summary Jun 25. Last day of Semester 1 Jan 27, completion Jan 28-29, Semester 2 starts Feb 1.',
    },
    {
      id: 'sullivanheights',
      district: 'surrey',
      name: 'Sullivan Heights Secondary',
      assumed: 'semester turnaround',
      terms: [
        { label: 'Term 1', starts_on: '2026-09-08', ends_on: '2026-11-18', report: 'Nov Learning Update' },
        { label: 'Term 2', starts_on: '2026-11-19', ends_on: '2027-01-29', report: 'Feb Learning Update' },
        { label: 'Term 3', starts_on: '2027-01-30', ends_on: '2027-04-23', report: 'Apr Learning Update' },
        { label: 'Term 4', starts_on: '2027-04-24', ends_on: '2027-06-24', report: 'Jun Learning Update' },
      ],
      notes: 'Learning updates Nov 18, Feb 3, Apr 23, Jun 24. Semester turnaround not published; Feb 1 assumed.',
    },
    {
      id: 'carihi',
      district: 'campbellriver',
      name: 'Carihi Secondary',
      semesterTwoTerm: 2,
      terms: [
        { label: 'Term 1', starts_on: '2026-09-09', ends_on: '2027-01-29' },
        { label: 'Term 2', starts_on: '2027-01-30', ends_on: '2027-06-29' },
      ],
      notes:
        'Semester 1 classes end Jan 27, assessment focus days Jan 28-29, Semester 2 starts Feb 1. Semester 2 classes end Jun 24, last day Jun 29. No term or report dates published, so each semester is one term.',
    },
    {
      id: 'timberline',
      district: 'campbellriver',
      name: 'Timberline Secondary',
      terms: [
        { label: 'Term 1', starts_on: '2026-09-09', ends_on: '2026-11-13' },
        { label: 'Term 2', starts_on: '2026-11-14', ends_on: '2027-01-29' },
        { label: 'Term 3', starts_on: '2027-01-30', ends_on: '2027-04-16' },
        { label: 'Term 4', starts_on: '2027-04-17', ends_on: '2027-06-29' },
      ],
      notes:
        'Term 2 starts Nov 16, Term 3 Feb 1, Term 4 Apr 19; last day Jun 29. No report dates published; each term ends the school day before the next term starts.',
    },
  ],
};

/** The school year a date falls in, as 'YYYY-YYYY'. August and later start a new year.
 * @param {unknown} date */
export function reportingSchoolYear(date) {
  var d = String(date || '');
  var y = parseInt(d.slice(0, 4), 10);
  var m = parseInt(d.slice(5, 7), 10);
  if (!y || !m) return null;
  var start = m >= 8 ? y : y - 1;
  return start + '-' + (start + 1);
}

/** A district of the presets by id, or null.
 * @param {string} id */
export function reportingTermDistrict(id) {
  return (
    REPORTING_TERM_PRESETS.districts.find(function (d) {
      return d.id === id;
    }) || null
  );
}

/** The schools with published presets for the preset school year: by
 * district in menu order, the default first in its district, then by name. */
export function reportingTermSchools() {
  var def = REPORTING_TERM_PRESETS.defaultSchool;
  const order = REPORTING_TERM_PRESETS.districts.map(function (d) {
    return d.id;
  });
  return REPORTING_TERM_PRESETS.schools
    .slice()
    .sort(function (a, b) {
      const da = order.indexOf(a.district);
      const db = order.indexOf(b.district);
      if (da !== db) return da - db;
      if (a.id === def) return -1;
      if (b.id === def) return 1;
      return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
    })
    .map(function (s) {
      const d = reportingTermDistrict(s.district);
      return {
        id: s.id,
        name: s.name,
        district: s.district,
        districtName: d ? d.name : '',
        assumed: s.assumed || null,
        notes: s.notes || '',
      };
    });
}

/** The schools in menu groups, one per district: { label: 'Surrey Schools', schools }. */
export function reportingTermSchoolGroups() {
  const schools = reportingTermSchools();
  return REPORTING_TERM_PRESETS.districts
    .map(function (d) {
      return {
        label: d.name + ' Schools',
        schools: schools.filter(function (s) {
          return s.district === d.id;
        }),
      };
    })
    .filter(function (g) {
      return g.schools.length > 0;
    });
}

/** A school's terms as editor rows (ordinals 1..n), or null when the school
 * is unknown or the presets are for a different school year than `date`
 * (default today) falls in.
 * @param {string | null | undefined} schoolId
 * @param {string} [date] */
export function reportingTermPreset(schoolId, date) {
  // Today on this device (BC), not UTC's: UTC is tomorrow from 5 p.m.
  var year = reportingSchoolYear(date || new Date().toLocaleDateString('en-CA'));
  if (year && year !== REPORTING_TERM_PRESETS.schoolYear) return null;
  var school = REPORTING_TERM_PRESETS.schools.find(function (s) {
    return s.id === (schoolId || REPORTING_TERM_PRESETS.defaultSchool);
  });
  if (!school) return null;
  return school.terms.map(function (t, i) {
    return { ordinal: i + 1, label: t.label, starts_on: t.starts_on, ends_on: t.ends_on };
  });
}

/** The school whose preset a class's terms come from: every term matches the
 * school's term with the same number (Term 3 is the school's third term), so
 * a semester class carrying only Terms 3 and 4 still matches. Null when the
 * terms match no school.
 * @param {ReportingTermRow[] | null | undefined} terms */
export function reportingTermsSchoolMatch(terms) {
  if (!Array.isArray(terms) || !terms.length) return null;
  var school = REPORTING_TERM_PRESETS.schools.find(function (s) {
    return terms.every(function (t) {
      var st = s.terms[Number(t.ordinal) - 1];
      return !!st && st.starts_on === t.starts_on && st.ends_on === t.ends_on;
    });
  });
  if (!school) return null;
  // The school's Semester 2 term: Term 3, or Term 2 for a school with one term per semester.
  const sem2 = school.terms[(school.semesterTwoTerm || 3) - 1];
  return {
    school: school,
    district: reportingTermDistrict(school.district),
    semesterTwoStart: sem2 ? sem2.starts_on : null,
  };
}

/** The report name for each of a class's terms when they are a school's
 * preset terms (all of them, or one semester's), else null. Entries are ''
 * for a term with no published report.
 * @param {ReportingTermRow[]} terms */
export function reportingTermReportNames(terms) {
  var match = reportingTermsSchoolMatch(terms);
  if (!match) return null;
  return terms.map(function (t) {
    return (
      /** @type {{ school: { terms: { report?: string }[] } }} */ (match).school.terms[Number(t.ordinal) - 1].report ||
      ''
    );
  });
}

if (typeof window !== 'undefined') {
  window.REPORTING_TERM_PRESETS = REPORTING_TERM_PRESETS;
  window.reportingSchoolYear = reportingSchoolYear;
  window.reportingTermDistrict = reportingTermDistrict;
  window.reportingTermSchools = reportingTermSchools;
  window.reportingTermSchoolGroups = reportingTermSchoolGroups;
  window.reportingTermPreset = reportingTermPreset;
  window.reportingTermReportNames = reportingTermReportNames;
  window.reportingTermsSchoolMatch = reportingTermsSchoolMatch;
}
