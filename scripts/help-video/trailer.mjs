#!/usr/bin/env node
/**
 * Builds the FullVision trailer: a two-minute tour of the app for people who
 * have not seen it, recorded from Demo Mode like the help videos.
 *
 * It reuses build.mjs's stages (Kokoro narration, the real-time Playwright
 * recorder, the click sound, Remotion) and Tutorial.jsx's camera, cursor and
 * captions. What differs is the shape: several short shots, each from its
 * own page, joined with title cards (src/Trailer.jsx), where a help video is
 * one page followed step by step.
 *
 * The script is SHOTS below. A shot is a page in Demo Mode, the lines said
 * over it and the steps shown, written as in a help article's `scenes:`.
 *
 *   node scripts/help-video/trailer.mjs                the whole trailer
 *   node scripts/help-video/trailer.mjs --check        run every shot's steps, a still after each
 *   node scripts/help-video/trailer.mjs grader phone   record these shots again, then render
 *   node scripts/help-video/trailer.mjs --render-only  redraw from the last recordings
 *   --music   add the soft backing track (music.mjs); the file is then fullvision-trailer-music.mp4
 *
 * The video goes to test-results/trailer/ (fullvision-trailer.mp4 and .jpg),
 * or to TRAILER_OUT. The help home page plays it, with the music, from
 * help/video/fullvision-trailer.mp4: copy it there.
 */

import { mkdirSync, rmSync, writeFileSync, readFileSync, copyFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  INTRO,
  OUTRO,
  setScreen,
  narrate,
  schedule,
  cueShare,
  startServer,
  launch,
  checkSteps,
  recordLive,
  clickSound,
  remotion,
  length,
  SMALLER,
} from './build.mjs';
import { musicTrack } from './music.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
const WORK = join(ROOT, 'test-results', 'trailer');
const OUT = process.env.TRAILER_OUT || WORK;
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

// The app's own labels, set in bold in the captions.
const LABELS = ['Dashboard', 'Gradebook', 'Observations', 'Write Comments', 'Generate Comment', 'Print Reports'];

// Fatima Hassan's score on the lab the grader opens. The Gradebook draws only the columns near the ones on screen, so
// the setup scrolls to it in steps.
const LAB_CELL = 'role=gridcell[name=/^Fatima Hassan, KMT & States/]';

