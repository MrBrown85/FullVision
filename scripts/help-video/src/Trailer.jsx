import { AbsoluteFill, Audio, Img, Sequence, staticFile, useCurrentFrame } from 'remotion';
import {
  FPS,
  STAGE,
  TOP,
  BLUE,
  INK,
  ease,
  easeOut,
  lerp,
  ramp,
  lastAt,
  cameraPlan,
  cameraAt,
  cursorAt,
  Cursor,
  Caption,
} from './Tutorial.jsx';

// The trailer (trailer.mjs): several short recordings, each trimmed and laid
// end to end, with a title card over the start of each section. It draws
// with the tutorial's camera, cursor and captions, on the same stage.
const WINDOW = { width: 1440, height: 900 };
const LEFT = (STAGE.width - WINDOW.width) / 2;
const INTRO = 2.4; // keep in step with build.mjs
const MUTED = '#6e6e73';

/* ── A title card over the window ── */

function TitleCard({ opacity, rise, card }) {
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: 'rgba(238,242,249,0.92)',
        backdropFilter: 'blur(10px)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        opacity,
      }}
    >
      <div style={{ transform: `translateY(${rise}px)`, textAlign: 'center' }}>
        {!card.foot && (
          <div style={{ width: 56, height: 6, borderRadius: 3, background: BLUE, margin: '0 auto 30px' }} />
        )}
        <div
          style={{
            fontSize: card.foot ? 104 : 68,
            fontWeight: 700,
            color: INK,
            letterSpacing: card.foot ? -2 : -0.5,
            maxWidth: 1100,
            lineHeight: 1.12,
          }}
        >
          {card.title}
        </div>
        {card.foot && <div style={{ fontSize: 34, color: MUTED, marginTop: 22 }}>{card.foot}</div>}
      </div>
    </div>
  );
}

/* ── A panel with no recording under it: the privacy points and the last card ── */

function Check() {
  return (
    <svg width="44" height="44" viewBox="0 0 44 44" style={{ flex: 'none' }}>
      <circle cx="22" cy="22" r="22" fill={BLUE} />
      <path
        d="M12.5 22.5 L19.2 29 L31.5 15.5"
        fill="none"
        stroke="#fff"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Panel({ t, panel, small }) {
  const rise = 14 * (1 - easeOut(ramp(t, 0.1, 0.6)));
  if (panel.big)
    return (
      <div style={{ transform: `translateY(${rise}px)`, textAlign: 'center' }}>
        <div style={{ fontSize: 112, fontWeight: 700, color: INK, letterSpacing: -2 }}>{panel.title}</div>
        <div style={{ fontSize: 44, fontWeight: 600, color: BLUE, marginTop: 18 }}>{panel.foot}</div>
        <div style={{ fontSize: 30, color: MUTED, marginTop: 30 }}>{panel.sub}</div>
      </div>
    );
  return (
    <div style={{ transform: `translateY(${rise}px)` }}>
      <div
        style={{
          fontSize: small ? 62 : 68,
          fontWeight: 700,
          color: INK,
          letterSpacing: -0.5,
          lineHeight: 1.12,
          marginBottom: 48,
        }}
      >
        {panel.title}
      </div>
      {panel.lines.map((line, i) => {
        const p = easeOut(ramp(t, line.t, 0.5));
        return (
          <div
            key={i}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 24,
              marginBottom: 30,
              opacity: p,
              transform: `translateY(${12 * (1 - p)}px)`,
            }}
          >
            <Check />
            <div style={{ fontSize: small ? 40 : 46, fontWeight: 600, color: INK }}>{line.text}</div>
          </div>
        );
      })}
    </div>
  );
}

/* ── One shot: its window (or phone), card and caption at its own time ── */

