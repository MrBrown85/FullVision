import { AbsoluteFill, Audio, Img, Sequence, staticFile, useCurrentFrame, Easing } from 'remotion';

export const FPS = 30;

// The screen sits at its own size (1440 by 900, from 2x frames) on a 1920 by
// 1080 stage, with the captions in the band below it. Motion follows
// docs/design.md: ease in and out, no bounce or overshoot.
export const STAGE = { width: 1920, height: 1080 };
export const TOP = 36;
const INTRO = 2.4; // keep in step with build.mjs
const OUTRO = 3.0;
export const BLUE = '#1a6fd6';
export const INK = '#1d1d1f';
export const ease = Easing.bezier(0.65, 0, 0.35, 1);
export const easeOut = Easing.bezier(0.22, 1, 0.36, 1);
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, p) => a + (b - a) * p;
export const ramp = (t, start, len) => clamp((t - start) / len, 0, 1);

// The last item at or before t in a list sorted by t.
export function lastAt(list, t) {
  let lo = 0;
  let hi = list.length - 1;
  let found = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid].t <= t) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

/* ── Camera: zoom to each step, back out when nothing happens for a while ── */

export function cameraPlan(steps, screen) {
  const W = screen.width;
  const H = screen.height;
  const wide = { s: 1, cx: W / 2, cy: H / 2 };
  const aim = box => {
    const s = clamp(Math.min((0.62 * W) / box.width, (0.62 * H) / box.height), 1, 1.7);
    return {
      s,
      cx: clamp(box.x + box.width / 2, W / 2 / s, W - W / 2 / s),
      cy: clamp(box.y + box.height / 2, H / 2 / s, H - H / 2 / s),
    };
  };
  const moves = [];
  steps.forEach((step, i) => {
    if (step.box) moves.push({ start: step.t - 0.95, end: step.t - 0.15, to: aim(step.box) });
    // A scroll is watched from the whole window.
    if (step.verb === 'scroll') moves.push({ start: step.t - 0.6, end: step.t, to: wide });
    const next = steps[i + 1];
    if (!next) moves.push({ start: step.t + 1.2, end: step.t + 2.1, to: wide });
    else if (next.t - step.t > 3.4) moves.push({ start: step.t + 1.4, end: step.t + 2.2, to: wide });
  });
  // No two moves at once: each starts when the last ends.
  let free = 0;
  for (const m of moves) {
    m.start = Math.max(m.start, free);
    m.end = Math.max(m.end, m.start + 0.35);
    free = m.end;
  }
  return { wide, moves };
}

export function cameraAt(t, { wide, moves }) {
  let cur = wide;
  for (const m of moves) {
    if (t >= m.end) cur = m.to;
    else if (t > m.start) {
      const p = ease((t - m.start) / (m.end - m.start));
      return { s: lerp(cur.s, m.to.s, p), cx: lerp(cur.cx, m.to.cx, p), cy: lerp(cur.cy, m.to.cy, p) };
    } else break;
  }
  return cur;
}

/* ── Cursor: the mouse's recorded path, drawn ── */

export function cursorAt(t, track) {
  const i = lastAt(track, t);
  const a = track[i];
  const b = track[i + 1];
  if (!b || b.t - a.t > 0.1) return a;
  const p = (t - a.t) / (b.t - a.t);
  return { x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p) };
}

export function Cursor({ x, y, press }) {
  return (
    <svg
      width="30"
      height="30"
      viewBox="0 0 24 24"
      style={{
        position: 'absolute',
        left: x - 5,
        top: y - 3,
        transform: `scale(${press})`,
        transformOrigin: '5px 3px',
        filter: 'drop-shadow(0 1px 1.5px rgba(0,0,0,0.3))',
      }}
    >
      <path
        d="M5 3 L5 19.5 L9.3 15.4 L12.1 21.6 L15 20.3 L12.2 14.2 L18.2 14.2 Z"
        fill="#111"
        stroke="#fff"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* ── Captions: the app's own labels in bold, as the help articles set them ── */

export function Caption({ text, labels }) {
  // A label like "Copy Grading Setup…" is said without its ellipsis.
  const found = [...new Set(labels.map(l => l.replace(/…$/, '')))]
    .filter(l => l.length > 2)
    .sort((a, b) => b.length - a.length)
    .map(l => l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!found.length) return text;
  const parts = text.split(new RegExp(`(?<![\\w])(${found.join('|')})(?![\\w])`));
  return parts.map((p, i) =>
    i % 2 ? (
      <b key={i} style={{ fontWeight: 700 }}>
        {p}
      </b>
    ) : (
      p
    ),
  );
}

/* ── Music: the backing track (music.mjs), soft under the narrator, a little fuller in the pauses and on the cards ── */

const UNDER = 0.11;
const OPEN = 0.24;
export function musicVolume(t, speech) {
  let gap = Infinity; // seconds to the nearest spoken line
  for (const [from, to] of speech) gap = Math.min(gap, t < from ? from - t : t > to ? t - to : 0);
  return lerp(UNDER, OPEN, ease(ramp(gap, 0.25, 0.9)));
}

/* ── Title and Next cards ── */

function Card({ opacity, rise, kicker, title, foot }) {
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: 'rgba(238,242,249,0.9)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        opacity,
      }}
    >
      <div style={{ transform: `translateY(${rise}px)`, textAlign: 'center', padding: '0 60px' }}>
        <div style={{ fontSize: 26, fontWeight: 600, color: BLUE, marginBottom: 16 }}>{kicker}</div>
        <div style={{ fontSize: 60, fontWeight: 700, color: INK, maxWidth: 1100, lineHeight: 1.15 }}>{title}</div>
        {foot && <div style={{ fontSize: 24, color: '#6e6e73', marginTop: 26 }}>{foot}</div>}
      </div>
    </div>
  );
}

