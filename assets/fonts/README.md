# Fonts

Inter 4.1 by Rasmus Andersson and the Inter Project Authors, under the SIL Open Font License 1.1 (`OFL.txt`). `shared/fonts.css` loads them; DECISIONS, "Self-hosted fonts", says why.

Source: `Inter-4.1.zip` from https://github.com/rsms/inter/releases/tag/v4.1 (SHA-256 `9883fdd4a49d4fb66bd8177ba6625ef9a64aa45899767dde3d36aa425756b11e`). The two files here are its `InterVariable.ttf` and `InterVariable-Italic.ttf`, cut down with fontTools 4 to the characters the app and students' names use:

```bash
pyftsubset InterVariable.ttf --flavor=woff2 --layout-features+=tnum,case,zero \
  --unicodes="U+0000-017F,U+0192,U+01A0-01A1,U+01AF-01B0,U+0218-021B,U+0237,U+02B9-02DD,U+0300-036F,U+1E00-1EFF,U+2000-206F,U+20AC,U+2122,U+2190-21FF,U+2212,U+2215,U+221A,U+2248,U+2260,U+2264-2265,U+2318,U+2325,U+2713,U+2715,U+2717,U+25A0-25FF,U+2605,U+FEFF,U+FFFD" \
  --output-file=InterVariable-4.1.woff2
```

That is Basic Latin, Latin-1 and Latin Extended-A (French, Spanish, Polish, Turkish and most European names), Vietnamese and the combining accents (BC First Nations orthographies such as SENĆOŦEN and Halq'eméylem), general punctuation (‘ ’ “ ” – — … · ‹ ›), arrows, the minus sign, ✓ ✕ ✗ and the shapes Inter has. The italic file is cut the same way.

The version is in each file's name, so a new Inter is a new name: update `shared/fonts.css`, the preload links in `teacher/app.html`, `login.html`, `teacher-mobile/index.html` and `s/index.html`, and `sw.js`'s list.