const SHOTS = [
  {
    id: 'dashboard',
    card: { title: 'FullVision', foot: 'A gradebook and report writer for BC teachers', seconds: 3.2 },
    demo: '/dashboard',
    scenes: [
      {
        say: 'FullVision is a gradebook and report writer, made by a Surrey teacher for BC classrooms.',
        speak: 'Full Vision is a gradebook and report writer, made by a Sir-ee teacher for B.C. classrooms.',
      },
      {
        say: 'Open a class, and the Dashboard shows where it stands: the class average, what is left to grade, and what is missing.',
        steps: [
          'point role=link[name=/^Class Average/] @average',
          'point role=link[name=/start grading$/] @grade',
          'point role=link[name=/missing or late/] @missing',
        ],
      },
    ],
  },
  {
    id: 'grading',
    card: { title: 'Grades the BC Way' },
    demo: '/class-settings?manage=grading',
    scenes: [
      {
        say: 'Grades use the BC proficiency scale: Emerging, Developing, Proficient and Extending. For grades 10 to 12, a class can show a letter grade and percent, or both.',
        speak:
          'Grades use the B.C. proficiency scale: Emerging, Developing, Proficient and Extending. For grades ten to twelve, a class can show a letter grade and percent, or both.',
        steps: [
          'point role=group[name="Grading System"] >> label:has(input) >> nth=0 @Extending',
          'point role=group[name="Grading System"] >> label:has(input) >> nth=1 @percent',
          'click role=group[name="Grading System"] >> label:has(input) >> nth=2 @both',
        ],
      },
    ],
  },
  {
    id: 'competencies',
    demo: '/class-settings?manage=competencies',
    scenes: [
      {
        say: "Each class's competencies come from the BC curriculum, in the Ministry's own words, with I Can statements for students.",
        speak:
          "Each class's competencies come from the B.C. curriculum, in the Ministry's own words, with eye can statements for students.",
        steps: [
          'point role=region[name="BC Curriculum Link"] @curriculum',
          'point role=button[name=/^QP1 Sustained/] @words',
          'click role=button[name=/^QP1 Sustained/] @statements',
        ],
      },
    ],
  },
  {
    id: 'grader',
    card: { title: 'Mark Work Quickly' },
    demo: '/gradebook',
    // The rubric dragged wide first, so its checklists sit in a grid, one cell for each level;
    // the grader keeps the width on the device.
    setup: [
      'scroll role=gridcell[name=/^Fatima Hassan, Energy Transfer/]',
      'scroll role=gridcell[name=/^Fatima Hassan, Climate Change/]',
      `scroll ${LAB_CELL}`,
      `click ${LAB_CELL}`,
      'wait 1200',
      'drag role=separator[name="Rubric Width"] | -70,0',
      'wait 600',
      'click role=button[name="Done"]',
      'wait 600',
      `scroll ${LAB_CELL}`,
    ],
    scenes: [
      { say: 'The Gradebook shows every score, coloured by level.', steps: ['point role=grid @level'] },
      {
        say: 'Open any score to mark the work beside its rubric.',
        // The scroll moves nothing: it pulls the camera back to the whole grader as it opens.
        steps: [`click ${LAB_CELL} @score`, 'scroll role=dialog >> role=heading >> nth=0 @work'],
      },
      {
        say: 'Tick what the student showed, pin a comment to their words, and the grade follows.',
        steps: [
          'click role=checkbox[name="Explains why the design is fair"] @showed',
          'point role=dialog >> role=button[name=/^Comment 1:/] @words',
          'point role=dialog >> role=contentinfo @follows',
        ],
      },
    ],
  },
  {
    id: 'observations',
    card: { title: 'Know Every Student' },
    demo: '/observations',
    setup: ['click text=/^\\+ Student$/', 'click role=option[name="Mateo Cruz"]', 'press Escape'],
    scenes: [
      {
        say: 'Observations are quick dated notes: a strength, growth, or a concern.',
        steps: [
          'fill [placeholder="What did you notice?"] | Explained his graph to the whole class. @notes',
          'click role=button[name="Strength"] @strength',
          'click role=button[name="Add observation"] @concern',
        ],
      },
    ],
  },
  {
    id: 'profile',
    demo: '/student?id=st1&course=sci8&tab=profile',
    scenes: [
      {
        say: "Each student's page gathers their grades, their goals, and what they say about their own learning.",
        steps: [
          'point section:has(> header > h3:text-is("Goals")) >> role=article >> nth=0 @goals',
          'point figure:has-text("What am I good at as a learner?") @learning',
        ],
      },
    ],
  },
  {
    id: 'comments',
    card: { title: 'Reports in Your Words' },
    demo: '/reports',
    // Cece's comment emptied first, so the button reads Generate Comment; the wait lets the Undo message go.
    setup: [
      'click role=textbox[name=/^Teacher comment/i]',
      'fill role=textbox[name=/^Teacher comment/i] | ',
      'click role=heading[name="Cece Adeyemi"]',
      'wait 11000',
    ],
    scenes: [
      {
        say: 'At report time, Write Comments shows one student at a time.',
        steps: [
          'click role=slider[name="Completes Work"] >> span >> nth=3 @time',
          'click role=slider[name=/^Comes Ready/] >> span >> nth=2',
        ],
      },
      {
        say: "Generate Comment drafts a comment from written sentences, using only what the student's record supports.",
        steps: [
          'click role=button[name="Generate Comment"] @Comment',
          'point role=region[name="Teacher Comment"] @supports',
        ],
      },
      {
        say: 'No AI writes it, and you approve every word.',
        steps: ['click role=button[name=/^Approve and Next/] @approve'],
      },
    ],
  },
  {
    id: 'print',
    demo: '/reports',
    setup: ['click role=tab[name="Print Reports"]', 'wait 1500'],
    scenes: [
      {
        say: 'Print Reports builds each report from parts. Pick a setup, switch parts on or off, and print the whole class at once.',
        steps: [
          'click role=button[name=/^Setup/] @Pick',
          'click role=menuitem[name="Report Card"] @setup',
          'click role=switch[name="Proficiency Legend"] >> xpath=../.. @off',
          'point main >> role=button[name="Print Reports"] @once',
        ],
      },
    ],
  },
  {
    id: 'phone',
    device: 'phone',
    card: { title: 'A Page for Every Student' },
    // Beside the phone, each line as the narrator reaches its word.
    side: {
      title: 'A Page for Every Student',
      lines: [
        { text: 'A printed card, no account', cue: 'printed card' },
        { text: 'Their work and your feedback', cue: 'feedback' },
        { text: 'Their own reflections', cue: 'reflections' },
      ],
    },
    open: '/s/#demo-card-reflect',
    scenes: [
      {
        say: 'Students have no account to manage. Each one gets a printed card.',
        steps: [
          'click role=button[name="Continue"] @account',
          'fill role=textbox[name="Student Number"] | 1234567 @gets',
          'click role=button[name=/^Yes/] @card',
        ],
      },
      {
        say: 'On their own page they see their work, read your feedback, and answer reflections.',
        steps: [
          'click role=button[name=/My Learning/] @work',
          'point text="KMT & States of Matter Lab" @feedback',
          'click role=button[name=/Reflect/] @reflections',
        ],
      },
    ],
  },
  {
    id: 'privacy',
    panel: {
      title: 'Private by Design',
      lines: [
        { text: 'Stored in Canada', cue: 'stored' },
        { text: 'Only teachers sign in', cue: 'Only teachers' },
        { text: 'No AI grading', cue: 'no AI' },
      ],
    },
    scenes: [
      {
        say: 'Student information is stored in Canada. Only teachers sign in: there are no student or parent accounts. And no AI grades student work.',
      },
    ],
  },
  {
    id: 'end',
    panel: { title: 'FullVision', big: true, foot: 'fullvision.ca', sub: 'Made in Surrey for BC teachers', seconds: 4 },
  },
];

