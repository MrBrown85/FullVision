# Writing Help Articles

The help site at fullvision.ca/help is built from Markdown in `help/articles/`. The in-app Help panel reads the same articles. This page covers how to add or change an article, make its pictures, and what the tests check.

## How the Site Is Built

`scripts/build-help.mjs` reads `help/articles/*.md` and writes:

| File                         | What it is                                                                                            |
| ---------------------------- | ----------------------------------------------------------------------------------------------------- |
| `help/<slug>.html`           | The full page, served at `/help/<slug>`.                                                              |
| `help/index.html`            | The landing page, served at `/help`: Getting Started in order, then every topic.                      |
| `help/fragments/<slug>.html` | The article alone (`<article class="help-article">`), for the in-app Help panel.                      |
| `help/index.json`            | `[{slug, title, section, summary, pages, video, demo, aliases}]`, for Search Help and the Help panel. |

These four are built on every deploy and not committed. The repo holds only the Markdown and the pictures in `help/img/`. To see the site locally, run `node scripts/build-help.mjs`, then open `/help/<slug>.html` (not `/help/<slug>`) on `npm run dev:local`.

## Add an Article

An article is one job in the new app, or a reference page (Glossary, What's New, an overview: `kind: reference`). One file makes the page, its pictures and its video.

1. Serve a build of the site: `node scripts/help-site.mjs` (its first lines say how to build it).
2. Do the job in Demo Mode first, and write the steps from what the screen shows, never from memory. `node scripts/help-look.mjs --at /assignments '<step>' …` saves a picture and every name on screen after each step.
3. Create `help/articles/<slug>.md`. The slug is the address: lower-case words joined by `-`.
4. Fill in the front matter and the walk (below), then the body.
5. Run `node scripts/help-walk.mjs <slug>` until its list is empty. It plays the walk, takes the pictures and names every fault.
6. See the page: `node scripts/build-help.mjs`, then `/help/<slug>.html`. While other articles are half-written, `--tolerant` names what is wrong with them and builds the rest, and `--out <folder>` keeps it apart.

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
aliases: # optional: old slugs whose addresses open this page
  - import-students
window: 390x844 # optional: the phone app's size (default 1440x900)
open: /s/#demo-card # optional: an address opened in place of Demo Mode's sign-in
setup: # optional: steps played before step 1, with no picture
  - click role=link[name="Class Settings"]
walk: # one entry for each numbered step of the body, in order
  - do:
      - click role=tab[name="Students"]
    alt: Class Settings, with the Students tab ringed.
  - do:
      - click role=button[name="Add Student"]
    alt: The Students tab, with Add Student ringed.
    crop: role=tabpanel[name="Students"] # optional: the panel the picture shows
    ring: role=button[name="Add Student"] # optional: what is ringed, when it is not the last action's target
    fresh: true # optional: a new Demo Mode before this step, for a second short job
    done: # optional: a finished screen after this step
      see: role=dialog
      alt: The form for a new student.
done: # the finished screen at the end: `see` must be on it
  see: role=heading[name="Add Student"]
  alt: The form for a new student, ready to fill in.
---
```

Sections, in nav order: Getting Started, Class Settings, Assignments, Gradebook, Observations, Reports, Student Page and Student Voice, Phone App, Privacy and Your Data, and Reference (Glossary, What's New and the other standing pages, listed under the line at the foot of the nav).

Keyboard Shortcuts (`generated: keyboard-shortcuts`) is drawn from the new app's own list, `SHORTCUTS` in `features/help/model/shortcuts.ts`, the one its Keyboard Shortcuts window shows; a new shortcut goes there, not in the article.

The summary opens the article. Search Help matches the title, summary, labels, headings and keywords.

### Body

The Markdown is a small subset: `##` and `###` headings, paragraphs, numbered and bulleted lists, `**bold**`, `*italic*` (or `_italic_`, as Prettier writes it), `> note` paragraphs, links and pictures.

- Link to another article by its slug: `[Set Up Grading](set-up-grading)`. The build fails on a slug that has no article.
- A numbered step has its picture put under it by the build. More than eight steps may be two jobs.
- On a reference page a picture is a line of its own: `![What the picture shows](img/file.jpg 'The caption.')`. A numbered list can stop for a picture and carry on with `3.`.
- Put every label the steps quote in bold, and list it under `labels`.

### Wording

Help is written in textbook register: neutral, precise and short, in the words a teacher expects in that spot.

- Open with a one- or two-sentence definition in the third person: "A class is built from one or more BC curriculum courses."
- Steps are imperative and quote labels word for word: "Select a **Grade**, a **Subject** and one or more **Courses**, then choose **Next**."
- State conditions plainly ("If a class already exists, …"). Use the passive where the actor is obvious ("These can be changed later in Class Settings.").
- No "you", "let's" or "we", no questions, exclamations, reassurance or filler.
- A picture for every step, one Next box. No email address anywhere: the footer's Report a Problem link opens the form in the app.
- Student names come only from the Demo Mode sample class (`data-api/sampleClass.json`).

## The Walk

Steps are one per line, with Playwright selectors: `click <selector>`, `fill <selector> | <text>`, `select <selector> | <option label>`, `upload <selector> | <repo file>`, `hover <selector>`, `press <key>`, `scroll <selector>`, `wait <ms>`, and `point <selector>`, which touches nothing: for a step that only reads the screen. The first match on screen is used.

**A step finds its button by the name the page prints:** `role=button[name="Save"]` or `text="Save"`. The name of what a step's last action presses is in bold in that step. Any other name in its selectors, such as the region or the row it is in, is in bold there or earlier in the same `##` section. A student's name need not be bold. A selector must match one thing on screen, and never depend on order alone. Every bold phrase in a step must be on screen during it.

```bash
node scripts/help-walk.mjs reporting-terms            # play it, take its pictures
node scripts/help-walk.mjs reporting-terms --check    # play it only
```

Every page is played each night (`new-app-nightly.yml`, the `help` job: `node scripts/help-walk.mjs --all --check`). A button renamed or moved since a page was written fails that run, which names the page and the step, and opens or updates the issue labelled `new-app-nightly-failing`. Mend the page, retake its pictures and, if it has one, record its video again.

`HELP_URL` names a running site; without it the script serves `dist-help` itself. Run it by hand after a UI change. The pictures are replaced only when the page passes.

- Picture _k_ (`help/img/<slug>-<k>.jpg`) is taken just before step _k_'s last action, its target ringed. The first is the whole window. Later ones show the step's `crop`, else the open dialog, else the main area, which is often half empty: give most steps a `crop`.
- A finished screen (`<slug>-done.jpg`, or `<slug>-<k>-done.jpg` after a step) has no ring and is the whole window unless it has a `crop`. Each page needs at least one. Its `see` must be something that shows only once the job is done, never before or on the way.
- Everything a step touches must be in the window: `scroll` to it first.
- `alt` is one plain sentence saying what the picture shows, for a teacher who can't see it.
- `HELP_RING` is the ring's look: `a` (the default), `b` (the rest a little darker) or `c` (with the step's number).

