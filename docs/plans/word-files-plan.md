# Word Files Become Writing

Colin, Nov 30 2026: a student's Word file, sent anywhere work is sent, becomes Write Your Work writing. The conversion runs only in the browser (mammoth.js, `vendor/mammoth/`). Dec 1: the .docx is also kept as a teacher-only download (`docs/decisions/2026-12-01-keep-word-original.md`), and a .doc or .pages is kept as a file with no writing (`keepFile`). Status: `docs/status/word-files.md`.

Built and released: the student's converter, Check Your Writing and refusal cards (#2078); the teacher's Add Work in the grader and the row's + and the kept original (#2080, migration `2026113001`); the student design reviews (#2082); highlight, superscript, subscript and Symbols (audio plan W1); Keep .pages and .doc (`2026120106`).

## Still to build

- **Add Work for the Class and the phone's Add Work** take a .docx the same way. Today they say "Save it as a PDF first" (`teacher-mobile/add-work.ts`).
- **A kept file:** a revision sent as a kept file (Choose Another File stays there today); the student's sent card naming the file; the Work Wall's tile.

## For Colin

1. **Text boxes:** mammoth keeps their words as paragraphs, and the build keeps them. Drop them instead?
2. **Footnotes and endnotes** come across as a numbered list at the end, with the [1] marks left in the text. Keep, or drop?
3. **No progress bar** while converting (mammoth gives none); the card says "Turning it into writing on this device…".
4. **.doc and .pages show in the chooser** so their steps can show.
5. **Can students download their writing as a Word file?** Not today. It could be built in the browser. A later slice, on his word.
6. **Can the teacher read writing a student has started but not sent?** Not today: Write Your Work decision 4 says the teacher sees nothing until Send. It would reverse that decision, need a teacher read function (a migration), and a line in the student's editor.

## Owed checks

A Google Docs .docx export (needs Colin's account), a real iPhone and iPad.
