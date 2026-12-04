# The Help Video Tree

Every help video FullVision needs, in the order a teacher meets them. Drafted Dec 3 2026. Colin approved the tree on Dec 3, with a sixth branch for students.

Each video is one task, about a minute to a minute and a half, built from Demo Mode by `scripts/help-video/build.mjs` from its article's `scenes:` (`docs/help-authoring.md`, "Make a Video"). Each ends on a Next card, so a branch plays as a chain. New videos use the music theme (`scripts/help-video/music.mjs`).

Marks: **Live** is on `main`. **Article** has a help article; it needs only scenes. **Write first** needs an article before a video. **Wait** is behind a build flag and not released.

## 0. FullVision in Two Minutes

The district trailer, at the top of the help home page (`help/video/fullvision-trailer.mp4`). **Done** (PR 2345).

## 1. Getting Started (first day)

The chain from no class to a first grade.

1. Create a Class From the BC Curriculum. **Live**, 1:08
2. Add Your Students. **Live**, 1:15
3. Get a Class List From MyEducation BC. **No video**: it happens in MyEd.
4. Set Up Grading. **Live**, 1:30
5. Create Your First Assessment. **Live**, 1:21
6. Grade an Assessment. **Article**
7. Read the Gradebook. **Article**

## 2. Every Week (assessing)

1. Score a Student From the Gradebook. **Article**
2. Build and Grade With a Rubric. **Article**
3. Record Observations. **Article**
4. Work Through the Inbox (To Grade and Roll Call). **Write first**
5. Grade Group Work (The Group or Each Student). **Write first**
6. Make a Quiz. **Article**
7. Edit Many Assessments at Once. **Article**
8. Use the Assignments Calendar. **Article**

## 3. The Student Page

1. Turn On the Student Page and Print Cards. **Write first**
2. Collect Student Work (the Student Work card: what students may send, Late Work). **Write first**
3. Comment on Student Writing. **Article**
4. Post Bulletins. **Article**
5. Set Up a Reflection (Reflect). **Write first**
6. Print Sticker Sheets. **Article**
7. Grade a Recording. **Wait** (`recordings`)
8. Work Together (pairs and groups). **Wait** (`workTogether`)

## 4. Reporting (term end)

The chain for report cards. Next report cards: Feb 5 2027 (Grandview Heights), so this branch is wanted by about Jan 11.

1. Reporting Terms. **Article**
2. Write Comments. **Article** (`fill-in-the-term-questionnaire.md`)
3. Generate Report Comments. **Article**
4. Print Report Cards. **Article**
5. Print Grades. **Article**

Getting Ready for Report Cards stays a written guide that links these five.

## 5. On Your Phone

1. Use FullVision on Your Phone. **Article.** Recorded at phone size: an observation, a score and a bulletin.

## 6. For Your Students

Short clips a teacher plays in class, recorded from the student page's own Demo Mode (an article's `open:`, as the trailer's student shots are). Phone-sized, since most students use a phone.

1. Sign In With Your Card. **Write first**
2. Find Your Work (To Do, Sent, Back). **Write first**
3. Send Your Work (a photo, a file, typed work or a link). **Write first**
4. Read Your Feedback and Send a Revision. **Write first**
5. Answer a Reflection. **Write first**
6. Read Bulletins. **Write first**
7. Record Your Work. **Wait** (`recordings`)
8. Work Together. **Wait** (`workTogether`)

Where they live is open: a For Your Students section of the help site, or the student page itself.

## No Video

Glossary, Keyboard Shortcuts, What's New, Where Your Data Lives. They are reference reading.

## Counts

4 live, plus the trailer. 17 have an article and need only scenes. 11 need an article first. 4 wait for release. 28 to make now.

## Order

1. Finish Getting Started: Grade an Assessment, Read the Gradebook (2).
2. Reporting, before January (5).
3. Every Week, the ones with articles (6), then the Inbox and Group Work once their articles exist.
4. The Student Page.
5. The phone.
6. For Your Students.
7. Recordings and Work Together, teacher and student, after their release.

## Before Each Video

Check the article against the app first. The pilot found steps that no longer matched (`create-your-first-assessment` step 6, a button's name in step 5). Fix the article, then write scenes from it, so the video and the words agree.

## Colin's Calls, Dec 3 2026

- Student videos are a sixth branch.
- The trailer goes on the help home page (PR 2345).
- The four live videos get the music theme, and Set Up Grading and Create Your First Assessment are re-recorded.

Still open: where the student videos live.
