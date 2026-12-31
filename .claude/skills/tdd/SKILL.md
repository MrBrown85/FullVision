---
name: tdd
description: Test-driven development for FullVision. Use when building or fixing anything that touches a grade, a save, or who can see what; when a test fails; or when adding, removing or judging a test.
---

# Test-Driven Development

Red, then green: write one test, see it fail, write just enough code to pass it, repeat.

## What earns a test

Only **a grade, a save, or who can see what** (Colin's rule: "no useless tests. literally."). Name which one before writing anything. Wording, labels, layout, focus, menus and motion get no test: look at them in the app instead.

A test already there that holds none of the three comes out. Keep any check in it that does.

## Seams

A **seam** is where the test stands outside the code and watches. Use the ones the spec's What We Will Check names. With no spec, state the seam in one line before writing the test, and take the highest that exists:

- **A grade:** `layer/grades/` (and `shared/calc.ts`, which the student page still asks), with the answer worked by hand.
- **A save that could lose a grade, a comment or a student's work:** the app's own screen on a real throwaway database (`e2e-saves/`, `npm run test:saves`). A second device is `otherDevice()`.
- **Who can see what:** that same kind of database, acting as the wrong person.

## A good test

- **Its expected answer comes from outside the code:** worked by hand, or quoted from a decision, and the test says which. An answer copied from the app, or worked out the way the app does it, can never disagree with it.
- **It checks the result itself.** For a save, read the stored value back from the database, or from storage after a reload. A message, a closed form or a call being made proves nothing. This is on purpose stricter than testing through the screen alone: here the screen has said Saved when nothing was.
- **It uses a value new to that run,** and no pretend server in between.
- **It survives a rewrite.** It says what a teacher does and gets, never how the code does it.
- **A save that holds a grade gets three more:** the save refused; the save slow while the teacher leaves; the reply lost, so it is sent twice. Each ends with the right value stored once.
- **Who can see what:** try to read and change another teacher's rows, then read them as their owner and see nothing changed. "No error" proves nothing.
- "Today" is the class's local day, never the UTC date.

## The loop

1. **Red.** Run the new test before the code exists. It must fail on the check about the grade, the stored value or the access, not on a missing button or a hang. Seeing it fail there is its proof.
2. **Green.** Write only the code this test needs.
3. **Next slice:** one seam, one test, one piece of code. Writing all the tests first tests what you imagined.

Tidying comes after, at the review.

**Code that already exists** never had a red. Prove its test by breaking the code on purpose: [proving.md](proving.md).

## When a test fails

- Treat it as a fault in the app until shown otherwise. Find which two things raced, and make that order happen every time.
- Never edit it to pass, skip it, or run it again and hope.
- If you think the test is wrong, say so and stop. Someone who wrote neither the test nor the code changes it, and proves the changed test again.
- Passed here, failed on GitHub: its machines are Linux, with other fonts and sizes, and may be past midnight UTC. `docs/testing.md`, "A red check", has the steps.
