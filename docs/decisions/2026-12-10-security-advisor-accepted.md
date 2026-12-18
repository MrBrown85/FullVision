# The Security Advisor's Warnings Are Accepted (2026-12-10)

Colin, Dec 10: "accept all eight and add the guard test". A database test holds what makes each safe.

1. **Lint 0011, a function with no fixed search_path: 8 functions.** Only their owner may run them. Two nightly procedures can't take one (it broke them in November); six quiz helpers skip it for speed.
2. **Lint 0029, a security definer function a signed-in user may run: 92 in `public`.** By design; each must check ownership.
3. **Lint 0008, row security on and no policy: 49 tables.** By design; reached only through checked functions.

**What a reviewer should still check by hand:** new definer bodies, new policies, changed counts, other lints, `save_push_subscription`.
