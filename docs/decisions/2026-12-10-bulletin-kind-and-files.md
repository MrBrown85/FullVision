# Edit Changes a Bulletin's Kind and Files (2026-12-10)

Colin, Dec 9 2026, after the quad and council reading of what a teacher expects to change about a sent bulletin: "do all 9 things (minus post to another class)". Pin, Unpin and Share on the phone are `2026-12-09-phone-bulletin-pin-share.md`; this is the rest.

1. **Edit changes the kind,** on the desktop and the phone. Made an announcement, a reminder is unpinned and links no assessment; made a reminder, an announcement is pinned, with Stays Pinned Until and Linked To if chosen (`bulletinEditPatch`, `shared/data-bulletin-files.js`).
2. **Edit changes the files.** Each of the bulletin's files has Remove, taken off only at Save (Cancel puts it back); Add a File adds a photo or a PDF as for a new bulletin. A swap is the new file added first, then the old one removed, so a bulletin with one photo and no words is never empty between them.
3. **A file needs a connection,** as posting one does. With none, Save says so and keeps the edit. On the phone the sheet stays open, Save greyed, until the server has the change.
4. **Students see Edited,** and only a file that has finished going up. Who has seen the bulletin and their reactions are kept.
5. **The server** (`migrations/2026121001_bulletin_kind_and_files.sql`): `edit_bulletin` takes `kind`; `add_bulletin_file` and `remove_bulletin_file` are new; a removed file's pages are queued for the removal worker as a deleted bulletin's are. `remove_bulletin_file` deletes data: Colin reviews the migration before it is applied.

Not changed: posting to another class (left for later, a board first), what a new bulletin offers, the student page's drawing.
