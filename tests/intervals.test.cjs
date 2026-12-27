// DS-REQ-070/071. A sampled minimum can miss a change of sign inside a constant-pressure leg.
'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const P = require('../planners/shared/src/planning.js');
const M = require('../planners/shared/src/exposure.js');
const case38 = {
  stationBar: 0.8,
  density: 1019.7162129779283,
  depthM: 24,
  downMMin: 20,
  upMMin: 12,
  gfLow: 10,
  gfHigh: 50,
  mix: { o2: 21, he: 0 },
  bottomMin: 14.628199402101503,
  rmvLMin: 18,
  history: 'equilibrium',
  switches: [{ o2: 18, he: 45, depthM: 12 }],
};
const near = (a, b, eps = 1e-10) =>
  assert.ok(Number.isFinite(a) && Math.abs(a - b) < eps, a + ' vs ' + b);

function postSwitch() {
  const { stationBar, depthM, bottomMin, mix, switches, downMMin, upMMin } = case38;
  const down = depthM / downMMin;
  const transit = (depthM - switches[0].depthM) / upMMin;
  const start = M.equilibrium(stationBar);
  const atDepth = M.advance(start, 3.2, down, mix);
  const leave = M.advance(atDepth, 3.2, bottomMin - down, mix);
  const from = M.advance(leave, 2, transit, mix);
  return { from, toBar: 2, minutes: 3, mix: switches[0], startGF: 0.1, endGF: 0.1 };
}
test('DS-F38 the replay samples pass on either side of a verified crossing', () => {
  const { from, mix } = postSwitch();
  near(from.nitrogenBar[0], 2.260397849633655);
  const step = (timeMin) => ({
    timeMin,
    phase: 'stop',
    gf: 0.1,
    mix,
    depthM: 12,
    state: M.advance(from, 2, timeMin, mix),
  });
  const replay = P.replay({ ...case38, steps: [step(0), step(3)] }, 3);
  near(replay.minAscentMarginBar, 5.0975058323e-6);
  assert.equal(replay.points.length, 61);
  const inside = M.ceiling(step(1.23528).state, 0.1);
  near(inside.marginBar, -9.999999818e-7);
  assert.equal(inside.compartment, 1);
});
test('DS-F38 reject the generated schedule when the ceiling is crossed between samples', () => {
  assert.throws(
    () => P.plan(case38),
    (error) => error.code === 'interval-crossing' && error.phase === 'stop',
  );
});

// A stop can occur before the first upward transit. The history exercises the
// supported state interface without claiming that any particular dive produced it.
test('a first stop at bottom depth also needs an interval check', () => {
  const history = {
    ambientBar: 0.8,
    heliumBar: Array(16).fill(0),
    nitrogenBar: [2.2978218387867657, ...Array(14).fill(0.58261446), 1.0614478990987257],
  };
  const mix = { o2: 18, he: 45 };
  const bottom = M.advance(history, 2, 0.3, mix);
  const from = M.advance(bottom, 2, 0.21, mix);
  const margin = (t) => M.ceiling(M.advance(from, 2, t, mix), 0.1).marginBar;
  near(Math.min(...Array.from({ length: 21 }, (_, i) => margin(i / 20))), 0.000010912722702);
  near(margin(0.8203125), -0.0000009990276061);
  assert.throws(
    () =>
      P.plan({
        ...case38,
        depthM: 12,
        downMMin: 40,
        bottomMin: 0.51,
        gfHigh: 100,
        mix,
        switches: [],
        history,
      }),
    (error) => error.code === 'interval-crossing' && error.phase === 'stop' && error.startMin === 0.51,
  );
});
const intervals = require('../planners/shared/src/intervals.js');
const N = require('../planners/shared/src/nitrogen.js');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

