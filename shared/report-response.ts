// @ts-check
/* report-response.js — the Parent / Guardian Response: how it prints and
   where (DECISIONS, "The Parent / Guardian Response's place and options",
   2026-11-27).

   Place: Bottom docks it at the foot of the report's last side, as
   it always printed; After Part Above prints it straight after the part
   above it, and it moves in One Report's panel like any part. Either way it
   is one piece. Its options add the student's name beside its heading, a
   dashed cut line over it and a return-by date in its instruction; Comment
   Lines (the form engine's) sets its comments box.

   report-blocks.js draws it through html() with the class's wording;
   report-one.js reads OPTIONS, docks() and dock(); the panel reads
   where(). Loaded with report-blocks.js, before report-one.js. */
import { esc } from './html.ts';

export const ReportResponse = (function () {
  'use strict';

  const KEY = 'parent-response';

  /* The part's options in One Report's panel. */
  const OPTIONS = [
    {
      key: 'place',
      label: 'Place',
      def: 'foot',
      choices: [
        { v: 'foot', label: 'Bottom' },
        { v: 'follow', label: 'After Part Above' },
      ],
    },
    { key: 'name', label: 'Student’s Name', def: false },
    { key: 'cut', label: 'Cut Line', def: false },
    { key: 'due', label: 'Return By', date: true },
  ];

  /* Does the response dock at the foot of the last side (as it always
     did), or print after the part above it. m: One Report's model. */
  function docks(m: { options?: Record<string, Record<string, unknown>> } | null | undefined) {
    const o = (m && m.options && m.options[KEY]) || {};
    return o.place !== 'follow';
  }

  return { OPTIONS: OPTIONS, docks: docks };
})();

window.ReportResponse = ReportResponse; // bridge until the classic files that read it import it
