// @ts-check
window.Page = (function () {
  'use strict';
  function draw() {
    tick();
    return Widget.html(LIMIT) + twice(now);
  }
  return { draw: draw };
})();
