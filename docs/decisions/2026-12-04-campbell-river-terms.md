# Campbell River Schools in Dates From (2026-12-04)

Colin, Dec 4 2026: "find the secondary schools schedules in Campbell River, BC, and add them to FullVision alongside the surrey schools." Adds to `DECISIONS.md`, "Reporting periods" 8.

1. **Dates From lists schools by district:** Surrey Schools, then Campbell River Schools, each its own group in the menu (`districts` in `shared/reporting-term-presets.js`). Grandview Heights stays the default.
2. **Campbell River's two public secondary schools are listed: Carihi and Timberline** (SD72; read from each school's calendar on sd72.bc.ca and the district's 2026-27 calendar on Dec 4). School runs Sep 9 to Jun 29; Jun 30 is an administrative day.
3. **Neither school has published 2026-27 report dates, so terms follow the school's own term and semester dates,** consecutive as Surrey's are (a weekend before a new term belongs to that term). Under a class's terms the line reads "Each term ends where the school’s next term or semester begins." instead of Surrey's "Each term ends the day its report is published."
4. **Timberline: four terms** from its published term starts (Term 2 Nov 16, Term 3 Feb 1, Term 4 Apr 19): Sep 9 – Nov 13, Nov 14 – Jan 29, Jan 30 – Apr 16, Apr 17 – Jun 29.
5. **Carihi: two terms, one per semester,** because it publishes only its semesters (Semester 1 classes end Jan 27, assessment days Jan 28–29, Semester 2 starts Feb 1): Sep 9 – Jan 29, Jan 30 – Jun 29. Its Term 2 starts Semester 2 (`semesterTwoTerm`), so a Semester 2 class keeps Term 2 as Report 2. A Carihi teacher who reports mid-semester adds a term with Edit Dates.

What it does not change: Surrey's schools and dates, the default school, how a report's grade is counted, or anything stored. Refresh both districts each August.
