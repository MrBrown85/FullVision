# The Word File Is Kept for the Teacher (2026-12-01)

Colin, Dec 1 2026: "keep the original word file as a download for teachers." This changes point 2 of DECISIONS.md, "A Word file becomes writing", which said the .docx itself is not kept. Plan: `docs/plans/word-files-plan.md`, "The Word file kept".

1. **The writing is still the work.** Students see it, and teachers grade it and pin comments to it, as before.
2. **The .docx is also kept with the submission**, whole, for the class's teacher to download, for work where formatting is marked. Students never get an original, their own or another's.
3. **Kept like photos, more tightly.** In this project's storage in Canada, in a private bucket of its own (20 MB, the Word document type only) that no signed-in or visiting role can read or write; only the student-submit edge function reaches it. The edge function checks the bytes before keeping a file: a Word document (a zip with `[Content_Types].xml` and `word/document.xml`), never a macro-enabled one. The download is a 60-second link served as an attachment, never shown in the page.
4. **It goes with its submission**, and by Keep Photos Until with the class's pages; one not finished in two hours is deleted.
5. **Quietly.** If keeping the file fails, the writing is handed in anyway and nothing is said.

Not changed: the conversion runs only in the browser, tracked changes come in as accepted, and there is no new setting.
