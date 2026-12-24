import { useEffect, useState } from 'react';
import { bulletinPicture } from '../../../data-api/bulletinFiles.ts';
import type { BulletinFileId, BulletinId, ClassId } from '../../../data-api/ids.ts';
import type { BulletinShown } from '../model/feed.ts';
import css from './BulletinCard.module.css';

interface Of {
  readonly classId: ClassId;
  readonly bulletinId: BulletinId;
}

/** A file of a bulletin: its name, how many pages, and the first of them small. */
export function FileShown({ classId, bulletinId, file }: Of & { readonly file: BulletinShown['files'][number] }) {
  return (
    <div className={css['file']}>
      <span>
        <b>{file.name}</b> {file.pages}
      </span>
      {file.pictures > 0 && (
        <div className={css['pictures']}>
          {Array.from({ length: file.pictures }, (_, page) => (
            <Picture
              key={page}
              classId={classId}
              bulletinId={bulletinId}
              fileId={file.id}
              page={page}
              name={`Page ${page + 1} of ${file.of}`}
            />
          ))}
          {file.more && <span>{file.more}</span>}
        </div>
      )}
    </div>
  );
}

/** A grey box until it is here. It opens full size in a new tab, but for one kept on the device in Demo Mode, which the
    browser won't open. */
function Picture(props: Of & { readonly fileId: BulletinFileId; readonly page: number; readonly name: string }) {
  const { classId, bulletinId, fileId, page, name } = props;
  const [address, setAddress] = useState<string | null>(null);
  useEffect(() => {
    let isLeft = false;
    bulletinPicture(classId, bulletinId, fileId, page)
      .then(picture => isLeft || setAddress(picture))
      .catch(reportError);
    return () => {
      isLeft = true;
    };
  }, [classId, bulletinId, fileId, page]);
  if (!address) return <span className={css['picture']} role="img" aria-label={name} />;
  const picture = <img src={address} alt={name} />;
  return /^(blob:|\/assets\/)/.test(address) ? (
    <a className={css['picture']} href={address} target="_blank" rel="noopener noreferrer">
      {picture}
    </a>
  ) : (
    <span className={css['picture']}>{picture}</span>
  );
}
