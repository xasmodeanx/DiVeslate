// JB-187. One editable plan in the controller. The session keeps
// the guest snapshot and the owner of a pending clipboard operation distinct.
function createOutingSession() {
  'use strict';
  let active = null,
    pending = null;
  function activate(edition, source) {
    // The caller has validated the URL or preview. Clone even nested input
    // so a subsequent form edit cannot change a pending clipboard operation.
    const copy = structuredClone(edition);
    if (copy.swim) Object.freeze(copy.swim);
    if (copy.leader) Object.freeze(copy.leader);
    for (const pair of Object.values(copy.profile)) Object.freeze(pair);
    Object.freeze(copy.profile);
    active = Object.freeze({ edition: Object.freeze(copy), source });
  }
  function clear() {
    active = null;
  }
  // Do not queue a second write. It could lose its user gesture or become
  // obsolete before the first browser operation settles. No timeout can
  // revoke a write already handed to the browser.
  async function copy(owner, write) {
    if (pending || !owner || owner !== active) return 'blocked';
    pending = owner;
    try {
      if ((await write(owner.edition)) === 'busy') return 'busy';
      return 'copied';
    } catch {
      return 'manual';
    } finally {
      pending = null;
    }
  }
  return {
    get active() {
      return active;
    },
    get pending() {
      return pending;
    },
    activate,
    clear,
    copy,
  };
}
/** DS-REQ-003/011/022. Bind once per planner. Edits revoke our preview but never change a received snapshot. */
function bindOutingEditor(options) {
  'use strict';
  const { $, getSession, onChange, hasWork, onLimits, refreshGas } = options;
  const editorError = $('editor-error');
  function clearEditorError() {
    const field = $('divers').querySelector('[aria-describedby="editor-error"]');
    field?.removeAttribute('aria-describedby');
    field?.removeAttribute('aria-invalid');
    editorError.hidden = true;
    editorError.textContent = '';
    if (editorError.parentElement !== $('compose-state').parentElement)
      $('compose-state').after(editorError);
  }
  function changed() {
    // Arrivals can retire an earlier visit while a copy is still pending.
    const session = getSession();
    const withdrawn = session.active?.source === 'Your preview';
    if (withdrawn) {
      session.clear();
      $('copyLink').onclick = null;
      $('url').value = '';
      $('manual').hidden = true;
      for (const id of [
        'qr-preview',
        'edition-text',
        'modal-status',
        'content',
        'cue-lines',
        'cue-source',
        'cue-heading',
        'cue-step',
        'brief-source',
      ])
        $(id).replaceChildren();
    }
    onChange(withdrawn);
  }
  window.addEventListener('beforeunload', (event) => {
    if (hasWork() || getSession().pending) {
      event.preventDefault();
      event.returnValue = true;
    }
  });
  document.addEventListener('input', (event) => {
    const field = event.target;
    if (!field.closest('#plan') || field.closest('#dossier')) return;
    changed();
    clearEditorError();
    if (field.closest('.limits-card,#gas-panel') && field.id !== 'units') onLimits();
    if (field.closest('#divers')) refreshGas();
  });
  // The row commits the original SAC reference on change, after the select's input event.
  $('divers').addEventListener('change', (event) => {
    if (event.target.matches('[data-gear="reference"]')) refreshGas();
  });
  return { changed, editorError, clearEditorError };
}
if (typeof module !== 'undefined') module.exports = createOutingSession;