function Shot({ shot, t, opacity, labels, first }) {
  const W = shot.screen.width;
  const H = shot.screen.height;
  const phone = shot.device === 'phone';
  const cam = phone ? { s: 1, cx: W / 2, cy: H / 2 } : cameraAt(t, cameraPlan(shot.steps, shot.screen));
  const file = shot.frames.length ? shot.frames[lastAt(shot.frames, Math.max(0, t))].file : shot.still;
  const pos = cursorAt(Math.max(0, t), shot.cursor);

  const clicks = shot.steps.filter(s => ['click', 'fill', 'select'].includes(s.verb));
  const click = clicks.find(s => t >= s.t - 0.06 && t < s.t + 0.5);
  const press = click && t < click.t + 0.12 ? 0.84 : 1;

  // A point step lights its element until just before the next step.
  const lit = shot.steps
    .map((s, i) => ({ s, until: Math.min(shot.steps[i + 1] ? shot.steps[i + 1].t - 0.5 : Infinity, s.t + 3.2) }))
    .find(({ s, until }) => s.verb === 'point' && s.box && t >= s.t - 0.5 && t < until + 0.3);
  const litOpacity = lit ? Math.min(ramp(t, lit.s.t - 0.5, 0.3), 1 - ramp(t, lit.until, 0.3)) : 0;

  const caption = shot.captions.find(c => t >= c.from && t < c.to);

  // The card holds until the recording's quiet start is over, then lifts away.
  // The trailer opens on its first card: no bare screen before it.
  const cardIn = first ? 1 : easeOut(ramp(t, shot.a + 0.15, 0.55));
  const cardOpacity = shot.card ? Math.min(cardIn, 1 - ramp(t, INTRO - 0.55, 0.5)) : 0;
  const settle = shot.card ? 0.97 + 0.03 * ease(ramp(t, INTRO - 0.6, 0.7)) : 1;
  // The phone and the words beside it wait under the card until it lifts.
  const reveal = shot.card ? ramp(t, INTRO - 0.7, 0.4) : 1;
  const showCursor = !shot.panel && t > (shot.card ? INTRO - 0.4 : shot.a);

  const screen = (
    <div
      style={{
        position: 'absolute',
        width: W,
        height: H,
        transformOrigin: '0 0',
        transform: `translate(${W / 2 - cam.cx * cam.s}px, ${H / 2 - cam.cy * cam.s}px) scale(${cam.s})`,
      }}
    >
      {file && <Img src={staticFile(file)} style={{ position: 'absolute', width: W, height: H }} />}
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
      {showCursor &&
        (phone ? (
          // A finger, not a pointer.
          <div
            style={{
              position: 'absolute',
              left: pos.x - 17,
              top: pos.y - 17,
              width: 34,
              height: 34,
              borderRadius: '50%',
              background: 'rgba(29,29,31,0.28)',
              border: '2px solid rgba(255,255,255,0.9)',
              boxShadow: '0 1px 4px rgba(0,0,0,0.25)',
              transform: `scale(${press})`,
            }}
          />
        ) : (
          <Cursor x={pos.x} y={pos.y} press={press} />
        ))}
    </div>
  );

  const frame = {
    position: 'absolute',
    left: LEFT,
    top: TOP,
    width: WINDOW.width,
    height: WINDOW.height,
    borderRadius: 14,
    overflow: 'hidden',
  };
  const shadow = '0 0 0 1px rgba(15,23,42,0.08), 0 24px 70px rgba(15,23,42,0.22)';

  return (
    <AbsoluteFill style={{ opacity }}>
      {phone ? (
        <>
          <div
            style={{
              position: 'absolute',
              left: (shot.side ? STAGE.width * 0.7 - W / 2 : (STAGE.width - W) / 2) - 14,
              top: TOP + (WINDOW.height - H) / 2 - 14,
              width: W + 28,
              height: H + 28,
              borderRadius: 58,
              background: '#16161a',
              boxShadow: '0 30px 80px rgba(15,23,42,0.35)',
              opacity: reveal,
              transform: `scale(${settle})`,
            }}
          >
            <div
              style={{
                position: 'absolute',
                left: 14,
                top: 14,
                width: W,
                height: H,
                borderRadius: 44,
                overflow: 'hidden',
                background: '#fff',
              }}
            >
              {screen}
            </div>
          </div>
          {shot.side && (
            <div
              style={{
                position: 'absolute',
                left: LEFT + 90,
                top: TOP,
                width: 660,
                height: WINDOW.height,
                display: 'flex',
                alignItems: 'center',
                opacity: reveal,
              }}
            >
              <Panel
                small
                t={t - (INTRO - 0.45)}
                panel={{ ...shot.side, lines: shot.side.lines.map(l => ({ ...l, t: l.t - (INTRO - 0.45) })) }}
              />
            </div>
          )}
          {cardOpacity > 0 && (
            <div style={{ ...frame, boxShadow: shadow, opacity: cardOpacity }}>
              <TitleCard opacity={1} rise={14 * (1 - cardIn)} card={shot.card} />
            </div>
          )}
        </>
      ) : (
        <div style={{ ...frame, background: '#fff', boxShadow: shadow, transform: `scale(${settle})` }}>
          {screen}
          {cardOpacity > 0 && <TitleCard opacity={cardOpacity} rise={14 * (1 - cardIn)} card={shot.card} />}
          {shot.panel && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'rgba(238,242,249,0.94)',
                backdropFilter: 'blur(14px)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Panel
                t={t - shot.a}
                panel={{ ...shot.panel, lines: (shot.panel.lines || []).map(l => ({ ...l, t: l.t - shot.a })) }}
              />
            </div>
          )}
        </div>
      )}

      <div
        style={{
          position: 'absolute',
          left: 160,
          right: 160,
          top: TOP + WINDOW.height + 14,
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

/* ── The trailer ── */

// The backing track: soft under the narrator, a little fuller in the pauses and on the cards.
const UNDER = 0.11;
const OPEN = 0.24;
function musicVolume(t, speech) {
  let gap = Infinity; // seconds to the nearest spoken line
  for (const [from, to] of speech) gap = Math.min(gap, t < from ? from - t : t > to ? t - to : 0);
  return lerp(UNDER, OPEN, ease(ramp(gap, 0.25, 0.9)));
}

export function Trailer({ shots, fade, labels = [], music }) {
  const T = useCurrentFrame() / FPS;
  return (
    <AbsoluteFill
      style={{
        background: 'linear-gradient(160deg, #eef2f9 0%, #d8e0ee 100%)',
        fontFamily: '-apple-system, "SF Pro Text", "Helvetica Neue", sans-serif',
      }}
    >
      {music && <Audio src={staticFile(music.src)} volume={f => musicVolume(f / FPS, music.speech)} />}
      {shots.map((shot, i) => {
        const len = shot.b - shot.a;
        // Sounds play at the trailer's time: the shot's start plus the time into its recording.
        const at = x => Math.max(0, Math.round((shot.from + x - shot.a) * FPS));
        return (
          <div key={shot.id}>
            {shot.audio.map(a => (
              <Sequence key={a.src} from={at(a.from)} layout="none">
                <Audio src={staticFile(a.src)} />
              </Sequence>
            ))}
            {shot.steps
              .filter(s => ['click', 'fill', 'select'].includes(s.verb))
              .map((s, k) => (
                <Sequence key={k} from={at(s.t)} durationInFrames={FPS} layout="none">
                  <Audio src={staticFile('click.wav')} volume={0.35} />
                </Sequence>
              ))}
            {T >= shot.from && T < shot.from + len && (
              <Shot
                shot={shot}
                t={T - shot.from + shot.a}
                labels={labels}
                first={i === 0}
                // Each shot dissolves in over the one before; the first and last are simply there.
                opacity={i === 0 ? 1 : lerp(0, 1, ease(ramp(T, shot.from, fade)))}
              />
            )}
          </div>
        );
      })}
    </AbsoluteFill>
  );
}
