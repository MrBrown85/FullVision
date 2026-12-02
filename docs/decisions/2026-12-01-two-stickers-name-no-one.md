# Two Different Stickers on a Page Name No One (2026-12-01)

Colin approved it on Dec 1 2026 ("the two-sticker fix"), after the sticker reader's move to a worker (#2173) showed that the reader sometimes named the first of two stickers on one page.

1. A page that carries two different valid stickers names no one. The piece is left for the teacher to type, as with any doubtful read (DECISIONS, Add Work for the Class, ruling 4).
2. The reader looks for a second sticker the way it looks for the first: on the whole page and then in every part, with the first sticker blanked out (`shared/scan-label-look.js`). Before, it looked once, at the whole page only. That found every second sticker on the made-up pages with a printed sticker's white label, but nothing made it hold for a sticker small enough to read only in a part.
3. The same sticker seen again, in parts that overlap or stuck on twice, is one sticker. A read that is not a valid sticker (a handout's QR, a damaged code) is not a second sticker.
4. A sticker that the reader cannot read even on its own is not seen as a second sticker. Nothing guesses.

What it does not change: how pieces are cut, which student a single sticker names, and the order the page's parts are looked at. A page with a sticker now takes about as long to read as a page without one, about five times longer than before (30 stickered pages on Colin's Mac: 3.9 s before and 19.4 s after on one worker; 1.3 s and 5.3 s on four).
