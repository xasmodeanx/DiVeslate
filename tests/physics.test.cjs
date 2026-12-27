// DS-REQ-021/030/060-065/070-072. Synthetic cases for software behavior only.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const T = require('../planners/shared/src/toolbox.js');
const M = require('../planners/shared/src/exposure.js');
const P = require('../planners/shared/src/planning.js');
const J = require('../planners/shared/src/road.js');
const N = require('../planners/shared/src/nitrogen.js');
const { example } = require('../tools/calculate.cjs');
const approx = (actual, expected, tolerance = 1e-9) =>
  assert.ok(Math.abs(actual - expected) < tolerance, actual + ' vs ' + expected);
const air = { o2: 21, he: 0 },
  base = { ...example('plan'), density: P.comparisonDensity, depthM: 35, bottomMin: 40 };
const study = (patch) => P.plan({ ...base, ...patch });
const fails = (fn, obj, variations) =>
  variations.forEach((r) => assert.throws(() => fn({ ...obj, ...r })));

test('absolute versus gauge and bar versus ATA in both densities', () => {
  const input = example('oxygen');
  const r = T.oxygen(input);
  approx(r.ambientBar, 1.01325 + (1000 * 9.80665 * 20) / 100000);
  approx(r.oxygenAta, (r.ambientBar * 0.32) / 1.01325);
  approx(r.oxygenBar, r.ambientBar * 0.32);
  assert.notEqual(r.oxygenAta, r.oxygenBar);
  approx(r.modM, 34.87142653199614);
  assert.equal(r.modFloorM, 34);
  assert.equal(r.modFloorFt, 114);
  assert.equal(r.wholeO2Percent, 47);
  for (const stationBar of [0.81, 0.85, 1.01325])
    for (const density of [1000, 1025])
      for (const o2 of [18, 21, 32, 36, 50, 100]) {
        const value = T.oxygen({ ...input, mix: { o2, he: 0 }, stationBar, density });
        assert.ok(value.modFloorFt * 0.3048 <= value.modM);
        assert.ok(value.modFloorM <= value.modM);
        const at = (depthM) => T.oxygen({ ...input, mix: { o2, he: 0 }, stationBar, density, depthM });
        approx(at(value.modM).oxygenAta, 1.4);
        assert.equal(at(value.modM + 0.0001).aboveLimit, true);
        assert.equal(at(value.modM - 0.0001).aboveLimit, false);
      }
  assert.equal(T.oxygen({ ...input, mix: { o2: 100, he: 0 }, limitAta: 0.5 }).modM, null);
  assert.equal(T.oxygen({ ...input, depthM: 0 }).wholeO2Percent, 100);
  fails(T.oxygen, input, [
    { mix: { o2: 0, he: 0 } },
    { mix: { o2: 80, he: 25 } },
    { depthM: -1 },
    { density: 0 },
    { stationBar: 0 },
    { limitAta: NaN },
  ]);
});
test('narcosis convention and ideal gas density are explicit physical comparisons', () => {
  const q = { ...example('breathing'), depthM: 30, mix: { o2: 32, he: 0 } };
  const sample = T.breathing(q);
  approx(sample.endBothM, 30);
  approx(sample.endNitrogenM, 24.3841136733166);
  approx(sample.eadM, sample.endNitrogenM);
  approx(sample.oxygenAta + sample.nitrogenAta + sample.heliumAta, sample.ambientAta);
  assert.ok(T.breathing({ ...q, mix: { o2: 21, he: 35 } }).densityGL < sample.densityGL);
  assert.equal(T.breathing({ ...q, mix: { o2: 21, he: 40 }, depthM: 0 }).endBothM, null);
});
test('SAC pressure stays constant while RMV scales with cylinder volume', () => {
  const q = { ...example('consumption'), depthM: 0 };
  const a = T.consumption(q);
  approx(a.barMin, 4);
  approx(a.litresMin, (12 * 4) / 1.01325);
  const b = T.consumption({ ...q, tank: { waterL: 24 } });
  approx(a.barMin, b.barMin);
  approx(2 * a.litresMin, b.litresMin);
  const rated = T.consumption({ ...q, tank: { ratedPsi: 3000, ratedFt3: 77.4 } });
  approx(rated.ft3Min, (rated.psiMin * 77.4) / 3000);
  assert.ok(
    T.consumption({ ...q, depthM: 20, density: 1025 }).litresMin <
      T.consumption({ ...q, depthM: 20 }).litresMin,
  );
  fails(T.consumption, q, [
    { tank: {} },
    { startBar: q.endBar },
    { minutes: 0 },
    { endBar: -1 },
    { depthM: null },
  ]);
});
test('ballast table reference limits, equipment identity and dimensional consistency', () => {
  const q = example('weight');
  const result = T.weight(q);
  assert.deepEqual([result.lowLb, result.highLb], [19, 21]);
  approx(result.lowKg, 19 * 0.45359237);
  for (const [bodyLb, diff] of [
    [100, 4],
    [125, 4],
    [126, 5],
    [155, 5],
    [156, 6],
    [186, 6],
    [187, 7],
    [217, 7],
  ]) {
    assert.equal(T.weight({ ...q, bodyLb, waterType: 'salt' }).additionalLb, diff);
  }
  assert.equal(T.weight({ ...q, suit: 'light' }).sourceTable, false);
  fails(T.weight, q, [
    { waterType: 'salt', bodyLb: 98 },
    { waterType: 'salt', bodyLb: 218 },
    { suit: 'unspecified' },
    { tankType: 'steel' },
  ]);
  const a = T.lift(example('lift'));
  approx(a.changeKg, 2.5);
  approx(a.changeN, 2.5 * 9.80665);
});
test('sealed volume, absolute temperature and inert-gas half-time', () => {
  const q = example('bubble');
  approx(T.bubble(q).finalL, 0.5);
  approx(T.bubble({ ...q, toBar: q.fromBar, fromC: 0, toC: 27.315 }).ratio, 1.1);
  const r = T.uptake(example('uptake'));
  approx(r.finalBar, (r.targetBar + r.initialBar) / 2);
  const s = T.altitude({ depthM: 20, elevationM: 0, density: 1000 });
  approx(s.estimateBar, 1.01325);
  approx(s.seaLevelEquivalentM, 20);
  approx(M.atmosphere(2000), 0.794952, 1e-5);
});
test('linear supply and shared ascents conserve gas volume', () => {
  const q = example('reserve');
  const r = T.reserve(q);
  const usage = (depth, t) => (q.divers * q.rmvLMin * t * (1.01325 + 0.0980665 * depth)) / 1.01325;
  approx(r.totalL, usage(20, 1) + usage(10, 20 / 9) + usage(5, 3));
  approx(r.dropBar, (r.totalL * 1.01325) / 12);
  const c = T.cylinder(example('cylinder'));
  approx(c.minutes * c.usageLMin, (140 * 12) / 1.01325);
  fails(T.reserve, q, [{ divers: 0 }, { pauseM: 21 }, { upMMin: 0 }, { tank: { waterL: 50 } }]);
});
test('N2 profile and mixed model use identical core under identical initialization', () => {
  const p = 0.81,
    initial = Array(16).fill((p - 0.0627) * 0.79);
  let s = M.validate({ ambientBar: p, nitrogenBar: initial, heliumBar: Array(16).fill(0) });
  let n = initial;
  const legs = [
    [0, 29, 2],
    [29, 29, 25],
    [29, 5, 3],
    [5, 5, 4],
    [5, 0, 1],
    [0, 0, 90],
  ];
  for (const [a, b, m] of legs) {
    s = M.advance(s, p + b * 0.0980665, m, air);
    n = N.segment(n, a, b, m, p, 21);
    n.forEach((v, i) => approx(v, s.nitrogenBar[i], 1e-11));
    approx(N.gradients(n, p, b, 85).requiredBar.value, M.ceiling(s, 0.85).requiredBar);
  }
  assert.notEqual(M.equilibrium(p).nitrogenBar[0], initial[0]);
});
test('tissue initialization, split-leg invariance, whole history and strict pressure continuity', () => {
  const s = M.equilibrium(1.01325);
  approx(s.nitrogenBar[0], 0.75112461);
  const mix = { o2: 18, he: 45 };
  const direct = M.advance(s, 5.01325, 5, mix);
  const split = M.advance(M.advance(s, 3.01325, 2.5, mix), 5.01325, 2.5, mix);
  for (const key of ['nitrogenBar', 'heliumBar']) {
    for (let i = 0; i < 16; i++) approx(split[key][i], direct[key][i], 1e-12);
  }
  const stored = JSON.parse(JSON.stringify(split));
  assert.deepEqual(M.validate(stored), split);
  assert.throws(() => M.advance(s, 2, 0, mix));
  assert.throws(() => M.validate({ ...s, nitrogenBar: Array(16) }));
  assert.throws(() => M.validate({ ...s, heliumBar: s.heliumBar.slice(1) }));
  assert.throws(() => M.advance(s, 5, 2, { o2: 18 }));
  assert.throws(() => P.starting(split, 1.01325));
});
test('reference-policy ZH-L16C GF 30/85 direct boundary and stationary table', () => {
  const q = P.noStop(base);
  assert.equal(q.limitMin, 11);
  assert.equal(q.firstFailMin, 12);
  assert.equal(q.levelMin, 9.25);
  assert.deepEqual(study({ bottomMin: 11 }).stops, []);
  assert.deepEqual(
    study({ bottomMin: 12 }).stops.map((s) => s.minutes),
    [1, 1, 1, 1],
  );
  const plan = study({});
  assert.deepEqual(
    plan.stops.map((s) => [s.depthM, s.minutes]),
    [
      [18, 1],
      [15, 1],
      [12, 4],
      [9, 6],
      [6, 14],
      [3, 26],
    ],
  );
  approx(plan.runtimeMin, 95.5);
  assert.equal(plan.stopMin, 52);
  const replay = P.replay(plan, 1);
  assert.ok(replay.minAscentMarginBar >= 0);
  assert.equal(replay.points.at(-1).depthM, 0);
  assert.equal(P.noStop({ ...base, depthM: 3, capMin: 20 }).status, 'capped');
});
test('trimix, gas switches and repeated exposures do not reset the stored state', () => {
  const result = study({
    depthM: 60,
    bottomMin: 26,
    mix: { o2: 18, he: 45 },
    switches: [
      { depthM: 21, o2: 50, he: 0 },
      { depthM: 6, o2: 100, he: 0 },
    ],
  });
  assert.deepEqual(
    result.stops.map((s) => s.minutes),
    [1, 1, 1, 2, 1, 2, 3, 4, 6, 8, 15],
  );
  approx(result.runtimeMin, 76);
  assert.equal(Object.keys(result.gasLitres).length, 3);
  const after = M.advance(result.final, 1.01325, 30, M.rest);
  assert.ok(after.heliumBar.some((x) => x > 0));
  // Independent repeated-interval calculation with DecoTengu. A prior gas switch can change
  // different tissues in opposite directions. A whole-minute threshold need not move.
  assert.equal(P.noStop({ ...base, history: after }).limitMin, 11);
  assert.equal(P.noStop({ ...base, depthM: 20, history: after }).limitMin, 37);
  assert.equal(P.noStop({ ...base, depthM: 20 }).limitMin, 36);
  const afterAir = M.advance(study({}).final, 1.01325, 15, M.rest);
  assert.ok(P.noStop({ ...base, depthM: 20, history: afterAir }).limitMin < 36);
  const multi = study({
    depthM: 24,
    bottomMin: 12,
    levels: [
      { depthM: 17, holdMin: 8 },
      { depthM: 10, holdMin: 12 },
    ],
  });
  assert.equal(multi.steps.filter((s) => s.phase === 'level').length, 3);
  const travel = study({
    mix: { o2: 16, he: 45 },
    travel: { o2: 32, he: 0, depthM: 9 },
    switches: [{ depthM: 6, o2: 50, he: 0 }],
  });
  assert.deepEqual(
    travel.steps.filter((s) => s.phase === 'switch').map((s) => s.mix.o2),
    [16, 50],
  );
});
test('missing or impossible model inputs produce no plan', () => {
  fails(P.plan, base, [
    { history: null },
    { bottomMin: 1 },
    { gfLow: 90 },
    { gfHigh: 0 },
    { mix: { o2: 35, he: 80 } },
    { travel: { depthM: 36, ...air } },
    { switches: [{ depthM: 20, ...air }] },
    {
      switches: [
        { depthM: 6, ...air },
        { depthM: 21, ...air },
      ],
    },
    { levels: [{ depthM: 38, holdMin: 1 }] },
  ]);
});
test('a higher pass, a delayed peak and separate surface clocks change the road comparison', () => {
  const q = example('road');
  const later = study({ bottomMin: 27 });
  const group = { ...q, divers: [{ surface: later.final, sinceMin: 0 }, ...q.divers], waitMin: 0 };
  const a = J.study(group);
  const b = J.study({ ...group, waypoints: [{ afterMin: 60, elevationM: 3000 }, q.waypoints[1]] });
  const c = J.study({ ...group, waypoints: [{ afterMin: 5, elevationM: 3000 }, q.waypoints[1]] });
  approx(a.track.destination.bar, b.track.destination.bar);
  assert.equal(a.worst.afterMin, 0);
  assert.equal(b.worst.afterMin, 0);
  const pass = (row) => row.divers[0].series.find((p) => p.afterMin === 60);
  assert.ok(pass(b).marginBar < pass(a).marginBar);
  const fast = J.study({ ...group, waypoints: [{ afterMin: 5, elevationM: 1000 }, q.waypoints[1]] });
  assert.ok(c.worst.marginBar < fast.worst.marginBar);
  assert.ok(c.worst.marginBar < b.worst.marginBar);
  assert.deepEqual(
    c.divers.map((r) => r.elapsedAtDepartureMin),
    [0, 10],
  );
  assert.equal(c.track.summit.afterMin, 5);
  assert.equal(c.limitingDiver, 1);
  assert.equal('safe' in c, false);
  assert.equal('departureTime' in c, false);
  const t = J.study({ ...q, source: 'pressures', waypoints: [{ afterMin: 40, bar: 0.8 }] });
  approx(t.track.destination.bar, 0.8);
  fails(J.study, q, [
    { historyComplete: false },
    { routeComplete: false },
    { waypoints: [] },
    { divers: [{}] },
    { waitMin: -1 },
    {
      waypoints: [
        { afterMin: 10, elevationM: 1 },
        { afterMin: 8, elevationM: 5 },
      ],
    },
  ]);
  const arrived = J.approach(example('approach'));
  assert.ok(arrived.nitrogenBar[15] > M.equilibrium(0.85).nitrogenBar[15]);
  assert.throws(() =>
    J.exposures({ ...example('exposures'), legs: example('exposures').legs.slice(0, 2) }),
  );
});
test('the 6 m option preserves a sole 3 m stop and discloses the actual choice', () => {
  const shallow = P.plan({
    ...example('plan'),
    depthM: 18,
    bottomMin: 44,
    gfLow: 80,
    gfHigh: 80,
    lastStopM: 6,
  });
  assert.equal(shallow.lastStopGridM, 6);
  assert.deepEqual(
    shallow.stops.map((s) => s.depthM),
    [3],
  );
  assert.ok(shallow.warnings.some((note) => note.includes('one 3 m stop')));
  const deep = study({ lastStopM: 6 });
  assert.equal(deep.stops.at(-1).depthM, 6);
  assert.equal(
    deep.warnings.some((note) => note.includes('one 3 m stop')),
    false,
  );
});
test('a group minimum margin and peak gradient can occur for different people at different times', () => {
  const diver = (depthM, bottomMin) => ({
    surface: P.plan({ ...example('plan'), stationBar: 0.81, depthM, bottomMin }).final,
    sinceMin: 0,
  });
  const group = J.study({
    stationBar: 0.81,
    source: 'elevations',
    startElevationM: 1883,
    gfHigh: 85,
    historyComplete: true,
    routeComplete: true,
    waitMin: 0,
    compareMin: [30, 60],
    divers: [diver(12, 12), diver(15, 8)],
    waypoints: [
      { afterMin: 35, elevationM: 3100 },
      { afterMin: 60, elevationM: 2300 },
    ],
  });
  for (const row of [group, group.comparisons[0]]) {
    assert.equal(row.limitingDiver, 1);
    assert.equal(row.worst.afterMin, 35);
    assert.equal(row.peakDiver, 2);
    assert.equal(row.peak.afterMin, 0);
    approx(row.worst.marginBar, group.divers[0].series[140].marginBar);
    approx(row.maxGF, group.divers[1].series[0].maxGF);
  }
});
test('public built core, CLI JSON, CLI error and CLI plain response', () => {
  const q = example('oxygen');
  const source = T.oxygen(q);
  assert.deepEqual(require('../dist/core/toolbox.js').oxygen(q), source);
  const invoke = (params, arg = []) =>
    spawnSync(process.execPath, [path.resolve(__dirname, '../tools/calculate.cjs'), 'oxygen', ...arg], {
      input: JSON.stringify(params),
      encoding: 'utf8',
    });
  const r = invoke(q);
  assert.equal(r.status, 0);
  const json = JSON.parse(r.stdout);
  assert.deepEqual(json.result, source);
  assert.equal(json.units.station, 'bar absolute');
  assert.match(invoke(q, ['--human']).stdout, /modFloorM · 34/);
  const bad = invoke({ ...q, depthM: -1 });
  assert.equal(bad.status, 1);
  assert.equal(JSON.parse(bad.stdout).ok, false);
  assert.equal('result' in JSON.parse(bad.stdout), false);
  for (const args of [['--unexpected'], ['road'], ['--list'], ['--example', '--example']]) {
    const failed = invoke(q, args);
    assert.equal(failed.status, 1);
    const message = JSON.parse(failed.stdout);
    assert.equal(message.ok, false);
    assert.ok(!('result' in message));
  }
  for (const flags of [
    ['--human', '--example'],
    ['--human', '--human'],
    ['--human', '--unknown'],
  ]) {
    const failed = invoke(q, flags);
    assert.equal(failed.status, 1);
    assert.match(failed.stdout, /^No result · /);
    assert.doesNotMatch(failed.stdout, /modFloorM|depthM/);
  }
});