/* ── The video ── */

export function Tutorial({ title, next, labels = [], screen, seconds, audio, steps, captions, frames, cursor, music }) {
  const t = useCurrentFrame() / FPS;
  const W = screen.width;
  const H = screen.height;
  // A window taller or wider than the stage's own 1440 by 900 is drawn smaller, so it and the captions still fit.
  const fit = Math.min(1, 1440 / W, 900 / H);
  const left = (STAGE.width - W * fit) / 2;
  const cam = cameraAt(t, cameraPlan(steps, screen));
  const frame = frames.length ? frames[lastAt(frames, t)].file : null;
  const pos = cursorAt(t, cursor);

  const clicks = steps.filter(s => ['click', 'fill', 'select'].includes(s.verb));
  const click = clicks.find(s => t >= s.t - 0.06 && t < s.t + 0.5);
  const press = click && t < click.t + 0.12 ? 0.84 : 1;

  // A point step lights its element until just before the next step.
  const lit = steps
    .map((s, i) => ({ s, until: Math.min(steps[i + 1] ? steps[i + 1].t - 0.5 : Infinity, s.t + 3.2) }))
    .find(({ s, until }) => s.verb === 'point' && s.box && t >= s.t - 0.5 && t < until + 0.3);
  const litOpacity = lit ? Math.min(ramp(t, lit.s.t - 0.5, 0.3), 1 - ramp(t, lit.until, 0.3)) : 0;

  const caption = captions.find(c => t >= c.from && t < c.to);

  // Title card: rises into place, then lifts away. Next card: the reverse.
  const introIn = easeOut(ramp(t, 0.1, 0.6));
  const introOpacity = Math.min(introIn, 1 - ramp(t, INTRO - 0.55, 0.5));
  const outroIn = easeOut(ramp(t, seconds - OUTRO + 0.2, 0.6));
  // The window settles from slightly small as the title card leaves.
  const settle = 0.96 + 0.04 * ease(ramp(t, INTRO - 0.6, 0.7));

  return (
    <AbsoluteFill
      style={{
        background: 'linear-gradient(160deg, #eef2f9 0%, #d8e0ee 100%)',
        fontFamily: '-apple-system, "SF Pro Text", "Helvetica Neue", sans-serif',
      }}
    >
      {music && <Audio src={staticFile(music.src)} volume={f => musicVolume(f / FPS, music.speech)} />}
      {audio.map(a => (
        <Sequence key={a.src} from={Math.round(a.from * FPS)}>
          <Audio src={staticFile(a.src)} />
        </Sequence>
      ))}
      {clicks.map((s, i) => (
        <Sequence key={'c' + i} from={Math.round(s.t * FPS)} durationInFrames={FPS}>
          <Audio src={staticFile('click.wav')} volume={0.35} />
        </Sequence>
      ))}

      <div
        style={{
          position: 'absolute',
          left,
          top: TOP,
          width: W * fit,
          height: H * fit,
          borderRadius: 14,
          overflow: 'hidden',
          background: '#fff',
          boxShadow: '0 0 0 1px rgba(15,23,42,0.08), 0 24px 70px rgba(15,23,42,0.22)',
          transform: `scale(${settle})`,
        }}
      >
        <div
          style={{
            position: 'absolute',
            width: W,
            height: H,
            transformOrigin: '0 0',
            transform: `scale(${fit}) translate(${W / 2 - cam.cx * cam.s}px, ${H / 2 - cam.cy * cam.s}px) scale(${cam.s})`,
          }}
        >
          {frame && <Img src={staticFile(frame)} style={{ position: 'absolute', width: W, height: H }} />}

          {lit && (
            <div
              style={{
                position: 'absolute',
                left: lit.s.box.x - 8,
                top: lit.s.box.y - 8,
                width: lit.s.box.width + 16,
                height: lit.s.box.height + 16,
                borderRadius: 14,
                opacity: litOpacity,
                boxShadow: `0 0 0 3px ${BLUE}e6, 0 0 0 4000px rgba(15,23,42,0.32)`,
              }}
            />
          )}

          {click && (
            <div
              style={{
                position: 'absolute',
                left: pos.x - 26,
                top: pos.y - 26,
                width: 52,
                height: 52,
                borderRadius: '50%',
                background: 'rgba(26,111,214,0.35)',
                transform: `scale(${0.3 + easeOut(ramp(t, click.t, 0.45)) * 0.9})`,
                opacity: 1 - ramp(t, click.t, 0.45),
              }}
            />
          )}
          {t > INTRO - 0.4 && t < seconds - OUTRO + 0.6 && <Cursor x={pos.x} y={pos.y} press={press} />}
        </div>

        {introOpacity > 0 && (
          <Card opacity={introOpacity} rise={14 * (1 - introIn)} kicker="FullVision Help" title={title} />
        )}
        {outroIn > 0 && (
          <Card
            opacity={outroIn}
            rise={14 * (1 - outroIn)}
            kicker={next ? 'Next' : 'FullVision Help'}
            title={next || title}
            foot="fullvision.ca/help"
          />
        )}
      </div>

      <div
        style={{
          position: 'absolute',
          left: 160,
          right: 160,
          top: TOP + H * fit + 14,
          bottom: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {caption && (
          <div
            style={{
              fontSize: 36,
              fontWeight: 400,
              color: INK,
              textAlign: 'center',
              lineHeight: 1.25,
              opacity: Math.min(ramp(t, caption.from, 0.15), 1 - ramp(t, caption.to - 0.15, 0.15)),
            }}
          >
            <Caption text={caption.text} labels={labels} />
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
}
