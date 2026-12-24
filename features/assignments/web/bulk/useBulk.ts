import { useState } from 'react';
import type { AssessmentId } from '../../../../data-api/ids.ts';
import { useRest } from '../../../../data-api/useDoor.ts';
import type { BulkAsked, BulkRow } from '../../model/bulk.ts';
import { NOTHING_BULK, readBulk } from '../../model/bulk.ts';
import type { BulkChange, BulkField } from '../../model/bulkAct.ts';
import { askBulk, changeBulk } from '../../model/bulkAct.ts';
import { usePage } from '../pageContext.ts';

/** Bulk Edit's list, what was asked of it, and the ways to change it. */
export function useBulk() {
  const { classId, asked, ask, tell } = usePage();
  const [bulk, setBulk] = useState<BulkAsked>(NOTHING_BULK);
  useRest(); // read again once a change has come to rest, from here or another device
  const list = readBulk(classId, asked, bulk);
  /** Goes up at each No, so a box shows again what is saved. */
  const [refused, setRefused] = useState(0);
  const save = async (change: BulkChange) => {
    const question = askBulk(classId, change);
    if (question && !(await ask(question))) return setRefused(was => was + 1);
    tell(changeBulk(classId, change, question !== null));
    return undefined;
  };
  const change = (ids: readonly AssessmentId[], field: BulkField, value: string, row: BulkRow | null) =>
    void save({ ids, field, value, isMany: row === null, title: row?.title ?? '' }).catch(reportError);
  return {
    list,
    bulk,
    setBulk,
    refused,
    changeRow: (row: BulkRow, field: BulkField, value: string) => change([row.id], field, value, row),
    changeTicked: (field: BulkField, value: string) => change(list.ticked, field, value, null),
  };
}

export type Bulk = ReturnType<typeof useBulk>;
