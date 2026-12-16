# French Immersion in the BC Curriculum Bank, in English (2026-12-15)

Colin, Dec 15, after a French Immersion teacher trying the app found no BC French competencies: "just English". It narrows `DECISIONS.md`, "The BC curriculum bank" 1, whose scope was every grade 8–12 course "except second languages".

1. **The French Immersion courses join the bank.** These are the Ministry's Français langue seconde - immersion courses for grades 8–12: 12 courses, 214 curricular competencies (`fral` on curriculum.gov.bc.ca).
2. **In English, from the Ministry's English files,** like every other area. The Ministry publishes each of these courses in English and in French (`en_fral_…` and `fr_fral_…`); `scripts/bc_curriculum.py` copies the English one word for word. Course names stay as the Ministry's English pages give them, which is in French ("Français langue seconde - immersion 9", "Communication orale 11").
3. **Everything FullVision writes for them is English too:** names, I Can statements, comment phrases, course-set sentences and proficiency descriptors.
4. **The Ministry's French text is not stored.**
5. **Built in the bank's stages, with Colin's approvals as for the other subjects.** He read and approved the names ("Names look good") and the I Can statements ("Approve them"). For the comment phrases, proficiency descriptors and course-set sentences he chose the Nov 2 rule again ("Yes, same rule"): approved after one independent checklist review and one fix round, not read line by line. The reviews are in `docs/course-sets/review/fral-*.md`.
6. **A French Immersion class gets the language-arts comment wording** (`ela` in `teacher/comment-bank.js`), since the courses are language arts taught in French.

What it does not change: second languages (Core French, Spanish, Punjabi and the rest, `languages` on the Ministry site) and Français langue première stay out of the bank. The app stays English only.
