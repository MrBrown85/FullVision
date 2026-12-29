---
name: to-spec
description: Turn this conversation into a one-page spec. No interview.
disable-model-invocation: true
---

Write down what has already been settled in this conversation. A gap is a question for Colin, listed at the end; never fill it with a guess.

## Where it goes

The repo is public, so specs and tickets stay on this Mac, in the main checkout's git-ignored folder:

```bash
WORK="$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/.claude/work"
```

Write `$WORK/<feature>/spec.md`. Use no real student's, teacher's or school's name.

## Steps

1. Read the code the feature touches, `GLOSSARY.md`, and the decisions about it in `docs/DECISIONS.md` and `docs/decisions/`. Use the glossary's words.
2. Choose the **seams**: the few places where the feature will be checked from outside. Prefer ones that exist, as high as possible; one is ideal. The `tdd` skill says what earns a test here.
3. Write the spec, one page.
4. Show Colin the spec's What We Will Check in plain words and get a yes.

## The spec

```markdown
# <Feature>

## The Problem

What gets in a teacher's or student's way, as they would say it.

## What Changes

Numbered: "A teacher can …, so that …". Every case the interview settled, and only those.

## Decisions

What was decided and why, in words: rules, screens, data. A database change, grade math, deleted data or new words on screen is marked **Colin's**.

## What We Will Check

Each check as an action and a result: "Type a score, close the page, read the score back from the database."

## Not In This

What was left out on purpose.

## Still Open

Questions for Colin.
```

Leave out file paths and code; they go stale. Then offer `/to-tickets`.
