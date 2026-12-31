// Words typed and not saved yet.
import './layer.ts';
import { _autoUpdate, holdUpdate } from '../shared/auto-update.ts';

/** Words typed and not saved yet, which a page keeps while FullVision is open. While any are kept, a new release waits:
    it would reload the page and lose them. `about` names them. */
export const keepUnsaved = (about: string, isKept: boolean): void => holdUpdate(about, isKept);

/** Whether any are kept now, so leaving asks first. */
export const hasUnsaved = (): boolean => _autoUpdate.held.size > 0;
