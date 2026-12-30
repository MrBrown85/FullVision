import { useEffect, useEffectEvent, useState } from 'react';
import { flushSync } from 'react-dom';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { PageStudent } from '../../../data-api/pageStudents.ts';
import { readPageStudents } from '../../../data-api/pageStudents.ts';
import { loadQr } from '../../../data-api/qr.ts';
import type { StickerCodes } from '../../../data-api/stickerSheets.ts';
import { askForStickers, newSticker } from '../../../data-api/stickerSheets.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Box, Foot } from '../../../ui/Box.tsx';
import type { Ask } from '../../../ui/useQuestion.tsx';
import { LABELS } from '../model/labels.ts';
import { PAGE_LABELS } from '../model/pageLabels.ts';
import { askNewSticker, newStickerSaid, sheetsSaid, toPrint } from '../model/stickers.ts';
import { Paper } from './Paper.tsx';
import parts from './Parts.module.css';
import { printPage } from './printPage.ts';
import { StickerChoices } from './StickerChoices.tsx';
import { StickerPicture } from './StickerPicture.tsx';
import { StickerSheet } from './StickerSheet.tsx';
import type { TabProps } from './TabProps.ts';

/** The line that opens Print Sticker Sheets. Every class has it. */
export function StickerRow({ of, ask }: Pick<TabProps, 'of' | 'ask'>) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className={parts['between']}>
      <p className={parts['hint']}>{PAGE_LABELS.aboutStickers}</p>
      <button type="button" className={parts['outline']} onClick={() => setIsOpen(true)}>
        {PAGE_LABELS.printStickers}
      </button>
      {isOpen && <StickerSheets of={of} ask={ask} onClose={() => setIsOpen(false)} />}
    </div>
  );
}

/** Everyone's code, asked for as the box opens, and a new one for a student who lost theirs. */
function useStickers(classId: ClassId, ask: Ask) {
  const [given, setGiven] = useState<StickerCodes | null>(null);
  const [said, setSaid] = useState('');
  const [renewed, setRenewed] = useState<StudentId | null>(null);
  const load = () =>
    void Promise.all([askForStickers(classId), loadQr()]).then(([codes]) => setGiven(codes), reportError);
  const start = useEffectEvent(load);
  useEffect(() => start(), []);
  const renew = async (student: PageStudent) => {
    if (!(await ask(askNewSticker(student)))) return;
    const { code, refused } = await newSticker(classId, student.id);
    setSaid(newStickerSaid(student, code, refused));
    if (!code) return;
    setRenewed(student.id);
    setGiven(was => was && { ...was, codes: new Map(was.codes).set(student.id, code) });
  };
  return {
    given,
    said,
    renewed,
    tryAgain: () => {
      setGiven(null);
      load();
    },
    renew: (student: PageStudent) => void renew(student).catch(reportError),
  };
}

function StickerSheets({ of, ask, onClose }: Pick<TabProps, 'of' | 'ask'> & { readonly onClose: () => void }) {
  const students = useDoor(() => readPageStudents(of.id));
  const stickers = useStickers(of.id, ask);
  const [picked, setPicked] = useState<readonly StudentId[] | null>(null);
  const [isPlain, setIsPlain] = useState(false);
  const [only, setOnly] = useState<PageStudent | null>(null);
  const { given, said } = stickers;
  const codes: StickerCodes['codes'] = given?.codes ?? new Map();
  const all = toPrint(students, codes, picked);
  const print = (one: PageStudent | null) => {
    flushSync(() => setOnly(one));
    printPage([one ? `Sticker Sheet – ${one.name}` : 'Sticker Sheets', of.name].join(' – '));
  };
  const isReady = given !== null && !given.refused;
  const sheet = (student: PageStudent) => (
    <StickerSheet key={student.id} {...{ of, student, isPlain }} code={codes.get(student.id) ?? ''} />
  );
  return (
    <Box title={PAGE_LABELS.printStickers} wide={720} head={of.name} onClose={onClose}>
      {said && <p role="status">{said}</p>}
      {isReady ? (
        <StickerPicture
          students={all.length ? all : toPrint(students, codes, null)}
          {...{ stickers, sheet }}
          onPrintOne={print}
          choices={<StickerChoices {...{ students, codes, picked, isPlain }} onPick={setPicked} onPlain={setIsPlain} />}
        />
      ) : (
        <div role="status">
          <p>{given ? given.refused : PAGE_LABELS.gettingCodes}</p>
          {given && (
            <button type="button" className={parts['outline']} onClick={stickers.tryAgain}>
              {LABELS.tryAgain}
            </button>
          )}
        </div>
      )}
      <Foot>
        {isReady && <span className={parts['hint']}>{sheetsSaid(all.length)}</span>}
        <button type="button" className={parts['outline']} onClick={onClose}>
          {LABELS.cancel}
        </button>
        <button type="button" className={parts['main']} disabled={!all.length} onClick={() => print(null)}>
          Print {all.length} {all.length === 1 ? 'Page' : 'Pages'}
        </button>
      </Foot>
      {isReady && <Paper>{(only ? [only] : all).map(sheet)}</Paper>}
    </Box>
  );
}

export type Stickers = ReturnType<typeof useStickers>;