test('target gas boundaries use forward pressure checks and reject an unavailable enriched-air result', () => {
  const input = { ...example('oxygen'), depthM: 0, limitAta: 0.29 };
  assert.equal(T.oxygen(input).wholeO2Percent, 29);
  for (const stationBar of [0.81, 0.85, 1.01325])
    for (const density of [1000, 1025]) {
      for (const o2 of [21, 29, 31, 32, 34, 36, 40, 50, 60, 80, 100]) {
        const point = { ...input, limitAta: 1.4, mix: { o2, he: 0 }, stationBar, density };
        const out = T.oxygen(point);
        const same = T.oxygen({ ...point, depthM: out.modM });
        assert.equal(same.aboveLimit, false);
        assert.equal(same.atLimit, true);
        assert.equal(same.wholeO2Percent, o2);
        const deeper = T.oxygen({ ...point, depthM: out.modM + 1e-8 });
        assert.equal(deeper.aboveLimit, true);
        assert.equal(deeper.wholeO2Percent, o2 === 21 ? null : o2 - 1);
      }
    }
  for (const m of [0, 3, 10, 18, 35, 72, 110]) {
    const f = 0.21;
    const limitAta = ((0.81 + (m * 1000 * 9.80665) / 100000) * f) / 1.01325;
    const point = { ...input, depthM: m, mix: air, stationBar: 0.81, limitAta };
    if (limitAta > 1.6) continue;
    assert.equal(T.oxygen(point).modFloorM, m);
    if (m > 0) assert.equal(T.oxygen({ ...point, limitAta: limitAta - 1e-10 }).modFloorM, m - 1);
  }
  assert.equal(T.oxygen({ ...input, depthM: 150, limitAta: 0.1 }).wholeO2Percent, null);
  const deep = T.oxygen({ ...input, limitAta: 1.6, mix: { o2: 1, he: 0 } });
  assert.equal(deep.modStatus, 'outside');
  assert.equal(deep.modFloorM, null);
  assert.equal(deep.modFloorFt, null);
});

