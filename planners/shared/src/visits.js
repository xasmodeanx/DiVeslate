// DS-REQ-003/011/022. A plain guide, an illustrated viewpoint and a new
// guest invitation have different lifetimes. A viewpoint keeps the plan.
// A new visitor has to leave the preceding visitor's editor and equipment.
function watchOutingVisits(options) {
  'use strict';
  const { getSession, dirty, reset, receive, view, query = '' } = options;
  let visit = 0;
  function mark() {
    const web = /^https?:$/.test(location.protocol);
    const path = web ? location.pathname.replace(/index\.html$/, '') + query : location.pathname;
    try {
      history.replaceState({ diveSlateVisit: visit }, '', path);
    } catch {
      // The browser may keep the original address. Never store it elsewhere.
    }
  }
  function change(event) {
    // A newer fragment may have replaced this one before its event runs.
    if (event?.type === 'hashchange' && event.newURL !== location.href) return;
    const raw = location.hash;
    const legacy = Array.from(new URLSearchParams(location.search).keys()).some((key) =>
      /^(invite|first|last|email|id|sweep|alt|gas|depth|time|start|turn|res|pool|hdg|units|night|pro)$/i.test(
        key,
      ),
    );
    mark();
    if (!raw && !legacy && !event) return;
    if (!legacy && raw && view?.(raw)) return;
    const session = getSession();
    if (event && (dirty() || session.pending)) {
      const warn = session.pending
        ? 'The browser may still copy your earlier link. Wait for the copy to finish before handing over this device. '
        : '';
      if (
        !confirm(
          warn +
            'Opening another visit clears your unsaved plan and team in this tab. Continue? Cancel to stay here.',
        )
      )
        return;
    }
    ++visit;
    reset();
    mark();
    receive(raw, legacy);
  }
  window.addEventListener('hashchange', change);
  window.addEventListener('popstate', (event) => {
    if (
      !location.hash &&
      Number.isInteger(event.state?.diveSlateVisit) &&
      event.state.diveSlateVisit !== visit
    )
      change(event);
  });
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) return;
    // A browser can restore the document verbatim, including form fields.
    ++visit;
    reset();
    receive('', false);
  });
  change();
}

/** Erase the prior editor, scan, preview, notes and presentation before a new
 *  guest view. Reset site-specific navigation and replace the session first. */
function resetOutingVisit(options) {
  'use strict';
  const {
    ui,
    stopReplay,
    buddyScan,
    presenter,
    sharing,
    reviewSteps,
    preferences,
    editor,
    workshop,
    standard,
    planner,
    restoreExample,
    origin,
    drawPlan,
    mode,
  } = options;
  const { $, all, show } = ui;
  stopReplay();
  buddyScan?.reset();
  presenter?.reset();
  for (const dialog of all('dialog[open]')) if (dialog !== $('welcome')) dialog.close();
  for (const id of [
    'content',
    'qr-preview',
    'edition-text',
    'copyAdvice',
    'modal-status',
    'cue-lines',
    'cue-source',
    'cue-heading',
    'cue-step',
    'brief-source',
    'scan-status',
    'draft-swim',
    'gas-check',
    'divers-caption',
  ])
    $(id).replaceChildren();
  $('status').firstElementChild.replaceChildren();
  sharing.retire();
  show('status', false);
  show('proof', false);
  reviewSteps.restart();
  if (preferences.pro) $('pro').click();
  editor.clearEditorError();
  reviewSteps.clearInvitation();
  workshop?.clear();
  show('draft-swim', false);
  $('differences').open = false;
  restoreExample();
  $('goal').value = standard.goal;
  origin('Starting with the example dive');
  planner?.reset();
  drawPlan();
  reviewSteps.required();
  preferences.newVisit();
  $('settings').open = false;
  mode('dossier');
}
