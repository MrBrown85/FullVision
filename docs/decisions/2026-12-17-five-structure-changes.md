# Five Structure Changes After the Stack Decision (2026-12-17)

Points 1, 2 and 4 are now part of `2026-12-26-a-new-data-layer-and-database.md`. Point 3 superseded by `2026-12-21-rebuild-in-react-and-swift.md`. The current app keeps to it until it is deleted. The order of points 1 and 2 superseded by `2026-12-21-old-code-guards-and-later-changes.md`: they wait until after the switch.

Colin, Dec 17: "Yes, write it up." Adds to the stack decision and replaces none of it. Each is its own plan; a data-layer change gets a design and an independent review first.

1. **Ids are made on the device.** A new record gets its permanent UUID when created; the create RPCs insert it, and a repeat does nothing. This ends re-keying, which has caused a run of bugs. A create whose id exists and is another teacher's is refused. Once built, supersedes CLAUDE.md rule 6: any non-UUID id reaching the database is a bug.
2. **Demo Mode is a stand-in server** answering the same RPCs in the browser, so the app does not know which server it talks to and every feature works in Demo by construction. After a PGlite spike. Demo stays the only sample data.
3. **One folder per feature.** Each feature's code, CSS and tests in one folder, with `desktop/` and `phone/` screens over one shared state and actions file; a feature's CSS loads with its page. Moved, not rewritten, one feature per pull request.
4. **One file per database function and table**, as Supabase declarative schemas, with migrations written by `supabase db diff`. Colin still applies every migration. Two clean-ups ride with it, each shown to Colin first: revoke direct table writes from signed-in users, and drop the RPCs nothing calls.
5. **Tests run the app; they do not read its code as text.** A new test may not read an app file's source; a rule about wording, style or structure becomes a lint rule. Goal: a pull request's checks under 10 minutes.

## Order and size

After the work in flight (Bridges Off, Vite slice 6, the two-tabs fix): item 4 (about four evenings), then 1 (about five), then 2 (about four, with the spike), then 3 and 5 together, about one evening per feature.

Nothing a teacher or student sees changes, nor Colin's reviews or the guards.
