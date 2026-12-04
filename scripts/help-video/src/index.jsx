import { Composition, registerRoot } from 'remotion';
import { Tutorial, FPS } from './Tutorial.jsx';
import { Trailer } from './Trailer.jsx';
import { Clip } from './Clip.jsx';

// The timeline comes from build.mjs (Tutorial), trailer.mjs (Trailer) or front-clips.mjs (Clip) through --props.
function Root() {
  return (
    <>
      <Composition
        id="Clip"
        component={Clip}
        width={1920}
        height={1200}
        fps={FPS}
        durationInFrames={FPS * 10}
        defaultProps={{
          shot: null,
          start: 0,
          seconds: 10,
          keys: [{ t: 0, s: 1, cx: 720, cy: 450 }],
          out: { width: 1920, height: 1200 },
        }}
        calculateMetadata={({ props }) => ({
          durationInFrames: Math.ceil(props.seconds * FPS),
          width: props.out.width,
          height: props.out.height,
        })}
      />
      <Composition
        id="Trailer"
        component={Trailer}
        width={1920}
        height={1080}
        fps={FPS}
        durationInFrames={FPS * 10}
        defaultProps={{ shots: [], seconds: 10, fade: 0.35, labels: [] }}
        calculateMetadata={({ props }) => ({ durationInFrames: Math.ceil(props.seconds * FPS) })}
      />
      <Composition
        id="Tutorial"
        component={Tutorial}
        width={1920}
        height={1080}
        fps={FPS}
        durationInFrames={FPS * 10}
        defaultProps={{
          title: '',
          next: '',
          labels: [],
          screen: { width: 1440, height: 900 },
          seconds: 10,
          audio: [],
          steps: [],
          captions: [],
          frames: [],
          cursor: [{ t: 0, x: 0, y: 0 }],
          music: null,
        }}
        calculateMetadata={({ props }) => ({ durationInFrames: Math.ceil(props.seconds * FPS) })}
      />
    </>
  );
}

registerRoot(Root);
