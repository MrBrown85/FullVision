import { Composition, registerRoot } from 'remotion';
import { Tutorial, FPS } from './Tutorial.jsx';

// The timeline comes from build.mjs through --props.
function Root() {
  return (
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
      }}
      calculateMetadata={({ props }) => ({ durationInFrames: Math.ceil(props.seconds * FPS) })}
    />
  );
}

registerRoot(Root);