test('the complete interval, adjacent cases and a split at a non-grid time tell the same story', () => {
  const leg = postSwitch();
  const inspect = intervals.session();
  const r = inspect.check(leg);
  assert.equal(r.status, 'crossing');
  assert.equal(r.compartment, 1);
  assert.ok(r.afterMin > 73.75 / 60 && r.afterMin < 74.48 / 60);
  const sample = M.advance(leg.from, leg.toBar, r.afterMin, leg.mix);
  near(M.ceiling(sample, 0.1).marginBar, r.marginBar);
  const at = 1.225;
  const split = M.advance(leg.from, leg.toBar, at, leg.mix);
  assert.equal(inspect.check({ ...leg, minutes: at }).status, 'bounded');
  const later = inspect.check({ ...leg, from: split, minutes: leg.minutes - at });
  assert.equal(later.status, 'crossing');
  assert.ok(later.afterMin + at > 73.75 / 60 && later.afterMin + at < 74.48 / 60);
  const plan = P.plan({ ...case38, bottomMin: case38.bottomMin - 0.0001 });
  assert.equal(plan.audit.coverage.allowanceBar, 1e-8);
  assert.equal(plan.audit.coverage.legs, 10);
  assert.ok(plan.audit.minAscentMarginBar > 0);
  const start = plan.steps.find((s) => s.phase === 'switch').state;
  assert.equal(inspect.check({ ...leg, from: start }).status, 'bounded');
});

test('zero loads, exposure changes, instant switches and tolerance bands stay distinct', () => {
  const review = intervals.session();
  const empty = { ambientBar: 2, nitrogenBar: Array(16).fill(0), heliumBar: Array(16).fill(0) };
  const oxygen = { o2: 100, he: 0 };
  const leg = { from: empty, toBar: 0.8, minutes: 0.6, mix: oxygen, startGF: 0.25, endGF: 0.9 };
  assert.equal(review.check(leg).status, 'bounded');
  const from = { ...empty, heliumBar: Array(16).fill(1e-20) };
  assert.equal(review.check({ ...leg, from, mix: { o2: 10, he: 65 } }).status, 'bounded');
  const justAt = (gf) => gf * N.a[0] + 2 * (1 - gf + gf / N.b[0]);
  const boundary = (extra) => ({
    ...leg,
    toBar: 2,
    minutes: 0,
    from: { ...empty, nitrogenBar: [justAt(0.25) + extra, ...Array(15).fill(0)] },
  });
  assert.equal(review.check(boundary(0)).status, 'unresolved');
  assert.equal(review.check(boundary(0), 1e-8).status, 'bounded');
  assert.equal(review.check(boundary(1e-7), 1e-8).status, 'crossing');
  assert.equal(review.check({ ...boundary(1e-7), startGF: 0.9, endGF: 0.25 }, 1e-8).status, 'crossing');
  assert.equal(review.check({ ...boundary(0), minutes: 0.03, endGF: 0.25 }).status, 'unresolved');
  assert.throws(() => review.check({ ...leg, minutes: 0 }));
  for (const patch of [
    { endGF: NaN },
    { startGF: 1.01 },
    { toBar: Infinity },
    { minutes: -1 },
    { mix: { o2: 100, he: 1 } },
    { from: { ...empty, heliumBar: [NaN] } },
  ])
    assert.throws(() => review.check({ ...leg, ...patch }));
  assert.throws(() => review.check(leg, 1e-6));
  assert.throws(() => intervals.session(32769));
});

test('an interior witness can come from a different tissue than a passing endpoint', () => {
  const site = M.water({ stationBar: 0.8, density: 1000 });
  const state = {
    ambientBar: site.pressure(30),
    nitrogenBar: [6.205793044554456, ...Array(15).fill(0.1)],
    heliumBar: Array(16).fill(0),
  };
  const mix = { o2: 20, he: 70 };
  const result = P.direct(state, mix, site, 1, 0.5);
  assert.equal(result.clears, false);
  assert.equal(result.witness.compartment, 1);
  assert.ok(result.witness.afterMin > 0 && result.witness.afterMin < result.duration);
  assert.equal(result.endpoint.compartment, 5);
  assert.ok(result.endpoint.marginBar > 0);
  const t = result.witness.afterMin;
  const check = M.ceiling(M.advance(state, site.pressure(30 - t), t, mix), 0.5);
  near(check.marginBar, result.witness.marginBar);
  // Independent 65-digit calculation in test_intervals.py. A valid implementation
  // can find a different witness, so test this pressure at its own instant.
  const at = 0.9375;
  const reference = M.ceiling(M.advance(state, site.pressure(30 - at), at, mix), 0.5);
  near(reference.marginBar, -0.0203143937886671);
  assert.ok(check.marginBar < 0);
});

function alternative(implementation) {
  const path = require.resolve('../planners/shared/src/planning.js');
  return vm.runInNewContext(readFileSync(path, 'utf8') + '\nDivePlanning', {
    DiveIntervals: implementation,
    DiveExposure: M,
    Nitrogen: N,
    GasExample: require('../planners/shared/src/gas.js'),
  });
}

