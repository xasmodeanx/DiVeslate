// DS-REQ-021/070/071/072. ZH-L16C, 4.0/1.51 minute T1 pair. Educational pressure model.
// Coefficient reference and independent comparator: DecoTengu 0.14.1 model.ZH_L16C_GF.
// All depths in metres. Station, ambient and tissue pressures in bar absolute. Durations in minutes.
const DiveExposure = ((gas, n2) => {
  'use strict';
  const vaporBar = n2.vapour;
  const rest = Object.freeze({ o2: 20.98, he: 0 });
  const nitrogenFraction = 0.7902;
  const helium = Object.freeze({
    halves: Object.freeze([
      1.51, 3.02, 4.72, 6.99, 10.21, 14.48, 20.53, 29.11, 41.2, 55.19, 70.69, 90.34, 115.29, 147.42,
      188.24, 240.03,
    ]),
    a: Object.freeze([
      1.7424, 1.383, 1.1919, 1.0458, 0.922, 0.8205, 0.7305, 0.6502, 0.595, 0.5545, 0.5333, 0.5189, 0.5181,
      0.5176, 0.5172, 0.5119,
    ]),
    b: Object.freeze([
      0.4245, 0.5747, 0.6527, 0.7223, 0.7582, 0.7957, 0.8279, 0.8553, 0.8757, 0.8903, 0.8997, 0.9073,
      0.9122, 0.9171, 0.9217, 0.9267,
    ]),
  });
  const rates = (table) => table.halves.map((t) => Math.LN2 / t);
  const nRates = rates(n2),
    hRates = rates(helium);
  // Optional field names identify the inputs that failed in this rule. A caller
  // can highlight them without copying limits or parsing a translated message.
  const reject = (message, ...fields) => {
    throw Object.assign(RangeError(message), { fields });
  };
  const bounded = (n, min, max, message, ...fields) => {
    if (!Number.isFinite(n) || n < min || n > max)
      throw Object.assign(RangeError(message), { fields, min, max });
    return n;
  };
  const positivePressure = (p) => bounded(p, 0.4, 20, 'Use absolute pressure within the model range.');
  const trueState = new WeakSet();
  const frozen = (ambientBar, nitrogenBar, heliumBar) => {
    const state = Object.freeze({
      ambientBar,
      nitrogenBar: Object.freeze(nitrogenBar),
      heliumBar: Object.freeze(heliumBar),
    });
    trueState.add(state);
    return state;
  };
  /** A transported state always supplies both gases and its pressure. A missing sample is never a zero. */
  function validate(state) {
    if (trueState.has(state)) return state;
    const valid = (a) =>
      Array.isArray(a) &&
      a.length === 16 &&
      Array.from(a).every((n) => Number.isFinite(n) && n >= 0 && n <= 20);
    if (!valid(state?.nitrogenBar) || !valid(state.heliumBar))
      reject('Supply all 16 nitrogen and 16 helium tensions.');
    return frozen(positivePressure(state.ambientBar), state.nitrogenBar.slice(), state.heliumBar.slice());
  }
  /** Explicit equilibrium on surface air. No history or acclimatization is inferred. */
  function equilibrium(stationBar) {
    bounded(stationBar, 0.4, 1.1, 'Supply local absolute surface pressure in bar.', 'stationBar');
    return airEquilibrium(stationBar);
  }
  /** Ideal infinite air exposure at a chosen pressure for the classroom step experiment. */
  function airEquilibrium(ambientBar) {
    positivePressure(ambientBar);
    return frozen(
      ambientBar,
      Array(16).fill((ambientBar - vaporBar) * nitrogenFraction),
      Array(16).fill(0),
    );
  }
  /** Convert analysed O2 and He percentages to fractions. The remaining gas is treated as N2. */
  function fractions(mix) {
    const o2 = bounded(mix?.o2, 1, 100, 'Check the oxygen percentage (1–100%).', 'o2');
    const he = bounded(mix?.he, 0, 99, 'Check the helium percentage (0–99%).', 'he');
    if (o2 + he > 100) reject('Oxygen and helium together cannot exceed 100%.', 'o2', 'he');
    return { o2: o2 / 100, he: he / 100, n2: Math.max(0, 100 - o2 - he) / 100 };
  }
  /** Time evolution for a linear absolute pressure ramp at constant composition using the shared Schreiner equation. */
  function advance(input, toBar, minutes, mix) {
    const from = validate(input);
    positivePressure(toBar);
    bounded(minutes, 0, 43200, 'Duration must be 0 to 43,200 minutes.', 'minutes');
    const f = fractions(mix);
    if (minutes === 0) {
      if (from.ambientBar !== toBar) reject('A pressure change needs elapsed time.');
      return from;
    }
    const rate = (toBar - from.ambientBar) / minutes;
    const body = from.ambientBar - vaporBar;
    const update = (values, ratio, k) =>
      values.map((p, i) => {
        const result = n2.load(p, body * ratio, rate * ratio, minutes, k[i]);
        return Math.max(0, bounded(result, -1e-10, 20, 'Tension outside the model range.'));
      });
    return frozen(toBar, update(from.nitrogenBar, f.n2, nRates), update(from.heliumBar, f.he, hRates));
  }
  /** Mix the two gas coefficients by tissue partial pressure, never by breathing fraction. */
  function tissue(state, i, gf) {
    const n = state.nitrogenBar[i],
      h = state.heliumBar[i],
      sum = n + h;
    const a = sum ? (n * n2.a[i] + h * helium.a[i]) / sum : n2.a[i];
    const b = sum ? (n * n2.b[i] + h * helium.b[i]) / sum : n2.b[i];
    const requiredBar = n2.requiredPressure(sum, gf, a, b);
    const allowance = a + state.ambientBar * (1 / b - 1);
    return {
      compartment: i + 1,
      nitrogenBar: n,
      heliumBar: h,
      totalBar: sum,
      requiredBar,
      gf: (sum - state.ambientBar) / allowance,
      marginBar: state.ambientBar - requiredBar,
    };
  }
  /** Find the controlling compartment. Keep signed margins in pressure space, including above the surface. */
  function ceiling(input, gf, details = false) {
    const state = validate(input);
    bounded(gf, 0, 1, 'Gradient factor must be a fraction between zero and one.');
    let lead, highest;
    const tissues = [];
    for (let i = 0; i < 16; i++) {
      const c = tissue(state, i, gf);
      if (details) tissues.push(c);
      if (!lead || c.requiredBar > lead.requiredBar) lead = c;
      if (!highest || c.gf > highest.gf) highest = c;
    }
    return {
      gf,
      requiredBar: lead.requiredBar,
      marginBar: lead.marginBar,
      compartment: lead.compartment,
      maxGF: highest.gf,
      gfCompartment: highest.compartment,
      ...(details ? { tissues } : {}),
    };
  }
  /** Check reference pressure and density before translating an exposure to depth. */
  function water({ stationBar, density }) {
    bounded(
      stationBar,
      0.65,
      1.1,
      'Enter local station pressure from 0.65 to 1.1 bar absolute.',
      'stationBar',
    );
    bounded(density, 990, 1040, 'Water density must be 990–1,040 kg/m³.', 'density');
    const barPerM = gas.gradient(density);
    const pressure = (m) =>
      gas.pressure(bounded(m, 0, 150, 'Depth must be from 0 to 150 m.'), stationBar, 0, density)
        .ambientBar;
    const depth = (p) => gas.depthAt(p, stationBar, density);
    return Object.freeze({ stationBar, density, barPerM, pressure, depth });
  }
  /** ISA troposphere. Elevation in m, ideal stationary pressure in bar. Weather is unavailable. */
  function atmosphere(elevationM) {
    bounded(elevationM, -450, 6000, 'Use an elevation from −450 to 6,000 m.', 'elevationM');
    return gas.atm * Math.pow(1 - (0.0065 * elevationM) / 288.15, 5.25588);
  }
  return Object.freeze({
    helium,
    vaporBar,
    nitrogenFraction,
    rest,
    equilibrium,
    airEquilibrium,
    advance,
    ceiling,
    validate,
    water,
    atmosphere,
    bounded,
    reject,
    fractions,
    atm: gas.atm,
  });
})(
  typeof module !== 'undefined' ? require('./gas.js') : GasExample,
  typeof module !== 'undefined' ? require('./nitrogen.js') : Nitrogen,
);
if (typeof module !== 'undefined') module.exports = DiveExposure;
