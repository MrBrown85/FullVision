# How We Build

What holds now. It replaces 25 older entries; `DECISIONS.md` lists them. **(waits on Colin)** marks a point built before he answered it. The working rules themselves are in `CLAUDE.md`, `docs/new-code.md` and `docs/testing.md`. Where one of those says a rule in full, this page gives it a line and the reason.

## What FullVision Is

1. It is for teachers across BC. Only teachers have accounts: no student or parent logins. A student opens their own page with a printed card, in a class that turns the Student Page on. Printed reports are what families get.
2. It is not an LMS: no content pages and no discussions. Handing in work and quizzes were ruled in later (`docs/decisions/topics/student-page.md`, `docs/decisions/topics/quizzes.md`).
3. Demo Mode is the only sample data. There is no Welcome Class, and a signed-in teacher starts with no classes. Every feature works in Demo Mode.
4. Keep every feature, with no freezes and no cuts (Colin, December 16). So the ideas in `docs/ROADMAP.md`, "Cut or hide", each need his word first.
5. Plain language on screen. No jargon without a legend.
6. In the rebuilt computer app, the lines of the page lists (the `*-parity.md` files, in git under `before-lean`) about an iPad, a phone or touch stay unbuilt (Colin's rule). The iPad and Mac apps are set aside (`docs/decisions/topics/phone-and-iphone-apps.md`).
7. Passkeys, and entering grades into MyEducation BC, are unbuilt and paused. That was the lead's call, and Colin can reverse it.

## Grades, Students and Deletion

These came with the first ruling on the product's shape.

1. Under 50% is IE (Insufficient Evidence) until the course ends, then F. This is Colin's ruling, from BC policy, and holds for every letter. Proficiency words are never replaced.
2. The course has ended once today reaches the last term's end, or while that term is in view. A class with no terms shows IE.
3. Letter cutoffs are the fixed BC scale.
4. An override is on one competency and needs a reason. There is no override of a final course grade.
5. The learning map is flat: one section per competency, grouped by subject and competency group. It looks like duplication and is not. Don't clean it up.
6. A student leaves a class by being withdrawn, not deleted. They leave the roster, Gradebook, Dashboard, phone and reports. Their records stay on the server, and Class Settings lists them under Withdrawn, with Re-enrol.
7. Deleting a student for good is a second step, from Withdrawn. It has no Undo.
8. A class is archived by hand, never by itself. It can be deleted only once archived. It then disappears, and is erased for good after 30 days.
9. Sync failures show only on the sync dot: no banner, no toast, no count of unsent changes.

## Who Decides

1. Always Colin's: any database change, any SQL on the live database, releases, grade math, deleting data, purchases, anything made in his accounts, and anything he has to see or try himself. Changing how a mark is saved, queued, synced, returned or deleted is his too. So is a call the reviewers split on, and a question of fact.
2. A change to the data layer gets a design and an independent review before it is built.
3. The rest the lead may settle: "I approve whatever the council would approve." When he hands over a list, the rule is his: "you make the decision based on the app itself and what users would expect." He can reverse any of these.
4. Words on screen come from words the app already has. New words, and new colours, are Colin's choice.
5. The council's calls that still stand:
   - Keep `schema.sql`, the `curriculum_data.js` fallback and the `fv_backup` tables.
   - Drop no server function without checking live that nothing calls it.
   - No Sentry tracing while its reports leave Canada.
6. The two `.xlsx` files at the top of the repo stay where they are, with the scripts that build them (the lead's call).

## The Stack

1. It is chosen for one owner working with AI agents. So code is typed, small, done one way and checked by machines. A rule that matters lives in a test or a check, and a failing check names the rule and the fix.
2. Strict TypeScript in ES modules, built by Vite. "No bundler" is no longer a rule. Built files are named by their contents, so a release changes only what changed.
3. The computer app is React, with CSS Modules on `shared/tokens.css`. No server framework, and no second store of data beside the data layer.
4. Page rules (what a page shows and what a button may do) are written once, in TypeScript with no screen code. React and Swift both run them. Screens reach data only through one typed door (`docs/data-api.md`).
5. The student page and the phone page follow the computer app into React. That has not started and has no date. Until then they keep the house template in `docs/screens.md`, and an old screen moves to the template only when someone is working on it anyway. lit-html, once chosen for the template, was dropped before it was added.
6. A page that is rebuilt loses no feature and no fixed bug. It starts with a list of everything the old one does, and is done when every line is ticked. Old and new must agree on every grade.
7. The database is Supabase in `ca-central-1`, with one file for each table and function (`database/`). Writes go through functions, never straight to a table.
8. Working offline is built by hand, with no sync service. A service would also have to keep student data in Canada. Look at one again only if waiting changes keep being lost.
9. Ids are made on the device, and Demo Mode is a stand-in server with the database's own rules. The app doesn't know which server it talks to, so a feature works in Demo Mode by construction (`docs/decisions/topics/data-and-saving.md`).
10. There are no servers to run: Netlify, Supabase's edge functions, and Sentry for errors.
11. No staging: no standing second Supabase project or branch, and no District Review Package, until selling to schools comes up. No second database for now (Colin). `CLAUDE.md` rule 1 still allows a Supabase branch to test a migration.

## Code Rules

1. New code follows `docs/new-code.md`: small files, no `any`, nothing on `window`, no unused code, and no exceptions list. Tools hold it from the first file.
2. An app file has at most 400 lines and a function 50. Older code that is longer is listed with its length and may not grow. When it shrinks, its limit comes down, and a test fails until it does. Raising one is a hand edit with a reason.
3. A page's generated entry file is not held to 400 lines (the build's call). It must be nothing but the import list that `scripts/modules/entry.mjs` writes. One line of anything else and the limit applies.
4. One way to do each thing. A field read in two spellings becomes one. A helper copied between files becomes one shared helper.
5. Text reaches HTML only escaped. On the phone and student pages, `raw()` is the one way to put markup in as it is, and it is audited (`docs/screens.md`). In the computer app it is `ui/RawHtml.tsx`, which is reviewed (`docs/new-code.md`).
6. In the older code, state that starts `null` and is filled before any use is cast once to its real type, with a comment that names where it is filled. A value that can really be empty stays `X | null`.
7. Code that only tests call is deleted with its tests. Code that lets a test reach a real feature stays. Sort each one before deleting.
8. A list that many pull requests add to is one file per entry, so two of them never edit the same line. `docs/testing.md`, "Where a new entry goes", has the places.

## Moving and Removing Old Code

What is left, and the rules for a cut, are in `docs/status/removing-old-code.md`.

1. Moves that touch marks may share one pull request per area. Each piece keeps its own commit and its own proof that nothing changed. The side-by-side run against main, a reviewer who didn't write it, the full browser tests and small releases all stay.
2. Renaming the variables in a marks file is not a move. It goes to Colin first.
3. The tools made for the move to modules go when the move is done. Everything that protects grades stays.
4. Three guards were to go when the old computer app was deleted: the debt counts, the size exceptions list and the innerHTML audit. It was deleted December 30, and all three still run, on `shared/`, the phone page and the student page. Until they are taken out, a pull request must pass them. Every other guard stays, the size limits included: "I don't want to remove any of them."
5. Recordings, Work Together, marks on writing and kept files are on for everyone. `?fv-build-off=<name>` still turns one off on a device (`recordings`, `workTogether`, `writingMarks`, `keepFile`). So can five others: `quizCreator2`, `quizTypes`, `quizBlocks`, `outboxIdb` and `classCopiesIdb`.
6. Colin approved deleting the nine always-on switches on December 16. The nine in `shared/build-flags.ts` that no device can turn off are still there: `dashRow`, `bulletins`, `quizzes`, `inboxStacks`, `phoneLook`, `commentBank`, `studentWriting`, `assignCalendar` and `quizCard`.

## Tests and Merging

1. A test is only for a grade, a save, or who can see what. This wins over any older rule (`docs/new-code.md`, "What No Tool Checks").
2. Tests run the app. A new test never reads an app file's source as text: a rule about wording, style or structure is a lint rule.
3. Vitest and Playwright are the test tools.
4. Quick checks before a merge, thorough ones after (`CLAUDE.md`, rule 8). The goal is under 10 minutes for a pull request's checks.
5. The browser tests run on every pull request and must pass before it merges, because main kept going red from changes nobody had run in a browser. They run again on main, whole, after every merge, to catch two pull requests that fail together.
6. A pull request proved to change only types skips the browser tests, since each waited 15 minutes for nothing. So does one that changes only docs. A change to the proof, `package*.json` or `.github/` never skips.
7. A test that fails at random is tagged `@flaky`, taken out of the required run and given an open issue. It is not chased inside another change. Its fix is its own pull request, and it does get fixed.
8. A test that depends on timing also runs on a slowed computer before its pull request opens.
9. No GitHub merge queue. It needs an organization, and that is Colin's call.

## Releases

1. Netlify builds the `production` branch and no other, because each build costs a credit. Merging to `main` deploys nothing.
2. A release is one pull request into `production`, only when Colin says. A bug teachers are hitting goes at once. The rest is bundled.
3. It ships a commit whose browser run passed: main when it is green, otherwise the newest green commit. It never waits for main to stop moving.
4. Releases are recorded on GitHub only. There is no release file.
5. app.fullvision.ca, where the new app was tried, only sends people to fullvision.ca. Never run two versions of the app at one address: they would share the classes saved in the browser, and one could save an old copy over the other's marks.

## Outside Services and the Repository

1. No Netlify analytics. It sent page visits to the US, and data stays in Canada. A test keeps its address out of the content policy.
2. WebAssembly runs in two workers only, the one that converts a recording and the one that writes its transcript, each under a policy of its own and nothing wider. The pages' policy doesn't allow it. **The app differs:** on fullvision.ca the transcript worker is sent with no policy (checked December 30 2026). `scripts/build-new-site.sh` drops the `_headers` file that held it, and `netlify.toml` has only the first one's. The transcript model is part of the build, because transcripts can't run without it (the lead's calls).
3. The repository stays public, so GitHub's machines are free. A pull request from outside needs Colin's approval before its checks run.
4. GitHub's package alerts and automatic security fixes are on.
5. Moving the accounts into an organization with two-step sign-in is decided when the project is handed over.

## The Health Page

1. fullvision.ca/health answers three questions for the owner: is main safe to release, what is waiting, and are the browser tests green. It reads GitHub's public data, with no key.
2. How much the site is used is shown to the owner's account only, as counts. Never a name, email, id, grade or comment.
3. Errors stay in Sentry. The page holds no secret.
4. Two faults today. The counts of classes, students, classes opened and work marked come from the old tables, which the live app has not saved to since December 29. Only the count of accounts is still current. And its browser result reads only the `e2e` jobs, not `e2e-live` (the live data layer) or `e2e-webkit` (Safari), so it can say Yes while those are red. Before a release, go by main's `browser-tests` check instead.

## Fonts

1. Inter on every screen, so Windows matches the Mac. The system's fonts are the fallback. One exception, the lead's call: a report on screen is drawn in the font it prints in (`docs/decisions/topics/reports-and-comments.md`).
2. It comes from fullvision.ca, never a font service, so no third party sees who opens a page.
3. There are two files. One is loaded early; the italic loads only when needed.
4. Print stays in Helvetica Neue or Arial, since Chrome prints a variable font badly.
5. A fit is tested in the wide stand-in font too (`docs/testing.md`). One that holds only in Inter is not a fit.

## Docs and Decisions

1. Keep docs few and short. Colin: "There's far too much text for us to be effective or efficient together going forward." Git keeps every removed doc.
2. Someone new starts with a short guide: what the app is, how to run it, the rules that protect grades, where to look next. That is `README.md`. The detail is in `CLAUDE.md` and `docs/`.
3. Decisions on one topic are on one page, in `docs/decisions/topics/`. It says what holds now: each ruling, its limits, what waits on Colin, and what was the build's or the lead's call rather than his.
4. A page is checked against every file it replaces, by someone who didn't write it, before those files go. What each page replaced stays listed, because code comments still name the old files.
5. To change a topic that has a page, edit the page in the same pull request (`docs/decisions/README.md`).
6. A page in `docs/status/` stays while anything in it is unbuilt, owed or waiting on Colin, and goes when the last of it is released.
7. A plan in `docs/plans/` is deleted when all of it is built and released, unless work is left or code cites it as the design.
8. No history docs. A link to a deleted doc becomes its name with "(removed; in git history)".
