A small repository for `tests/modules-convert.test.js`: the converter (`scripts/modules/convert.mjs`) reads it as it
reads the real one. `shared/html.js` is a module already (the pilot's shape); `shared/leaf.js` is plain top-level
code a test runs as text; `shared/widget.js` is one closure that reads `esc` from the module; `shared/counter.js`
offers `COUNT`, which `shared/bump.js` sets again; `shared/clock.js` sets its own `now` again, which
`teacher-mobile/page.js` reads (both take SHARED_VARIABLES's getter and setter); `shared/sentry-init.js` loads without `defer`.
