# A Picture on a Quiz Question: Where It Is Kept and How It Is Made (2026-12-08)

Colin: 2 MB, 1600 px, the question only. Points 3, 5 and 8 await his OK.

1. **Kept in Canada, never public.** One private bucket in `ca-central-1`, 2 MB a file, WebP or JPEG only. A teacher reaches only their own class's pictures; a student only through the edge function, by a link that works for 10 minutes.
2. **One row a picture**, with its Description for Screen Readers (1 to 300 characters). A question names its picture.
3. **Made on the teacher's device**, location stripped. Drawn again at 1600 px on the long side, never larger, as WebP (JPEG in Safari), stepped down until it is 2 MB; one still over is refused in plain words.
4. **HEIC.** Where the browser opens it. Elsewhere the Quiz Creator says "This picture type can't be opened here. Save it as JPEG or PNG and try again." No HEIC decoder is added.
5. **The Description is required.** Without one the assessment does not save. It is the picture's alt text everywhere.
6. **Sent as a handout file is.** Held until the assessment saves, then uploaded through the photo queue; offline, each step waits.
7. **Where the student sees it.** Under the question's words on the student page, in Preview as a Student, the Creator's preview, By Question and Class Results, with View Full Size.
8. **Removed** when no question names it. A removed quiz, assessment or class takes its pictures. A picture never saved to a question is swept once a day old (see `2026-12-08-quiz-picture-sweep.md`). A removed picture's name is never reused.
9. **Copied** with the quiz, to a new id, so each class's quiz stands alone.
10. **What cannot be shown says so:** "The picture can't be shown." A picture that could not be kept or sent is dropped and the sync dot says so.

No grade or score changes: a picture scores nothing.