test('an exhausted allowance cannot become a stop table, NDL or apparent first failure', () => {
  const leg = postSwitch();
  const s = intervals.session(1);
  assert.deepEqual(s.check(leg), { status: 'unresolved', why: 'budget' });
  assert.equal(s.used, 1);
  assert.equal(s.check(leg).status, 'unresolved');
  const stopped = alternative({
    version: 1,
    session: () => ({ check: () => ({ status: 'unresolved' }) }),
  });
  const attempt = { ...case38, switches: [], mix: { o2: 30, he: 18 } };
  for (const fn of [stopped.noStop, stopped.plan]) {
    assert.throws(
      () => fn(attempt),
      (e) => e.code === 'interval-unresolved' && !e.compartment,
    );
  }
  // Residual He still needs the mixed-gas check when breathing a He-free mix.
  assert.throws(
    () =>
      stopped.direct(
        { ...leg.from, heliumBar: Array(16).fill(0.001) },
        case38.mix,
        M.water(case38),
        12,
        0.5,
      ),
    (e) => e.code === 'interval-unresolved',
  );
  for (const old of [null, undefined, { version: 0, session: intervals.session }])
    assert.throws(() => alternative(old).plan(case38), /interval check is unavailable/);
});

test('a ceiling violation during an added level or a short transit is never skipped', () => {
  const saw = [];
  const trace = alternative({
    version: 1,
    session: () => {
      const controls = intervals.session();
      return {
        check: (segment, tolerance) => {
          saw.push([segment, tolerance]);
          return controls.check(segment, tolerance);
        },
      };
    },
  });
  const q = trace.plan({
    ...case38,
    stationBar: 1.01325,
    depthM: 29,
    bottomMin: 16,
    levels: [
      { depthM: 28.999, holdMin: 1 },
      { depthM: 18, holdMin: 2 },
    ],
    switches: [],
    gfLow: 30,
    gfHigh: 85,
  });
  const legs = q.steps.slice(3).filter((s) => s.phase !== 'departure');
  assert.equal(q.audit.coverage.legs, legs.length);
  assert.equal(saw.length, legs.length);
  for (const [i, row] of legs.entries()) {
    const [segment, tolerance] = saw[i];
    const prior = q.steps[q.steps.indexOf(row) - 1];
    assert.equal(segment.from, prior.state);
    assert.equal(segment.startGF, prior.gf);
    assert.equal(segment.toBar, row.state.ambientBar);
    assert.equal(segment.endGF, row.gf);
    assert.equal(segment.minutes, row.durationMin);
    assert.equal(tolerance, 1e-8);
  }
  assert.ok(saw.some(([s]) => s.minutes > 0 && s.minutes < 0.001));
  for (const index of [1, 2]) {
    let num = 0;
    const fault = alternative({
      version: 1,
      session: () => ({
        check() {
          return ++num === index
            ? { status: 'crossing', afterMin: 0.000001, marginBar: -0.1, compartment: 1 }
            : { status: 'bounded' };
        },
      }),
    });
    assert.throws(
      () =>
        fault.plan({
          ...case38,
          stationBar: 1.01325,
          depthM: 29,
          bottomMin: 16,
          levels: [
            { depthM: 28.999, holdMin: 1 },
            { depthM: 18, holdMin: 2 },
          ],
          switches: [],
          gfLow: 30,
          gfHigh: 85,
        }),
      (e) => e.code === 'interval-crossing' && e.phase === (index === 1 ? 'ascent' : 'level'),
    );
  }
});

