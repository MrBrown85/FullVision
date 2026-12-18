# Writing Help Articles

The help site at fullvision.ca/help is built from Markdown in `help/articles/`. The in-app Help panel reads the same articles. This page covers how to add or change an article, retake its picture, and what the tests check.

## How the Site Is Built

`scripts/build-help.mjs` reads `help/articles/*.md` and writes:

| File                         | What it is                                                                                   |
| ---------------------------- | -------------------------------------------------------------------------------------------- |
| `help/<slug>.html`           | The full page, served at `/help/<slug>`.                                                     |
| `help/index.html`            | The landing page, served at `/help`: Getting Started in order, then every topic.             |
| `help/fragments/<slug>.html` | The article alone (`<article class="help-article">`), for the in-app Help panel.             |
| `help/index.json`            | `[{slug, title, section, summary, pages, video, demo}]`, for Search Help and the Help panel. |

These four are built on every deploy and not committed. The repo holds only the Markdown and the pictures in `help/img/`. To see the site locally, run `node scripts/build-help.mjs`, then open `/help/<slug>.html` (not `/help/<slug>`) on `npm run dev:local`.

## Add an Article

1. Drive the task in local Demo Mode first (`node scripts/dev-local.mjs`, then `/login.html?demo=1`). Write the steps from what the screen shows, never from memory.
2. Create `help/articles/<slug>.md`. The slug is the address: lower-case words joined by `-`.
3. Fill in the front matter (below), then the body.
4. Run `node scripts/help-shots.mjs <slug>` to take the picture.
5. Run `node node_modules/.bin/vitest run tests/help-labels.test.js tests/help-build.test.js`.

### Front Matter

```yaml
---
title: Add Your Students # Title Case; names the task
section: Getting Started # one of the sections below
order: 2 # position in its section
summary: Students are added to a class one at a time or from a roster file.
checked: 2026-11-05 # the day the steps were last followed in the app; shown as "Updated"
pages: # app routes the article belongs to; the Help panel lists it there
  - /dashboard
demo: /dashboard # optional: shows Try It in Demo Mode
video: create-a-class.mp4 # optional: a file in help/video/
length: 1:40 # optional: the video's length, shown under it
keywords: # optional: more words Search Help should match (labels and headings already count)
  - CSV
labels: # every label the body puts in bold, exactly as the app shows it
  - Add Student
  - 'Import Roster: Review Changes' # quote a label that holds ": "
next: # optional: slugs for the Next box
  - set-up-grading
shots: # optional: pictures for scripts/help-shots.mjs
  - file: add-your-students.jpg
    route: /dashboard
    steps:
      - click role=button[name="Class Settings"]
      - click main >> text=/^Students/
      - click role=button[name="Add Student"]
    clip: 252,252,1176,548 # x,y,width,height in CSS pixels; or selector: <css>
    # width: 390 and height: 844 take a phone-sized picture (default 1440 by 900)
---
```

