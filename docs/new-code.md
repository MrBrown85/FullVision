# The Rebuild's Code Rules

The rules for the computer app and what it stands on (`docs/decisions/2026-12-21-rebuild-in-react-and-swift.md`): everything in `app/`, `data-api/`, `door/`, `features/`, `layer/` and `ui/`. Each is an error, with no exceptions list. The phone page, the student page, `shared/` and the old app in `teacher/` keep their own checks (`docs/testing.md`).

```bash
npm run check:new              # every rule, as a pull request runs it
npm run check:new -- --fast    # all but unused code, as an edit and a commit run it
```

`tests/new-code-rules.test.js` plants a mistake for each rule and checks it is caught. A new rule comes with its own.

## Where Code Goes

| Folder                   | Holds                                                                                                                        | May import                           |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| `data-api/`              | The door over the old data layer, and the names and types screens import (`docs/data-api.md`)                                | `shared/`, `layer/`                  |
| `door/`                  | The live door, over the new data layer: a file here stands in for its namesake in `data-api/` when built with `FV_LAYER=new` | `data-api/`, `layer/`, `shared/`     |
| `features/<page>/model/` | Page rules. No screen code, no React, no browser                                                                             | `data-api/`                          |
| `features/<page>/web/`   | The page's React screens                                                                                                     | its own `model/`, `data-api/`, `ui/` |
| `features/<page>/mac/`   | What the Mac and iPhone apps ask by name (`docs/data-api.md`): lists, no code                                                | its own page, `data-api/`            |
| `features/<page>/tests/` | Tests of the page's rules: a grade, a save, or who can see what                                                              | its own page, `data-api/`, `ui/`     |
| `layer/`                 | The data layer and every grade (`layer/README.md`)                                                                           | nothing else                         |
| `ui/`                    | Shared React parts                                                                                                           | nothing else                         |
| `app/`                   | The frame that puts the pages together (`main.tsx`)                                                                          | `features/`, `data-api/`, `ui/`      |

## Lists Every Page Adds To

Two pages' pull requests never edit the same line, so a page puts its own where only it writes:

- What the Mac is given: `features/<page>/mac/rules.ts` and `mac/door.ts`.
- A page: its row in `app/pages.ts`, its route in `app/routes.tsx`, a file of its own (`app/DashboardPage.tsx`), and its address in `APP_PAGES` in `scripts/new-app-site.mjs`.
- An icon (`ui/Icon.tsx`) or a shared word (`ui/labels.ts`): at its place in order of name, never at the end.

## What Is Checked

- **Size.** A file at most 400 lines, a function 50.
- **Structure.** The table above. No two files import each other in a circle. A `data-api/` file imports `./layer.ts` ahead of anything in `shared/`, so the data layer starts in order. Nothing new on `window`. TypeScript only. No `utils`, `helpers`, `common` or `misc`.
- **Types.** Strict, with no `any` and no `!`. Looking something up handles "not there". Server data is checked before it is used, never waved through with `as`. A student's, class's or assessment's id has its own type, not `string`.
- **React.** The hooks rules. No fetching and no browser storage. No raw HTML, except in `ui/RawHtml.tsx`, which is reviewed. The accessibility lint.
- **Shared parts.** A page in `app/` or `features/` uses `ui/` for these, never its own: a menu (`ActionMenu`, `ChoiceMenu`, `PointMenu`), a `<dialog>` or dialog role (`Box`, `useQuestion`), a `<select>` (`Picker`), an email or password box (`Field`), a search input (`SearchBox`).
- **Colours.** Only tokens, `var(--…)` from `shared/tokens.css`, in CSS and in code. No `!important`.
- **Saves and grades.** Every save is awaited or its failure handled; `void` does not count. No `toFixed`: a grade is shown through the shared formatter.
- **Tests.** No test reads source as text.
- **Catalogue.** Every part in `ui/` has a story beside it (`ui/Box.stories.tsx`), showing each of its states. `npx storybook dev -p 6006` shows them, dark when the system is set to dark.
- **Unused code.** No unused file, export or package.
- **Switching a rule off** is for one line, with a reason: `// oxlint-disable-next-line rule-name -- why`.
- **A temporary switch** says when it ends: `// TEMPORARY until 2027-02-28: what it is for`. The check fails after that day.

## What No Tool Checks

- One main thing in a file, named for what it does.
- A test is written only for a grade, a save, or who can see what. A file of page rules with none of those needs no test (Colin, 2026-12-24).
- Every bug fix starts with a test that fails.
- A comment says why, not what.
- A page uses the `ui/` part for a button, a plain text box or a React Aria `Dialog` too, when one fits.
- A margin, padding or gap uses a `--space-*` token where one fits. Advice, not a rule: the screens also use sizes between the tokens.
- When a page is built, it gets its accessibility check in the browser and its speed check.

## The Tools

Oxlint, with its type-aware checks, reads `.oxlintrc.json`; the house's own rules are `scripts/new-code/plugin.mjs`. Stylelint reads `.stylelintrc.json`, and Knip `knip.json`, which also lists the packages that only the rest of the repo uses. TypeScript runs twice: `tsconfig.new-code.json`, then `tsconfig.model.json`, which leaves out the browser's types. Swift keeps SwiftLint (`ios/README.md`).
