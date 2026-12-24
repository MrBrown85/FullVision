# The Rebuild's Code Rules

The rules for the new screens (`docs/decisions/2026-12-21-rebuild-in-react-and-swift.md`): everything in `app/`, `data-api/`, `features/` and `ui/`. Each is an error, with no exceptions list. The app in `teacher/`, `teacher-mobile/`, `s/` and `shared/` keeps its own checks (`docs/testing.md`).

```bash
npm run check:new              # every rule, as a pull request runs it
npm run check:new -- --fast    # all but unused code, as an edit and a commit run it
```

`tests/new-code-rules.test.js` plants a mistake for each rule and checks it is caught. A new rule comes with its own.

## Where Code Goes

| Folder                   | Holds                                                                    | May import                           |
| ------------------------ | ------------------------------------------------------------------------ | ------------------------------------ |
| `data-api/`              | The door: typed reads and saves over the data layer (`docs/data-api.md`) | `shared/`                            |
| `features/<page>/model/` | Page rules. No screen code, no React, no browser                         | `data-api/`                          |
| `features/<page>/web/`   | The page's React screens                                                 | its own `model/`, `data-api/`, `ui/` |
| `features/<page>/mac/`   | What the Mac app asks by name (`docs/data-api.md`): lists, no code       | its own page, `data-api/`            |
| `features/<page>/tests/` | A test for each page rule, by the same name                              | its own page, `data-api/`, `ui/`     |
| `ui/`                    | Shared React parts                                                       | nothing else                         |
| `app/`                   | The frame that puts the pages together (`main.tsx`)                      | `features/`, `data-api/`, `ui/`      |

## Lists Every Page Adds To

Two pages' pull requests never edit the same line, so a page puts its own where only it writes:

- What the Mac is given: `features/<page>/mac/rules.ts` and `mac/door.ts`.
- A page: its row is already in `app/pages.ts` and its route in `app/routes.tsx`. Building it replaces what is in its own file (`app/DashboardPage.tsx`).
- An icon (`ui/Icon.tsx`) or a shared word (`ui/labels.ts`): at its place in order of name, never at the end.

## What Is Checked

- **Size.** A file at most 400 lines, a function 50.
- **Structure.** The table above. No two files import each other in a circle. A `data-api/` file imports `./layer.ts` ahead of anything in `shared/`, so the data layer starts in order. Nothing new on `window`. TypeScript only. No `utils`, `helpers`, `common` or `misc`.
- **Copies.** No block of 8 or more lines of code in two files: share it. Blank lines, comments, imports, lines of only brackets and lists of props (`readonly width: number;`) don't count. Tests and stories aren't compared.
- **Types.** Strict, with no `any` and no `!`. Looking something up handles "not there". Server data is checked before it is used, never waved through with `as`. A student's, class's or assessment's id has its own type, not `string`.
- **React.** The hooks rules. No fetching and no browser storage. No raw HTML, except in `ui/RawHtml.tsx`, which is reviewed. The accessibility lint.
- **Shared parts.** A page in `app/` or `features/` uses `ui/` for these, never its own: a menu (`ActionMenu`, `ChoiceMenu`, `PointMenu`), a `<dialog>` or dialog role (`Box`, `useQuestion`), a `<select>` (`Picker`), an email or password box (`Field`), a search input (`SearchBox`).
- **Colours.** Only tokens, `var(--…)` from `shared/tokens.css`, in CSS and in code. No `!important`.
- **Saves and grades.** Every save is awaited or its failure handled; `void` does not count. No `toFixed`: a grade is shown through the shared formatter.
- **Tests.** Every file in `model/` has one. No test reads source as text.
- **Ticks.** In a page's list (`docs/plans/*-parity.md`), a line ticked under Web is named in the title of a web test, `(A14, B2-B4)`, and one ticked under Mac in a Swift test's `@Test("A14: …")` or the comment right above it. Only a test that runs and checks something counts: not one that is skipped, commented out, expected to fail or empty. The list's "Its tests" line says which tests are its own; in another page's test, write `Gradebook G5`. `docs/plans/ticks-owed.json` holds the ticks still without one, and may only shrink.
- **Catalogue.** Every part in `ui/` has a story beside it (`ui/Box.stories.tsx`), showing each of its states. `npx storybook dev -p 6006` shows them, dark when the system is set to dark.
- **Unused code.** No unused file, export or package.
- **Switching a rule off** is for one line, with a reason: `// oxlint-disable-next-line rule-name -- why`.
- **A temporary switch** says when it ends: `// TEMPORARY until 2027-02-28: what it is for`. The check fails after that day.

## What No Tool Checks

- One main thing in a file, named for what it does.
- Every bug fix starts with a test that fails.
- A comment says why, not what.
- A page uses the `ui/` part for a button, a plain text box or a React Aria `Dialog` too, when one fits.
- A margin, padding or gap that equals a `--space-*` token uses the token; the style check refuses the plain size. Today's screens also use sizes between the tokens (6, 10, 14 px), and matching those comes first.
- When a page is built, it gets its accessibility check in the browser and its speed check.

## The Tools

Oxlint, with its type-aware checks, reads `.oxlintrc.json`; the house's own rules are `scripts/new-code/plugin.mjs`. Stylelint reads `.stylelintrc.json`, and Knip `knip.json`, which lists the packages the current app uses until the switch. TypeScript runs twice: `tsconfig.new-code.json`, then `tsconfig.model.json`, which leaves out the browser's types. Swift keeps SwiftLint (`ios/README.md`).
