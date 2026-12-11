// @ts-check
window.Bump = (function () {
  'use strict';
  function go() {
    COUNT = COUNT + 1;
  }
  return { go: go };
})();
