#!/usr/bin/env node
/**
 * The front page's scroll clips (index.html, assets/splash/video/): short,
 * silent cuts of FullVision at work, which the page plays forward and back
 * as a visitor scrolls (assets/splash/scroll-clips.js).
 *
 * Most clips are cut from the trailer's recordings (trailer.mjs, in
 * test-results/trailer/); the rest are recorded here, the same way, from
 * Demo Mode (SHOTS). Each clip has its own camera, set by hand as keys: at
 * time t the camera shows the screen scaled s about the point (cx, cy).
 *
 *   node scripts/help-video/front-clips.mjs                 record SHOTS, cut every clip
 *   node scripts/help-video/front-clips.mjs grader comments  cut these clips only
 *   --render-only   cut from the last recordings, record nothing
 *   --stills        a still every second for each clip, no video, to set a camera
 *
 * Each clip becomes <id>.mp4 and, for phones, <id>-s.mp4 (a keyframe every fourth frame, so any point
 * can be shown at once as the page seeks), <id>.jpg (its first frame, shown
 * while it loads) and <id>-end.jpg (its last, shown instead of the clip to a
 * visitor who asks for less motion).
 */

import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setScreen, schedule, startServer, launch, recordLive, remotion } from './build.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
const TRAILER = join(ROOT, 'test-results', 'trailer');
const WORK = join(ROOT, 'test-results', 'front-clips');
const OUT = join(ROOT, 'assets', 'splash', 'video');
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

// Recorded here. No narration: each scene's `seconds` sets the clock, and its
// `say` only places the steps (a step lands as the word after its @ is reached).
const SHOTS = [
  {
    id: 'competencies',
    demo: '/dashboard?manage=competencies',
    scenes: [
      { say: 'The class competencies.', seconds: 2.0 },
      { say: 'From the curriculum.', seconds: 2.2, steps: ['point .cm-comp-side-card >> nth=0 @curriculum'] },
      { say: "In the Ministry's own words.", seconds: 2.6, steps: ['point #cm-std-QP1 @words'] },
      { say: 'With I can statements.', seconds: 3.4, steps: ['click #cm-std-QP1 .cm-std-count @statements'] },
      { say: 'Hold.', seconds: 2.4 },
    ],
  },
  {
    id: 'reflect',
    demo: '/dashboard?manage=questionnaires',
    scenes: [
      { say: 'The class reflections.', seconds: 2.2 },
      {
        say: 'Open the answers.',
        seconds: 2.6,
        steps: [
          'scroll role=button[name="See Answers"] >> nth=2',
          'click role=button[name="See Answers"] >> nth=2 @answers',
        ],
      },
      { say: 'Every answer in one place.', seconds: 3.2, steps: ['point .ra-card >> nth=0 @place'] },
      {
        say: 'Tap a bar to see who chose labs.',
        seconds: 3.6,
        steps: ['click role=button[name="Labs: 9 students"] @labs'],
      },
      { say: 'Hold.', seconds: 2.4 },
    ],
  },
];

// from: 'trailer' (a trailer shot) or 'here' (SHOTS). start and seconds are in the recording's time.
const W = DESKTOP.width;
const H = DESKTOP.height;
const wide = t => ({ t, s: 1, cx: W / 2, cy: H / 2 });
const CLIPS = [
  {
    id: 'grader',
    from: 'trailer',
    start: 8.0,
    seconds: 12.4,
    cursor: [0.05, 10.7],
    keys: [
      wide(0),
      wide(1.6),
      { t: 4.8, s: 1.06, cx: 760, cy: 440 },
      { t: 6.0, s: 2.0, cx: 1046, cy: 262 },
      { t: 7.7, s: 2.02, cx: 1046, cy: 262 },
      { t: 9.1, s: 2.0, cx: 1046, cy: 652 },
      { t: 10.6, s: 2.02, cx: 1046, cy: 652 },
      wide(11.7),
    ],
  },
  {
    id: 'comments',
    from: 'trailer',
    start: 3.0,
    seconds: 17.4,
    cursor: [0, 99],
    keys: [
      wide(0),
      { t: 0.8, s: 1.75, cx: 560, cy: 470 },
      { t: 3.4, s: 1.76, cx: 560, cy: 470 },
      { t: 5.0, s: 1.8, cx: 1140, cy: 330 },
      { t: 9.5, s: 1.82, cx: 1140, cy: 340 },
      { t: 11.0, s: 1.3, cx: 860, cy: 420 },
      { t: 14.5, s: 1.32, cx: 860, cy: 420 },
      wide(16.0),
    ],
  },
  {
    id: 'print',
    from: 'trailer',
    start: 4.8,
    seconds: 7.4,
    cursor: [0, 99],
    keys: [
      wide(0),
      { t: 0.9, s: 1.45, cx: 700, cy: 400 },
      { t: 2.6, s: 1.46, cx: 700, cy: 400 },
      { t: 3.8, s: 1.45, cx: 960, cy: 480 },
      { t: 5.6, s: 1.47, cx: 960, cy: 480 },
      wide(7.0),
    ],
  },
  {
    id: 'competencies',
    from: 'here',
    start: 10.4,
    seconds: 10.6,
    cursor: [0, 99],
    keys: [
      wide(0),
      { t: 1.4, s: 1.65, cx: 660, cy: 420 },
      { t: 6.6, s: 1.68, cx: 660, cy: 420 },
      { t: 8.4, s: 1.65, cx: 660, cy: 640 },
      { t: 10.6, s: 1.67, cx: 660, cy: 640 },
    ],
  },
  { id: 'phone', from: 'trailer', start: 3.6, seconds: 12.6, cursor: [0, 0], keys: [{ t: 0, s: 1, cx: 195, cy: 422 }] },
  {
    id: 'reflect',
    from: 'here',
    start: 6.2,
    seconds: 16,
    cursor: [0, 99],
    keys: [
      wide(0),
      wide(3.2),
      { t: 4.6, s: 1.6, cx: 714, cy: 492 },
      { t: 8.0, s: 1.62, cx: 714, cy: 492 },
      { t: 9.6, s: 1.55, cx: 720, cy: 690 },
      { t: 12.0, s: 1.56, cx: 720, cy: 690 },
      { t: 13.4, s: 1.9, cx: 850, cy: 700 },
      { t: 16, s: 1.92, cx: 850, cy: 700 },
    ],
  },
];

