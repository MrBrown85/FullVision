# The Tab Bar's Lit Pill Glides (2026-12-05)

Colin, Dec 5 2026, on the student page in the iPhone simulator: "should the bottom bar also have animation? it does on the reddit app." Shown the glide, he answered "Keep it". Replaces point 2 of `2026-12-04-student-page-motion.md`, which said the tab bar along the bottom does not slide; the rest of that decision stands.

1. **The lit pill in the tab bar along the bottom glides to the new tab,** in 280 ms with the page's slide, so the bar and the page move as one. A tap and a swipe both move it. The lit tab's colour and filled icon change at once; only the pill travels.
2. **The pill that moves is a copy, with the same glass and rim.** The real pill is hidden while it slides and back when it lands, so nothing real moves under a finger (`s/motion.js` plays it through `shared/seg-glide.js`).
3. **With Reduce Motion the pill does not glide;** the lit tab just changes, as before (`2026-12-05-reduce-motion-fades.md`).

What it does not change: the page's slide, the swipe, the dip when a tab is pressed, or the Chromebook's switch at the top, whose pill already glides.
