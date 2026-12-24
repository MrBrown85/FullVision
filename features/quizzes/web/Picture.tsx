import { useEffect, useRef, useState } from 'react';
import type { AssessmentId, ClassId, PictureId } from '../../../data-api/ids.ts';
import { pictureAddress, pictureDescription } from '../../../data-api/quizPictures.ts';
import { Box, Foot } from '../../../ui/Box.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { LABELS } from '../model/labels.ts';
import links from './Links.module.css';
import css from './Picture.module.css';

/** How long before one that didn't load is asked for again. */
const AGAIN = 30_000;

function useAddress(classId: ClassId, assessmentId: AssessmentId | null, id: PictureId) {
  // undefined: on its way. null: it can't be read now.
  const [address, setAddress] = useState<string | null | undefined>(undefined);
  const [asks, setAsks] = useState(0);
  useEffect(() => {
    let isCurrent = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    pictureAddress(classId, assessmentId, id)
      .then(found => {
        if (!isCurrent) return;
        setAddress(found);
        if (!found) timer = setTimeout(() => setAsks(now => now + 1), AGAIN);
      })
      .catch(reportError);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [classId, assessmentId, id, asks]);
  return address;
}

/** A question's picture, which opens large. */
export function Picture(props: {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId | null;
  readonly id: PictureId;
  /** As it is being written. Without it, what is saved. */
  readonly description?: string;
}) {
  const { classId, assessmentId, id } = props;
  const address = useAddress(classId, assessmentId, id);
  const [isLarge, setIsLarge] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const words = props.description ?? pictureDescription(classId, id) ?? '';
  if (address === null) return <p>{LABELS.pictureNotLoaded}</p>;
  if (!address) return <div className={css['coming']} aria-busy="true" />;
  const close = () => {
    setIsLarge(false);
    setTimeout(() => button.current?.focus());
  };
  return (
    <figure className={css['picture']}>
      <img src={address} alt={words} />
      <button ref={button} type="button" className={links['link']} onClick={() => setIsLarge(true)}>
        <Icon name="eye" />
        {LABELS.viewFull}
      </button>
      {isLarge && (
        <Box title={words || LABELS.viewFull} wide={720} onClose={close}>
          <img className={css['large']} src={address} alt={words} />
          <Foot>
            <button type="button" className={links['button']} onClick={close}>
              <Icon name="close" />
              {LABELS.close}
            </button>
          </Foot>
        </Box>
      )}
    </figure>
  );
}
