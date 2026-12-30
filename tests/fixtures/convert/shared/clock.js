// @ts-check
/* now is set again here and read by teacher-mobile/page.js: a copy on window would go stale, so a module shares it through
   a getter and setter (SHARED_VARIABLES). */
var now = 0;
function tick() {
  now = now + 1;
}
