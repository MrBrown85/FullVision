# The Student Page Follows the Five Ticks

Slice P1 of `docs/plans/student-work-card-plan.md`: Check and Send offers only the ways in a piece's ticks allow (Photos, Files, Text Editor, Recording, Link), from the `takes` the student page's read carries (`docs/status/student-work-kinds.md`). The rule is `s/send-ways.js`; the student page and Preview as Student both draw through it.

Where it stands: built, not released. It waits on migration 2026120205 and the `student-submit` function from the database slice; before they are live the read has no `takes` and the page is exactly as before.

- **The ways in.** Use the Camera with Photos; Choose a File when it takes something (images with Photos, PDFs with Files, Word files with Text Editor, audio with Recording); Write It Here with Text Editor; Paste a Link with Link. Record Here's block (with Choose an Audio File and its own Paste a Link) is unchanged and comes first when Recording is on; Choose a File that would take only audio is left out beside it. The first button is the filled one.
- **The line under them** is today's for the ticks it was written for, and none for other ticks: "Take a photo of each page." with Photos alone; "Photos or Word files." and "Photos, PDFs or Word files." with Photos and Text Editor; "Photos or PDFs. Working in Word…" only with Photos and Files on and Text Editor off (its wording waits on Colin, slice P2).
- **No note and no Send button** on a piece that takes only a recording or a link: those send from their own screens.
- **Every page sent says where it came from** (`from`: `photo`, `pdf`, `word`), on a send, a replace, a revision and a send with writing.
- **Files off** (the 27 live `photos` pieces among them): a Word file's pictures are left out (Check Your Writing says how many), its file is not kept for the teacher and the screen does not say it is, a .doc or Pages file is not offered as a file, and no Send a PDF or Choose a PDF Instead shows. The page is the only check on the kept file and the .docx original until a later database slice.
- **Text Editor off:** Write It Here, Word files and a writing draft's card do not show and a send carries no writing; the draft stays on the server as the student's draft.
- **The ticks changed while the page was open** (`kind_off`): one sentence in the message line, the pages, note and draft kept, and the piece read again (`work` and the recording list) so the buttons match. A photo or PDF the piece does not take is refused on the page before anything is sent.
- **Not here:** Write It Here and Record Here in Preview as Student (the editor and the recording screens are not loaded in the teacher app, as before).
