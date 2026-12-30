import { html } from './html';

export interface Question {
  title: string;
  body: string;
  confirm: string;
  cancel?: string;
  danger?: boolean;
}

/** Asks in a modal dialog. Escape and the cancel button both mean no. */
export function ask({ title, body, confirm, cancel = 'Cancel', danger }: Question): Promise<boolean> {
  const dialog = document.createElement('dialog');
  if (typeof dialog.showModal !== 'function') {
    return Promise.resolve(window.confirm(`${title}\n\n${body}`));
  }
  dialog.className = 'dialog';
  dialog.setAttribute('aria-labelledby', 'dialog-title');
  dialog.setAttribute('aria-describedby', 'dialog-body');
  dialog.innerHTML = html`<h2 id="dialog-title">${title}</h2>
    <p id="dialog-body">${body}</p>
    <div class="button-row dialog-actions">
      <button type="button" class="button" value="no" autofocus>${cancel}</button>
      <button type="button" class="button ${danger ? 'button-danger' : 'button-primary'}" value="yes">
        ${confirm}
      </button>
    </div>`.value;
  document.body.append(dialog);

  return new Promise((resolve) => {
    dialog.addEventListener('click', (event) => {
      const button = (event.target as Element).closest('button');
      if (button) dialog.close(button.value);
    });
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue === 'yes');
    });
    dialog.showModal();
  });
}
