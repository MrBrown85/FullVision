import { test, expect } from '@playwright/test';

/* Every slider's lit pill glides the same way (shared/seg-glide.js; Colin,
   Dec 6 2026: "make sure all the sliders have the same animations. some of
   them don't"). Each kind the glide knows is drawn here as a two-button
   slider on the student page and the phone; a tap that moves the lit button
   plays the one glide. The real screens' sliders are each covered by their
   own specs; this one catches a kind the glide does not know. */

const KINDS = [
  ['team-seg-btn', 'aria-pressed'],
  ['qz-seg-btn', 'class'],
  ['sp-rec-seg-b', 'aria-pressed'],
  ['sp-wr-tab', 'aria-selected'],
  ['sp-wd-tab', 'aria-selected'],
  ['sp-seg-btn', 'aria-checked'],
  ['m-work-tab', 'aria-selected'],
];

for (const [where, url] of [
  ['the student page', '/s/#demo-card-send'],
  ['the phone', '/teacher-mobile/'],
]) {
  test(`on ${where}, every kind of slider glides when its lit button moves`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(url);
    await page.waitForFunction(() => !!window.SegGlide);
    for (const [kind, how] of KINDS) {
      await page.evaluate(
        ([kind, how]) => {
          document.getElementById('fv-glide-test')?.remove();
          const track = document.createElement('div');
          track.id = 'fv-glide-test';
          track.style.cssText =
            'position:fixed;top:40px;left:20px;z-index:99999;display:flex;padding:3px;background:#ddd';
          for (const word of ['One', 'Two']) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = kind;
            b.textContent = word;
            b.style.cssText = 'width:120px;height:32px;border:0;background:transparent';
            track.appendChild(b);
          }
          const light = b => {
            for (const o of track.children) {
              if (o.tagName !== 'BUTTON') continue;
              const on = o === b;
              if (how === 'class') o.classList.toggle('is-on', on);
              else o.setAttribute(how, String(on));
              o.style.background = on ? '#fff' : 'transparent';
            }
          };
          light(track.children[0]);
          track.addEventListener('click', e => {
            const b = e.target.closest('button');
            if (b) light(b);
          });
          document.body.appendChild(track);
        },
        [kind, how],
      );
      await page.locator('#fv-glide-test button', { hasText: 'Two' }).click();
      await expect(page.locator('#fv-glide-test .seg-glide'), kind).toHaveCount(1);
      await expect(page.locator('#fv-glide-test .seg-glide'), kind).toHaveCount(0);
    }
  });
}
