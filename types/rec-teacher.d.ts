// Globals for the rec-teacher slice (docs/plans/audio-submissions-plan.md). Declared here, read through types/globals.d.ts.

// Grading a recording on the desktop (A5): teacher/grader-audio*.js.
interface Window {
  GraderAudioModel: any;
  GraderAudioKeymap: any;
  GraderAudio: any;
  GraderAudioHtml: any;
  GraderAudioComments: any;
  GraderAudioLink: any;
  GraderAudioAgain: any;
  GraderAudioPlay: any;
  GraderAudioEvents: any;
  GraderAudioKeys: any;
  // The engine's (types/audio-engine.d.ts), until its pull request is merged here.
  AudioWave: any;
  AudioPlayer: any;
}
declare var GraderAudio: any;
