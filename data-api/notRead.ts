// What a page says of a class it could not read, in place of the class.

/** Why: this device holds no copy and is offline, or the load failed. */
export type NotRead = 'offline' | 'failed';

/** Under the title of whatever didn't load. */
export const CHECK_INTERNET = 'Check your internet connection, then try again. Nothing you saved is lost.';

export const CLASS_NOT_READ: Record<NotRead, { readonly title: string; readonly hint: string }> = {
  offline: { title: 'This class needs a connection to open the first time after the update.', hint: '' },
  failed: { title: 'This Class Didn’t Load', hint: CHECK_INTERNET },
};
