// @ts-check
/* report-issues.js — Issued reports: a fixed copy of every report at the
   moment it went home. Reprints use the copy, not later scores, and
   "changed since the last issue" compares each student's sheets with it.
   The record is the server row (report_issue and report_issue_student,
   migrations/20261020_report_issue.sql, through v2.createReportIssue and
   friends). This device keeps a copy too: the sheets' HTML in IndexedDB
   (too big for localStorage) and an index with each student's hash in
   localStorage, so the list is there before the server answers, Demo Mode
   works, and an issue made offline is kept until it can be sent. Each index
   entry carries serverId once the server has the issue.
   docs/DECISIONS.md "Report forms" 9; docs/report-forms-plan.md Phase 2. */

export const ReportIssues = (function () {
  'use strict';

  /* djb2, hex. Enough to tell "this student's sheets changed". The text of
     an element marked data-print-date (Missing Work's "As of" date) is left
     out, so a report is not changed just because it is printed another day.
     Each text's hash is kept: the Print dialog and the class fit hash the
     same reports again and again. */
  const _hashes: Map<string, string> = new Map();
  function hash(str: string | null | undefined) {
    str = String(str || '');
    const kept = _hashes.get(str);
    if (kept) return kept;
    let h = 5381;
    const s = str.replace(/(<[^>]*\sdata-print-date\b[^>]*>)[^<]*/g, '$1');
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    if (_hashes.size > 500) _hashes.clear();
    _hashes.set(str, (h >>> 0).toString(16));
    return _hashes.get(str) as string; // just set
  }

  /** "Printed Oct 20, 3:40 p.m."; the year is added when it is not this year. */
  function label(entry: { issuedAt?: string } | null | undefined, now?: string | number | Date) {
    if (!entry || !entry.issuedAt) return '';
    const d = new Date(entry.issuedAt);
    const ref = now ? new Date(now) : new Date();
    const opts: Intl.DateTimeFormatOptions = {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    };
    if (d.getFullYear() !== ref.getFullYear()) opts.year = 'numeric';
    return 'Printed ' + d.toLocaleString('en-CA', opts);
  }

  return {
    hash: hash,
    label: label,
  };
})();

window.ReportIssues = ReportIssues; // bridge until the classic files that read it import it
