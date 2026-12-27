// DS-REQ-021/030/034. Ideal classroom examples. None of the inputs are safety limits.
const test = require('node:test');
const assert = require('node:assert/strict');
const O = require('../web/core/optics.js');
const B = require('../web/core/trim.js')(require('../planners/shared/src/gas.js').gravity);

function near(actual, expected, tolerance = 1e-9) {
  assert.ok(
    Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    actual + ' ≈ ' + expected,
  );
}

test('a submerged viewer sees the horizon at a constant angle even as the surface circle grows', () => {
  // A 3–4–√7 triangle gives sin(theta) = 3/4 and tan(theta) = 3/√7.
  near(O.criticalDeg, 48.590377890729144);
  const at2 = O.windowAt(2, 40.5053503274186);
  near(at2.skyDeg, 60);
  near(at2.widthDeg, 97.18075578145829);
  near(at2.radiusM, 6 / Math.sqrt(7));
  const at4 = O.windowAt(4, 40.5053503274186);
  near(at4.radiusM, 2 * at2.radiusM);
  near(at4.widthDeg, at2.widthDeg);
  near(at4.surfaceXM, 2 * at2.surfaceXM);
  assert.equal(O.windowAt(1, 0).skyDeg, 0);
});

test('the horizon, sky and total reflection remain distinct before any label rounding', () => {
  const edge = O.windowAt(1, O.criticalDeg);
  assert.equal(edge.kind, 'horizon');
  near(edge.skyDeg, 90);
  near(edge.radiusM, edge.surfaceXM);
  for (const delta of [1e-6, 0.0001, 0.1, 2]) {
    const sky = O.windowAt(1, O.criticalDeg - delta);
    assert.equal(sky.kind, 'sky');
    assert.ok(sky.skyDeg < 90 && sky.surfaceXM < sky.radiusM);
    const reflection = O.windowAt(1, O.criticalDeg + delta);
    assert.equal(reflection.kind, 'reflection');
    assert.equal(reflection.skyDeg, null);
    assert.ok(reflection.surfaceXM > reflection.radiusM);
    near(reflection.mirrorDeg, O.criticalDeg + delta);
  }
});

test('a shell stays put while the refracted sight line crosses its vertical at another depth', () => {
  // At 30° underwater the sine in air is 2/3, so tan(theta_air) = 2/√5.
  const view = O.shellAt(4, 30);
  near(view.depthM, 4);
  near(view.airDeg, 41.810314895778596);
  near(view.axisM, 2 * Math.sqrt(5 / 3));
  near(view.surfaceXM, 4 / Math.sqrt(3));
  near(view.normalM, 3);
  near(O.shellAt(4, 0).axisM, 3);
  near(O.shellAt(4, 1e-7).axisM, 3);
  for (let angle = 0; angle <= 45; angle++) {
    const v = O.shellAt(4, angle);
    assert.ok(v.axisM > 0 && v.axisM <= v.normalM && v.normalM < v.depthM);
    near(O.windowAt(4, angle).skyDeg, v.airDeg);
    if (angle) assert.ok(v.axisM < O.shellAt(4, angle - 1).axisM);
  }
  assert.throws(() => O.shellAt(4, O.criticalDeg), RangeError);
  assert.throws(() => O.shellAt(4, 52), RangeError);
});

test('the target uses both water paths and an independent reference for each wavelength', () => {
  // NASA corrected Table 1.1. 650 / 550 / 450 nm. No spreading or scattering.
  assert.deepEqual(O.lightPath(0, 0).fraction, [1, 1, 1]);
  const reference = [0.1826835240527346, 0.7538966419593208, 0.9549464627695462];
  for (const [incoming, outgoing] of [
    [3, 2],
    [2, 3],
    [0, 5],
  ]) {
    const light = O.lightPath(incoming, outgoing);
    near(light.totalM, 5);
    light.fraction.forEach((result, i) => near(result, reference[i]));
  }
  for (let leg = 1; leg <= 25; leg++) {
    const one = O.lightPath(leg, 0).fraction;
    const two = O.lightPath(leg, leg).fraction;
    assert.ok(two[0] > 0 && two[0] < two[1] && two[1] < two[2] && two[2] < 1);
    for (let i = 0; i < 3; i++) near(two[i], one[i] ** 2);
  }
});

test('the same ballast changes pitch and torque without changing total mass or net lift', () => {
  // A 2 kg slider in a 10 kg rig. Gravity centre starts 8 cm below buoyancy centre.
  const onAxis = B.carrier(0);
  near(onAxis.pitchDeg, 0);
  near(onAxis.torqueNm, 0);
  for (const sign of [1, -1]) {
    const v = B.carrier(sign * 0.1);
    near(v.liftN, 98.0665);
    near(v.weightN, onAxis.weightN);
    near(v.offsetM, sign * 0.02);
    near(v.torqueNm, -sign * 1.96133);
    near(v.pitchDeg, -sign * 14.036243467926479);
  }
  for (let cm = -30; cm <= 30; cm++) {
    const state = B.carrier(cm / 100);
    near(state.liftN - state.weightN, 0);
    const t = (state.pitchDeg * Math.PI) / 180;
    near(state.offsetM * Math.cos(t) + state.gapM * Math.sin(t), 0);
    assert.ok(state.offsetM * Math.sin(t) - state.gapM * Math.cos(t) < 0);
  }
});

test('invalid controls never produce plausible measurements', () => {
  for (const value of [NaN, Infinity, -Infinity, undefined, null, '', '2']) {
    for (const fn of [O.shellAt, O.windowAt, O.lightPath]) {
      assert.throws(() => fn(value, 1), RangeError);
      assert.throws(() => fn(1, value), RangeError);
    }
    assert.throws(() => B.carrier(value), RangeError);
  }
  for (const fn of [O.windowAt, O.shellAt]) {
    assert.throws(() => fn(0, 0), RangeError);
    assert.throws(() => fn(1, -1), RangeError);
    assert.throws(() => fn(1, 90), RangeError);
  }
  assert.throws(() => O.lightPath(-1, 1), RangeError);
  assert.throws(() => O.lightPath(1, -1), RangeError);
  assert.throws(() => B.carrier(-0.301), RangeError);
  assert.throws(() => B.carrier(0.301), RangeError);
});

test('damping settles the carrier under the centre of buoyancy without crossing the balance point', () => {
  for (const travel of [-0.3, -0.04, 0, 0.1, 0.3]) {
    const state = B.carrier(travel);
    const target = (state.pitchDeg * Math.PI) / 180;
    let angle = 0,
      rate = 0;
    for (let i = 0; i < 100; i++) {
      const next = B.motion(state, angle, rate, 0.1);
      assert.ok(Math.abs(target - next.angle) <= Math.abs(target - angle) + 1e-10);
      assert.ok(Math.abs(next.angle) <= Math.abs(target) + 1e-10);
      angle = next.angle;
      rate = next.rate;
    }
    near(angle, target, 1e-6);
    near(rate, 0, 1e-6);
  }
});