const args = process.argv.slice(2);
const renderOnly = args.includes('--render-only');
const stills = args.includes('--stills');
const only = args.filter(a => !a.startsWith('--'));
const chosen = id => !only.length || only.includes(id);
for (const id of only) if (!CLIPS.some(c => c.id === id)) throw new Error('No clip named ' + id);

const ffmpeg = (...a) => {
  const r = spawnSync(
    join(HERE, 'node_modules', '.bin', 'remotion'),
    ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', ...a],
    {
      stdio: 'inherit',
    },
  );
  if (r.status !== 0) throw new Error('ffmpeg failed: ' + a.join(' '));
};

async function record() {
  let server = null;
  let browser = null;
  try {
    for (const shot of SHOTS.filter(s => CLIPS.some(c => c.from === 'here' && c.id === s.id && chosen(c.id)))) {
      const dir = join(WORK, shot.id);
      if (existsSync(dir)) rmSync(dir, { recursive: true });
      mkdirSync(dir, { recursive: true });
      const article = { slug: shot.id, ...shot };
      const plan = schedule(
        article,
        shot.scenes.map(s => ({ seconds: s.seconds, file: '' })),
      );
      console.log(`${shot.id}: recording`);
      if (!server) server = await startServer();
      setScreen(shot.device === 'phone' ? PHONE : DESKTOP);
      if (!browser) browser = await launch();
      const rec = await recordLive(article, dir, server.base, browser, plan);
      writeFileSync(join(dir, 'shot.json'), JSON.stringify({ plan, rec, screen: DESKTOP }));
    }
  } finally {
    if (browser) await browser.close();
    if (server) server.stop();
  }
}

function cut(clip) {
  const src = join(clip.from === 'trailer' ? TRAILER : WORK, clip.id);
  if (!existsSync(join(src, 'shot.json'))) throw new Error(`${clip.id}: no recording in ${src}`);
  const { rec, screen } = JSON.parse(readFileSync(join(src, 'shot.json'), 'utf-8'));
  const phone = screen.width < 600;
  // Desktop clips at 1920 by 1200; the phone at its recorded 2x.
  const out = phone ? { width: screen.width * 2, height: screen.height * 2 } : { width: 1920, height: 1200 };
  const dir = join(WORK, 'cut-' + clip.id);
  mkdirSync(dir, { recursive: true });
  const props = {
    shot: { screen, frames: rec.frames, cursor: rec.cursor, steps: rec.steps },
    start: clip.start,
    seconds: clip.seconds,
    keys: clip.keys,
    cursorFrom: clip.cursor[0],
    cursorTo: clip.cursor[1],
    out,
  };
  writeFileSync(join(dir, 'timeline.json'), JSON.stringify(props));
  // remotion() reads timeline.json from the folder it is given; the frames are under the recording's folder.
  const asProps = d => {
    writeFileSync(join(src, 'timeline.json'), readFileSync(join(d, 'timeline.json')));
    return src;
  };
  if (stills) {
    for (let s = 0; s < clip.seconds; s += 1) {
      remotion(
        asProps(dir),
        'still',
        join(dir, `still-${String(s).padStart(2, '0')}.png`),
        [`--frame=${Math.round(s * 30)}`],
        'Clip',
      );
    }
    console.log(`✓ ${clip.id}: stills in ${dir}`);
    return;
  }
  const master = join(dir, 'master.mp4');
  remotion(asProps(dir), 'render', master, ['--codec=h264', '--crf=14'], 'Clip');
  mkdirSync(OUT, { recursive: true });
  // A keyframe every fourth frame and no B-frames: a seek anywhere decodes at most four frames.
  const encode = (width, file) =>
    ffmpeg(
      '-i',
      master,
      '-vf',
      `scale=${width}:-2:flags=lanczos`,
      '-r',
      '24',
      '-c:v',
      'libx264',
      '-preset',
      'slow',
      '-crf',
      '30',
      '-g',
      '4',
      '-bf',
      '0',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      '-an',
      join(OUT, file),
    );
  // Desktop clips in two sizes: 1440 wide, and 960 for phones (<id>-s.mp4). The phone clip is 720 wide.
  encode(phone ? 720 : 1440, clip.id + '.mp4');
  if (!phone) encode(960, clip.id + '-s.mp4');
  const scale = `scale=${phone ? 720 : 1440}:-2:flags=lanczos`;
  ffmpeg('-i', master, '-vf', scale, '-frames:v', '1', '-q:v', '4', join(OUT, clip.id + '.jpg'));
  ffmpeg('-sseof', '-0.05', '-i', master, '-vf', scale, '-frames:v', '1', '-q:v', '4', join(OUT, clip.id + '-end.jpg'));
  console.log(`✓ ${clip.id}`);
}

if (!renderOnly && !stills) await record();
for (const clip of CLIPS.filter(c => chosen(c.id))) cut(clip);