Sections, in nav order: Getting Started, Class Settings, Assignments, Gradebook, Observations, Reports, Student Page and Student Voice, Phone App, Privacy and Your Data, and Reference (Glossary, What's New and the other standing pages, listed under the line at the foot of the nav).

Keyboard Shortcuts (`generated: keyboard-shortcuts`) is drawn from `KEYBOARD_SHORTCUTS` in `shared/constants.js`; a shortcut with an `aria-keyshortcuts` goes there, not in the article.

The summary opens the article. Search Help matches the title, summary, labels, headings and keywords.

### Body

The Markdown is a small subset: `##` and `###` headings, paragraphs, numbered and bulleted lists, `**bold**`, `*italic*` (or `_italic_`, as Prettier writes it), `> note` paragraphs, links and pictures.

- Link to another article by its slug: `[Set Up Grading](set-up-grading)`. The build fails on a slug that has no article.
- A picture is a line of its own: `![What the picture shows](img/file.jpg 'The caption.')`. A numbered list can stop for a picture and carry on with `3.`.
- Put every label the steps quote in bold, and list it under `labels`.

### Wording

Help is written in textbook register: neutral, precise and short, in the words a teacher expects in that spot.

- Open with a one- or two-sentence definition in the third person: "A class is built from one or more BC curriculum courses."
- Steps are imperative and quote labels word for word: "Select a **Grade**, a **Subject** and one or more **Courses**, then choose **Next**."
- State conditions plainly ("If a class already exists, …"). Use the passive where the actor is obvious ("These can be changed later in Class Settings.").
- No "you", "let's" or "we", no questions, exclamations, reassurance or filler.
- One picture per article, one Next box. No email address anywhere: the footer's Report a Problem link opens the form in the app.
- Student names come only from the Demo Mode sample class (`shared/seed-data.js`).

## Retake the Pictures

```bash
node scripts/help-shots.mjs                 # every article
node scripts/help-shots.mjs add-your-students
```

It builds `dist/`, serves it under the production CSP, opens a fresh Demo Mode at 1440 wide and 2x for each shot, goes to `route`, runs the `steps`, and saves the `selector` element or the `clip` area as a JPEG. Set `HELP_SHOTS_URL` to use a server already running. Run it by hand after a UI change; CI does not.

Steps are one per line, with Playwright selectors: `click <selector>`, `fill <selector> | <text>`, `select <selector> | <option label>`, `upload <selector> | <repo file>`, `hover <selector>`, `press <key>`, `scroll <selector>`, `wait <ms>`. Clicks and fills use the first matching element that is on screen. A shot can list `flags:` (build flags from `shared/build-flags.js`) to turn on for its picture, for work still behind one.

## Make a Video

An article with `scenes:` gets a narrated video, built from Demo Mode like the pictures and rebuilt the same way after a UI change. Each scene is one line the narrator says and the steps shown while it is said:

```yaml
video: create-a-class.mp4 # the file in help/video/
length: 1:08 # the build prints it
scenes:
  - say: 'Pick the grade, Grade 8 here, then tick each course the class covers.'
    steps:
      - click role=radio[name="Grade 8"]
      - point .cw-rail @covers
```

```bash
cd scripts/help-video && npm install && cd -    # once
node scripts/help-video/build.mjs create-a-class --check        # run the steps fast, a still after each
node scripts/help-video/build.mjs create-a-class                # the video
node scripts/help-video/build.mjs create-a-class --render-only  # redraw from the last recording
```

Steps take the same verbs as the pictures, plus `point <selector>`, which zooms to an element and lights it without touching it. A step happens as the narrator finishes the word after `@`; without one it waits for the label in the selector's `name="…"`. Everything a step touches must be on screen in a 1440 by 900 window; `scroll <selector>` glides an element to the middle of it first. The narration is written like the steps, in plain spoken sentences, and says each label it points at; the captions set those labels in bold.

The build runs on the Mac: Kokoro reads the lines locally (nothing is sent anywhere), Playwright plays the steps in Demo Mode to the narration's clock, and Remotion (`scripts/help-video/src/`) writes `help/video/<name>.mp4` and a poster `<name>.jpg`, with the music theme (`music.mjs`), captions, a title card and a Next card from the article's `next`. Its packages live in `scripts/help-video/package.json`, apart from the app's, so CI never installs them.

The trailer on the help home page is made by `node scripts/help-video/trailer.mjs --music` into `test-results/trailer/`: copy the video and poster into `help/video/` as `fullvision-trailer.mp4` and `.jpg`, and set `TRAILER.length` in `scripts/build-help.mjs` if it changed. Which videos are still to make: `docs/plans/help-videos-plan.md`.

## What the Tests Check

- `tests/help-labels.test.js` (the drift test): every `labels` entry appears word for word in `teacher/*.js`, `teacher/*.html`, `teacher-mobile/*.js`, `teacher-mobile/index.html`, `shared/*.js` or `login.html`, and every bold phrase in an article is one of its labels. Renaming a button fails this until the article is updated, and its `checked` date moved.
- `tests/help-build.test.js`: the build runs; every `index.json` entry has a page and a fragment; Getting Started comes first in order; every picture exists; the home page opens with the trailer; every page has the Updated line and Report a Problem, and no email address; fragments hold only the article.

When a test fails after a UI change, follow the article's steps in Demo Mode again, fix the wording and labels, retake the picture, and set `checked` to the day.