const args = process.argv.slice(2);
const renderOnly = args.includes('--render-only');
const check = args.includes('--check');
const withMusic = args.includes('--music');
const only = args.filter(a => !a.startsWith('--'));
for (const id of only) if (!SHOTS.some(s => s.id === id)) throw new Error('No shot named ' + id);

const recorded = SHOTS.filter(s => s.demo || s.open);
const chosen = s => !only.length || only.includes(s.id);
const article = shot => ({ slug: shot.id, scenes: shot.scenes || [], ...shot });

mkdirSync(WORK, { recursive: true });
let server = null;
const browsers = {};
async function browserFor(shot) {
  const device = shot.device || 'desktop';
  setScreen(device === 'phone' ? PHONE : DESKTOP);
  if (!browsers[device]) browsers[device] = await launch();
  return browsers[device];
}

try {
  if (check) {
    server = await startServer();
    for (const shot of recorded.filter(chosen)) {
      const dir = join(WORK, shot.id + '-check');
      if (existsSync(dir)) rmSync(dir, { recursive: true });
      mkdirSync(dir, { recursive: true });
      try {
        await checkSteps(article(shot), dir, server.base, await browserFor(shot));
        console.log(`✓ ${shot.id}: stills in ${dir}`);
      } catch (e) {
        console.error('✗', shot.id, e.message.split('\n')[0]);
        process.exitCode = 1;
      }
    }
  } else {
    if (!renderOnly) {
      for (const shot of SHOTS.filter(s => s.scenes && chosen(s))) {
        const dir = join(WORK, shot.id);
        if (existsSync(dir)) rmSync(dir, { recursive: true });
        mkdirSync(dir, { recursive: true });
        console.log(`${shot.id}: narration`);
        const voice = narrate(article(shot), dir);
        const plan = schedule(article(shot), voice);
        let rec = { frames: [], cursor: [{ t: 0, x: 0, y: 0 }], steps: [], seconds: plan.end + OUTRO };
        if (shot.demo || shot.open) {
          console.log(`${shot.id}: recording (${length(plan.end)})`);
          if (!server) server = await startServer();
          rec = await recordLive(article(shot), dir, server.base, await browserFor(shot), plan);
        }
        writeFileSync(
          join(dir, 'shot.json'),
          JSON.stringify({ plan, rec, screen: shot.device === 'phone' ? PHONE : DESKTOP }),
        );
      }
    }
    assemble();
  }
} finally {
  for (const b of Object.values(browsers)) await b.close();
  if (server) server.stop();
}

/* ── The trailer's own clock: each shot's recording, trimmed and laid end to end ── */

