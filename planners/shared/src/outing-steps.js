// DS-REQ-003/011/022. The organizer reviews an immutable guest copy.
// A section preview is local. Only the final, current edition can be shared.
function mountOutingSteps(options) {
  'use strict';
  const {
    ui,
    editor,
    Outing,
    standard,
    preferences,
    workshop,
    read,
    validate,
    mode,
    activeBanner,
    showGuest,
    getSession,
    getScanner,
  } = options;
  const { $, all, show, click, top } = ui;
  const { changed, editorError, clearEditorError } = editor;
  // JB-196–202. Exactly one editable plan. A section view never owns a link.
  const steps = ['Meet the group', 'Route', 'Proposed dive', 'MySSI QR codes'];
  const parts = [
    ['composer', 'clearInvite'],
    ['route-step'],
    ['limits-step', 'gas-panel', 'prep-panel'],
    ['logbook-card'],
  ];
  let step = 0,
    section = null,
    reviewed = null;
  function required() {
    for (const id of ['host', 'message']) $(id).required = $('personalize').checked;
    for (const id of ['first-name', 'last-name', 'member', 'mail'])
      $(id).required = $('add-leader').checked;
    for (const key of ['depth', 'duration', 'oxygen', 'start', 'turn', 'reserve']) $(key).required = true;
    for (const field of all('#plan input,#plan select')) {
      const blank = field.required && !field.value.trim();
      field.closest('label')?.classList.toggle('missing', blank);
    }
  }
  function restoreGuest() {
    section = null;
    $('proof').after($('dossier'));
    show('emergency', true);
  }
  function renderStep(preview = null) {
    restoreGuest();
    show('dossier', !!preview);
    show('step-guest', !!preview);
    clearEditorError();
    $('step-title').textContent = steps[step];
    const index = step + 1;
    $('step-count').textContent = 'Step ' + index + ' of 4';
    $('step-edit').setAttribute('aria-pressed', !preview);
    $('step-view').setAttribute('aria-pressed', !!preview);
    $('step-back').disabled = !step;
    $('step-next').textContent = step === 3 ? 'Review' : 'Next';
    parts.forEach((ids, pos) => ids.forEach((id) => show(id, !preview && pos === step)));
    required();
    if (preview) {
      section = { edition: preview, source: 'Guest view' };
      showGuest(preview);
      for (const node of all('#itinerary > *')) node.hidden = node.dataset.step !== String(step);
      show('emergency', false);
      $('step-guest').append($('dossier'));
    } else if (step === 2) validate();
    top();
  }
  function move(to) {
    getScanner()?.cancel();
    step = to;
    if (document.body.dataset.mode !== 'plan') mode('plan');
    else renderStep();
    $('step-title').focus({ preventScroll: true });
  }
  function fail(pos, field, message) {
    move(pos);
    $('editor-error').textContent = message;
    show('editor-error', true);
    const target = typeof field === 'string' ? $(field) : field;
    const focus = target?.getClientRects().length ? target : $('editor-error');
    const label = focus.closest('label');
    if (label?.closest('#divers')) {
      label.after(editorError);
      focus.setAttribute('aria-invalid', 'true');
      focus.setAttribute('aria-describedby', editorError.id);
    } else if (label && label.closest('#plan')) label.after(editorError);
    else $('compose-state').after($('editor-error'));
    focus.focus({ preventScroll: true });
    focus.scrollIntoView({ block: 'center' });
    return null;
  }
  function gasSummary() {
    if (workshop) workshop.summary();
    else $('gas-check').textContent = 'Dive checks unavailable. Reload to check this dive.';
  }
  function snapshot(last) {
    required();
    for (let pos = 0; pos <= last; pos++) {
      if (pos === 3 && $('add-leader').checked && getScanner()?.blocked)
        return fail(3, 'buddy-photo', 'Check the buddy photo or enter the details by hand.');
      for (const part of parts[pos]) {
        for (const field of $(part).querySelectorAll('[required]')) {
          // TeamPrep supplies the row identity and focuses the first bad field.
          if (field.closest('#divers')) continue;
          if (!field.value.trim() || !field.validity.valid) {
            const label = field.closest('label').firstChild.textContent.trim() || field.id;
            return fail(pos, field, 'Check the required field · ' + label);
          }
        }
      }
      if (pos === 1 && !$('goal').value) return fail(1, 'goal', 'Choose a route.');
      if (pos === 2) {
        const result = workshop?.ready() || {
          key: 'depth',
          message: 'Dive checks unavailable. Reload to check this dive.',
        };
        if (result.message) return fail(2, result.key, result.message);
      }
    }
    const opt = $('personalize').checked;
    if (
      opt &&
      priorWelcome &&
      $('message').value.trim() === priorWelcome &&
      contextKey() !== welcomeContext
    )
      return fail(0, 'message', 'The meeting changed. Update or remove the old welcome.');
    const dive = last >= 2;
    const buddy = last === 3 && $('add-leader').checked;
    const { profile, system, attached } = read();
    const outgoing = {
      date: $('date').value,
      time: $('time').value,
      meet: $('meet').value.trim(),
      host: opt ? $('host').value.trim() : '',
      message: opt ? $('message').value.trim() : '',
      goal: $('goal').value || standard.goal,
      system,
      profile: dive ? profile : {},
      swim: dive ? attached : undefined,
    };
    try {
      Outing.edition(outgoing);
    } catch (err) {
      return fail(/clock|time|date/i.test(err.message) ? 0 : last, 'time', err.message);
    }
    if (buddy)
      outgoing.leader = {
        first: $('first-name').value.trim(),
        last: $('last-name').value.trim(),
        id: $('member').value.trim(),
        email: $('mail').value.trim(),
        pro: $('professional').value.trim() || undefined,
      };
    try {
      // Until there is a dive the meeting and route can be read locally.
      // Only a complete proposal should be checked against the wire format.
      if (!dive) return Outing.edition(outgoing);
      return Outing.decode(Outing.encode(Outing.edition(outgoing)));
    } catch (err) {
      return fail(last, buddy ? 'first-name' : 'editor-error', err.message);
    }
  }
  function complete() {
    const result = snapshot(step);
    if (!result) return null;
    return step === 3
      ? result
      : fail(step, 'step-next', 'Complete this step and continue through MySSI QR codes.');
  }
  function previewGuest() {
    if (!preferences.pro) return;
    const proof = complete();
    if (!proof) return;
    if (proof.message) {
      priorWelcome = '';
      welcomeContext = contextKey();
    }
    const session = getSession();
    session.activate(proof, 'Your preview');
    reviewed = session.active;
    activeBanner();
    mode('dossier', true);
    $('edit-proof').focus({ preventScroll: true });
  }
  function canShare() {
    if (!preferences.pro || $('proof').hidden || !reviewed || getSession().active !== reviewed)
      return false;
    const proof = complete();
    if (proof && Outing.encode(proof) === Outing.encode(reviewed.edition)) return true;
    if (proof) fail(0, 'date', 'The plan changed. Review it again.');
    return false;
  }
  click('step-edit', () => move(step));
  click('step-view', () => {
    const preview = snapshot(step);
    if (preview) renderStep(preview);
  });
  click('step-back', () => move(Math.max(0, step - 1)));
  click('step-next', () => {
    if (step === 3) return previewGuest();
    if (snapshot(step)) move(step + 1);
  });
  click('share', previewGuest);
  let priorWelcome = '';
  const contextKey = () => JSON.stringify([$('date').value, $('time').value, $('meet').value.trim()]);
  let welcomeContext = contextKey();
  $('message').oninput = () => {
    if ($('message').value.trim() !== priorWelcome) {
      priorWelcome = '';
      welcomeContext = contextKey();
    }
  };
  $('add-leader').checked = false;
  $('add-leader').onchange = () => show('leader-fields', $('add-leader').checked);
  function clearLeader() {
    getScanner()?.reset();
    $('add-leader').checked = false;
    show('leader-fields', false);
    for (const input of all('#leader-fields input')) input.value = '';
  }
  function resetConsent() {
    $('add-leader').checked = false;
    show('leader-fields', false);
    $('personalize').checked = false;
    show('personal', false);
  }
  $('time').oninput =
    $('meet').oninput =
    $('date').oninput =
      () => {
        if (welcomeContext !== contextKey() && !priorWelcome) priorWelcome = $('message').value.trim();
        resetConsent();
      };
  $('personalize').onchange = () => show('personal', $('personalize').checked);
  click('clearInvite', () => {
    if (!confirm('Clear the invitation form? Your plan will stay.')) return;
    clearInvitation();
    changed();
    editPlan();
  });
  function clearInvitation() {
    priorWelcome = '';
    for (const k of ['date', 'time', 'host', 'message', 'meet']) $(k).value = '';
    welcomeContext = contextKey();
    clearLeader();
    resetConsent();
  }
  function editPlan() {
    if ($('modal').open) $('modal').close();
    move(step);
  }
  click('edit-proof', editPlan);
  function invalidate(withdrawn) {
    reviewed = null;
    if (withdrawn) section = null;
  }
  function restart() {
    invalidate(true);
    step = 0;
  }
  return {
    get step() {
      return step;
    },
    get section() {
      return section;
    },
    required,
    fail,
    complete,
    move,
    renderStep,
    restoreGuest,
    gasSummary,
    restart,
    clearInvitation,
    editPlan,
    canShare,
    invalidate,
  };
}