test('a direct ascent changes GF only at departure, never part way through an earlier hold', () => {
  const plan = study({ depthM: 18, bottomMin: 25 });
  assert.equal(plan.stopMin, 0);
  const points = P.replay(plan, 1).points;
  const hold = points.filter((p) => p.phase === 'level');
  assert.ok(hold.length > 100);
  for (const p of hold) approx(p.gf, 0.3);
  const transition = points.filter((p) => p.timeMin === 25);
  assert.deepEqual(
    transition.map((p) => p.phase),
    ['level', 'departure'],
  );
  assert.deepEqual(
    transition.map((p) => p.gf),
    [0.3, 0.85],
  );
  assert.deepEqual(transition[0].state, transition[1].state);
  for (const p of points.filter((p) => p.phase === 'ascent')) approx(p.gf, 0.85);
  assert.equal(P.noStop({ ...base, depthM: 55, downMMin: 5 }).status, 'on arrival');
});

test('pressure and the site both bind a route, including sites with identical nominal pressure', () => {
  const origin = { site: 'juniper', stationBar: 0.85 };
  const current = {
    origin,
    startElevationM: 1444,
    routeComplete: true,
    historyComplete: true,
    waypoints: [{ afterMin: 21, elevationM: 1840 }],
  };
  assert.deepEqual(J.bindRoute(current, { ...origin }, 1500), current);
  for (const change of [
    { ...origin, site: 'blue-hole' },
    { ...origin, stationBar: 0.81 },
    { site: 'trinidad', stationBar: 0.81 },
  ]) {
    const next = J.bindRoute(current, change, 1800);
    assert.equal(next.routeComplete, false);
    assert.equal(next.historyComplete, false);
    assert.equal(next.startElevationM, 1800);
    assert.deepEqual(next.waypoints, current.waypoints);
    assert.equal(current.routeComplete, true);
  }
  assert.equal(J.bindRoute(current, { site: 'custom', stationBar: 0.81 }, null).startElevationM, null);
});
test('every caller compares the same unrounded oxygen reading at and around a pressure boundary', () => {
  const gas = require('../planners/shared/src/gas.js');
  const limits = require('../planners/shared/src/limits.js');
  for (const delta of [-0.000001, 0, 0.000001]) {
    // 0.795186 + 16 * 0.0980665 = 2.36425 bar, or exactly 1.4 ATA of oxygen at 60%.
    const input = {
      ...example('plan'),
      depthM: 16,
      stationBar: 0.795186 + delta,
      density: 1000,
      temperatureC: 20,
      limitAta: 1.4,
      mix: { o2: 60, he: 0 },
    };
    const mix = T.oxygen(input),
      raw = gas.pressure(16, input.stationBar, 0.6);
    const direct = T.ndl(input);
    assert.equal(mix.aboveLimit, delta > 0);
    assert.equal(mix.atLimit, delta === 0);
    assert.equal(gas.comparePressure(raw.oxygenAta, 1.4), Math.sign(delta));
    assert.equal(raw.oxygenAta, T.breathing(input).oxygenAta);
    assert.equal(raw.oxygenAta, mix.oxygenAta);
    assert.equal(raw.oxygenAta, direct.ppO2Ata);
    const plan = T.plan(input);
    assert.equal(
      plan.warnings.some((v) => v.includes('exceeds 1.40')),
      delta > 0,
    );
    assert.equal(P.replay(plan, 6).maxPpO2Ata, raw.oxygenAta);
    const station = (1.4 * 1.01325) / 0.4 - 27 * 0.0980665 + delta;
    const outing = limits.inspect(
      [
        [0, 0],
        [2, 27],
        [12, 27],
        [15, 0],
      ],
      { station, oxygen: 40, high: 85, gap: null, depthM: 27, ata: 1.4, buffer: 0 },
    );
    assert.equal(outing.current.overOxygen, delta > 0);
    if (delta > 0) assert.ok(outing.current.above >= 10);
    else assert.equal(outing.current.above, 0);
  }
  assert.throws(() => gas.comparePressure(NaN, 1.4));
});

