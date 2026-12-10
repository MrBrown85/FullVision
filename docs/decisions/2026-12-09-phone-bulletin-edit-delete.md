# Edit and Delete a Bulletin From the Phone (2026-12-09)

Pin, Unpin and Share were added to a reminder's ⋯ the same day: `2026-12-09-phone-bulletin-pin-share.md`.

Colin, Dec 9 2026, passing on teachers' reports: "users would like to be able to edit bullitins from the teacher mobile app. as of now, once they write one, if there's a mistake, they can't edit it or delete it." Delete was there, at the foot of the Seen sheet behind "8 Not Seen", where nobody found it; Edit was not on the phone at all.

1. **⋯ under each sent bulletin,** after "8 Not Seen" or All Seen, opens an action sheet drawn as the Grade tab's row menu: the bulletin's first words, Edit, Delete This Bulletin in red, then Cancel on a card of its own (`teacher-mobile/bulletins-edit.js`). A bulletin still on the phone has Take It Back instead, and no ⋯.
2. **Edit opens Write a Bulletin on that bulletin,** titled Edit Bulletin, with Save for Post. As on the desktop: words, link, Stays Pinned Until (while the reminder is pinned), Linked To and Let Students React can change; the kind and the files cannot, so neither is offered. Save sends only what changed (`edit_bulletin`, the desktop's own call); students see Edited under it, as they do for a desktop edit.
3. **Save closes the sheet at once** and the bubble shows the change; with no connection it waits in the outbox, as Delete does. A refused edit puts the old words back on the bubble with "Your edit was not saved." and its reason, and the next Edit opens on what was typed. Cancel keeps it as it was. The new bulletin's draft is never touched by an edit.
4. **Delete asks first,** in the same words as before. Delete This Bulletin stays in the Seen sheet too.

Not changed: no Pin or Unpin on the phone (Colin, Dec 6: "i don't want unpin"), the desktop page, what students see beyond the Edited mark.
