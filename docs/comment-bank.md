# The Comment Bank's Wording

Where the words in Generate and Browse come from, how to change them, and the rules they are written and reviewed to.

The wording for each competency is in the course sets, below. The rest of the bank, the school's adapted codes included, is in `data/comment-bank/`, which `scripts/build-comment-bank.mjs` builds into `shared/comment-bank.js`.

## Course Sets

Every curricular competency's wording comes from its **course set**: the courses whose Ministry wording asks for the same thing. The 773 skill groups are split into 1,777 sets. Each set has, for each grade band (`all`, or `8-9` and `10-12`), a phrase, next steps at four levels, two strength sentences, three next-step sentences and an at-home line: 11,159 sentences in all, as `scripts/check-course-sets.mjs` counts them. Generate drafts from the student's own competency's set first. Browse offers the set sentences under the student's competencies.

| Path                            | What it is                                                                                                  |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `data/course-sets/<batch>.json` | The source of truth, one file a subject batch. Edit these.                                                  |
| `scripts/check-course-sets.mjs` | Checks one batch: structure, slots, `[s-form\|plain]` verbs, the comment lint, Canadian spelling, repeats.  |
| `scripts/build-course-sets.mjs` | Builds `data/bc-curriculum-sets.json` and `shared/bank-sets.js` from the batches. Never edit those by hand. |

**To change a set:**

1. Edit it in `data/course-sets/<batch>.json`.
2. Run `node scripts/check-course-sets.mjs data/course-sets/<batch>.json` until it prints `clean`. Read every `WARN` and fix the real ones.
3. Run `node scripts/build-course-sets.mjs`, then the tests.

A set marked `"sensitive": true` (abuse and exploitation, puberty and change, identity, bullying, substance use, supporting others, well-being) has no at-home line and is never drafted on its own. Browse may still offer its other sentences.

## Writing a Batch

The quality bar is the three groups Colin approved: `ss-sig` in `data/course-sets/ss-1.json`, `adst-competing-factors` in `adst-1.json` and `ela-information-use` in `ela-1.json`. Read them first.

The Ministry wording and I Can statements for each competency are in `data/bc-curriculum-ican.json` (id, then `cluster`, its group) and `curriculum_by_course.json` (courses and grades).

1. **Partition** the group's competencies into sets. Courses whose Ministry wording asks for the same thing go together, and wordings that differ by a word or two merge. Split where the subject or the action differs: Philosophy is not History, and Food Studies is not Metalwork. Every competency id lands in exactly one set.
2. **For each set, in each band it needs** (`all` when its courses are all grades 8 and 9 or all 10 to 12; both bands when it spans them):
   - `phrase`: the skill in that course's own terms. A lower-case verb phrase that reads after "she can …", at most 14 words.
   - `next_steps`: `emerging`, `developing`, `proficient`, `extending`. Each reads after "her next step is to …", a real step up at each level.
   - `strength`: two full sentences, on two different sides of the skill.
   - `next`: `developing`, `proficient`, `extending`. Three full next-step sentences.
   - `home`: one sentence any family can act on. No cost, no equipment, no expertise, not preachy.
3. **Keep the group's `old` wording** in the output, so before and after can be shown.

```json
{ "<group>": { "old": { "phrase": "…", "next_steps": { … } },
  "sets": [ { "id": "<group>--<short-set-name>", "courses": ["…"], "competency_ids": ["bc.…"], "ministry": "…",
              "bands": { "all": { "phrase": "…", "next_steps": { "emerging": "…", "developing": "…", "proficient": "…", "extending": "…" },
                                  "strength": ["…", "…"], "next": { "developing": "…", "proficient": "…", "extending": "…" }, "home": "…" } } } ] } }
```

Write the file a group at a time, so work is never lost.

## The Rules

- **Each set of courses gets its own wording** (Colin). Never make wording plainer so it fits more courses.
- **Read-aloud test.** A parent reading a line cold understands it, and why it is said about their child. Colin called "The next step for her is to suggest fitting ways to remember or respond to a past wrong" "a super-weird thing to say to someone". Name the skill plainly.
- **Next steps name a skill to practise or a work habit, never content.** Not a topic, text, unit, product or set activity. "Next, she can practise deciding which concern comes first when two conflict in the kitchen", not "Next, she can research the food industry." Never "This term, …": grades are year to date.
- **Vary the openings.** No one opening above about a sixth of a batch's next steps. The lint bans "work on", "get in", "look for", "set out" and "work through", and words like "creative", "sound", "kind" and "classmates".
- **True to the Ministry wording and I Can statements.** Never invent content, texts, tools or routines, unless they are ordinary for every course in the set.
- **Grade 8 and 9 wording reads clearly younger** than 10 to 12.
- **Plain, warm and specific.** Sentence case, one idea a sentence, 20 words or fewer. Nothing stylized or AI-sounding ("delve", "showcase", "journey", "foster"). No "is able to", no comparison with the class, no exclamation marks. Never the name "Kai".
- **Canadian spelling:** colour, behaviour, centre, modelled; "practise" the verb, "practice" the noun; "program". The Ministry's own -ize spellings stay.
- **"Indigenous"** except in official names. Oral knowledge from Elders is never framed as something to doubt.
- **Sensitive topics** (health, abuse, substance use, identity, bullying, residential schools, genocide, historical wrongs), marked `sensitive` or not: nothing asks a family to probe or judge, and home lines stay gentle and optional.
- **Slots:** `{He}` `{he}` `{His}` `{his}` `{him}` `{himself}`. A present-tense verb after `{He}` or `{he}` is written `[s-form|plain]`: `{He} [weighs|weigh]`.

## Reviewing a Batch

Someone who didn't write it reads every set against the rules above and fixes it in place. The checker can't judge truth, grade level or whether a line is specific. If a set's lines would fit any course, make them about this one. Split a set only if its partition is clearly wrong.

Report the sets read, the lines changed, the checker's last line, every change as `set id · field: old → new · why`, and anything Colin must decide.

## The School's Comment Codes

In November 2026 Colin gave the school's 559 comment codes and its ELL sheet, to be adapted for Generate. 72 codes were rewritten as bank sentences, 11 became lines a teacher ticks, and 476 were rejected. The reasons, code by code, are in git history (`git show e285f20a8:docs/comment-bank-school-codes.md`). Nothing rejected is in the app.

- **Adapted** when it passes the checklist for the Ministry, families, students and teachers, keeping the school's sense so teachers know their own bank. Ids start `sc` (`scr` grade frames, `scn` strengths, `scg` next steps), with `src` "GHS <code>".
- **A line the teacher ticks** when no gradebook fact can choose it: support lines (`sl-ghs-…`) and Language Goals lines (`lg-…`). A Language Goals line shows only for a student assessed on language goals, and never names the designation.
- **Rejected** when it is a label, praise of the person, a judgment of attitude or effort, a comparison, a prediction, a reference to home life or a designation, an order to the family, or an admin notice.
