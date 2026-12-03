// @ts-check
/* The front page's scroll moments (index.html; assets/splash/scroll-clips.css).

   A moment ([data-sc]) is a tall block whose inside is held on screen while
   the visitor scrolls through it. The first half screen of scroll lifts the
   screen to full size as the heading gives way; the rest is the clip's
   playhead, so scrolling down plays it and scrolling up plays it back. A
   caption under it follows the same scroll.

   The clips are silent MP4s with a keyframe every fourth frame
   (scripts/help-video/front-clips.mjs), fetched whole as a moment nears, so
   every seek is local (iPhone Safari stutters on ranged seeks). Phones get
   the smaller copy (data-src-s).

   The recording moment ([data-sc-wave]) has no clip: it draws a group's
   recording from Demo Mode's own data (assets/splash/recording.json), zooms
   into the wave, runs the playhead through it, and fills Who Spoke as it goes.

   For a visitor who asks for less motion nothing is held or played: the page
   shows each clip's last frame (the markup's <picture>) and the recording as
   it ends, with every caption. */
(function () {
  'use strict';
  var moments = /** @type {HTMLElement[]} */ ([].slice.call(document.querySelectorAll('[data-sc]')));
  if (!moments.length) return;
  var still =
    !window.matchMedia || matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window);
  var narrow = !!window.matchMedia && matchMedia('(max-width: 720px)').matches;

  /** @param {number} x @param {number} [a] @param {number} [b] */
  function clamp(x, a, b) {
    return Math.min(b === undefined ? 1 : b, Math.max(a || 0, x));
  }
  /** @param {number} x */
  function ease(x) {
    return 1 - Math.pow(1 - x, 3);
  }
  /** @param {number} x */
  function easeBoth(x) {
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }

  /* ══ The recording: a group's parts on one wave, and Who Spoke ══ */

  /** @param {string} len */
  function seconds(len) {
    var p = len.split(':');
    return Number(p[0]) * 60 + Number(p[1]);
  }
  /** @param {number} s */
  function clock(s) {
    s = Math.round(s);
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
  /** A colour mixed toward white, as the app draws the wave not yet played.
   * @param {string} hex @param {number} keep */
  function toWhite(hex, keep) {
    var n = parseInt(hex.slice(1), 16);
    var ch = [n >> 16, (n >> 8) & 255, n & 255].map(function (c) {
      return Math.round(c * keep + 255 * (1 - keep));
    });
    return 'rgb(' + ch.join(',') + ')';
  }
  /** @param {string} tag @param {string} [cls] @param {string} [text] */
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }

  /**
   * @typedef {{ total: string, pal: string[], bars: number[][], marks: number[],
   *   parts: { n: number, name: string, who: string, len: string }[],
   *   who: { ini: string, name: string, meta: string, w: number, c: string }[] }} Recording
   */

  /** Builds the card in `card` and returns draw(q): q from 0 to 1 is the moment's progress.
   * @param {HTMLElement} card @param {Recording} rec */
  function recordingCard(card, rec) {
    var total = seconds(rec.total);
    var at = 0;
    var parts = rec.parts.map(function (p) {
      var len = seconds(p.len);
      var names = p.who.split(', ');
      var part = { name: p.name, n: p.n, from: at, len: len, names: names, c: '#0066cc' };
      at += len;
      return part;
    });
    var people = rec.who.map(function (w) {
      return {
        first: w.name.split(' ')[0],
        w: w,
        row: /** @type {HTMLElement | null} */ (null),
        bar: /** @type {HTMLElement | null} */ (null),
        meta: /** @type {HTMLElement | null} */ (null),
      };
    });
    var most = 0;
    people.forEach(function (p) {
      var said = 0;
      parts.forEach(function (part) {
        if (part.names.indexOf(p.first) >= 0) said += part.len / part.names.length;
      });
      most = Math.max(most, said);
    });
    parts.forEach(function (part) {
      var first = people.filter(function (p) {
        return p.first === part.names[0];
      })[0];
      if (first) part.c = first.w.c;
    });

    var top = el('div', 'wv-top');
    top.append(
      el('h3', 'wv-title', 'The Conscription Crisis'),
      el('span', 'wv-group', 'Group 1 · ' + rec.who.length + ' students'),
    );
    var chip = el('span', 'wv-part');
    var chipDot = el('i');
    var chipText = el('span');
    chip.append(chipDot, chipText);
    top.append(chip);
    var canvas = /** @type {HTMLCanvasElement} */ (el('canvas', 'wv-wave'));
    canvas.setAttribute('aria-hidden', 'true');
    var ticks = el('div', 'wv-ticks');
    ticks.setAttribute('aria-hidden', 'true');
    var tickEls = [0, 1, 2, 3, 4, 5].map(function () {
      return ticks.appendChild(el('span'));
    });
    var play = el('div', 'wv-play');
    var time = el('span');
    play.append(el('i'), time);
    var list = el('ul', 'wv-who');
    people.forEach(function (p) {
      var row = el('li', 'wv-row' + (p.w.w ? '' : ' none'));
      row.style.setProperty('--c', p.w.c);
      row.style.setProperty('--soft', toWhite(p.w.c, 0.14));
      var face = el('span');
      face.append(el('i', 'wv-face', p.w.ini));
      var bar = el('span', 'wv-bar');
      var fill = el('b');
      bar.append(fill);
      var meta = el('span', 'wv-meta', p.w.meta);
      row.append(face, el('span', 'wv-name', p.w.name), bar, meta);
      list.append(row);
      p.row = row;
      p.bar = fill;
      p.meta = meta;
    });
    card.append(top, canvas, ticks, play, el('h4', 'wv-who-h', 'Who Spoke'), list);
    card.hidden = false;

    var ctx = canvas.getContext('2d');
    var last = -1;
    var w = 0;
    var h = 0;
    function size() {
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // A new size clears the canvas: draw it again where it was.
      var q = last;
      last = -1;
      if (q >= 0) draw(q);
    }
    size();
    window.addEventListener('resize', size);

    /** @param {number} t seconds into the recording */
    function partAt(t) {
      for (var i = parts.length - 1; i >= 0; i--) if (t >= parts[i].from) return parts[i];
      return parts[0];
    }

    /** @param {number} q */
    function draw(q) {
      if (!ctx || Math.abs(q - last) < 0.0002) return;
      last = q;
      // The playhead runs through the whole recording; the view zooms in near the start and back out near the end.
      var played = clamp((q - 0.1) / 0.74);
      var z = 1 + 2.4 * easeBoth(clamp(q / 0.16)) * (1 - easeBoth(clamp((q - 0.6) / 0.2)));
      var span = 1 / z;
      var from = clamp(played - span * 0.4, 0, 1 - span);
      var n = rec.bars.length;
      ctx.clearRect(0, 0, w, h);
      var step = w / (n * span);
      var bw = Math.max(1, step * 0.6);
      for (var i = 0; i < n; i++) {
        var x = (i / n - from) * (w / span);
        if (x + step < 0 || x > w) continue;
        var bar = rec.bars[i];
        var bh = Math.max(2, (bar[0] / 100) * h * 0.92);
        var col = rec.pal[bar[1]];
        ctx.fillStyle = (i + 0.5) / n <= played ? col : toWhite(col, 0.28);
        var r = Math.min(bw / 2, 3);
        var y = (h - bh) / 2;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, y, bw, bh, r);
        else ctx.rect(x, y, bw, bh);
        ctx.fill();
      }
      // The parts' edges, dashed.
      ctx.strokeStyle = 'rgba(29, 29, 31, 0.28)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      rec.marks.forEach(function (m) {
        var x = Math.round((m - from) * (w / span)) + 0.5;
        if (x < 0 || x > w) return;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      });
      ctx.setLineDash([]);
      // The playhead.
      var px = clamp((played - from) * (w / span), 4, w - 4);
      ctx.fillStyle = '#1d1d1f';
      ctx.fillRect(Math.round(px) - 1, 0, 2, h);
      ctx.beginPath();
      ctx.arc(px, 4, 4, 0, Math.PI * 2);
      ctx.fill();

      var t = played * total;
      tickEls.forEach(function (s, k) {
        s.textContent = clock((from + (k * span) / 5) * total);
      });
      time.textContent = clock(t) + ' / ' + rec.total;
      var now = partAt(Math.min(t, total - 0.01));
      chipDot.style.setProperty('--c', now.c);
      chipText.textContent = 'Part ' + now.n + ' · ' + now.name + ' · ' + now.names.join(', ');
      var speaking = played > 0 && played < 1;
      people.forEach(function (p) {
        var said = 0;
        var count = 0;
        parts.forEach(function (part) {
          if (part.names.indexOf(p.first) < 0) return;
          var heard = clamp(t - part.from, 0, part.len);
          if (heard > 0) count++;
          said += heard / part.names.length;
        });
        if (p.bar) p.bar.style.setProperty('--w', String(most ? said / most : 0));
        if (p.meta && p.w.w)
          p.meta.textContent =
            played >= 1 ? p.w.meta : count ? count + (count === 1 ? ' Part · ' : ' Parts · ') + clock(said) : '0:00';
        if (p.row) p.row.classList.toggle('on', speaking && now.names.indexOf(p.first) >= 0);
      });
    }
    return { draw: draw, size: size };
  }

  /* ══ The moments ══ */

  /**
   * @typedef {{ el: HTMLElement, head: HTMLElement, box: HTMLElement, stage: HTMLElement, foot: HTMLElement,
   *   say: HTMLElement[], track: HTMLElement | null, screen: HTMLElement | null, video: HTMLVideoElement | null,
   *   wave: { draw: (q: number) => void, size: () => void } | null, near: boolean, loading: boolean,
   *   ready: boolean, seeking: boolean, shown: number, shift: number, drop: number }} Moment
   */

  /** @type {Moment[]} */
  var all = moments.map(function (m) {
    var q = function (/** @type {string} */ s) {
      return /** @type {HTMLElement} */ (m.querySelector(s));
    };
    return {
      el: m,
      head: q('.sc-head'),
      box: q('.sc-box'),
      stage: q('.sc-stage'),
      foot: q('.sc-foot'),
      say: [].slice.call(m.querySelectorAll('.sc-say li')),
      track: m.querySelector('.sc-track i'),
      screen: m.querySelector('.sc-screen'),
      video: m.querySelector('video'),
      wave: null,
      near: false,
      loading: false,
      ready: false,
      seeking: false,
      shown: 0,
      shift: 0,
      drop: 0,
    };
  });

  // The recording's data is small; it is drawn as soon as it arrives.
  all.forEach(function (m) {
    var card = /** @type {HTMLElement | null} */ (m.el.querySelector('[data-sc-wave]'));
    if (!card) return;
    fetch(card.getAttribute('data-sc-wave') || '')
      .then(function (r) {
        return r.json();
      })
      .then(function (rec) {
        m.wave = recordingCard(card, rec);
        m.wave.draw(still ? 1 : 0);
        if (!still) layout();
      })
      .catch(function () {
        /* the heading and captions still stand */
      });
  });

  if (still) return;
  document.documentElement.classList.add('fv-sc');

  /** @param {Moment} m */
  function load(m) {
    var v = m.video;
    if (m.loading || !v) return;
    m.loading = true;
    var video = v;
    var src = (narrow && m.el.getAttribute('data-src-s')) || m.el.getAttribute('data-src') || '';
    fetch(src)
      .then(function (r) {
        if (!r.ok) throw new Error(String(r.status));
        return r.blob();
      })
      .then(function (blob) {
        video.src = URL.createObjectURL(blob);
        video.load();
        return new Promise(function (done) {
          video.addEventListener('loadeddata', done, { once: true });
        });
      })
      .then(function () {
        // iPhone paints a frame only once the video has played.
        var p = video.play();
        return p && p.then
          ? p
              .then(function () {
                video.pause();
              })
              .catch(function () {})
          : null;
      })
      .then(function () {
        m.ready = true;
        if (m.screen) m.screen.classList.add('ready');
      })
      .catch(function () {
        m.loading = false; // the first frame stays; the next approach tries again
      });
    video.addEventListener('seeked', function () {
      m.seeking = false;
    });
  }

  // Where the stage sits at full size, the heading above it before it rises, and the caption under it.
  function layout() {
    all.forEach(function (m) {
      if (m.wave) m.wave.size();
      m.stage.style.transform = 'none';
      var boxH = m.box.offsetHeight;
      var stageH = m.stage.offsetHeight;
      var fit = Math.min(1, boxH / stageH);
      // A stage taller than its room (the recording card on a short screen) shrinks to fit, centred.
      m.shift = (boxH - stageH * fit) / 2 - m.stage.offsetTop;
      m.stage.dataset.fit = String(fit);
      var stageTop = m.box.offsetTop + m.stage.offsetTop + m.shift;
      m.drop = Math.max(0, m.head.offsetTop + m.head.offsetHeight + 32 - stageTop);
      var footTop = stageTop + stageH * fit + (narrow ? 22 : 30);
      var pinH = m.box.offsetParent ? /** @type {HTMLElement} */ (m.box.offsetParent).offsetHeight : window.innerHeight;
      m.foot.style.top = Math.min(footTop, pinH - m.foot.offsetHeight - 16) + 'px';
      m.shown = -1;
    });
  }
  window.addEventListener('resize', layout);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  layout();
  // Held, the moments are taller than the page the browser first laid out, so a link to a section
  // (fullvision.ca/#reports) would land short of it: it goes there again.
  var to = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (to) window.scrollTo({ top: to.getBoundingClientRect().top + window.scrollY, behavior: 'instant' });

  var watch = new IntersectionObserver(
    function (es) {
      es.forEach(function (e) {
        var m = all.filter(function (x) {
          return x.el === e.target;
        })[0];
        m.near = e.isIntersecting;
        if (m.near) {
          load(m);
          kick();
        }
      });
    },
    { rootMargin: '150% 0px' },
  );
  all.forEach(function (m) {
    watch.observe(m.el);
  });

  var running = false;
  function kick() {
    if (running) return;
    running = true;
    requestAnimationFrame(frame);
  }

  function frame() {
    var vh = window.innerHeight;
    var busy = false;
    all.forEach(function (m) {
      if (!m.near) return;
      busy = true;
      var r = m.el.getBoundingClientRect();
      var y = -r.top;
      var lift = vh * 0.5;
      var hold = vh * 0.35;
      // The first half screen lifts the stage; the clip runs over the rest but the last third of a screen.
      var e = ease(clamp(y / lift));
      var target = clamp((y - lift) / (r.height - vh - lift - hold));
      m.head.style.opacity = String(1 - e);
      m.head.style.transform = 'translateY(' + -40 * e + 'px)';
      var fit = Number(m.stage.dataset.fit) || 1;
      m.stage.style.transform =
        'translateY(' + (m.shift + m.drop * (1 - e)) + 'px) scale(' + (0.8 + 0.2 * e) * fit + ')';
      if (m.shown < 0) m.shown = target;
      m.shown += (target - m.shown) * 0.18; // a little weight as it follows the scroll
      if (Math.abs(target - m.shown) < 0.0005) m.shown = target;
      if (m.track) m.track.style.transform = 'scaleX(' + m.shown + ')';
      m.say.forEach(function (li) {
        var on = e > 0.6 && target >= Number(li.dataset.from) && target < Number(li.dataset.to);
        li.classList.toggle('on', on);
      });
      if (m.wave) m.wave.draw(m.shown);
      var v = m.video;
      if (v && m.ready && !m.seeking && v.duration) {
        var want = m.shown * (v.duration - 0.05);
        if (Math.abs(v.currentTime - want) > 0.02) {
          m.seeking = true;
          v.currentTime = want;
        }
      }
    });
    if (busy) requestAnimationFrame(frame);
    else running = false;
  }
  kick();
})();
