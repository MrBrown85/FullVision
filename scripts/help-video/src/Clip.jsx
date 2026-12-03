import { AbsoluteFill, Img, staticFile, useCurrentFrame } from 'remotion';
import { FPS, ease, clamp, lerp, ramp, easeOut, lastAt, cursorAt, Cursor } from './Tutorial.jsx';

/* A silent clip for the front page (front-clips.mjs): one recorded shot, its
   own hand-set camera, the recorded cursor. No captions, cards or sound; the
   front page sets its words beside it and scrolls through it.
   props: { shot: { screen, frames, cursor, steps }, start, seconds, keys: [{ t, s, cx, cy }],
            cursorFrom, cursorTo, out: { width, height } } */

// The camera between its keys: scale s about the point (cx, cy) of the screen.
function camAt(t, keys) {
  if (t <= keys[0].t) return keys[0];
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1];
    const b = keys[i];
    if (t <= b.t) {
      const p = ease((t - a.t) / (b.t - a.t));
      return { s: lerp(a.s, b.s, p), cx: lerp(a.cx, b.cx, p), cy: lerp(a.cy, b.cy, p) };
    }
  }
  return keys[keys.length - 1];
}

export function Clip({ shot, start, keys, cursorFrom = 0, cursorTo = 999, out }) {
  const t = useCurrentFrame() / FPS;
  const T = t + start; // the time in the recording
  const W = shot.screen.width;
  const H = shot.screen.height;
  const cam = camAt(t, keys);
  const s = cam.s;
  // Never past the edge of the screen.
  const cx = clamp(cam.cx, W / 2 / s, W - W / 2 / s);
  const cy = clamp(cam.cy, H / 2 / s, H - H / 2 / s);
  const frame = shot.frames.length ? shot.frames[lastAt(shot.frames, T)].file : null;
  const pos = cursorAt(T, shot.cursor);
  const clicks = shot.steps.filter(x => ['click', 'fill', 'select'].includes(x.verb));
  const click = clicks.find(x => T >= x.t - 0.06 && T < x.t + 0.55);
  const press = click && T < click.t + 0.12 ? 0.86 : 1;
  const cursorOpacity = Math.min(ramp(t, cursorFrom, 0.3), 1 - ramp(t, cursorTo, 0.3));
  return (
    <AbsoluteFill style={{ background: '#fff', overflow: 'hidden' }}>
      <div
        style={{
          position: 'absolute',
          width: W,
          height: H,
          transformOrigin: '0 0',
          transform: `scale(${out.width / W})`,
        }}
      >
        <div
          style={{
            position: 'absolute',
            width: W,
            height: H,
            transformOrigin: '0 0',
            transform: `translate(${W / 2 - cx * s}px, ${H / 2 - cy * s}px) scale(${s})`,
          }}
        >
          {frame && <Img src={staticFile(frame)} style={{ position: 'absolute', width: W, height: H }} />}
          {click && (
            <div
              style={{
                position: 'absolute',
                left: pos.x - 22,
                top: pos.y - 22,
                width: 44,
                height: 44,
                borderRadius: '50%',
                border: '2px solid rgba(26,111,214,0.55)',
                background: 'rgba(26,111,214,0.12)',
                transform: `scale(${0.4 + easeOut(ramp(T, click.t, 0.5)) * 0.8})`,
                opacity: 1 - ramp(T, click.t + 0.1, 0.45),
              }}
            />
          )}
          {cursorOpacity > 0 && (
            <div style={{ opacity: cursorOpacity }}>
              <Cursor x={pos.x} y={pos.y} press={press} />
            </div>
          )}
        </div>
      </div>
    </AbsoluteFill>
  );
}
