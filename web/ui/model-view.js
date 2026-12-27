// DS-REQ-006/070/071. The same state drives the camera cursor, phase details and tissue readings.
(() => {
  'use strict';
  const { el, box, text, fmt, callout, select } = DS;
  const { quantity: q, stat, display, label } = DS.fields;
  const planner = typeof DivePlanning === 'undefined' ? null : DivePlanning;
  const { readableMix, warning } = planner || {};
  const phases = {
    start: 'At the surface',
    descent: 'Descend',
    level: 'At depth',
    departure: 'Direct ascent · GF high',
    ascent: 'Ascend',
    stop: 'Model stop',
    switch: 'Change gas',
  };
  const time = (m) => {
    const seconds = Math.round(m * 60);
    return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  };
  const bar = (value) => fmt(value, 3) + ' bar';
  // A whole signed reading can disappear at normal display precision.
  function reading(value, digits) {
    if (value === 0) return '0';
    if (Math.abs(value) < 10 ** -digits) return String(Number(value.toPrecision(3)));
    return fmt(value, digits);
  }
  const margin = (value) => (value > 0 ? '+' : '') + reading(value, 4) + ' bar';
  const pct = (value) => reading(value * 100, 1) + '%';
  const minute = (value) => fmt(value, 2) + ' min';
  const title = (name, description) =>
    box(
      'plot-subheading',
      el('h3', {}, name),
      description && el('p', { class: 'footnote' }, description),
    );
  /** Monotone, irregular sample times. Keep instant events in order on step and keyboard controls. */
  function sampleControl(name, times, move) {
    const last = times.length - 1;
    let index = 0;
    const slider = el('input', {
      type: 'range',
      min: times[0],
      max: times[last],
      step: 'any',
      'aria-label': name,
    });
    function nearest(t) {
      let a = 0,
        b = last;
      while (a < b) {
        const mid = (a + b) >> 1;
        if (times[mid] < t) a = mid + 1;
        else b = mid;
      }
      if (a && t - times[a - 1] < times[a] - t) return a - 1;
      return a;
    }
    DS.steps(slider, times.length, () => index, move);
    slider.oninput = () => move(nearest(+slider.value));
    function set(i, words) {
      index = i;
      slider.value = Number(times[i].toFixed(4));
      slider.setAttribute('aria-valuetext', words);
      slider.setAttribute('aria-description', words);
    }
    return { slider, set, nearest };
  }
  /** A native table remains readable without canvas. Show row labels beside values on narrow screens. */
  function table(name, columns, rows, opts = {}) {
    const body = el('tbody');
    const grid = el(
      'table',
      { role: 'table' },
      el('caption', {}, name),
      el(
        'thead',
        { role: 'rowgroup' },
        el(
          'tr',
          { role: 'row' },
          columns.map((c) => el('th', { scope: 'col', role: 'columnheader' }, c)),
        ),
      ),
      body,
    );
    body.setAttribute('role', 'rowgroup');
    function replace(values) {
      body.replaceChildren(
        ...values.map((row, i) =>
          el(
            'tr',
            { role: 'row', class: i === opts.lead ? 'lead-row' : '' },
            row.map((value, k) =>
              el(
                k ? 'td' : 'th',
                k ? { role: 'cell' } : { scope: 'row', role: 'rowheader' },
                el('span', { class: 'cell-name', 'aria-hidden': 'true' }, columns[k]),
                value,
              ),
            ),
          ),
        ),
      );
    }
    replace(rows);
    return box(
      'data-scroll' + (columns.length > 2 ? ' adaptive-rows' : '') + (opts.wide ? ' wide-rows' : ''),
      grid,
    );
  }
  /** Choose one of four measured or computed views. Every line retains the same sample index. */
  function chart(mode, points, cursor, pick) {
    const x = { label: 'Elapsed · min', min: 0 };
    const y = { label: 'Depth · ' + label('depth'), min: 0, reverse: true };
    const z = { label: 'ppO₂ · ATA', min: 0 };
    const choose = (fn) => points.map((p) => [p.timeMin, display(p.depthM, 'depth'), fn(p)]);
    const lines = [{ points: choose((p) => p.ppO2Ata), fill: 0 }];
    const d = { title: 'Depth & oxygen pressure', axes: [x, y, z], lines, cursor, onPick: pick };
    if (mode === 'ceiling') {
      d.title = 'Depth & model ceiling';
      d.axes[2] = { label: 'Ceiling · ' + label('depth'), min: 0 };
      d.lines = [{ points: choose((p) => display(p.ceilingM, 'depth')), fill: 0, color: '#ffb67b' }];
    } else if (mode === 'gradient') {
      d.title = 'Depth & tissue gradient';
      d.pickSeries = true;
      d.axes[2] = { label: 'Gradient factor · %' };
      d.lines = [
        { points: choose((p) => p.maxGF * 100), color: '#acb1ff', label: 'Peak tissue GF' },
        { points: choose((p) => p.gf * 100), dashed: true, color: '#ffb471', label: 'Model GF' },
      ];
    } else if (mode === 'tissues') {
      d.title = 'All 16 compartments';
      d.pickSeries = true;
      d.axes = [x, { label: 'N₂ + He · bar', min: 0 }, { label: 'Compartment', min: 1, max: 16 }];
      d.lines = Array.from({ length: 16 }, (_, i) => ({
        color: 'hsl(' + (171 + i * 6) + ' 78% ' + (60 + i * 0.85) + '%)',
        points: points.map((p) => [p.timeMin, p.state.nitrogenBar[i] + p.state.heliumBar[i], i + 1]),
      }));
    }
    return d;
  }
  function phasesTable(plan, seek) {
    const choose = (step) =>
      el(
        'button',
        {
          type: 'button',
          class: 'plain-button',
          onclick: () => seek(step),
          'aria-label': phases[step.phase] + ' at ' + time(step.timeMin),
        },
        time(step.timeMin),
      );
    return table(
      'Full sequence · tap a time to inspect the profile',
      ['At min:sec', 'Phase', 'Depth', 'Length', 'Mix', 'Gas used'],
      plan.steps.map((step) => [
        choose(step),
        phases[step.phase],
        q(step.depthM, 'depth', 1),
        time(step.durationMin),
        readableMix(step.mix),
        q(step.gasL, 'volume', 1),
      ]),
    );
  }
  function stopsTable(plan, seek) {
    const open = (s, i) =>
      el(
        'button',
        {
          type: 'button',
          class: 'plain-button',
          onclick: () => seek(s),
          'aria-label': 'Inspect model stop ' + (i + 1),
        },
        q(s.depthM, 'depth', 1),
      );
    return plan.stops.length
      ? table(
          'Modeled stops · times from descent start',
          ['Depth', 'Hold', 'Arrive', 'Leave', 'Mix', 'GF at next depth'],
          plan.stops.map((s, i) => [
            open(s, i),
            minute(s.minutes),
            time(s.arrivalMin),
            time(s.departureMin),
            readableMix(s.mix),
            pct(s.nextGF),
          ]),
        )
      : callout(
          'Direct ascent in this study',
          'The modeled ascent stays within the selected comparison. No safety stop is added here. Follow your training and use a suitable dive computer.',
        );
  }
  function tissues(point) {
    const c = DiveExposure.ceiling(point.state, point.gf, true);
    const rows = c.tissues.map((t, i) => [
      'T' + t.compartment,
      fmt(Nitrogen.halves[i], 2) + ' / ' + fmt(DiveExposure.helium.halves[i], 2),
      fmt(t.nitrogenBar, 4),
      fmt(t.heliumBar, 4),
      pct(t.gf),
      fmt(t.requiredBar, 4),
    ]);
    return table(
      'Tissues at ' + time(point.timeMin) + ' · highlighted row controls the model ceiling',
      ['Tissue', 'N₂ / He half-time · min', 'N₂ bar', 'He bar', 'GF', 'Limit bar'],
      rows,
      { lead: c.compartment - 1 },
    );
  }
  /** Keep a bounded trace for visual inspection. Use original steps for timing and all stop values. */
  function profile(host, plan) {
    // Older editors could call the renderer with a schedule checked only at samples.
    if (!planner || plan?.audit?.coverage?.version !== 1)
      throw RangeError(
        'The interval check is unavailable. Reload this edition before studying a profile.',
      );
    const trace = planner.replay(plan, Math.max(4, Math.ceil((plan.runtimeMin * 60) / 1200)));
    const samples = trace.points;
    let index = samples.findLastIndex((p) => p.timeMin <= plan.leaveBottomMin + 1e-8);
    const switcher = select(
      [
        ['oxygen', 'Depth & ppO₂'],
        ['ceiling', 'Model ceiling'],
        ['gradient', 'Gradient factors'],
        ['tissues', 'Tissue loading'],
      ],
      'oxygen',
      draw,
      { 'aria-label': 'Profile graph' },
    );
    const plotHost = box('lab-chart');
    const tissue = select(
      Nitrogen.halves.map((half, i) => [i, 'Tissue ' + (i + 1) + ' · ' + fmt(half, 2) + ' min N₂']),
      0,
      () => scrub(index),
      { 'aria-label': 'Inspect tissue' },
    );
    const partials = el('output', { class: 'tissue-reading' });
    const inspection = box('tissue-inspector', tissue, partials);
    inspection.hidden = true;
    const gradient = select(
      [
        [0, 'Solid · peak tissue GF'],
        [1, 'Dashed · model GF'],
      ],
      0,
      () => scrub(index),
      { 'aria-label': 'Inspect gradient factor' },
    );
    gradient.hidden = true;
    const current = box('study-current');
    const info = el('p', { class: 'footnote' });
    const stats = box('tool-stats profile-stats');
    const control = sampleControl(
      'Profile time in seconds',
      samples.map((p) => p.timeMin * 60),
      scrub,
    );
    const slider = control.slider;
    const step = (dir) => scrub(Math.max(0, Math.min(samples.length - 1, index + dir)));
    const scrubber = box(
      'study-scrub',
      DS.tool('Earlier sample', 'chevron-left', () => step(-1)),
      slider,
      DS.tool('Later sample', 'chevron-right', () => step(1)),
    );
    const tissueTable = box('tissue-table');
    const panel = el(
      'details',
      { class: 'lab-detail' },
      el('summary', {}, 'Inspect all tissue pressures'),
      tissueTable,
    );
    panel.ontoggle = () => {
      if (panel.open) refreshTissues();
      else tissueTable.replaceChildren();
    };
    function refreshTissues() {
      const old = tissueTable.querySelector('.data-scroll');
      const left = old?.scrollLeft || 0;
      const next = tissues(samples[index]);
      tissueTable.replaceChildren(next);
      next.scrollLeft = left;
    }
    let plot = null;
    function draw() {
      info.textContent = {
        gradient:
          'Purple tracks the highest tissue gradient. The dashed line is the model GF setting. A negative value indicates undersaturation.',
        tissues:
          'Tap a line or choose a compartment. The ring marks its combined nitrogen and helium pressure. The selector shows the nitrogen half-time.',
        ceiling:
          'The model ceiling is the required pressure expressed as depth at this station. Negative depths display as zero.',
        oxygen:
          'Pressure varies with depth and the active breathing gas. A vertical change in oxygen pressure marks a gas switch.',
      }[switcher.value];
      const d = chart(switcher.value, samples, index, (i, lane) => {
        if (switcher.value === 'tissues') tissue.value = String(lane);
        if (switcher.value === 'gradient') gradient.value = String(lane);
        scrub(i);
      });
      inspection.hidden = switcher.value !== 'tissues';
      gradient.hidden = switcher.value !== 'gradient';
      d.lane = selectedLine();
      try {
        if (plot) {
          plot.update(d);
          plot.reset();
        } else plot = DivePlot.create(plotHost, d);
      } catch {
        plot?.dispose();
        plot = null;
        plotHost.replaceChildren(
          callout('Graph unavailable', 'Use the time control and tables to inspect this study.'),
        );
      }
      scrub(index);
    }
    function selectedLine() {
      if (!inspection.hidden) return Number(tissue.value);
      return gradient.hidden ? 0 : Number(gradient.value);
    }
    function scrub(i) {
      index = i;
      const point = samples[i];
      control.set(
        i,
        time(point.timeMin) + ' elapsed, ' + phases[point.phase] + ', ' + q(point.depthM, 'depth', 1),
      );
      current.replaceChildren(
        text(time(point.timeMin), 'mono'),
        el('strong', {}, phases[point.phase]),
        text(readableMix(point.mix), 'badge'),
      );
      stats.replaceChildren(
        stat('Depth', q(point.depthM, 'depth', 1)),
        stat('ppO₂', fmt(point.ppO2Ata, 3) + ' ATA'),
        stat('Model ceiling', q(point.ceilingM, 'depth', 1), 'Tissue ' + point.lead),
        stat('Peak GF', pct(point.maxGF), 'Model ' + pct(point.gf)),
      );
      if (panel.open) refreshTissues();
      const lane = selectedLine();
      if (!inspection.hidden) {
        const n = point.state.nitrogenBar[lane],
          h = point.state.heliumBar[lane];
        partials.textContent = 'N₂ ' + bar(n) + '  ·  He ' + bar(h) + '  ·  Total ' + bar(n + h);
      }
      plot?.select(i, lane);
    }
    function seek(record) {
      const t = record.departureMin ?? record.timeMin;
      const exact = samples.findIndex(
        (s) => Math.abs(s.timeMin - t) < 1e-7 && s.phase === (record.phase || 'stop'),
      );
      if (exact >= 0) scrub(exact);
      slider.focus({ preventScroll: true });
      plotHost.scrollIntoView({ block: 'center' });
    }
    const metrics = box(
      'run-summary',
      stat('Total runtime', time(plan.runtimeMin), 'min:sec'),
      stat('At stops', minute(plan.stopMin)),
      stat('First stop', plan.firstStopM ? q(plan.firstStopM, 'depth', 1) : 'None'),
    );
    const stage = box(
      'profile-stage stack',
      box('lab-row', title('Follow the dive'), switcher),
      plotHost,
      inspection,
      gradient,
      info,
      current,
      scrubber,
      stats,
      panel,
    );
    const gases = Object.entries(plan.gasLitres);
    const gasTotal = gases.reduce((a, [, v]) => a + v, 0);
    const gasTable = table(
      'Breathing volume at 1 atm · one diver',
      ['Mix', 'Modeled use'],
      [...gases.map(([mix, v]) => [mix, q(v, 'volume', 1)]), ['Total', q(gasTotal, 'volume', 1)]],
    );
    host.append(metrics);
    if (plan.warnings.length)
      host.append(callout('Review these conditions', plan.warnings.join(' '), 'warn'));
    host.append(
      stage,
      box(
        'panel stack',
        title('Ascent study', warning),
        el(
          'p',
          { class: 'footnote' },
          'The plot shows selected moments. The model checks the intervals between them for each ascent and stop.',
        ),
        stopsTable(plan, seek),
        el(
          'details',
          { class: 'lab-detail' },
          el('summary', {}, 'Full sequence'),
          phasesTable(plan, seek),
        ),
      ),
      box(
        'panel stack',
        title('Gas by mix'),
        gasTable,
        el(
          'p',
          { class: 'footnote' },
          'Uses a constant RMV of ' +
            q(plan.rmvLMin, 'rmv', 2) +
            '. No reserve, sharing or failure allowance is included.',
        ),
        linkTools(),
      ),
      box(
        'calculation-note',
        el('strong', {}, 'Model inputs'),
        el(
          'p',
          {},
          'ZH-L16C · GF ' +
            plan.gfLow +
            '/' +
            plan.gfHigh +
            ' · ' +
            bar(plan.stationBar) +
            ' absolute · ' +
            fmt(plan.density, 2) +
            ' kg/m³. Descent included. The separate calculation covers all ascents, stops and shallower level holds. Numerical tolerance 0.00000001 bar. This cannot establish dive safety.',
        ),
      ),
    );
    index = Math.max(index, 0);
    draw();
    return () => {
      panel.ontoggle = null;
      plot?.dispose();
    };
  }
  function linkTools() {
    return box(
      'actions',
      DS.link('Shared gas', '#tools/reserve', 'users-round'),
      DS.link('No-stop study', '#tools/ndl', 'timer'),
    );
  }
  DS.modelView = { profile, table, title, pct, bar, margin, minute, time, sampleControl };
})();