// DS-REQ-023. Compare the terminal report with an independent reduction of the JSON series.
const cli = require('../tools/calculate.cjs');
const { spawnSync } = require('node:child_process');
function invoke(name, input, plain = true, status = 0) {
  const cmd = require.resolve('../tools/calculate.cjs');
  const r = spawnSync(process.execPath, [cmd, name, ...(plain ? ['--human'] : [])], {
    input: JSON.stringify(input),
    encoding: 'utf8',
    maxBuffer: 1e7,
  });
  assert.equal(r.status, status, r.stderr);
  assert.equal(r.stderr, '');
  if (!plain) return JSON.parse(r.stdout);
  assert.ok(
    r.stdout
      .trimEnd()
      .split('\n')
      .every((line) => line.length <= 80),
  );
  return r.stdout;
}
test('terminal road comparison gives each sampled extreme its own diver, tissue and clock', () => {
  const diver = (depthM, bottomMin) => ({
    surface: P.plan({ ...cli.example('plan'), stationBar: 0.81, depthM, bottomMin }).final,
    sinceMin: 0.25,
  });
  const input = {
    ...cli.example('road'),
    stationBar: 0.81,
    startElevationM: 1883,
    waitMin: 0.25,
    compareMin: [0, 90],
    divers: [diver(12, 12), diver(15, 8)],
    waypoints: [
      { afterMin: 35, elevationM: 3100 },
      { afterMin: 60, elevationM: 2300 },
    ],
  };
  const data = invoke('road', input, false);
  assert.deepEqual(data, JSON.parse(JSON.stringify(cli.evaluate('road', input))));
  const samples = data.result.divers.flatMap((d) => d.series.map((p) => ({ ...p, diver: d.number })));
  const minimum = samples.reduce((a, b) => (a.marginBar <= b.marginBar ? a : b));
  const peak = samples.reduce((a, b) => (a.maxGF >= b.maxGF ? a : b));
  assert.notEqual(minimum.diver, peak.diver);
  assert.notEqual(minimum.afterMin, peak.afterMin);
  const text = invoke('road', input);
  assert.match(text, /sampled up to 15 seconds apart[\s\S]+No safe departure time is calculated\./);
  assert.match(text, /Diver 2 · 0.25 min/);
  assert.match(text, /comparison GF setting 85%/);
  assert.ok(text.length < 2000);
  assert.doesNotMatch(text, /series|ambientBar|\[/);
  const selected = text.split('Additional group delay · ').find((line) => line.includes('· selected'));
  assert.ok(selected.startsWith('0.25 min · selected'));
  for (const [name, r, value, unit, compartment] of [
    ['Peak sampled tissue GF', peak, peak.maxGF * 100, '%', peak.gfCompartment],
    ['Minimum sampled margin', minimum, minimum.marginBar, ' bar', minimum.compartment],
  ]) {
    const rows = selected.split(name + ' · ')[1].split('\n');
    assert.ok(rows[0].endsWith(unit));
    assert.ok(Math.abs(Number(rows[0].slice(0, -unit.length)) - value) < 1e-6 * Math.abs(value));
    assert.equal(
      rows[1],
      'Diver ' + r.diver + ' · tissue ' + compartment + ' · ' + r.afterMin + ' min into the drive',
    );
  }
  assert.match(text, /Peak sampled tissue GF · -/);
  assert.match(text, /negative tissue GF means inert gas pressure/);
  const extreme = data.result.comparisons[0];
  extreme.worst.marginBar = -1.2e-13;
  extreme.maxGF = 1.25;
  const tiny = cli.human(data);
  assert.match(tiny, /Minimum sampled margin · -1.2e-13 bar/);
  assert.match(tiny, /Peak sampled tissue GF · 125%/);
});
test('terminal study distinguishes the comparison instant, a limit and a withheld result', () => {
  const ndl = cli.example('ndl');
  const boundary = invoke('ndl', ndl);
  assert.match(boundary, /Last whole minute that passed · 38 min/);
  assert.match(boundary, /First failed ascent start · 39 min/);
  assert.match(boundary, /2 min after ascent began · at the surface/);
  assert.match(boundary, /Tissue 4 · margin -/);
  const capped = invoke('ndl', { ...ndl, capMin: 20 });
  assert.match(capped, /Tested through 20 min\. The no-stop boundary remains unknown/);
  assert.doesNotMatch(capped, /First failed|Tissue/);
  const arrival = invoke('ndl', {
    ...ndl,
    depthM: 44,
    downMMin: 3,
    upMMin: 15,
    stationBar: 0.8,
    density: 1025,
    gfLow: 10,
    gfHigh: 10,
    mix: { o2: 21, he: 35 },
  });
  assert.match(arrival, /No whole minute passed/);
  assert.match(arrival, /14.66667 min · on arrival/);
  const plan = invoke('plan', cli.example('plan'));
  assert.match(plan, /1 leg · tolerance 1e-8 bar/);
  assert.match(plan, /Minimum sampled ascent margin · \+/);
  const stops = invoke('plan', { ...cli.example('plan'), depthM: 35, bottomMin: 40 });
  assert.match(stops, /Model stops in this simulation/);
  assert.match(stops, /GF settings 30% \/ 85%/);
  assert.match(stops, /Air · GF 30%/);
  const faulty = { ...case38, note: 'HIDDEN_TEXT' };
  const failure = invoke('plan', faulty, true, 1);
  assert.match(failure, /^No result/);
  assert.match(failure, /Observed exceedance · .* min from the start of descent/);
  assert.match(failure, /Tissue 1 · margin -/);
  assert.doesNotMatch(failure, /HIDDEN_TEXT|Model stops in/);
  const error = invoke('plan', faulty, false, 1);
  assert.equal(error.code, 'interval-crossing');
  assert.deepEqual(Object.keys(error).sort(), ['code', 'error', 'ok']);
  const incomplete = require('../tools/study-text.cjs').failureText(
    { code: 'interval-unresolved', error: 'The check could not finish.' },
    {},
  );
  assert.doesNotMatch(incomplete, /Observed|Tissue|passed/);
});

// DS-F45. Neither a time cutoff nor a phase-name filter identifies all return samples.
function residualHistory() {
  const q = { ...cli.example('plan'), stationBar: 0.8, depthM: 30, bottomMin: 25 };
  const history = M.advance(P.plan(q).final, q.stationBar, 5, M.rest);
  return { ...q, history, depthM: 12, bottomMin: 10 };
}
test('a descent switch cannot drive the return margin or suppress a repeat profile', () => {
  const q = residualHistory();
  const whole = P.plan(q);
  near(whole.audit.minAscentMarginBar, 0.04803856938185813);
  const input = { ...q, travel: { depthM: 1, o2: 21, he: 0 } };
  const split = P.plan(input);
  for (const plan of [split, invoke('plan', input, false).result]) {
    const t = plan.steps.find((s) => s.phase === 'switch');
    near(M.ceiling(t.state, t.gf).marginBar, -0.2064597565605193);
    near(plan.audit.minAscentMarginBar, whole.audit.minAscentMarginBar);
    assert.equal(plan.audit.coverage.legs, 1);
    assert.deepEqual(plan.stops, whole.stops);
    for (const [i, n] of plan.final.nitrogenBar.entries()) near(n, whole.final.nitrogenBar[i]);
    near(plan.audit.minPpO2Ata, whole.audit.minPpO2Ata);
    near(plan.audit.maxPpO2Ata, whole.audit.maxPpO2Ata);
    for (const stepSec of [1, 3, 119])
      near(P.replay(plan, stepSec).minAscentMarginBar, whole.audit.minAscentMarginBar);
  }
  assert.match(invoke('plan', input), /Minimum sampled ascent margin · \+0.04803857 bar/);
  const different = P.plan({ ...q, travel: { depthM: 1, o2: 19, he: 0 } });
  near(different.audit.minPpO2Ata, (0.8 * 0.19) / 1.01325);
  assert.ok(different.warnings.some((s) => s.includes('0.16 ATA')));
  assert.notEqual(different.final.nitrogenBar[0], whole.final.nitrogenBar[0]);
});
test('adjacent level and departure share a clock, while a later departure must leave early returns in view', () => {
  const q = residualHistory();
  const shallow = P.plan({ ...q, depthM: 1, bottomMin: 0.15 });
  const [before, after] = shallow.steps.slice(2, 4);
  assert.equal(before.timeMin, after.timeMin);
  near(M.ceiling(before.state, before.gf).marginBar, -0.2047643531);
  near(M.ceiling(after.state, after.gf).marginBar, 0.17389084);
  near(shallow.audit.minAscentMarginBar, 0.0768330766);
  const constant = P.plan({ ...q, gfLow: q.gfHigh });
  assert.equal(
    constant.steps.some((s) => s.phase === 'departure'),
    false,
  );
  near(constant.audit.minAscentMarginBar, 0.04803856938185813);
  const nested = P.plan({
    ...q,
    history: 'equilibrium',
    depthM: 17,
    bottomMin: 2,
    levels: [{ depthM: 10, holdMin: 2 }],
  });
  assert.equal(nested.steps.find((s) => s.phase === 'departure').timeMin, 4.7);
  assert.equal(nested.audit.coverage.legs, 3);
  for (const phase of ['ascent', 'level']) {
    // Deliberately alter one replay input to make this early phase control the minimum.
    const steps = structuredClone(nested.steps);
    const row = steps.find((s, i) => i > 2 && s.phase === phase);
    row.state.nitrogenBar[0] = 4;
    const replay = P.replay({ ...nested, steps }, 120);
    const observed = replay.points.find((s) => s.timeMin === row.timeMin && s.phase === phase);
    assert.ok(observed.marginBar < 0);
    near(replay.minAscentMarginBar, observed.marginBar);
  }
});
