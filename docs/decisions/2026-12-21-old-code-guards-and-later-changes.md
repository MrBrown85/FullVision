# Old-Code Guards Go With the Old App, and Two Changes Wait (2026-12-21)

Adds to `2026-12-21-rebuild-in-react-and-swift.md`. The switch is the day teachers move to the rebuilt app and the old one is deleted.

Supersedes, in this folder: point 10 of `2026-12-11-stack-for-one-owner-and-agents.md` for the three guards in point 1 only, and the order of points 1 and 2 in `2026-12-17-five-structure-changes.md`.

1. **Three guards go when the old app is deleted, not before:** the debt counts, the size exceptions list and the innerHTML audit. They only measure old code, and the new code has its own rules with no exceptions.
2. **Every other guard stays,** the size limits included.
3. **Two of the December 17 changes wait until after the switch:** ids made on the device, and Demo Mode as a stand-in server. The rebuild needs neither. One file per database function and table is unchanged.
