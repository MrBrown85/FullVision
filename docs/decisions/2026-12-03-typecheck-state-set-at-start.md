# State Set at Page Start Is Typed Non-Null With a Cast (2026-12-03)

Colin: "go with A".

1. State that starts `null` and is filled before any use is cast once to non-null.
2. The comment is required, naming where it is filled.
3. A value that can really be empty stays `X | null`.
4. Casts merged in #2270 and #2276 follow these rules.
