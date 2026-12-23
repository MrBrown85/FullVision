# Student Results Worked Out on the Server

The first step toward an iPhone app for students, and useful without one. Written 2026-12-18. **PRs 1 and 2 are built:** the page's three differences from Preview are fixed, and the server works out results when asked, which the iPhone app does. The web page does not ask yet (PRs 3 to 5). What was tried and measured is in git history. **It touches what students see of their grades, so PRs 3, 4 and 5 each need Colin's review.**

## In Plain Words

Today the server sends a student's returned marks, and their phone or laptop works out the results with `shared/calc.ts`. After this, the server runs the same file and sends the finished results. Students see no change. The iPhone app draws what it is sent and needs no grade math of its own.

Unchanged: the teacher's apps, Preview as Student and Demo Mode all keep working out results on the device. Grades not yet returned still never leave the database.

## How It Works

1. The page asks `student-submit` for `page` as now, adding `shape: 2`. A function that doesn't know `shape` ignores it and answers as today.
2. The reply goes through its existing field list, which also adds the Next Step sentences. The math runs after that step, never on the raw database reply.
3. `StudentView.fromPage` works out the page, and the function adds the results to the reply.
4. A returned revision shows Before and After, and Before is a result too. It comes with `feedback`, which the page asks for only when the class takes work or uses Reflect on Feedback. That stays. With `shape: 2`, and only when a returned revision is in the answer, the function also reads `page` to work out Before. If that fails, the piece keeps its result and shows no Before.

A request without `shape: 2` gets today's answer, byte for byte. Pages already open keep working.

### What It Sends

The server sends results. The page, or the app, still builds the lists and tabs from them, and still adds work handed in, forms, group work, bulletins and quizzes from their own routes.

- **For each piece:** its state, whether it is Updated or not yet opened, the result's words and colour level, points and percent, each competency and rubric row, what an updated result was before, and a revision's Before and After.
- **My Learning,** whole, when the class shows it.
- **`math`,** a fingerprint of the files that worked them out.

It sends words ready to show ("Proficient +"), so no app needs a list of level names. `quiz-result` will send its level's name the same way in PR 5. Everything else in the reply stays, such as the rubric's words and whose each row is. Once the page has switched (PR 5), a `shape: 2` reply leaves out the raw marks.

## Rules It Must Keep

1. **One student at a time.** The math keeps the current student in shared memory. Putting a student in, working out the page and clearing it again is one function with no `await`, cleared in a `finally`. A test runs many mixed requests, and a check fails if that function becomes async.
2. **Never a guess.** If the math fails, the page still opens, with results marked as not loaded and Try Again, as it does now when `calc.ts` can't load. The failure goes to Sentry with no student data.
3. **Returned grades only.** The database and field lists stay the gate. A test sends drafts with marker words and fails if one gets out.
4. **The server's clock, the class's time zone.** A device with the wrong date no longer changes a result. The reply carries the class's time zone only with My Learning. Other classes are read as Vancouver, as they are now.
5. **Nothing new is stored or logged.** No result, name or id goes in a log.

## The Same Math in Both Places

This is the main new risk. The file changed in 58 commits in the last 30 days (counted as `calc.js` and, since Dec 16, `calc.ts`). The teacher's app gets it from a Netlify release, and the server would get it from a separate `student-submit` deploy. If only one is updated, a teacher and a student could see different results.

- A script builds the packed file from the commit being released. The file is never committed, so pull requests don't collide on it. `index.ts` passes it to `handler.ts`, which stays testable without it.
- A release whose `math` fingerprint changed deploys `student-submit` from the same commit, straight before Netlify.
- A small `version` route returns the fingerprint only. From PR 3, `live-site.yml` compares it with the release and fails if they differ.
- A teacher's tab left open over a release can still differ until it reloads, as it can now.

## The Contract

An OpenAPI file, `docs/api/student-app.json`, starts with `card`, `verify`, `page` and `seen`. A test checks real replies against it. Other routes join when the app reaches them.

Every route shares one address today and is named in the body, which OpenAPI can't describe as separate calls. So the function also accepts the name in the address (`/student-submit/page`). The body still works, and every address takes POST only.

## The Pull Requests

Each one leaves the live page working.

| PR                          | What changes                                                                                                      | Done when                                                                                |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 3. Compare on the live site | The page asks for both, still shows its own, and reports whether they match                                       | Two school weeks with no unexplained difference, in Proficiency, Letter and Both classes |
| 4. Switch                   | The page shows the server's results, and its own when a reply has none                                            | Colin says yes after seeing PR 3's counts                                                |
| 5. Clean up                 | A real card stops downloading `calc.ts` and `constants.ts`, about 33 KB compressed, and raw marks stop being sent | A real card opens with neither file, and Demo Mode still loads both                      |

**What PR 5 must replace.** Four places wait for or read those two files on a real card: `gradesAreIn` in `s/assignments.ts` (it hides every result without them), the wait before the page opens in `s/app.ts`, the level name in `s/quiz-level.ts` and the points in `s/quiz-model.ts`.

**What PR 3 reports:** matched or not, the grading style, which field differed (such as `result.percent`) and the two fingerprints. Never a grade, name or id. The student page has no Sentry, so it reports through a small `compare` route on `student-submit`. It needs a live session, counts toward the same per-address limits as the other routes, and takes only a short fixed list of fields and field names, so no id can ride along in one. Only replies with equal fingerprints are compared. Check the privacy page's wording before it ships.

**Release order and going back.** Through PR 4 the page and the function can be released in either order, and going back is one release, because the page can still work out its own results. From PR 5 the function must go first. Going back then means releasing the earlier page, and the function keeps answering both ways.

**Size:** about 1,500 to 2,500 new lines, more than a third of them tests.

## For Colin to Decide

1. **Compare for two school weeks before switching?** Recommended: yes. The two weeks start when classes are back from the winter break.