A reference page may keep one picture under `shots:` (`file`, `route`, `steps`, and a `clip` or `selector`), taken by `node scripts/help-shots.mjs <slug>` from the same site, with a picture line in its body.

## Pages for Students

The pages under **For Students** are written for students, not about them. Their slug starts `student-`, their `section` is `For Students`, their `window` is `390x844` and they `open:` the student demo (`/s/#demo-card`, or the variant with the job's sample: `-reflect`, `-revise`, `-team`, `-rec`). The demo opens on the card screen, so a page that is not about signing in passes it in `setup:`. `crop: body` on each step keeps the whole phone in the picture. The steps are shorter than a teacher's, twelve words or fewer, in the student page's own register (`docs/design.md`): **View**, **Hand In**, **Submit**, no "you". A student page links only to other student pages.

Demo Mode's class is dated from the day it opens. A page whose steps name its dates says `today: YYYY-MM-DD`, and is played as on that day.

## Make a Video

An article with `scenes:` gets a narrated video, built from Demo Mode like the pictures and rebuilt the same way after a UI change. It may leave a step of the walk out, never add or reorder one (`point`, `scroll`, `hover` and `wait` are free). Each scene is one line the narrator says and the steps shown while it is said:

```yaml
video: create-a-class.mp4 # its poster, create-a-class.jpg, is in help/video/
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
node scripts/help-video/publish.mjs ../FullVision-help-video      # send the videos to their own repository
```

The videos are not kept in this repository: it would grow by every recording, for good. The build leaves each `.mp4` in `help/video/`, where git ignores it, beside its poster, which is committed. `publish.mjs` copies the videos into a checkout of `MrBrown85/fullvision-help-video`, each under a name that carries its contents' hash, and writes `help/video/videos.json`: that site's address and what each video is called there. The Help pages and the Help panel take a video's address from that list, and a test checks each page's `video:` against it. Commit and push there, then commit the list and the poster here. Netlify serves that repository as its own site; the app's policy allows a video from that one site. A video is 1280 wide, about 4 MB a minute.

Steps take the same verbs as the pictures, plus `point <selector>`, which zooms to an element and lights it without touching it. A step happens as the narrator finishes the word after `@`; without one it waits for the label in the selector's `name="…"`. Everything a step touches must be on screen in a 1440 by 900 window; `scroll <selector>` glides an element to the middle of it first. The narration is written like the steps, in plain spoken sentences, and says each label it points at; the captions set those labels in bold.

The build runs on the Mac: Kokoro reads the lines locally (nothing is sent anywhere), Playwright plays the steps in Demo Mode to the narration's clock, and Remotion (`scripts/help-video/src/`) writes `help/video/<name>.mp4` and a poster `<name>.jpg`, with the music theme (`music.mjs`), captions, a title card and a Next card from the article's `next`. Its packages live in `scripts/help-video/package.json`, apart from the app's, so CI never installs them.

The trailer on the help home page is made by `node scripts/help-video/trailer.mjs --music` into `test-results/trailer/`: copy the video and poster into `help/video/` as `fullvision-trailer.mp4` and `.jpg`, and set `TRAILER.length` in `scripts/build-help.mjs` if it changed.

### Videos Still to Make

Each video is one task, a minute to a minute and a half. Check the article against the app first, fix it, then write scenes from it.

1. **For teachers:** Collect Student Work, Return Grades, Grade a Quiz, Grade Group Work Two Ways (it has scenes and no video), Get a Class List From MyEducation BC and Getting Ready for Report Cards.
2. **On your phone:** Use FullVision on Your Phone (it has scenes and no video), at phone size.
3. **For Your Students,** from the student page's Demo Mode at phone size: the pages under For Students.

No video for the Glossary, Keyboard Shortcuts, What's New or Where Your Data Lives. For Colin: do the student videos live in a For Your Students section of the help site, or on the student page itself?

## What the Tests Check

- `tests/help-labels.test.js` (the drift test), by the rules in `scripts/help-checks.mjs`: every `labels` entry is word for word in the new app's code (`app/`, `features/`, `ui/`, `data-api/`, `shared/`, `login.html`, and `teacher-mobile/` or `s/` for a page about those), or is a course, a competency or a student in Demo Mode; every bold phrase is a label; the walk matches the numbered steps; its names are in bold; the links lead somewhere; people are from Demo Mode's class; and each action in `scenes` is in `walk`, in order. A label that other screens use too is still found after one is renamed: only playing the page catches that. Pages in `tests/help-old-pages.json` are still written for the old computer app and are listed, not checked. Take a slug out when its page is converted.
- `tests/help-build.test.js`: the build runs; every `index.json` entry has a page and a fragment; Getting Started comes first in order; every picture exists; the home page opens with the trailer; every page has the Updated line and Report a Problem, and no email address; fragments hold only the article.

When a test fails after a UI change, fix the wording, labels and walk, run `node scripts/help-walk.mjs <slug>`, and set `checked` to the day.
