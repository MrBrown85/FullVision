---
name: to-tickets
description: Break a spec into small tickets, each a working slice, with what blocks each one.
disable-model-invocation: true
---

# To Tickets

Break the spec into **tracer bullets**: tickets that each cut a thin, complete path through every layer (database, data layer, rules, screen, test) and that Colin could open and see working.

## Steps

1. Read the spec in the main checkout's `.claude/work/<feature>/` (`/to-spec` says how to find it), or work from the conversation.
2. Look for a change that would make the rest easy. It goes first, as its own ticket.
3. Draft the slices. Size each to what one agent can finish in one fresh session; an agent's reach, not a person's day.
4. Give each ticket what it is **blocked by**. One with nothing blocking it can start now.
5. Show Colin the numbered list: title, what they will be able to see or do, blocked by. Ask one question: is this the right breakdown? Change it until it is.
6. Write one file per ticket, `.claude/work/<feature>/tickets/<NN>-<slug>.md`, blockers first.

```markdown
# <NN>: <Title>

**What to build:** what works at the end, from the teacher's or student's side.
**Blocked by:** ticket numbers, or None
**Status:** ready | doing | done (commit)

- [ ] What must be true when it is done
```

## Rules

- **Tickets are not pull requests.** A spec's tickets share one branch and land in one pull request. Grade math, a migration and anything else `docs/testing.md` lists as "Alone" gets its own.
- **A step only Colin can do** (a yes to a database change, new words on screen, something in their accounts) is its own ticket, headed "Colin:", with the one thing they do.
- **A wide change** (one rename across hundreds of places) is not a slice. Add the new form beside the old, move the callers over in batches, then remove the old: a ticket for each.
