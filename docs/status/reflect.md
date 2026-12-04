# Reflect

Reflect (`docs/plans/reflect-plan.md`): students reach reflections (the questionnaires) from the Reflect tab after their card sign-in, with no slips; teachers turn each one on in Class Settings › Reflect, build their own there, and read See Answers. Built on `main`; its database change (`migrations/2026111620_reflect_from_the_card.sql`) was applied Nov 16.

A reflection keeps its place as it is answered (Colin, Dec 4 2026): pressing a rating or typing no longer moves the page up in Safari. Each answer redraws the form or lets a box's height go to measure it, and Safari, which has no scroll anchoring, left the page higher up for that moment; `paint()` and `grow()` in `s/student.js` put it back (`keepPlace`). Spec: `e2e/student-reflect-keeps-place.spec.js`, also in WebKit.
