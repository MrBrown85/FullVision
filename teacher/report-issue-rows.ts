// @ts-check
/* report-issue-rows.ts: a printed copy as this device's index names it and as the server's row does, and what tells that
   the two are one copy. Moved from teacher/report-issues.ts when that file reached its size limit. */
import type { RiEntry, RiRow } from '../types/strict/L2-23';

/* 'term-2' ↔ 2. Report periods are "Report N" on the page, so the id is
   always term-N; anything else counts as the first term. */
export function _termNumber(termId: string | null | undefined) {
  const m = /^term-(\d+)$/.exec(String(termId || ''));
  const n = m ? Number(m[1]) : 1;
  return n >= 1 && n <= 6 ? n : 1;
}
export function _termId(n: number) {
  return 'term-' + n;
}
/* A server row (from list_report_issues) as an index entry. */
export function _entryFromRow(row: RiRow): RiEntry {
  return {
    id: row.id,
    serverId: row.id,
    cid: row.course_id,
    termId: _termId(row.term),
    termLabel: row.term_label || '',
    paper: row.paper || 'letter',
    issuedAt: row.issued_at,
    count: row.student_count || 0,
    hashes: row.hashes || {},
  };
}
export function _byNewest(a: RiEntry, b: RiEntry) {
  return String(b.issuedAt || '').localeCompare(String(a.issuedAt || ''));
}

/* A copy's one idempotency key, made from its own id (issue-<time>-<random>, 13 letters), so the print, a retry,
   another tab and a reload all send the same key and the server keeps one copy. */
export function _keyOf(id: string) {
  const hex = Array.from(id.replace('issue-', ''), c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');
  return hex.padEnd(32, '0').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, '$1-$2-$3-$4-$5');
}

/* A row the server made from this entry, though its answer never came back: same term, paper and sheets, same minutes.
   An older build's print sent a key it did not keep, so the key alone cannot tell. */
export function _isRowOf(row: RiRow, e: RiEntry) {
  const hashes = row.hashes || {};
  return (
    _termId(row.term) === e.termId &&
    (row.paper || 'letter') === e.paper &&
    row.student_count === e.count &&
    Object.keys(e.hashes).every(sid => hashes[sid] === e.hashes[sid]) &&
    Math.abs(Date.parse(row.issued_at) - Date.parse(e.issuedAt)) < 120000
  );
}
