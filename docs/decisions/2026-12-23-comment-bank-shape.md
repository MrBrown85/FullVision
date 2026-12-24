# The Comment Bank Is Built From Checked Data (2026-12-23)

Colin: "yes, reshape it, wording untouched."

1. **The sentences behind Generate are data, in `data/comment-bank/`:** a file for each group, or for each kind of class when a group is big. What the next writer of a group needs to know is its `note`.
2. **`shared/comment-bank-format.ts` declares what a sentence may have,** down to each condition and claim. `scripts/build-comment-bank.mjs` refuses anything else and writes `shared/comment-bank.js`, which nobody edits by hand.
3. **Not a word, an id, a condition or the order changed.** `tests/comment-bank-same-words.test.js` holds all of it by one hash. Changing a sentence means changing the hash, with the reason in the commit.
4. **An id is never used again,** because saved comments hold them. A sentence that leaves the bank leaves its id in `data/comment-bank/used-ids.json`.
5. **The bank's history is in git:** the note that opened the old file, and the comments between its groups, are in `git show a0a44e718:shared/comment-bank.js`.

Why: 21,000 lines that mixed sentences with history could be neither checked nor read, and the rebuilt web and Mac apps must write the same sentences as today's.