test('gas totals and histories distinguish hypoxic oxygen/nitrogen mixes from enriched air', () => {
  for (const [o2, label] of [
    [15, '15% O₂ / 85% N₂'],
    [18, '18% O₂ / 82% N₂'],
    [21, 'Air'],
    [32, 'EAN32'],
    [100, 'Oxygen'],
  ]) {
    assert.equal(P.readableMix({ o2, he: 0 }), label);
  }
  const run = study({ mix: { o2: 18, he: 0 }, switches: [] });
  assert.deepEqual(Object.keys(run.gasLitres), ['18% O₂ / 82% N₂']);
});

test('the 100% boundary uses the same pressure comparison as the whole mix calculation', () => {
  const mix = { o2: 100, he: 0 };
  const base = { density: 1000, depthM: 3.5, limitAta: 1.4, mix };
  for (const [stationBar, exact, whole] of [
    [1.07531725, 0, 100],
    [1.07531724, 1, 100],
    [1.07531726, -1, 99],
  ]) {
    const result = T.oxygen({ ...base, stationBar });
    assert.equal(Math.sign(result.fractionAtTargetPct - 100), exact);
    assert.equal(result.wholeO2Percent, whole);
    assert.equal(result.atLimit, exact === 0);
  }
});

test('two valid surface durations may add up to more than a single model step', () => {
  const base = example('road');
  for (const sinceMin of [42000, 43200]) {
    const divers = [{ ...base.divers[0], sinceMin }];
    const single = J.study({ ...base, divers, waitMin: 0, compareMin: [] });
    const group = J.study({ ...base, divers, waitMin: 0, compareMin: [2880, 4320] });
    assert.equal(group.worst.marginBar, single.worst.marginBar);
    assert.deepEqual(
      group.comparisons.map((p) => p.waitMin),
      [0, 2880, 4320],
    );
    const independently = J.study({ ...base, divers, waitMin: 4320, compareMin: [] });
    approx(group.comparisons.at(-1).worst.marginBar, independently.worst.marginBar);
  }
});
