---
name: implement
description: Build one ticket, or the next one that is not blocked.
disable-model-invocation: true
---

1. Read the ticket and its spec in the main checkout's `.claude/work/<feature>/` (`/to-spec` says how to find it). With no ticket named, take the lowest-numbered one that is ready with every blocker done. Say its title and mark it doing.
2. Work in a worktree on the feature's branch, cut from `origin/main` if it is the first ticket.
3. Call the Skill tool with "tdd" for whatever the spec's What We Will Check names. Build the rest without tests.
4. Run the type checks and the tests for what changed. GitHub runs the full suite (CLAUDE.md rule 8).
5. Look at the result in the app, in Demo Mode, and tick each line of the ticket you saw to be true.
6. Commit and mark the ticket done with the commit.
7. When the last ticket is done, have the `reviewer` agent read the branch, fix what it finds, and open the one pull request.

Then tell Colin what they can now do and how to see it, and which ticket is next.
