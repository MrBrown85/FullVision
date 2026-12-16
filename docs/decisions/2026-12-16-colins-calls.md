# Colin's Calls of December 16 (2026-12-16)

Colin Brown, Dec 16 2026, answering the handoff review's open questions.

1. **Keep every feature.** No freezes and no cuts. The Term Questionnaire split and deleting the nine always-on build switches go ahead on every feature.
2. **Drop Netlify's analytics.** It sent page visits to Netlify in the US; student and traffic data stays in Canada. `https://ingesteer.services-prod.nsvcs.net` is out of the content policy (`netlify/edge-functions/inject-env.js`, `scripts/dev-local.mjs`), and `tests/csp-directives.test.js` asserts it is not allowed.
3. **GitHub's package security updates are on.** Dependabot alerts and automated security fixes, enabled Dec 16.
4. **A second database: not now.**
5. **The repository stays public.**
6. **Moving the accounts into an organization with two-step sign-in:** decided at handoff.
7. **A returned grade gets a Take Back.** A teacher can unreturn it at any time. The design is reviewed before it is built.
8. **Releases stay on Colin's word, bundled.**

Not changed: grade math, student data location, the release process in `CLAUDE.md` rule 8.
