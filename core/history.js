// DS-REQ-050/051/052. One shared sample clock for recorded, synthetic and command-line review.
const DiveHistory = (() => {
  'use strict';
  const columns = (
    'dive_number sample_index record_index nominal_offset_s depth_ft depth_m temperature_f ' +
    'temperature_c o2_pct he_pct tank0_psi tank1_psi tank0_word tank1_word sac_word stop_depth_ft ' +
    'ndl_or_stop_min tts_min ceiling_ft gf99_word cns_word status_word'
  ).split(' ');
  const col = Object.freeze(Object.fromEntries(columns.map((k, i) => [k, i])));
  const fmt = (value, digits = 1) =>
    Number.isFinite(value)
      ? Number(value.toFixed(digits)).toLocaleString('en-US', { maximumFractionDigits: digits })
      : '—';
  const time = (seconds) => {
    if (!Number.isFinite(seconds) || seconds < 0) return '—';
    const s = Math.floor(seconds);
    const two = (n) => String(n).padStart(2, '0');
    return (
      (s >= 3600 ? Math.floor(s / 3600) + ':' : '') +
      two(Math.floor(s / 60) % 60) +
      ':' +
      two(s % 60) +
      (seconds - s > 0 ? (seconds - s).toFixed(3).slice(1).replace(/0+$/, '') : '')
    );
  };

  /** Reject incomplete imports before a selection or derived chart becomes visible. */
  function validate(input) {
    const fail = () => {
      throw RangeError('Invalid dive history. Load a verified export.');
    };
    const uint = (v, max = 65535) => Number.isInteger(v) && v >= 0 && v <= max;
    const finite = (v) => Number.isFinite(v) && v >= 0;
    const pressureWord = (v) => (v === 0 || v >= 0xfff0 ? null : (v & 4095) * 2);
    if (
      input?.format !== 'diveslate-history-1' ||
      JSON.stringify(input.columns) !== JSON.stringify(columns) ||
      !Array.isArray(input.dives) ||
      input.dives.length < 1 ||
      input.dives.length > 4096
    )
      fail();
    const numbers = new Set();
    let count = 0;
    for (const d of input.dives) {
      const m = d?.meta;
      if (
        !m ||
        !Number.isInteger(m.dive_number) ||
        m.dive_number < 1 ||
        numbers.has(m.dive_number) ||
        !uint(m.interval_ms, 60000) ||
        m.interval_ms < 1 ||
        !Array.isArray(d.rows) ||
        !d.rows.length ||
        d.rows.length !== m.samples ||
        !finite(m.duration_sec) ||
        !finite(m.max_ft_device) ||
        !Array.isArray(d.records) ||
        !d.details ||
        typeof d.details !== 'object' ||
        Array.isArray(d.details)
      )
        fail();
      numbers.add(m.dive_number);
      let prior = -1,
        deepest = 0,
        cold = null,
        warm = null;
      const readings = [0, 0];
      for (const [i, r] of d.rows.entries()) {
        if (
          ++count > 2000000 ||
          !Array.isArray(r) ||
          r.length !== columns.length ||
          r[0] !== m.dive_number ||
          r[1] !== i ||
          r[2] <= prior ||
          !Number.isSafeInteger(r[2]) ||
          r[3] !== (i * m.interval_ms) / 1000 ||
          !finite(r[4]) ||
          !finite(r[5]) ||
          Math.abs(r[5] - r[4] * 0.3048) > 1e-8 ||
          !uint(r[8], 100) ||
          !uint(r[9], 100) ||
          r[8] + r[9] > 100
        )
          fail();
        if (r[6] !== null || r[7] !== null) {
          if (
            !Number.isFinite(r[6]) ||
            !Number.isFinite(r[7]) ||
            Math.abs(fahrenheitToCelsius(r[6]) - r[7]) > 0.000501
          )
            fail();
          cold = cold === null ? r[6] : Math.min(cold, r[6]);
          warm = warm === null ? r[6] : Math.max(warm, r[6]);
        }
        for (let j = 10; j < r.length; j++) {
          if (r[j] !== null && !uint(r[j], j === 16 || j >= 18 ? 255 : 65535)) fail();
        }
        for (let tank = 0; tank < 2; tank++) {
          const raw = r[12 + tank],
            psi = r[10 + tank];
          if (raw !== null && psi !== pressureWord(raw)) fail();
          if (psi !== null) readings[tank]++;
        }
        deepest = Math.max(deepest, r[4]);
        prior = r[2];
      }
      if (
        m.last_sample_s !== d.rows.at(-1)[3] ||
        m.max_ft_sampled !== deepest ||
        m.min_f_sampled !== cold ||
        m.max_f_sampled !== warm ||
        m.tank0_readings !== readings[0] ||
        m.tank1_readings !== readings[1]
      )
        fail();
      // Device records are sparse. Their source order is reliable, their time is not.
      let sample = 0,
        events = 0,
        sets = 0;
      prior = -1;
      for (const record of d.records) {
        if (!Array.isArray(record) || record.length !== 2) fail();
        const [order, bytes] = record;
        if (
          !Number.isSafeInteger(order) ||
          order <= prior ||
          typeof bytes !== 'string' ||
          !/^(30|7[0-5])[a-f0-9]{62}$/.test(bytes)
        )
          fail();
        while (sample < d.rows.length && d.rows[sample][2] < order) sample++;
        if (d.rows[sample]?.[2] === order) fail();
        if (bytes.startsWith('30')) events++;
        if (bytes.startsWith('70')) sets++;
        prior = order;
      }
      if (events !== (m.event_records ?? 0) || sets !== (m.tissue_sets ?? 0)) fail();
    }
    return { dives: numbers.size, samples: count };
  }

  /** Isolated practice profile. Values are illustrations, unrelated to any actual log or coordinates. */
  function demo() {
    const rows = [];
    for (let i = 0; i <= 930; i++) {
      const t = i * 2;
      const n = t / 1860;
      const d = Math.max(0, Math.min(1, n / 0.146, (1 - n) / 0.245));
      const ft = Number(
        (
          d *
          (47 + 6 * Math.sin(13 * n) + 3 * Math.cos(30 * n) + 3 * Math.sin(42 * n)) *
          Math.min(1, (1 - n) / 0.09)
        ).toFixed(1),
      );
      const temp = Math.round(77 - ft * 0.24 + 1.3 * Math.sin(11 * n));
      const psi =
        i < 18 || i > 890 || (i >= 503 && i <= 564)
          ? null
          : Math.round(3000 - 1620 * n - 100 * Math.sin(n * 3));
      rows.push([
        1,
        i,
        12 + i,
        t,
        ft,
        ft * 0.3048,
        temp,
        Number(((temp - 32) / 1.8).toFixed(3)),
        32,
        0,
        psi,
        null,
        null,
        null,
        null,
        0,
        Math.max(0, Math.floor(90 - 57 * d - 6 * n)),
        Math.ceil(ft / 30),
        0,
        null,
        null,
        null,
      ]);
    }
    return {
      format: 'diveslate-history-1',
      columns,
      dives: [
        {
          meta: {
            dive_number: 1,
            site_name: 'Canyon spring',
            mode: 'Nitrox',
            interval_ms: 2000,
            samples: rows.length,
            duration_sec: 1830,
            last_sample_s: 1860,
            max_ft_device: 58.7,
            max_ft_sampled: Math.max(...rows.map((r) => r[4])),
            min_f_sampled: Math.min(...rows.map((r) => r[6])),
            max_f_sampled: Math.max(...rows.map((r) => r[6])),
            tank0_readings: rows.filter((r) => r[10] != null).length,
            tank1_readings: 0,
          },
          rows,
          records: [],
          details: {
            example: { source: 'Synthetic classroom profile. Values illustrate the viewer only.' },
          },
        },
      ],
    };
  }

  /** Return nearest record without stretching the sample clock to match the summary duration. */
  function at(dive, seconds) {
    if (!Number.isFinite(seconds) || seconds < 0 || seconds > dive.meta.last_sample_s)
      throw RangeError('Outside the logged interval.');
    return Math.min(dive.rows.length - 1, Math.round((seconds * 1000) / dive.meta.interval_ms));
  }

  /** Export summaries are Fahrenheit already. Convert to Celsius once for the display formatter. */
  const fahrenheitToCelsius = (degreesF) =>
    Number.isFinite(degreesF) ? ((degreesF - 32) * 5) / 9 : null;

  /** Only known units are converted. Conditional NDL and stop readings have separate series. */
  function channels(metric) {
    const length = metric ? 'm' : 'ft';
    const tank = (r, n) => (r[n] == null ? null : r[n] * (metric ? 0.06894757293168 : 1));
    const word = (r, k) => r[col[k]];
    const result = [
      ['temperature', 'Temperature', metric ? '°C' : '°F', (r) => r[metric ? 7 : 6]],
      ['tank0', 'Tank 1 · candidate', metric ? 'bar' : 'psi', (r) => tank(r, 10)],
      ['tank1', 'Tank 2 · candidate', metric ? 'bar' : 'psi', (r) => tank(r, 11)],
      ['ndl', 'Computer NDL', 'min', (r) => (r[15] === 0 ? r[16] : null)],
      ['stop', 'Stop time', 'min', (r) => (r[15] > 0 ? r[16] : null)],
      ['tts', 'Time to surface', 'min', (r) => r[17]],
      ['oxygen', 'Oxygen', '%', (r) => r[8]],
      ['helium', 'Helium', '%', (r) => r[9]],
      ['ceiling', 'Ceiling', length, (r) => (r[18] == null ? null : r[18] * (metric ? 0.3048 : 1))],
      ['stopDepth', 'Stop depth', length, (r) => (r[15] == null ? null : r[15] * (metric ? 0.3048 : 1))],
      ['gf99', 'GF99 · raw', 'code', (r) => (word(r, 'gf99_word') === 255 ? null : word(r, 'gf99_word'))],
      ['cns', 'CNS · raw', 'code', (r) => word(r, 'cns_word')],
      ['status', 'Status · raw', 'flags', (r) => word(r, 'status_word')],
      ['tank0Word', 'Tank 1 · raw', 'code', (r) => word(r, 'tank0_word')],
      ['tank1Word', 'Tank 2 · raw', 'code', (r) => word(r, 'tank1_word')],
      ['sacWord', 'SAC · raw', 'code', (r) => word(r, 'sac_word')],
    ];
    return result.map(([key, label, unit, read]) => ({ key, label, unit, read }));
  }
  /** Generate the plotted triples and a depth-only reference trace when a channel has gaps. */
  function chart(dive, key, metric, cursor) {
    const channel = channels(metric).find((c) => c.key === key);
    if (!channel) throw RangeError('Unknown channel');
    const points = [],
      depth = [];
    let lo = Infinity,
      hi = -Infinity,
      max = 0,
      total = 0;
    for (const r of dive.rows) {
      const z = channel.read(r),
        y = r[metric ? 5 : 4];
      max = Math.max(max, y);
      depth.push([r[3] / 60, y]);
      if (z == null) {
        points.push(null);
        continue;
      }
      lo = Math.min(lo, z);
      hi = Math.max(hi, z);
      total++;
      points.push([r[3] / 60, y, z]);
    }
    const lines = [];
    if (!total) return { total, channel, lines };
    const extra = lo === hi ? Math.max(1, Math.abs(lo) * 0.02) : Math.max(0.1, (hi - lo) * 0.05);
    lo = Math.max(0, lo - extra) === 0 && lo >= 0 ? 0 : lo - extra;
    hi += extra;
    lines.push({ points, color: '#66efdb', fill: 0 });
    if (total < points.length)
      lines.push({
        points: depth.map(([x, y]) => [x, y, lo]),
        dashed: true,
        color: '#88aeca',
        width: 1.25,
      });
    return {
      title: 'Dive profile · ' + channel.label,
      cursor,
      total,
      channel,
      lines,
      axes: [
        {
          label: 'Elapsed · min',
          min: 0,
          max: Math.max(0.1, dive.meta.last_sample_s / 60),
          format: (v) => fmt(v, 2),
        },
        {
          label: 'Depth · ' + (metric ? 'm' : 'ft'),
          min: 0,
          max: Math.max(1, Math.ceil(max)),
          reverse: true,
        },
        { label: channel.label + ' · ' + channel.unit, min: lo, max: hi, format: (v) => fmt(v, 2) },
      ],
    };
  }
  /** Get one raw sample by dive number and offset. No state is kept between requests. */
  function inspect(history, number, seconds) {
    const d = history.dives.find((d) => d.meta.dive_number === number);
    if (!d) throw RangeError('Dive unavailable');
    const index = at(d, seconds);
    const reading = Object.fromEntries(columns.map((k, i) => [k, d.rows[index][i]]));
    return {
      reading,
      index,
      origin: 'first sample',
      units: 'as named in source columns',
      warnings: [
        'Nominal offsets are independent of summary duration. No underwater positions.',
        'Pressure channels are candidates. Raw words are unscaled. Missing values are null.',
      ],
    };
  }
  return Object.freeze({
    columns: Object.freeze(columns),
    col,
    time,
    validate,
    demo,
    fahrenheitToCelsius,
    at,
    channels,
    chart,
    inspect,
  });
})();
if (typeof module !== 'undefined') module.exports = DiveHistory;
