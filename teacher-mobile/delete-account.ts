// @ts-check
/* delete-account.ts — Delete Account on the phone, asked in the Settings sheet's own place. Done, the page leaves for the
   sign-in page. */
import { deleteAccount, deletionWords } from '../data-api/account.ts';
import { html, setHtml } from '../shared/html.ts';

/** `problem`: why it was not done, or ''. */
function askToDelete(sheet: Element | null, problem: string) {
  if (!sheet) return;
  setHtml(
    sheet,
    html`<div class="m-set-head">
        <h2 class="m-set-title" id="m-set-delete-title" tabindex="-1">Delete Account</h2>
      </div>
      <p class="m-set-words">${deletionWords()}</p>
      <p class="m-set-problem" role="alert">${problem}</p>
      <button type="button" class="m-btn-primary m-set-signout" data-action="m-delete-account-yes">Delete Account</button>
      <button type="button" class="m-btn-primary m-set-cancel" data-action="m-sheet-cancel">Cancel</button>`,
  );
  (sheet.querySelector('#m-set-delete-title') as HTMLElement).focus();
}

async function deleteNow(button: HTMLButtonElement) {
  const sheet = button.closest('.m-set-sheet');
  button.disabled = true;
  try {
    let done = await deleteAccount(false);
    if (done.lost) {
      if (!window.confirm(done.lost + ' Delete your account anyway?')) return;
      done = await deleteAccount(true);
    }
    if (done.problem) askToDelete(sheet, done.problem);
  } finally {
    button.disabled = false;
  }
}

document.addEventListener('click', event => {
  const button = (event.target as Element).closest<HTMLButtonElement>('[data-action^="m-delete-account"]');
  if (button?.dataset['action'] === 'm-delete-account') askToDelete(button.closest('.m-set-sheet'), '');
  else if (button) void deleteNow(button);
});
