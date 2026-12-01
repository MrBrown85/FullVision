# Grades Through calc.js, Text Through esc

Grades display only through `calc.js` and its helpers in `constants.js` (`formatLevel`, `scoreLevelText`, `BC_LETTER_BANDS`, `PROF_LABELS`); the grade-format-guard in `tests/grade.test.js` enforces it. Text goes into HTML only through `esc` in `shared/html.js`; `npm run audit:html` fails on a new unproven innerHTML site.
