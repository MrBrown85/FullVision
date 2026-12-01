// shared/data-recordings-live.js (audio submissions, slice A9): RecordingData's calls for a signed-in class, and the
// piece's recording settings saved (set_assessment_recording).
declare var RecordingDataLive: Omit<typeof RecordingData, '_seed' | '_has'> & {
  saveSettings(
    cid: string,
    aid: string,
    patch: Partial<{
      takes_recording: boolean;
      recording_minutes: number | null;
      recording_minutes_per: 'all' | 'each';
      takes_link: boolean;
      self_groups: 'no' | 'yes' | 'ok';
      self_group_max: number | null;
    }>,
  ): Promise<void>;
};
