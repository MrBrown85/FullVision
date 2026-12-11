// @ts-check
/* One closure, which reads esc from a module and twice from a classic file. */
window.Widget = (function () {
  'use strict';
  function html(n) {
    return '<b>' + esc(twice(n)) + '</b>';
  }
  return { html: html };
})();
