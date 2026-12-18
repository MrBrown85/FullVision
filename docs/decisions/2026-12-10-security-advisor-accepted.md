# The Security Advisor's Warnings Are Accepted (2026-12-10)

Colin, Dec 10: "accept all eight and add the guard test". A database test holds what makes each safe.

1. **Lint 0011, a function with no fixed search_path: 8 functions.** Only their owner may run them, which a test holds. Two nightly procedures can't take one: they commit per class, and a fixed path broke them every night from Nov 27. Six quiz helpers skip it for speed, naming only pg_catalog or schema-qualified objects.
2. **Lint 0029, a security definer function a signed-in user may run: 92 in `public`.** By design, since every write goes through one. A test fails unless each checks the caller owns the row.
3. **Lint 0008, row security on and no policy: 49 tables.** By design; reached only through checked functions. A test proves no teacher reads or changes another's rows.

**What a reviewer should still check by hand:** a new definer function's body (the test shows a check exists, not that it guards the right row); a new policy on one of the 49 tables; any change in the advisor's counts; any other lint; `save_push_subscription`, where another teacher's exact push URL would take that phone's subscription (accepted, since the URL is unguessable).
