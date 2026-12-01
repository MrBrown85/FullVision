# Word files become writing

Colin, Nov 30 2026: "students should be able to upload a word file as a submission, anywhere, really, and it should convert to whatever type of tile is most analogous to the rich text doc that they can create." Set ahead of the audio work. The design is the row "Word Files Become Writing" on the audio board (https://claude.ai/artifact/RJgA5jyxNd2TzFLRcgbGJQ): 63 Choosing a Word File, 64 Check Your Writing From Word, 65 Files That Can't Turn Into Writing. Colin has not ruled on its details; the questions below are his.

A .docx chosen where work is sent turns into Write Your Work writing (`docs/plans/student-writing-plan.md`), the same JSON a student makes with Write It Here, on the student's own device. Nothing about the file goes to a server or another service; the .docx itself is never stored.

## How it works

- **Where.** Choose a File and Add Page or File on Check and Send take a .docx wherever writing is taken: every piece that takes work (decision 6 of Write Your Work), a new send, a replacement and a revision. The line under the ways in reads "Photos, PDFs or Word files." (photos and files) or "Photos or Word files." (photos only).
- **Converting.** `shared/word-writing.js` checks the file by its bytes, then reads it with mammoth.js (BSD-2-Clause, `vendor/mammoth/`, loaded only when a Word file is chosen) and runs mammoth's HTML through the paste cleaner (`shared/writing-paste.js`), so only the blocks and marks the writing rule allows come through.
- **Kept:** the words, two heading sizes (Heading 1 and Title; Heading 2 to 6 and Subtitle), bulleted and numbered lists with their levels, tables, bold, italic, underline, a link's address as text, the words in text boxes, and footnotes and endnotes as a numbered list at the end. **Dropped:** fonts, colours, sizes, layout, Word comments. Tracked changes come across as if accepted.
- **Pictures** in the file go along as photo pages, after any photos already chosen, while the send has room (30 pages). A picture the browser cannot draw (Word's EMF and WMF drawings) or smaller than a readable page (640 pixels on its long side) is left out, and the check screen says how many.
- **Check Your Writing** shows first: what came across ("612 words came across.", "2 pictures go along as photos.", "Fonts and colours were left out.", "Tracked changes are shown as accepted." and "Word comments were left out." when they apply), the writing on its white sheet, Edit, and the send button naming what goes ("Send My Writing and 2 Photos"). If the student had started writing for this piece, it says "This takes the place of the writing you started." Back leaves everything as it was.
- **Edit or Send** saves the writing as the piece's draft (the `writing-save` route, or Demo Mode's drafts), adds the pictures to the pages, then opens the editor or sends as Write Your Work does. The teacher grades it as writing, with pinned comments; nothing new on the teacher's side.
- **Can't convert** (artboard 65), each as a card with the file's name and Choose Another File:
  - A Pages File: "In Pages, tap ⋯, then Export, then Word. Then choose it here."
  - An Older Word File (.doc): "Open it in Word and save it as a Word Document (.docx). Then choose it here."
  - A Word File With Macros (.docm, or a .docx holding macros): "Save it as a Word Document (.docx), then choose it here."
  - A Word File With a Password: "Save a copy without a password, then choose it here."
  - Longer Than 60,000 Characters: "Writing can be up to 60,000 characters. Save the part you need as its own file, or save it as a PDF."
  - No Words in This File: "Save it as a PDF, then choose the PDF."
  - Over 20 MB, or a file that is not a Word document inside: the plain sentence send.js already uses for a file it can't use.
- **Checked by bytes, not the name:** a zip holding `word/document.xml` is a Word document; `word/vbaProject.bin` or a macro-enabled content type is refused; `Index/` parts are a Pages file; the OLE signature is an older .doc, or a password-protected .docx (Word encrypts into OLE).

## Slices

1. **Students (this PR).** The converter, the vendored library, Check Your Writing and the refusal cards on the student page, Demo Mode, tests. No database change: the writing goes in through the routes Write Your Work already has.
2. **Teacher Add Work.** A teacher choosing a .docx for a student (the grader's Add Work, the row's +, Add Work for the Class) needs a way to hand in writing for a student, which the database does not have: today only `student_submit.writing_start` creates a submission with writing. That is a new function (say `add_student_writing(enrollment, assessment, body, mode, idempotency_key)`, owned by `fv_owns_enrollment`, checked by `_writing_plain`) and so a migration, which Colin sees before anything is applied. Until then a teacher's .docx still says "Save it as a PDF first."
3. **Recordings' extras**, when audio submissions exist, take a .docx the same way.

## For Colin

1. **Text boxes.** The design drops them; mammoth keeps their words as paragraphs, and the build keeps them, since they are the student's words. Drop them instead?
2. **Footnotes and endnotes** come across as a numbered list at the end, with the [1] marks left in the text. Keep, or drop?
3. **Writing already started** for the piece is replaced by the Word file, with the line on Check Your Writing; Back keeps the old writing. Is a line enough, or should it ask first?
4. **No progress bar** while converting: mammoth gives no progress, so the card says "Turning it into writing on this device…" instead of artboard 63's bar.
5. **.doc and .pages show in the chooser** so the steps for them can show; otherwise a phone greys them out with no reason.
6. **Your question, Nov 30: can students download their writing as a Word file?** Not today. It could be built the same way, in the browser with nothing sent anywhere (a small .docx written from the writing's JSON). A later slice, on your word.
7. **Your question, Nov 30: can the teacher read the writing a student has started but not sent, as in Teams?** (Students forget to send; in Teams the teacher sees the work in progress.) Not today: Write Your Work decision 4 says the teacher sees nothing until Send, and no teacher function reads a student's draft, though every draft is already saved on the server as the student types. It would reverse decision 4 and need a teacher read function (a migration) and a line in the student's editor saying the teacher can see it. Separate from this work.

## Tests

- **Converter** (vitest, `tests/word-writing.test.js`): real files from Mac Word 16 (`tests/fixtures/docx/mac-word-letter.docx`, `mac-word-tracked.docx`, made through Word on Colin's Mac with the author scrubbed) and Windows Word 2010 and 2016 (mammoth's own test files, BSD-2-Clause, in `tests/fixtures/docx/windows/`): headings, lists with levels, tables, marks, accented letters and emoji, a picture, tracked changes, a comment, a text box, footnotes. Refusals from bytes: .doc, a password-protected .docx, .docm, a renamed zip, a Pages zip, an empty file, 60,000 characters exactly and one more. Every result passes `WritingRule.validate`.
- **Browser** (Playwright, Demo Mode, `tests/e2e/student-word-file.spec.js`): choose the Mac Word letter, see Check Your Writing, Edit, back, send, and find it on the sent work; a .doc's card; at phone width and with a wide font; under a 4× CPU slowdown.
- **Owed:** a Google Docs .docx export (Colin makes one; Google Docs needs his account), and a real iPhone and iPad.
