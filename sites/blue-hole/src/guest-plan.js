// DS-REQ-011/022. Only render the received edition or the host's frozen preview.
// No contact details, draft form fields or browser history are needed here.
const GuestPlan = (() => {
  'use strict';
  function when(e) {
    const date = new Date(e.date + 'T12:00:00Z').toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });
    if (!e.time) return date;
    const [hour, minute] = e.time.split(':');
    return date + ' · ' + (+hour % 12 || 12) + ':' + minute + (+hour >= 12 ? ' PM' : ' AM') + ' MT';
  }

  /** Render the same quantities for a reader and a sharer. The site owns
   *  the local invitation codec, schedule, landmarks and timing instructions.
   *  The returned refresh function follows later display unit changes. */
  function limits({
    $,
    el,
    values,
    edition: e,
    Outing,
    Itinerary,
    title,
    note,
    proof,
    setUnits,
    changed = () => {},
  }) {
    let units;
    const conflict = Outing.issue(e.profile);
    if (conflict) el('p', conflict + ' Ask your guide for a corrected link.', values, 'notice');
    // JB-112. Let guests choose their units before reading any limits.
    const toggle = $('display-units').cloneNode(true);
    toggle.id = 'guest-units';
    values.append(toggle);
    const feedback = el('span', '', values, 'unit-status');
    feedback.setAttribute('role', 'status');
    const grid = el('dl', '', values);
    grid.hidden = !!conflict || !Object.keys(e.profile).length;
    const timing = e.swim ? el('div', '', values, 'swim-card') : null;
    function redraw() {
      const labels = Outing.guestValues(e.profile, units, e.swim);
      grid.replaceChildren();
      if (timing) {
        timing.replaceChildren();
        el('h3', title, timing);
        el('p', note, timing);
        const list = el('ol', '', timing);
        list.setAttribute('role', 'list');
        // Older cached readers provide only plain timeline lines.
        if (typeof Itinerary === 'undefined' || typeof Itinerary.schedule !== 'function') {
          for (const line of Outing.timeline(e.swim, units)) el('li', line, list, 'swim-time');
        } else
          for (const { elapsed, stage, depth } of Itinerary.schedule(e.swim, units, undefined, {
            maximum: labels.depth,
            format: Outing.guestNumber,
          })) {
            const row = el('li', '', list, 'swim-time');
            el('strong', elapsed + ' · ', row);
            el('span', stage, row);
            if (depth) el('div', depth, row);
          }
      }
      for (const [key, [label]] of Object.entries(Outing.fields)) {
        el('dt', label, grid);
        const item = el('dd', labels[key] ?? 'To discuss', grid);
        if (['depth', 'start', 'turn', 'reserve'].includes(key) && labels[key]?.startsWith('≈'))
          el('span', ' (' + e.profile[key].join(' ') + ')', item, 'source-limit');
      }
      toggle.value = units;
      toggle.setAttribute('aria-checked', units === 'SI');
    }
    toggle.hidden = grid.hidden;
    const updateValues = () => {
      units = $('display-units').value;
      changed(units);
      if (!grid.hidden) redraw();
      feedback.textContent = '';
    };
    if (proof) {
      units = e.system;
      if (!grid.hidden) redraw();
    } else updateValues();
    toggle.onclick = () => {
      if (conflict) return;
      setUnits(units === 'US' ? 'SI' : 'US');
      feedback.textContent =
        units === 'SI' ? 'Depths in metres. Pressures in bar.' : 'Depths in feet. Pressures in psi.';
    };

    return updateValues;
  }
  return Object.freeze({ when, limits });
})();
