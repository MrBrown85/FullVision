# A Student Withdrawn Before Reaching the Server Is Sent

Step 5b of the move to the server (`docs/status/device-only-to-server.md`). Released in #2761: a student withdrawn before their create reached the server is sent if they hold any work (`shared/withdrawn-never-sent.js`).

Not built: the daily count of such entries ("W"), the `fv-sent-up:<class>:withdrawn` note, and sending their level overrides and observations (they wait for the step that sends them for every student).