function assemble() {
  const FADE = 0.35; // one shot dissolves into the next
  const shots = [];
  let from = 0;
  let still = null; // a frame to sit behind the closing panels
  for (const shot of SHOTS) {
    const dir = join(WORK, shot.id);
    const out = { id: shot.id, device: shot.device || 'desktop', card: shot.card || null, panel: shot.panel || null };
    if (!shot.scenes) {
      // A silent panel.
      Object.assign(out, { from, a: 0, b: shot.panel.seconds, screen: DESKTOP, still });
      Object.assign(out, { frames: [], cursor: [{ t: 0, x: 0, y: 0 }], steps: [], audio: [], captions: [] });
    } else {
      if (!existsSync(join(dir, 'shot.json'))) throw new Error(`${shot.id} has not been recorded`);
      const { plan, rec, screen } = JSON.parse(readFileSync(join(dir, 'shot.json'), 'utf-8'));
      const under = p => `${shot.id}/${p}`;
      // A card sits over the recording's quiet start (build.mjs's INTRO); a
      // shot with none cuts in just before its first line.
      const a = shot.panel ? INTRO - 0.9 : shot.card ? INTRO - (shot.card.seconds || INTRO) : INTRO - 0.35;
      // The quiet after the last line is mostly spent in the dissolve.
      const b = rec.seconds - OUTRO - 0.25;
      // When the narrator finishes a word, for a line of text that appears with it.
      const cueAt = cue => {
        for (const [k, scene] of shot.scenes.entries()) {
          const share = cueShare(scene.say, cue);
          if (share != null) return plan.audio[k].from + plan.audio[k].seconds * share - 0.5;
        }
        throw new Error(`${shot.id}: no line says "${cue}"`);
      };
      const timed = x => ({ ...x, lines: x.lines.map(l => ({ text: l.text, t: cueAt(l.cue) })) });
      Object.assign(out, {
        from,
        a,
        b,
        screen,
        still: shot.panel ? still : null,
        frames: rec.frames.map(f => ({ t: f.t, file: under(f.file) })),
        cursor: rec.cursor,
        steps: rec.steps,
        audio: plan.audio.map(x => ({ ...x, src: under(x.src) })),
        captions: plan.captions,
      });
      if (shot.panel) out.panel = timed(shot.panel);
      if (shot.side) out.side = timed(shot.side);
      if (!still && rec.frames.length) still = under(rec.frames[0].file);
    }
    shots.push(out);
    from += out.b - out.a - FADE;
  }
  const seconds = from + FADE;
  clickSound(join(WORK, 'click.wav'));
  // The backing track, and when the narrator is speaking, so it can sit lower under the voice.
  let music = null;
  if (withMusic) {
    musicTrack(join(WORK, 'music.wav'), seconds);
    const speech = shots.flatMap(s => s.audio.map(x => [s.from + x.from - s.a, s.from + x.from - s.a + x.seconds]));
    music = { src: 'music.wav', speech };
  }
  writeFileSync(join(WORK, 'timeline.json'), JSON.stringify({ shots, seconds, fade: FADE, labels: LABELS, music }));
  for (const s of shots) console.log(`  ${length(s.from).padStart(5)}  ${s.id}  (${(s.b - s.a).toFixed(1)} s)`);
  console.log(`trailer: rendering ${length(seconds)}`);

  const mp4 = join(WORK, 'video.mp4');
  const png = join(WORK, 'poster.png');
  // 1280 wide like the help videos, and a little smaller again (crf 28), as it runs twice as long.
  remotion(
    WORK,
    'render',
    mp4,
    [
      ...SMALLER,
      '--codec=h264',
      '--crf=' + (process.env.HELP_VIDEO_CRF || '28'),
      '--x264-preset=slow',
      '--audio-bitrate=128k',
    ],
    'Trailer',
  );
  remotion(WORK, 'still', png, ['--frame=60'], 'Trailer');
  mkdirSync(OUT, { recursive: true });
  const name = withMusic ? 'fullvision-trailer-music' : 'fullvision-trailer';
  copyFileSync(mp4, join(OUT, name + '.mp4'));
  const jpg = join(OUT, 'fullvision-trailer.jpg');
  const sips = spawnSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '85', png, '--out', jpg]);
  if (sips.status !== 0) throw new Error(String(sips.stderr));
  console.log(`✓ ${join(OUT, name + '.mp4')} (${length(seconds)})`);
}
