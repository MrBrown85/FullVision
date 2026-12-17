# A Work Picture on Its Way Shows a Plain Page (2026-12-10)

Colin, Dec 10, shown a blurred preview (ThumbHash) of the sample pages: "the blurred picture doesn't look great". Shown five ways side by side (`docs/plans/work-preview-plan.md` (removed; in git history)), he chose "C: plain page".

1. **A picture of student work still loading is a plain page:** the surface colour with a hairline edge, in a page's shape (3:4), filling its tile. One rule in `teacher/styles.css` (`img[data-work-pic]:not([src])`), for the desktop and the phone.
2. **It never looks like "No work sent".** That tile keeps its grey; work that is in shows as a page.
3. **No blurred or low-detail preview of the work.** Nothing about it is stored, sent or computed. Do not propose ThumbHash or BlurHash again for pages of work. A small real photo (48 px) is the next look to try only if, after thumbnails are fetched before the click, a wait is still visible.
4. **Still never the browser's broken-picture mark or alt text** (Colin, Nov 16).

What it does not change: how pictures are fetched or kept (`docs/status/work-pictures-kept.md`), the picture that could not load (`img.fv-img-broken`, a grey box with a picture icon), or the bulletin pictures.
