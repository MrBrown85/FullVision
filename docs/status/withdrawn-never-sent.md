# A Student Withdrawn Before Reaching the Server Is Sent

Step 5b of the move to the server (`docs/status/device-only-to-server.md`). Released Dec 16 2026 in #2761 (merged in #2760). No migration.

A student added in a class still being made offline and then withdrawn, or one whose own save was refused, was only in that device's Withdrawn list, with every mark they had. Now one who holds work (a mark, a note, a status, a goal, anything) is sent as a withdrawn student: re-enrolled, sent by the roster save and each record's own save, and withdrawn again once their create is in the outbox (`shared/withdrawn-never-sent.js`). It runs when the class's own create lands and at a class load with nothing waiting to be sent. One with no work stays on that device only.

Not built: the daily count of such entries ("W"), the `fv-sent-up:<class>:withdrawn` note, and sending their level overrides and observations (those wait for the step that sends them for every student).
