// @ts-check
/* cm-roster-dates.js — Class Settings › Import Roster: reading a roster file's
   dates. Moved from teacher/cm-roster-file.js on 2026-11-27, with the order a
   header's format note gives (MyEd's "Date of birth (mm/dd/yyyy)") added. */
export const CmRosterDates = (function () {
  'use strict';

  /** @type {Record<string, number>} */
  var _ROSTER_MONTHS = {
    jan: 1,
    feb: 2,
    mar: 3,
    apr: 4,
    may: 5,
    jun: 6,
    jul: 7,
    aug: 8,
    sep: 9,
    oct: 10,
    nov: 11,
    dec: 12,
  };
  var NUM_DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/;

  function _rosterYmd(/** @type {number} */ y, /** @type {number} */ mo, /** @type {number} */ d) {
    var t = new Date(Date.UTC(y, mo - 1, d));
    if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return '';
    return y + '-' + (mo < 10 ? '0' : '') + mo + '-' + (d < 10 ? '0' : '') + d;
  }

  function _rosterYear(/** @type {string} */ y) {
    if (y.length === 4) return +y;
    var yy = +y;
    return yy <= new Date().getFullYear() % 100 ? 2000 + yy : 1900 + yy;
  }

  /* A date as YYYY-MM-DD, or '' when it can't be read or isn't a real date.
     Year first (2012-05-15, 2012/5/15) and written dates (May 15, 2012;
     15 May 2012; Sept 30 2012) are read as they are. A number date with the
     year last is read in the column's order: 'mdy' or 'dmy'. Without one,
     it is read only when a part over 12 says which is the day. */
  /** @param {string | null | undefined} v @param {string} [order] */
  function _rosterDate(v, order) {
    v = String(v || '').trim();
    var m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(v);
    if (m) return _rosterYmd(+m[1], +m[2], +m[3]);
    m = NUM_DATE.exec(v);
    if (m) {
      var a = +m[1],
        b = +m[2],
        y = _rosterYear(m[3]);
      var o = order === 'mdy' || order === 'dmy' ? order : a > 12 ? 'dmy' : b > 12 ? 'mdy' : '';
      if (!o) return '';
      return o === 'mdy' ? _rosterYmd(y, a, b) : _rosterYmd(y, b, a);
    }
    m = /^([a-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/i.exec(v);
    if (m && _ROSTER_MONTHS[m[1].slice(0, 3).toLowerCase()])
      return _rosterYmd(+m[3], _ROSTER_MONTHS[m[1].slice(0, 3).toLowerCase()], +m[2]);
    m = /^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)\.?,?\s+(\d{4})$/i.exec(v);
    if (m && _ROSTER_MONTHS[m[2].slice(0, 3).toLowerCase()])
      return _rosterYmd(+m[3], _ROSTER_MONTHS[m[2].slice(0, 3).toLowerCase()], +m[1]);
    return '';
  }

  /* Which way a column's number dates run, from all of them together:
     'mdy' when some second part is over 12 (5/22/2012 can only be May 22),
     'dmy' when some first part is, 'ask' when every one could go either
     way, '' when the column has no number dates with the year last. */
  function rosterDateOrder(/** @type {unknown[]} */ values) {
    var mdy = false,
      dmy = false,
      any = false;
    values.forEach(function (v) {
      var m = NUM_DATE.exec(String(v || '').trim());
      if (!m) return;
      any = true;
      if (+m[1] > 12) dmy = true;
      if (+m[2] > 12) mdy = true;
    });
    if (!any) return '';
    if (mdy && !dmy) return 'mdy';
    if (dmy && !mdy) return 'dmy';
    return 'ask';
  }

  /* The order a header's format note gives, like MyEd's "(mm/dd/yyyy)":
     'mdy', 'dmy' or ''. It settles a column whose dates could run either way. */
  function _rosterHeaderDateOrder(/** @type {unknown} */ header) {
    var m = /\(\s*(mm|dd)\s*[/.-]\s*(mm|dd)\s*[/.-]\s*yy(?:yy)?\s*\)\s*$/i.exec(String(header || ''));
    if (!m || m[1].toLowerCase() === m[2].toLowerCase()) return '';
    return m[1].toLowerCase() === 'mm' ? 'mdy' : 'dmy';
  }

  return {
    NUM_DATE: NUM_DATE,
    date: _rosterDate,
    dateOrder: rosterDateOrder,
    headerDateOrder: _rosterHeaderDateOrder,
  };
})();

window.CmRosterDates = CmRosterDates; // bridge until the classic files that read it import it
