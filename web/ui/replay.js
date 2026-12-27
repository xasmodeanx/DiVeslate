// DS-REQ-050/051/052. Owner data never enters URLs or persistent browser storage.
(() => {
  'use strict';
  const { el, box, text, icon, btn, link, tool, select, fmt, heading, callout, privateMode: owner } = DS;
  const { time } = DiveHistory;
  const positions = new WeakMap();
  let practice;
  const metricTile = (label, value, detail) =>
    box('stat', text(label), el('strong', {}, value), detail && el('small', {}, detail));
  const titleOf = (d) => d.meta.site_name || d.meta.region || 'Site unrecorded';
  const stamp = (d) =>
    d.meta.device_wall_clock?.slice(0, 10) || (owner ? 'Date unavailable' : 'Practice dive');
  const optionName = (d) => '#' + d.meta.dive_number + ' · ' + titleOf(d) + ' · ' + stamp(d);
  const headingCase = (s) => s.replaceAll('_', ' ').replace(/^\w/, (c) => c.toUpperCase());
  function reading(value) {
    if (value == null || value === '') return 'Unavailable';
    if (typeof value !== 'object') return String(value);
    if (!Object.keys(value).length) return 'No entries';
    if (!Array.isArray(value)) return table(value);
    return el(
      'ol',
      { class: 'value-list' },
      value.map((item) => el('li', {}, reading(item))),
    );
  }
  function table(data) {
    const values = el('dl', { class: 'values' });
    for (const [label, value] of Object.entries(data)) {
      values.append(el('dt', {}, headingCase(label)), el('dd', {}, reading(value)));
    }
    return values;
  }

  /** Render one selected profile. Keep the camera while moving the time cursor and clear playback on every switch. */
  function replay(root) {
    const history = owner ? DS.vault?.history : (practice ??= DiveHistory.demo());
    if (!history?.dives?.length) {
      root.append(
        heading('Logbook', 'Dive replay', 'No history in this workspace.'),
        callout(
          'Load a recovery',
          'Use the offline importer with an authorized portable export, then rebuild this workspace.',
        ),
        link('Workspace', '#private', 'arrow-left'),
      );
      return;
    }
    const all = history.dives.slice().sort((a, b) => b.meta.dive_number - a.meta.dive_number);
    const last = positions.get(history);
    let list = all.slice(),
      current = last?.dive || list[0],
      channel = last?.channel || 'temperature',
      index = last?.index ?? Math.round(current.rows.length * 0.47);
    let graph = null,
      playback = 0,
      epoch = 0,
      initialSeconds = 0,
      selectedChannel;
    const search = el('input', {
      type: 'search',
      autocomplete: 'off',
      placeholder: 'Site, date or dive number',
      'aria-label': 'Filter dives',
    });
    const picker = el('select', { 'aria-label': 'Choose a dive' });
    const nResult = el('span', { role: 'status', class: 'muted count' });
    const prev = tool('Previous dive in list', 'chevron-left', () =>
      change(list[list.indexOf(current) - 1]),
    );
    const next = tool('Next dive in list', 'chevron-right', () =>
      change(list[list.indexOf(current) + 1]),
    );
    const selector = box(
      'dive-picker',
      owner && box('search-input', icon('search', 18), search),
      picker,
      box('actions', prev, next, nResult),
    );
    selector.hidden = !owner;
    const metrics = box('stats'),
      description = box('replay-description');
    const channels = el('select', { 'aria-label': 'Third axis' });
    const readings = box('readings');
    const chart = box('history-chart');
    const legend = el('p', { class: 'small muted' });
    const details = box('detail-stack');
    const raw = el('details', { class: 'disclosure' });
    const sample = el('div', {});
    const clock = el('output', { 'aria-live': 'off', class: 'timecode' });
    const timeline = el('input', {
      type: 'range',
      min: 0,
      step: 1,
      'aria-label': 'Sample time in seconds',
    });
    const play = btn('Play', toggle, 'play', 'button primary play-button');
    const speeds = select(
      [
        [1, '1×'],
        [5, '5×'],
        [15, '15×'],
        [30, '30×'],
        [60, '60×'],
        [120, '120×'],
      ],
      '30',
      () => {
        if (playback) {
          stop();
          toggle();
        }
      },
      { 'aria-label': 'Playback speed' },
    );
    const delta = (n) => {
      stop();
      seek(index + n);
    };
    const backward = tool('Previous sample', 'chevron-left', () => delta(-1));
    const forward = tool('Next sample', 'chevron-right', () => delta(1));
    const stepper = box('replay-actions', play, backward, forward, speeds, clock);
    const controls = box('player', stepper, timeline);
    const view = box(
      'replay-view',
      box('dive-heading', description, DS.field('Third axis', channels)),
      el(
        'p',
        { class: 'small muted' },
        'The line follows time, depth and your chosen reading. Underwater position is unknown.',
      ),
      chart,
      controls,
      readings,
      legend,
      metrics,
      details,
    );
    const nothing = box(
      'empty',
      el('h2', {}, 'No matching dives'),
      btn(
        'Show all',
        () => {
          search.value = '';
          filter();
        },
        'rotate-ccw',
      ),
    );
    root.append(
      heading(
        owner ? 'Private logbook' : 'Sample logbook',
        'Dive replay',
        owner
          ? 'Review the dive as it was recorded. Select a time to read all the channels together.'
          : 'Practice on a synthetic profile. Personal dives stay offline.',
        !owner && link('Private workspace', '#private', 'lock-keyhole'),
      ),
      selector,
      nothing,
      view,
    );
    raw.append(
      el('summary', {}, 'Current sample · original columns'),
      el(
        'p',
        { class: 'fine-print' },
        'Raw fields are unscaled codes. Their units or meanings may be unverified. A GF99 code of 255 is a special value. The pressure channels are independent candidates.',
      ),
      sample,
    );
    raw.ontoggle = () => {
      if (raw.open && current) rawSample();
    };
    function rawSample() {
      sample.replaceChildren(
        table(Object.fromEntries(DiveHistory.columns.map((k, i) => [k, current.rows[index][i]]))),
      );
    }
    function stop() {
      if (playback) cancelAnimationFrame(playback);
      playback = 0;
      play.replaceChildren(icon('play', 18), 'Play');
    }
    function tick(now) {
      const target = initialSeconds + ((now - epoch) * Number(speeds.value)) / 1000;
      if (target >= current.meta.last_sample_s) {
        seek(current.rows.length - 1);
        stop();
        return;
      }
      const i = DiveHistory.at(current, Math.max(0, target));
      if (i !== index) seek(i);
      playback = requestAnimationFrame(tick);
    }
    function toggle() {
      if (playback) return stop();
      if (index === current.rows.length - 1) seek(0);
      initialSeconds = current.rows[index][3];
      epoch = performance.now();
      play.replaceChildren(icon('pause', 18), 'Pause');
      playback = requestAnimationFrame(tick);
    }
    function seek(i) {
      index = Math.max(0, Math.min(current.rows.length - 1, i));
      const r = current.rows[index];
      graph?.select(index);
      timeline.value = r[3];
      positions.set(history, { dive: current, channel, index });
      backward.disabled = index === 0;
      forward.disabled = index === current.rows.length - 1;
      const pressure = (n) =>
        r[n] == null ? 'No reading' : DS.pressure(r[n] * 0.06894757293168, DS.metric ? 1 : 0);
      const z = selectedChannel.read(r);
      const live = z === null ? 'No reading' : fmt(z, 2) + ' ' + selectedChannel.unit;
      clock.textContent = time(r[3]) + ' / ' + time(current.meta.last_sample_s);
      timeline.setAttribute(
        'aria-valuetext',
        time(r[3]) + ', ' + DS.depth(r[5]) + ', ' + selectedChannel.label + ', ' + live,
      );
      timeline.setAttribute('aria-description', timeline.getAttribute('aria-valuetext'));
      readings.replaceChildren(
        metricTile('Depth', DS.depth(r[5])),
        ['tank0', 'tank1', 'ndl', 'oxygen', 'helium'].includes(channel)
          ? metricTile('Temperature', DS.temp(r[7]))
          : metricTile(selectedChannel.label, live),
        metricTile('Tank 1', pressure(10), 'Candidate'),
        metricTile('Tank 2', pressure(11), 'Candidate'),
        metricTile('Logged gas', fmt(r[8]) + '% O₂', fmt(r[9]) + '% He'),
        r[15] === null
          ? metricTile('NDL or stop', 'No reading', 'Depth flag missing')
          : metricTile(
              r[15] === 0 ? 'Logged NDL' : 'Stop time',
              r[16] == null ? '—' : r[16] + ' min',
              r[15] !== 0 ? 'At ' + DS.depth(r[15] * 0.3048) : 'Computer reading',
            ),
      );
      if (raw.open) rawSample();
    }
    function recordList() {
      const events = el(
        'details',
        { class: 'disclosure' },
        el('summary', {}, 'Events & tissue records · ' + fmt(current.records.length, 0)),
      );
      if (!current.records.length) return null;
      const selectRecord = select(
        current.records.map(([order, hex], i) => [
          i,
          (hex.startsWith('30') ? 'Event' : 'Tissue') + ' · Record ' + order + ' · 0x' + hex.slice(0, 2),
        ]),
        '0',
        show,
        { 'aria-label': 'Inspect device record' },
      );
      const hex = el('code', { class: 'hex' });
      const seekNear = btn('Go to preceding sample', go, 'clock');
      const when = el('p', { class: 'muted small' });
      let offset = 0;
      function show() {
        const [order, bytes] = current.records[Number(selectRecord.value)];
        offset = current.rows.findLastIndex((r) => r[2] < order);
        hex.textContent = bytes.match(/.{2}/g).join(' ');
        seekNear.disabled = offset < 0;
        when.textContent =
          offset < 0
            ? 'Before the first sample.'
            : 'Follows the sample at ' + time(current.rows[offset][3]) + '.';
      }
      function go() {
        stop();
        seek(offset);
        timeline.focus();
      }
      show();
      events.append(
        box(
          'stack',
          el(
            'p',
            { class: 'fine-print' },
            'Raw 32-byte records in device order. A preceding sample gives context. It does not establish an exact event time.',
          ),
          selectRecord,
          hex,
          when,
          seekNear,
        ),
      );
      return events;
    }
    function updateChart() {
      const value = DiveHistory.chart(current, channel, DS.metric, index);
      selectedChannel = value.channel;
      const gaps = current.rows.length - value.total;
      if (value.total) {
        const data = {
          ...value,
          onPick: (i) => {
            stop();
            seek(i);
          },
        };
        if (graph) graph.update(data);
        else {
          chart.replaceChildren();
          graph = DivePlot.create(chart, data);
        }
      } else {
        graph?.dispose();
        graph = null;
        chart.replaceChildren(
          callout(
            'No readings for this channel',
            'Choose another third axis. You can still move through the individual samples below.',
          ),
        );
      }
      legend.textContent =
        'Elapsed time starts at the first logged sample.' +
        (gaps
          ? ' ' +
            fmt(gaps, 0) +
            ' readings unavailable.' +
            (value.total ? ' The dashed line shows depth alone.' : '')
          : '') +
        (channel === 'gf99'
          ? ' Codes are unscaled. A code of 255 is omitted.'
          : ['tank0Word', 'tank1Word', 'sacWord'].includes(channel)
            ? ' Raw words include device flags and special codes. They do not represent measured pressure or consumption.'
            : ['cns', 'status'].includes(channel)
              ? ' Codes are unscaled.'
              : '');
      seek(index);
    }
    function refresh() {
      if (!current) return;
      const m = current.meta;
      metrics.replaceChildren(
        metricTile('Dive duration', time(m.duration_sec), 'Log summary'),
        metricTile('Maximum depth', DS.depth(m.max_ft_device * 0.3048), 'Device summary'),
        metricTile('Deepest sample', DS.depth(m.max_ft_sampled * 0.3048), fmt(m.samples, 0) + ' samples'),
        metricTile(
          'Temperature',
          m.min_f_sampled === null
            ? 'No reading'
            : DS.temp(DiveHistory.fahrenheitToCelsius(m.min_f_sampled), 0) +
                ' – ' +
                DS.temp(DiveHistory.fahrenheitToCelsius(m.max_f_sampled), 0),
          'Including surface',
        ),
      );
      channels.replaceChildren(
        ...DiveHistory.channels(DS.metric).map((c) =>
          el('option', { value: c.key }, c.label + ' · ' + c.unit),
        ),
      );
      channels.value = channel;
      updateChart();
    }
    function change(dive) {
      stop();
      graph?.dispose();
      graph = null;
      if (dive !== current) index = 0;
      current = dive;
      nothing.hidden = Boolean(current);
      view.hidden = !current;
      prev.disabled = !current || list.indexOf(current) <= 0;
      next.disabled = !current || list.indexOf(current) === list.length - 1;
      raw.open = false;
      sample.replaceChildren();
      details.replaceChildren();
      readings.replaceChildren();
      chart.replaceChildren();
      description.replaceChildren();
      metrics.replaceChildren();
      if (!dive) return;
      const m = current.meta;
      picker.value = m.dive_number;
      timeline.step = m.interval_ms / 1000;
      timeline.max = m.last_sample_s;
      timeline.disabled = dive.rows.length === 1;
      const context = [m.region, m.country, m.mode].filter(Boolean).join(' · ');
      description.replaceChildren(
        text('Dive ' + m.dive_number + ' · ' + stamp(dive), 'eyebrow'),
        el('h2', {}, titleOf(dive)),
        el('p', { class: 'small muted' }, context),
      );
      refresh();
      const clocks = el(
        'details',
        { class: 'disclosure' },
        el('summary', {}, 'Sample clock & coverage'),
        table({
          device_clock: m.device_wall_clock,
          app_clock: m.app_start_as_stored,
          nominal_period: m.interval_ms + ' ms',
          last_sample: time(m.last_sample_s),
          summary_duration: time(m.duration_sec),
          tank_1: m.tank0_readings + ' / ' + m.samples,
          tank_2: m.tank1_readings + ' / ' + m.samples,
        }),
        el(
          'p',
          { class: 'fine-print' },
          'The two clocks have no verified time zone. The recording may start below the surface or include surface samples. Playback keeps the original interval even when the summary duration differs.',
        ),
      );
      const extra = el(
        'details',
        { class: 'disclosure' },
        el('summary', {}, 'Logbook & device summary'),
        el(
          'p',
          { class: 'fine-print' },
          'Original values and codes. Only unit-tagged readings have verified units here. Saved locations describe sites or surface fixes.',
        ),
        table({ source: m, ...dive.details }),
      );
      details.append(clocks, extra, raw);
      const records = recordList();
      if (records) details.append(records);
    }
    function filter() {
      const matches = DS.match(search.value);
      list = all.filter((d) => matches(optionName(d), d.meta.region, d.meta.country, d.meta.mode));
      picker.replaceChildren(
        ...list.map((d) => el('option', { value: d.meta.dive_number }, optionName(d))),
      );
      picker.disabled = !list.length;
      nResult.textContent = owner ? list.length + ' of ' + all.length : 'Synthetic';
      change(list.includes(current) ? current : list[0]);
    }
    timeline.oninput = () => {
      stop();
      seek(DiveHistory.at(current, Math.min(+timeline.value, current.meta.last_sample_s)));
    };
    channels.onchange = () => {
      stop();
      channel = channels.value;
      updateChart();
    };
    search.oninput = filter;
    picker.onchange = () => change(list.find((d) => d.meta.dive_number === Number(picker.value)));
    DS.listen(document, 'visibilitychange', () => {
      if (document.hidden) stop();
    });
    DS.listen(document, 'diveunits', refresh);
    DS.onLeave(() => {
      stop();
      graph?.dispose();
    });
    filter();
  }
  DS.register('replay', 'Dive replay', 'chart-spline', replay, 'Shearwater profile and sample viewer');
})();
