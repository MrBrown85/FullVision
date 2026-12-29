# Word Files Become Writing

A student's .docx becomes writing in the browser (mammoth.js, `vendor/mammoth/`); the original is kept for the teacher (`docs/decisions/2026-12-01-keep-word-original.md`); a .doc or .pages is kept as a file (`keepFile`). Built and released; migrations `2026113001` and `2026120106` are applied.

Not built:

- A Word file in Add Work for the Class and the phone's Add Work (they still say "Save it as a PDF first"; `features/add-work/`, `teacher-mobile/add-work.ts`).
- A revision sent as a kept file; the student's sent card naming a kept file; the Work Wall's tile for one.

Waits on Colin:

1. **Text boxes:** their words are kept as paragraphs. Drop them instead?
2. **Footnotes and endnotes** come across as a numbered list at the end, with the [1] marks left in the text. Keep, or drop?
3. **.doc and .pages show in the chooser** so their steps can show.
4. **Can students download their writing as a Word file?** Not today.
5. **Can the teacher read writing a student has started but not sent?** Not today: Write Your Work decision 4 says the teacher sees nothing until Send. It would need a migration and a line in the student's editor.

Owed: a Google Docs .docx export test (needs Colin's account), a real iPhone and iPad.
