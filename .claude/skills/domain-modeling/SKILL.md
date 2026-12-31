---
name: domain-modeling
description: Settle what a FullVision word means, or record a decision. Use when two words name one thing, when a term is unclear, or when writing to GLOSSARY.md or docs/decisions/.
---

# Domain Modeling

Sharpen the words and record the decisions while they are being made.

## Words: `GLOSSARY.md`

- **Challenge.** When someone uses a word against the glossary, say so at once: "The glossary says Missing is only what a teacher marks. Do you mean Not In?"
- **Sharpen.** When a word is vague, propose one exact term. When a plain noun could mean two things, name its owner: Rubric Level, not Level.
- **Test with a case.** Invent a student and a piece of work that sit on the edge between two words, and ask which it is.
- **Check the code.** When what was said and what the app does differ, show both and ask which is right.
- **Write it down then,** not at the end. One or two sentences on what the thing is, other glossary words in bold, and the words to avoid. The glossary holds words only: no plans, no code, no status.

A word teachers or students read on screen is Colin's to choose.

## Decisions: `docs/decisions/`

Each topic has one page, and its `README.md` says how to change it. Offer to record a decision only when all three are true:

1. It would be costly to change later.
2. Someone would later wonder why it was done this way.
3. There were real alternatives.
