# Reduce Motion Fades Instead of Switching Motion Off (2026-12-05)

Colin, Dec 5 2026: school PCs report Reduce Motion by policy, and turning every animation off "puts a dampener on the app". Fade, as Apple does.

1. **Motion goes; animation stays.** With Reduce Motion on, nothing slides, zooms, glides or springs; each becomes a fade of about 150 ms in place. Colour, shadow and hover transitions run as normal.
2. **With Reduce Motion off, nothing changes.**
3. **One dial**, `--move`: 1, or 0 under Reduce Motion (`docs/design.md`, "Motion").
4. **Covered:** teacher app, phone app, student page. Screens and sheets fade; a swipe does not move the student page.
5. **A change of size just changes:** a fold or reveal is instant. A control's own small change (a switch's knob, a chevron) keeps running.
6. **The safety net watches the fades**, since a fade from 0 can hold a screen invisible on a stalled clock.

No grade, data, print or landing page change.
