// DS-T050/051/052. A dive begins below the surface, ends on a different clock and loses a transmitter.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const H = require('../web/core/history.js');

function example() {
  const input = structuredClone(H.demo());
  const d = input.dives[0];
  d.rows = [
    [1, 0, 10, 0, 20, 6.096, 68, 20, 21, 0, 3000, null, 1500, 0xfffd, 123, 0, 27, 1, 0, 255, 7, 9],
    [1, 1, 12, 2, 40, 12.192, null, null, 32, 0, null, null, 0xfffe, 0, null, null, 15, 4, 3, 99, 10, 11],
    [1, 2, 13, 4, 10, 3.048, 50, 10, 26, 30, 0, 400, 0x1000, 200, 0, 10, 2, 3, 10, 72, 22, 0],
  ];
  Object.assign(d.meta, {
    samples: 3,
    duration_sec: 90,
    last_sample_s: 4,
    max_ft_device: 46,
    max_ft_sampled: 40,
    min_f_sampled: 50,
    max_f_sampled: 68,
    tank0_readings: 2,
    tank1_readings: 1,
    event_records: 1,
    tissue_sets: 1,
  });
  d.records = [
    [11, '30' + '75'.repeat(31)],
    [14, '70' + '94'.repeat(31)],
  ];
  return input;
}
test('every sample remains on its own clock including the pre-existing depth and last short interval', () => {
  const input = example(),
    d = input.dives[0];
  assert.deepEqual(H.validate(input), { dives: 1, samples: 3 });
  assert.equal(H.inspect(input, 1, 0).reading.depth_ft, 20);
  assert.equal(H.inspect(input, 1, 1.2).reading.sample_index, 1);
  assert.equal(H.inspect(input, 1, 4).reading.nominal_offset_s, 4);
  assert.throws(() => H.at(d, 90));
  assert.throws(() => H.inspect(input, 2, 1));
  assert.equal(H.time(3603.125), '1:00:03.125');
  const saved = H.inspect(input, 1, 2).reading;
  assert.deepEqual(
    H.columns.map((x) => saved[x]),
    d.rows[1],
  );
  assert.deepEqual(H.validate(H.demo()), { dives: 1, samples: 931 });
});

test('all selectable dimensions preserve special codes, units, zero, dropped readings and depth traces', () => {
  const d = example().dives[0];
  const expected = {
    temperature: [68, null, 50],
    tank0: [3000, null, 0],
    tank1: [null, null, 400],
    ndl: [27, null, null],
    stop: [null, null, 2],
    tts: [1, 4, 3],
    oxygen: [21, 32, 26],
    helium: [0, 0, 30],
    ceiling: [0, 3, 10],
    stopDepth: [0, null, 10],
    gf99: [null, 99, 72],
    cns: [7, 10, 22],
    status: [9, 11, 0],
    tank0Word: [1500, 65534, 4096],
    tank1Word: [65533, 0, 200],
    sacWord: [123, null, 0],
  };
  assert.deepEqual(
    H.channels(false)
      .map((c) => c.key)
      .sort(),
    Object.keys(expected).sort(),
  );
  for (const [key, series] of Object.entries(expected)) {
    const graph = H.chart(d, key, false, 1);
    assert.deepEqual(
      graph.lines[0].points.map((p) => (p === null ? null : p[2])),
      series,
      key,
    );
    assert.equal(graph.cursor, 1);
    assert.deepEqual(
      graph.lines[0].points.map((p) => p?.[1] ?? null),
      series.map((v, i) => (v === null ? null : d.rows[i][4])),
    );
    if (series.includes(null)) {
      assert.ok(graph.lines[1].dashed);
      assert.deepEqual(
        graph.lines[1].points.map((p) => p[1]),
        [20, 40, 10],
      );
    }
  }
  assert.equal(H.chart(d, 'temperature', true, 0).lines[0].points[0][2], 20);
  assert.ok(Math.abs(H.chart(d, 'tank0', true, 0).lines[0].points[0][2] - 206.84271879504) < 1e-8);
  assert.equal(H.chart(d, 'ceiling', true, 2).lines[0].points[2][2], 3.048);
  assert.equal(H.chart(H.demo().dives[0], 'tank1', true, 0).total, 0);
  assert.equal(H.fahrenheitToCelsius(32), 0);
  assert.equal(H.fahrenheitToCelsius(null), null);
  assert.throws(() => H.chart(d, 'unknown', true, 0));
});

test('duplicate identifiers, damaged records, false unit conversions and fabricated readings fail before display', () => {
  for (const damage of [
    (d, h) => h.dives.push(structuredClone(d)),
    (d, h) => h.columns.reverse(),
    (d) => (d.rows[0][3] = 1),
    (d) => (d.rows[0][2] = 11),
    (d) => (d.rows[1][2] = 9),
    (d) => (d.rows[2][1] = 3),
    (d) => (d.rows[1][5] = 0),
    (d) => (d.rows[0][7] = 68),
    (d) => (d.rows[1][7] = 0),
    (d) => (d.rows[0][8] = 101),
    (d) => (d.rows[1][10] = 0),
    (d) => (d.rows[0][12] = 0),
    (d) => (d.rows[0][13] = 99999),
    (d) => (d.rows[0][19] = 256),
    (d) => (d.meta.tank1_readings = 0),
    (d) => (d.meta.last_sample_s = 90),
    (d) => (d.meta.min_f_sampled = 10),
    (d) => (d.meta.max_ft_sampled = 46),
    (d) => (d.meta.interval_ms = 0),
    (d) => (d.records[0][1] = '30'),
    (d) => d.records.reverse(),
    (d) => (d.records[0][0] = 10),
    (d) => d.records.pop(),
    (d) => delete d.details,
  ]) {
    const h = example();
    damage(h.dives[0], h);
    assert.throws(() => H.validate(h), RangeError, damage.toString());
  }
});
