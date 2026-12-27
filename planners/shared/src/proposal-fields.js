// DS-REQ-011/021/022. Each editor has a single set of typed quantities.
// Conversions preserve the loaded precision until a person edits a field.
// Read the current draft at event time, including after copying a guest plan.
function mountProposalFields(options) {
  'use strict';
  const { $, el, show, Outing, standard, planner, changed, read, clearTiming, refreshGas, selectUnits } =
    options;
  const inputs = {};
  let sources = {};
  for (const [key, [name]] of Object.entries(Outing.fields)) {
    const parent =
      { altitude: 'site-reference', depth: 'numbers', duration: 'numbers', oxygen: 'mix-row' }[key] ||
      'pressures';
    const label = el('label', '', $(parent));
    const caption = el('span', name, label);
    const input = el('input', '', label);
    input.id = key;
    if (key === 'altitude') input.readOnly = true;
    if (key === 'oxygen') input.setAttribute('aria-describedby', 'percent-help');
    input.inputMode = 'decimal';
    input.placeholder = '—';
    input.autocomplete = 'off';
    input.addEventListener('input', () => {
      const { profile, system } = read();
      if (['duration', 'depth', 'oxygen'].includes(key)) detach();
      const raw = input.value;
      const pressure = Outing.fields[key][1] === 'pressure';
      const shown =
        pressure &&
        (Outing.pressureLabels(profile, system)?.[key] ??
          Outing.display(profile[key], Outing.unit(key, system)));
      if (!raw) delete profile[key];
      else if (shown !== raw)
        profile[key] = Outing.quantity(key, raw, system, pressure ? undefined : sources[key]);
      if (pressure) {
        // A new adjacent limit can require more places on a converted peer.
        const labels = Outing.pressureLabels(profile, system);
        for (const peer of ['start', 'turn', 'reserve']) {
          const target = Outing.unit(peer, system);
          if (peer !== key && profile[peer] && profile[peer][1] !== target)
            inputs[peer].input.value = labels?.[peer] ?? Outing.display(profile[peer], target);
        }
      }
      validate();
    });
    caption.id = key + '-label';
    input.setAttribute('aria-labelledby', caption.id);
    const error = el('span', '', label, 'field-error');
    error.id = key + '-error';
    error.hidden = true;
    inputs[key] = { caption, input, name, error };
  }
  function compare(profile, system) {
    const { rows, missing, invalid, unit } = Outing.comparePressures(profile, system);
    const box = $('comparison');
    show('gap-note', rows.length > 0);
    box.replaceChildren();
    if (invalid) {
      el('p', 'Correct the values above to compare pressures.', box);
    } else if (!rows.length) el('p', 'Enter start, turn and reserve to see the two differences.', box);
    for (const { label, gap } of rows) {
      const line = el('div', '', box, 'row spaced');
      el('span', label, line);
      el('strong', gap + ' ' + unit, line);
    }
    if (missing.length) el('p', 'Still blank · ' + missing.join(', '), box, 'fine');
    return missing;
  }
  function detach() {
    if (!read().attached) return;
    clearTiming();
    $('draft-swim').hidden = false;
    $('draft-swim').textContent = 'Timing removed after the edit. The proposed values stay in your plan.';
  }
  function showTiming({ profile, system, attached }) {
    const box = $('draft-swim');
    if (!attached) return;
    box.hidden = false;
    box.replaceChildren();
    const lines = el('details', '', box, 'trial');
    el('summary', 'Proposed swim · ' + profile.duration[0] + ' min', lines);
    for (const line of Outing.timeline(attached, system)) el('p', line, lines);
    const remove = el('button', 'Remove timing', lines, 'text');
    remove.onclick = () => {
      detach();
      changed();
      validate();
      $('build-swim').focus();
    };
  }
  function validate() {
    const draft = read();
    const { profile, system, attached } = draft;
    showTiming(draft);
    planner?.draw(profile, system, attached);
    const message = Outing.issue(profile);
    $('issue').textContent = message;
    // Check each field separately, then each adjacent pair in pressure order.
    // A unit switch must never strand a phone user away from the failing value.
    const pressures = ['start', 'turn', 'reserve'].filter((k) => profile[k]);
    for (const [key, { input, error }] of Object.entries(inputs)) {
      const index = pressures.indexOf(key);
      const prior = pressures[index - 1];
      const invalid = profile[key] && Outing.issue({ [key]: profile[key] });
      const conflict =
        prior &&
        !invalid &&
        !Outing.issue({ [prior]: profile[prior] }) &&
        Outing.issue({ [prior]: profile[prior], [key]: profile[key] });
      error.textContent =
        invalid || (conflict ? 'Must be below ' + Outing.fields[prior][0].toLowerCase() + '.' : '');
      error.hidden = !error.textContent;
      if (error.hidden) input.removeAttribute('aria-invalid');
      else input.setAttribute('aria-invalid', 'true');
      const ids = [key === 'oxygen' ? 'percent-help' : '', error.hidden ? '' : error.id].filter(Boolean);
      if (ids.length) input.setAttribute('aria-describedby', ids.join(' '));
      else input.removeAttribute('aria-describedby');
    }
    compare(profile, system);
    refreshGas();
    show('issue', !!message);
    return message;
  }
  function refresh() {
    const { profile, system } = read();
    $('units').value = system;
    show(
      'restore-height',
      JSON.stringify(profile.altitude) !== JSON.stringify(standard.profile.altitude),
    );
    const mix = profile.oxygen?.[0];
    $('blend').value = ['21', '32', '36'].includes(mix) ? mix : 'custom';
    show('percent-help', $('blend').value === 'custom');
    inputs.oxygen.input.parentElement.hidden = $('blend').value !== 'custom';
    sources = { ...profile };
    const pressures = Outing.pressureLabels(profile, system);
    for (const [key, { caption, input, name }] of Object.entries(inputs)) {
      const unit = Outing.unit(key, system);
      caption.textContent =
        (key === 'altitude'
          ? $('restore-height').hidden
            ? 'Site elevation'
            : 'Copied elevation'
          : name) +
        ' (' +
        unit +
        ')';
      input.value = pressures?.[key] ?? Outing.display(profile[key], unit);
    }
    validate();
  }
  $('blend').onchange = () => {
    const input = inputs.oxygen.input;
    const custom = $('blend').value === 'custom';
    show('percent-help', custom);
    input.parentElement.hidden = !custom;
    if (custom) input.focus();
    else {
      input.value = $('blend').value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
  };
  $('units').onchange = () => {
    if (validate()) {
      $('units').value = read().system;
      const invalid = $('plan').querySelector('input[aria-invalid=true]');
      invalid?.focus();
      invalid?.parentElement.scrollIntoView({ block: 'center' });
      return;
    }
    selectUnits($('units').value);
  };
  return { inputs, validate, detach, refresh };
}
