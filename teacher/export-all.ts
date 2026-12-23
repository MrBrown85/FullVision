// @ts-check
/* Download All My Data in today's app: what shared/all-my-data.ts needs from
   the page. It makes the file; here are the teacher's name, ExcelJS, the
   words on screen while it works, and the download. */
import { AllMyData } from '../shared/all-my-data.ts';

export const ExportAll = (function () {
  'use strict';

  var LIB_URL = '/vendor/exceljs.min.js';

  /* The teacher's name as the dock shows it: the signed-in user's display
     name (shared/supabase.js getCurrentUser), the dock's text, or "Teacher". */
  function teacherName() {
    var fromDock = function () {
      var el = document.getElementById('tb-user-name');
      return (el && el.textContent.trim()) || 'Teacher';
    };
    var user = typeof window.getCurrentUser === 'function' ? window.getCurrentUser() : null;
    return Promise.resolve(user)
      .then(function (u) {
        var meta = (u && u.user_metadata) || {};
        var email = u && u.email ? String(u.email).split('@')[0] : '';
        return meta.display_name || email || fromDock();
      })
      .catch(fromDock);
  }

  var _lib: Promise<typeof ExcelJS> | null = null;
  function library() {
    if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
    if (_lib) return _lib;
    _lib = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = LIB_URL;
      s.onload = function () {
        if (window.ExcelJS) resolve(window.ExcelJS);
        else reject(new Error('The spreadsheet library did not load.'));
      };
      s.onerror = function () {
        _lib = null;
        reject(new Error('The spreadsheet library did not load.'));
      };
      document.head.appendChild(s);
    });
    return _lib;
  }

  var _status: HTMLElement | null = null;
  function status(message: string) {
    if (!message) {
      if (_status && _status.parentNode) _status.parentNode.removeChild(_status);
      _status = null;
      return;
    }
    if (!_status) {
      _status = document.createElement('div');
      _status.className = 'sync-toast export-all-toast';
      _status.id = 'export-all-status';
      _status.setAttribute('role', 'status');
      _status.setAttribute('aria-live', 'polite');
      document.body.appendChild(_status);
    }
    _status.textContent = message;
  }

  function download(blob: Blob, name: string) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 60000);
  }

  function run() {
    return AllMyData.run({ teacher: teacherName, library: library, say: status, save: download });
  }

  return Object.assign({}, AllMyData, { run: run });
})();

window.ExportAll = ExportAll; // bridge until the classic files that read it import it
