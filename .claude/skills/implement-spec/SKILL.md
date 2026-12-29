---
name: implement-spec
description: Build a whole spec with several agents at once. Uses a lot of your plan; runs only when you type it.
disable-model-invocation: true
---

The spec's tickets are a **task graph**. The **frontier** is every ticket that is ready with its blockers done.

1. Read the spec and tickets in the main checkout's `.claude/work/<feature>/`. Tell Colin how many agents will work at once and wait for a yes. This Mac runs every build and test, so three is plenty.
2. Create the feature branch from `origin/main`.
3. Give each ticket on the frontier to its own `builder` agent, in its own worktree cut from the feature branch, on Opus 5.6 or Sonnet 5.6. Brief it with pointers: the ticket, the spec, and "call the Skill tool with tdd". Two agents never edit the same files.
4. As each finishes, merge its branch into the feature branch, mark the ticket done, and start what that unblocked.
5. When every ticket is done, have the `reviewer` agent read the whole branch. One fresh `builder` fixes what it found.
6. Open the one pull request, set auto-merge and confirm it. Remove the agents' worktrees.
