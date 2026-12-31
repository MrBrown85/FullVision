import type { ReactNode } from 'react';
import type { ListeningWays } from '../../../../data-api/recordings.ts';
import { readListeningWays, SPEEDS } from '../../../../data-api/recordings.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import { Box } from '../../../../ui/Box.tsx';
import { KEY_LIST } from '../../model/listening.ts';
import { LABELS } from '../../model/labels.ts';
import { useSlide } from '../../../../ui/useSlide.ts';
import { toEnds } from '../pane/WorkBar.tsx';
import css from './RecordingBar.module.css';
import type { Session } from './session.ts';

interface RecordingBarProps {
  readonly session: Session;
  readonly onKeys: () => void;
  /** The pages or the writing have the bar over the pane: this one scrolls with the recording. */
  readonly isWithWork?: boolean;
}

/** The tool bar over a recording: how fast, Skip Silence and Voice Boost, kept for the next one, and its keys. */
export function RecordingBar({ session, onKeys, isWithWork = false }: RecordingBarProps) {
  const { speed, skipsSilence, hasBoost } = useDoor(readListeningWays);
  const { pill } = useSlide(String(speed), 'speed');
  const set = (ways: Partial<ListeningWays>) => session.listenAt(ways);
  return (
    <div
      className={css['bar']}
      data-with-work={isWithWork || undefined}
      role="toolbar"
      tabIndex={-1}
      aria-label={isWithWork ? LABELS.recording : LABELS.workTools}
      onKeyDown={toEnds}
    >
      <div role="group" aria-label={LABELS.speed} className={css['track']}>
        {SPEEDS.map(each => (
          <button key={each} type="button" aria-pressed={each === speed} onClick={() => set({ speed: each })}>
            {each === speed && <span ref={pill} className={css['pill']} />}
            <span className={css['words']}>{each}×</span>
          </button>
        ))}
      </div>
      <Way isOn={skipsSilence} onPress={() => set({ skipsSilence: !skipsSilence })}>
        {LABELS.skipSilence}
      </Way>
      <Way isOn={hasBoost} onPress={() => set({ hasBoost: !hasBoost })}>
        {LABELS.voiceBoost}
      </Way>
      <button type="button" className={css['keys']} aria-label={LABELS.keys} title={LABELS.keys} onClick={onKeys}>
        ?
      </button>
    </div>
  );
}

const Way = (props: { readonly isOn: boolean; readonly onPress: () => void; readonly children: ReactNode }) => (
  <button type="button" role="switch" className={css['switch']} aria-checked={props.isOn} onClick={props.onPress}>
    {props.children}
  </button>
);

export const KeysBox = ({ onClose }: { readonly onClose: () => void }) => (
  <Box title={LABELS.keys} onClose={onClose}>
    <ul className={css['list']}>
      {KEY_LIST.map(({ keys, does }) => (
        <li key={does}>
          <span>
            {keys.map(key => (
              <kbd key={key}>{key}</kbd>
            ))}
          </span>
          {does}
        </li>
      ))}
    </ul>
  </Box>
);
