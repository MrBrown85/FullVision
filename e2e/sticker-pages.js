/* Made-up pages for comparing sticker readers (e2e/scan-label-worker.spec.js). Each helper runs in the
 * page, after vendor/qrcode.js and shared/photo-shrink.js: installStickerPages(page) puts them on
 * window.StickerPages. Nothing here is a real scan.
 *
 *   StickerPages.unit()                  the unit tests' pages (tests/scan-label-read.test.js), as raw pixels
 *   StickerPages.small()                 small JPEG pages: rotated, damaged, two stickers, upside down, none
 *   StickerPages.scan()                  the 12 pages of e2e/add-work-stickers.spec.js's scan
 *   StickerPages.trial(size, dpi, n)     scripts/sticker-read-trial.mjs's pages, its six cases, n of each
 *   StickerPages.two(kind)               ('small' or 'letter', or both) two different stickers on a page (and each alone); one sticker on overlaps
 * Each answers [{ name, picture }]; JPEG pages go through PhotoShrink.prepare, as the app's pages do. */

export async function installStickerPages(page) {
  await page.evaluate(() => {
    const ALPHA = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    let seed = 20261117;
    const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const code12 = () => Array.from({ length: 12 }, () => ALPHA[Math.floor(rand() * ALPHA.length)]).join('');

    function qrOf(text, mode, version, level) {
      const qr = qrcode(version, level);
      qr.addData(text, mode);
      qr.make();
      return qr;
    }
    // A QR drawn on a canvas, `side` wide, its top-left at x, y.
    function drawQr(ctx, text, mode, version, level, x, y, side) {
      const qr = qrOf(text, mode, version, level);
      const n = qr.getModuleCount();
      const m = side / n;
      ctx.fillStyle = '#111';
      for (let r = 0; r < n; r++)
        for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect(x + c * m, y + r * m, m + 0.02, m + 0.02);
    }
    const sticker = (code, x = 40, y = 40, scale = 6) => ({
      text: 'FVS' + code,
      mode: 'Alphanumeric',
      version: 1,
      level: 'Q',
      x,
      y,
      scale,
    });
    // As tests/scan-label-read.test.js draws a page: white, codes in whole pixels.
    function raw(width, height, codes) {
      const data = new Uint8ClampedArray(width * height * 4).fill(255);
      for (const c of codes) {
        const qr = qrOf(c.text, c.mode || 'Byte', c.version || 0, c.level || 'Q');
        const n = qr.getModuleCount();
        for (let r = 0; r < n; r++)
          for (let col = 0; col < n; col++) {
            if (!qr.isDark(r, col)) continue;
            for (let dy = 0; dy < c.scale; dy++)
              for (let dx = 0; dx < c.scale; dx++) {
                const i = ((c.y + r * c.scale + dy) * width + c.x + col * c.scale + dx) * 4;
                data[i] = data[i + 1] = data[i + 2] = 0;
              }
          }
      }
      return { width, height, data };
    }
    function flipped(px) {
      const out = new Uint8ClampedArray(px.data.length);
      const n = px.width * px.height;
      for (let i = 0; i < n; i++) out.set(px.data.subarray(i * 4, i * 4 + 4), (n - 1 - i) * 4);
      return { width: px.width, height: px.height, data: out };
    }
    async function shrunk(canvas) {
      const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.85));
      const prepared = await PhotoShrink.prepare(new File([blob], 'page.jpg', { type: 'image/jpeg' }));
      if (!prepared || !prepared.ok) throw new Error('PhotoShrink refused the page');
      return prepared.pages[0];
    }
    function canvasOf(w, h) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const x = c.getContext('2d');
      x.fillStyle = '#fff';
      x.fillRect(0, 0, w, h);
      return [c, x];
    }

    function unit() {
      const one = sticker('ZZZZYYYYXXXX', 25, 25, 3);
      const two = sticker('AAAABBBBCCCC', 310, 430, 3);
      const many = [];
      for (let i = 0; i < 6; i++) many.push({ text: 'NOT A STICKER ' + i, x: 15 + i * 90, y: 15, scale: 3 });
      const out = [
        ['a sticker', raw(400, 300, [sticker('K7M4QX2PABCD')])],
        ['upside down', flipped(raw(400, 300, [sticker('23456789ABCD', 250, 150)]))],
        ['no code', raw(200, 200, [])],
        [
          'a handout QR beside a sticker',
          raw(400, 520, [
            { text: 'https://example.com/handout', x: 20, y: 20, scale: 3 },
            sticker('ZZZZYYYYXXXX', 310, 25, 3),
          ]),
        ],
        ['six codes that are not stickers', raw(15 + 6 * 90, 95, many)],
        ['one sticker', raw(400, 520, [one])],
        ['the other sticker', raw(400, 520, [two])],
        ['two different stickers', raw(400, 520, [one, two])],
        ['the same sticker twice', raw(400, 520, [one, sticker('ZZZZYYYYXXXX', 310, 430, 3)])],
      ];
      for (const text of [
        'FVSABCDEFGHJKL',
        'FVSABCDEFGHJKLMN',
        'FVSABCDEFGHIJKLM',
        'FVSABCDEFGH0JKLM',
        'XVSABCDEFGHJKLM',
        'K7M4-QX2P',
      ])
        out.push(['not a sticker: ' + text, raw(400, 300, [{ text, x: 40, y: 40, scale: 6 }])]);
      out.push(['nothing', null], ['an empty object', {}]);
      return out.map(([name, picture]) => ({ name, picture }));
    }

    // A small page (600 x 780) with a sticker drawn `turn` degrees round, and what else the case asks for.
    async function smallPage(o) {
      const [c, x] = canvasOf(o.w || 600, o.h || 780);
      x.fillStyle = '#333';
      for (let line = 0; line < 12; line++) x.fillRect(60, 200 + line * 40, 420 - ((line * 37) % 140), 5);
      if (o.handout) drawQr(x, 'https://example.com/handouts/unit-3', 'Byte', 0, 'M', 30, 30, 110);
      for (const s of o.stickers || []) {
        x.save();
        if (s.cx !== undefined) x.translate(s.cx, s.cy);
        else x.translate(s.x + 40, s.y + 40);
        x.rotate(((s.turn || 0) * Math.PI) / 180);
        const side = s.side || 72;
        // A printed sticker is a white label: the code has a quiet zone of four squares round it (QR's own
        // rule). `bare` draws the code straight onto the page, its lines showing through, with no margin.
        if (!s.bare) {
          const quiet = (side * 4) / 21;
          x.fillStyle = '#fff';
          x.fillRect(-side / 2 - quiet, -side / 2 - quiet, side + 2 * quiet, side + 2 * quiet);
        }
        drawQr(x, 'FVS' + s.code, 'Alphanumeric', 1, 'Q', -side / 2, -side / 2, side);
        x.restore();
      }
      // A damaged sticker: a torn corner and a pen line through it.
      if (o.damage) {
        x.fillStyle = '#fff';
        x.fillRect(o.damage.x, o.damage.y, o.damage.w, o.damage.h);
      }
      return shrunk(c);
    }
    async function small() {
      const k = ['QRSTUVWXYZ23', 'ABCDEFGHJKLM', 'NPQRSTUVWXYZ'];
      const cases = [
        ['small: a sticker', { stickers: [{ code: k[0], x: 460, y: 40 }] }],
        ['small: turned 90°', { stickers: [{ code: k[0], x: 460, y: 40, turn: 90 }] }],
        ['small: turned 270°', { stickers: [{ code: k[1], x: 460, y: 40, turn: 270 }] }],
        ['small: upside down', { stickers: [{ code: k[1], x: 60, y: 640, turn: 180 }] }],
        ['small: a handout QR and a sticker', { handout: true, stickers: [{ code: k[2], x: 460, y: 40 }] }],
        [
          'small: two different stickers',
          {
            stickers: [
              { code: k[0], x: 460, y: 40 },
              { code: k[1], x: 60, y: 640 },
            ],
          },
        ],
        [
          'small: the same sticker twice',
          {
            stickers: [
              { code: k[2], x: 460, y: 40 },
              { code: k[2], x: 60, y: 640 },
            ],
          },
        ],
        [
          'small: a sticker lightly marked',
          { stickers: [{ code: k[0], x: 460, y: 40 }], damage: { x: 505, y: 95, w: 6, h: 6 } },
        ],
        [
          'small: a torn sticker',
          { stickers: [{ code: k[1], x: 460, y: 40 }], damage: { x: 466, y: 46, w: 40, h: 36 } },
        ],
        ['small: no sticker', {}],
        ['small: a handout QR only', { handout: true }],
      ];
      const out = [];
      for (const [name, o] of cases) out.push({ name, picture: await smallPage(o) });
      return out;
    }

    /* Two different stickers on one page, at several sizes, places and turns, on a small page and on a
       scanned letter page (1275 x 1650, 150 dots per inch) and a 200 dots per inch page shrunk to 2000 px
       ('scan200'); and each of the two alone, so a test can tell which stickers today's reader finds on their
       own. Then one sticker where parts overlap (the middle, the edges between parts), which must still be
       one sticker. Every sticker is a white label with a quiet zone, as printed, except the 'bare' pages. */
    async function two(only) {
      const A = 'TWAAAAAAAAAA';
      const B = 'TWBBBBBBBBBB';
      const pages = [
        ['small', 600, 780, 72, [460, 76, 0], [100, 680, 0]],
        ['small', 600, 780, 96, [500, 90, 0], [110, 660, 90]],
        ['small', 600, 780, 96, [120, 90, 0], [480, 690, 180]],
        ['small', 600, 780, 120, [470, 100, 270], [140, 640, 0]],
        ['small', 600, 780, 96, [380, 90, 0], [500, 90, 0]],
        ['letter', 1275, 1650, 90, [1020, 110, 0], [160, 1500, 0]],
        ['letter', 1275, 1650, 120, [1000, 120, 0], [1000, 1480, 180]],
        ['letter', 1275, 1650, 120, [200, 140, 90], [1080, 1500, 0]],
        ['letter', 1275, 1650, 150, [640, 820, 0], [1080, 140, 0]],
        ['letter', 1275, 1650, 90, [900, 110, 0], [1080, 110, 0]],
        // A letter page at 200 dots per inch (shrunk to the app's 2000 px, as every page is), stickers 0.3 to 0.35 inch.
        ['scan200', 1700, 2200, 60, [1300, 120, 0], [250, 2050, 0]],
        ['scan200', 1700, 2200, 60, [1350, 150, 0], [1400, 2000, 180]],
        ['scan200', 1700, 2200, 70, [300, 150, 90], [1400, 2050, 0]],
        ['scan200', 1700, 2200, 70, [1300, 140, 0], [1500, 140, 0]],
        ['scan200', 1700, 2200, 64, [850, 1100, 0], [1400, 150, 270]],
      ];
      const out = [];
      for (const [kind, w, h, side, a, b] of pages) {
        if (only && kind !== only) continue;
        const tag = kind + ' ' + side + ' px, ' + a.join(',') + ' and ' + b.join(',');
        const st = ([cx, cy, turn], code) => ({ code, cx, cy, turn, side });
        out.push({
          name: 'two: ' + tag,
          pair: tag,
          picture: await smallPage({ w, h, stickers: [st(a, A), st(b, B)] }),
        });
        out.push({ name: 'alone A: ' + tag, pair: tag, picture: await smallPage({ w, h, stickers: [st(a, A)] }) });
        out.push({ name: 'alone B: ' + tag, pair: tag, picture: await smallPage({ w, h, stickers: [st(b, B)] }) });
      }
      // One sticker on the overlaps between parts: the middle of the page and the edges between tiles.
      for (const [kind, w, h, side, cx, cy] of [
        ['small', 600, 780, 96, 300, 390],
        ['small', 600, 780, 72, 200, 260],
        ['small', 600, 780, 120, 400, 520],
        ['letter', 1275, 1650, 120, 637, 825],
        ['letter', 1275, 1650, 90, 425, 550],
        ['letter', 1275, 1650, 150, 850, 1100],
      ])
        if (!only || kind === only)
          out.push({
            name: 'overlap: ' + kind + ' ' + side + ' px at ' + cx + ',' + cy,
            picture: await smallPage({ w, h, stickers: [{ code: A, cx, cy, side }] }),
          });
      // The code drawn straight onto the ruled lines, with no white label and no quiet zone: not how a sticker is
      // printed, kept as its own case because jsQR cannot find these (issue 2185).
      if (!only || only === 'small')
        for (const [cx, cy] of [
          [300, 390],
          [100, 420],
        ])
          out.push({
            name: 'bare: small 96 px on the ruled lines at ' + cx + ',' + cy + ', no margin',
            picture: await smallPage({ stickers: [{ code: A, cx, cy, side: 96, bare: true }] }),
          });
      return out;
    }

    // e2e/add-work-stickers.spec.js's 12 pages, drawn the same way, its stickers on pages 1, 2, 3, 7 (upside down) and 9.
    async function scan() {
      const on = { 1: [code12()], 2: [code12()], 3: [code12()], 7: [code12(), true], 9: [code12()] };
      const out = [];
      for (let n = 1; n <= 12; n++) {
        const [c, x] = canvasOf(1275, 1650 - n * 18);
        x.fillStyle = '#333';
        for (let line = 0; line < 20; line++) x.fillRect(140, 320 + line * 55, 900 - ((line * 37 + n * 11) % 300), 7);
        if (on[n]) {
          const qr = qrOf('FVS' + on[n][0], 'Alphanumeric', 1, 'Q');
          const size = qr.getModuleCount();
          x.save();
          x.translate(900, 60);
          if (on[n][1]) {
            x.translate(262, 75);
            x.rotate(Math.PI);
          }
          x.strokeStyle = '#ddd';
          x.strokeRect(0, 0, 262, 75);
          x.fillStyle = '#000';
          for (let r = 0; r < size; r++)
            for (let k = 0; k < size; k++) if (qr.isDark(r, k)) x.fillRect(6 + k * 3, 6 + r * 3, 3, 3);
          x.font = 'bold 22px sans-serif';
          x.fillText('Student', 80, 35);
          x.restore();
        }
        out.push({ name: 'scan page ' + n, picture: await shrunk(c) });
      }
      return out;
    }

    // scripts/sticker-read-trial.mjs's page, drawn the same way.
    async function trialPage(dpi, qrIn, code, kase) {
      const W = Math.round(8.5 * dpi);
      const H = Math.round(11 * dpi);
      const [cv, ctx] = canvasOf(W, H);
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.rotate((((kase.flip ? 180 : 0) + (kase.skew || 0)) * Math.PI) / 180);
      ctx.translate(-W / 2, -H / 2);
      const d = dpi;
      ctx.fillStyle = '#333';
      for (let line = 0; line < 26; line++) {
        let x = 0.9 * d;
        const y = (2.2 + line * 0.33) * d;
        while (x < 7.6 * d) {
          const w = (0.15 + rand() * 0.6) * d;
          ctx.fillRect(x, y, w, 0.035 * d + rand() * 0.04 * d);
          x += w + 0.08 * d;
        }
      }
      ctx.font = Math.round(0.2 * d) + 'px sans-serif';
      ctx.fillText('Unit 3 Reflection', 0.9 * d, 1.1 * d);
      drawQr(ctx, 'https://example.com/handouts/unit-3', 'Byte', 0, 'M', 0.6 * d, 0.3 * d, 0.6 * d);
      const lx = (4.5 + rand() * 2) * d;
      const ly = (0.3 + rand() * 0.9) * d;
      ctx.fillStyle = '#fff';
      ctx.fillRect(lx, ly, 1.75 * d, 0.5 * d);
      const pad = (0.5 - qrIn) / 2;
      drawQr(ctx, 'FVS' + code, 'Alphanumeric', 1, 'Q', lx + Math.max(pad, 0.04) * d, ly + pad * d, qrIn * d);
      ctx.restore();
      if (kase.blur) {
        const [copy, cctx] = canvasOf(W, H);
        cctx.filter = 'blur(' + (0.004 * dpi).toFixed(2) + 'px)';
        cctx.drawImage(cv, 0, 0);
        ctx.drawImage(copy, 0, 0);
      }
      if (kase.noise) {
        const img = ctx.getImageData(0, 0, W, H);
        const p = img.data;
        for (let i = 0; i < p.length; i += 4) {
          const n = (rand() + rand() + rand() - 1.5) * 34;
          p[i] = Math.max(0, Math.min(255, p[i] + n));
          p[i + 1] = Math.max(0, Math.min(255, p[i + 1] + n));
          p[i + 2] = Math.max(0, Math.min(255, p[i + 2] + n));
        }
        ctx.putImageData(img, 0, 0);
      }
      return shrunk(cv);
    }
    async function trial(size, dpi, n) {
      const CASES = [
        { name: 'clean' },
        { name: 'blur', blur: true },
        { name: 'noise', noise: true },
        { name: 'skew 3°', skew: 3 },
        { name: 'upside down', skew: 1, flip: true },
        { name: 'all together', blur: true, noise: true, skew: -2.5, flip: true },
      ];
      seed = 20261117 + Math.round(size * 1000) + dpi;
      const out = [];
      for (const kase of CASES)
        for (let t = 0; t < n; t++)
          out.push({
            name: 'trial ' + size + ' in, ' + dpi + ' dpi, ' + kase.name + ' #' + t,
            picture: await trialPage(dpi, size, code12(), kase),
          });
      return out;
    }

    window.StickerPages = { unit, small, scan, trial, two };
  });
}
