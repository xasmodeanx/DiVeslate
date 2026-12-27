// DS-REQ-021/030/060-065/070. Shared, stateless study calculations. See docs/MODEL.md.
// Canonical inputs use metres, minutes, bar absolute (except cylinder gauges), L, kg/m³ and Celsius.
// Gas fractions and gradient factors enter as percentages, ppO₂ as ATA. No automatic clinical limits.
const DiveTools = ((gas, profile, estimates, model, planning) => {
  'use strict';
  const { bounded, reject, water, fractions } = model;
  const { atm } = gas;
  const { kgPerLb } = estimates;
  const { psiBar, cubicFoot } = profile;
  const footM = 0.3048;
  const densityAt = (bar, temperatureC, f) => {
    const gramsMol = 31.998 * f.o2 + 4.002602 * f.he + 28.0134 * f.n2;
    return (bar * 100 * gramsMol) / (8.31446261815324 * (temperatureC + 273.15));
  };
  /** Use the same environmental pressure convention across all classroom demonstrations and tools. */
  function pressure(input) {
    const site = water(input);
    const depth = bounded(input.depthM, 0, 150, 'Depth must be 0–150 m (0–492 ft).', 'depthM');
    const ambientBar = site.pressure(depth);
    return {
      ambientBar,
      ambientAta: ambientBar / atm,
      gaugeBar: ambientBar - site.stationBar,
      ratio: ambientBar / site.stationBar,
      barPerM: site.barPerM,
    };
  }
  /** Depth is not negative when the entire water column exceeds a selected oxygen target. Suppress that result. */
  function oxygen(input) {
    const site = water(input);
    const p = pressure(input);
    const f = fractions(input.mix);
    const ceilingAta = bounded(
      input.limitAta,
      0.1,
      1.6,
      'Use an oxygen comparison limit from 0.10 to 1.60 ATA.',
      'limitAta',
    );
    const limitBar = ceilingAta * atm;
    const pp = gas.pressure(input.depthM, input.stationBar, f.o2, input.density);
    const relation = (value) => gas.comparePressure(value, limitBar);
    const atSurface = relation(input.stationBar * f.o2);
    const mod = atSurface === 0 ? 0 : site.depth(limitBar / f.o2);
    const modStatus =
      atSurface > 0 ? 'surface' : relation(site.pressure(150) * f.o2) < 0 ? 'outside' : 'within';
    function floorDepth(scale) {
      if (modStatus !== 'within') return null;
      const candidate = Math.min(Math.floor(150 / scale), Math.ceil(mod / scale));
      const point = gas.pressure(candidate * scale, input.stationBar, f.o2, input.density);
      return relation(point.oxygenBar) <= 0 ? candidate : candidate - 1;
    }
    const possible = relation(p.ambientBar) === 0 ? 100 : (limitBar / p.ambientBar) * 100;
    const high = Math.min(100, Math.ceil(possible));
    const whole = relation(p.ambientBar * (high / 100)) <= 0 ? high : high - 1;
    return {
      ...p,
      oxygenBar: pp.oxygenBar,
      oxygenAta: pp.oxygenAta,
      aboveLimit: relation(pp.oxygenBar) > 0,
      atLimit: relation(pp.oxygenBar) === 0,
      minPpO2Ata: gas.oxygenAt(input.stationBar, f.o2).oxygenAta,
      modStatus,
      modM: modStatus === 'surface' ? null : mod,
      modFloorM: floorDepth(1),
      modFloorFt: floorDepth(footM),
      fractionAtTargetPct: possible,
      wholeO2Percent: whole >= 21 ? whole : null,
    };
  }
  /** Same-site equivalent air depths under N2-only or N2+O2 narcotic assumptions. Allow no underwater equivalent. */
  function breathing(input) {
    const site = water(input);
    const p = pressure(input);
    const f = fractions(input.mix);
    const t = bounded(
      input.temperatureC,
      -2,
      45,
      'Set a gas temperature between −2 and 45 °C.',
      'temperatureC',
    );
    const equivalent = (ratio) => {
      const m = site.depth(p.ambientBar * ratio);
      return m < 0 ? null : m;
    };
    return {
      ...p,
      oxygenAta: gas.oxygenAt(p.ambientBar, f.o2).oxygenAta,
      surfaceOxygenAta: gas.oxygenAt(input.stationBar, f.o2).oxygenAta,
      nitrogenAta: p.ambientAta * f.n2,
      heliumAta: p.ambientAta * f.he,
      eadM: equivalent(f.n2 / 0.79),
      endBothM: equivalent(1 - f.he),
      endNitrogenM: equivalent(f.n2 / 0.79),
      densityGL: densityAt(p.ambientBar, t, f),
      airGL: densityAt(p.ambientBar, t, { o2: 0.21, n2: 0.79, he: 0 }),
    };
  }
  /** Pressure SAC and respiratory minute volume referenced to one standard atmosphere. */
  function consumption(input) {
    water(input);
    const result = estimates.sac(input);
    return {
      ...result,
      ambientBar: pressure(input).ambientBar,
      usedL: profile.capacity(input.tank) * (input.startBar - input.endBar),
    };
  }
  /** AL80 source-table ranges. Preserve the earlier suit variants while marking unreferenced allowances. */
  function weight({ bodyLb, suit, waterType, tankType }) {
    if (tankType !== 'al80')
      reject('The starting table requires one AL80. Use a supervised check with the actual kit.');
    if (!['fresh', 'salt'].includes(waterType)) reject('Choose fresh water or salt water.');
    const { lowLb, highLb } = estimates.ballast(bodyLb, suit);
    const pounds = Math.round(bodyLb);
    let additional = 0;
    if (waterType === 'salt') {
      if (pounds < 100 || pounds > 217)
        reject(
          'The saltwater correction covers 100–217 lb. Use an in-water check outside this range.',
          'bodyLb',
        );
      additional = pounds <= 125 ? 4 : pounds <= 155 ? 5 : pounds <= 186 ? 6 : 7;
    }
    return {
      baseLowLb: lowLb,
      baseHighLb: highLb,
      additionalLb: additional,
      lowLb: lowLb + additional,
      highLb: highLb + additional,
      lowKg: (lowLb + additional) * kgPerLb,
      highKg: (highLb + additional) * kgPerLb,
      sourceTable: !['light', 'wet6'].includes(suit),
      tableWeightLb: pounds,
    };
  }
  /** Compare measured kit to a different water density at unchanged total displacement. */
  function lift({ fromDensity, toDensity, displacedL }) {
    const a = bounded(fromDensity, 990, 1040, 'Check the original water density.', 'fromDensity');
    const b = bounded(toDensity, 990, 1040, 'Check the other water density.', 'toDensity');
    const v = bounded(displacedL, 0.1, 500, 'Use a displacement from 0.1 to 500 L.', 'displacedL');
    return {
      fromKg: (a * v) / 1000,
      toKg: (b * v) / 1000,
      changeKg: ((b - a) * v) / 1000,
      changeN: (((b - a) * v) / 1000) * gas.gravity,
    };
  }
  /** One sealed ideal gas sample between two absolute pressures and temperatures. */
  function bubble({ volumeL, fromBar, toBar, fromC, toC }) {
    bounded(volumeL, 0.001, 1000, 'Use 0.001 to 1,000 L.', 'volumeL');
    bounded(fromBar, 0.4, 25, 'Check the initial absolute pressure.', 'fromBar');
    bounded(toBar, 0.4, 25, 'Check the final absolute pressure.', 'toBar');
    bounded(fromC, -30, 100, 'Check the starting temperature.', 'fromC');
    bounded(toC, -30, 100, 'Check the final temperature.', 'toC');
    const ratio = ((fromBar / toBar) * (toC + 273.15)) / (fromC + 273.15);
    return {
      ratio,
      finalL: volumeL * ratio,
      radiusRatio: Math.cbrt(ratio),
      fixedVolumeBar: (fromBar * (toC + 273.15)) / (fromC + 273.15),
    };
  }
  /** Illustrate a constant-depth uptake curve for one of the actual ZH-L16C compartments. */
  function uptake(input) {
    const index = bounded(input.compartment, 1, 16, 'Choose a compartment from 1 to 16.', 'compartment');
    if (!Number.isInteger(index)) reject('Use a whole compartment number.', 'compartment');
    const p = pressure(input);
    const minutes = bounded(input.minutes, 0, 1440, 'Use 0 to 1,440 min.', 'minutes');
    const target = (p.ambientBar - model.vaporBar) * fractions(input.mix).n2;
    const start = model.equilibrium(input.stationBar);
    // A horizontal step uses the original tension at the new pressure. This is a classroom abstraction.
    const state = { ...start, ambientBar: p.ambientBar };
    const end = model.advance(state, p.ambientBar, minutes, input.mix);
    return {
      initialBar: start.nitrogenBar[index - 1],
      finalBar: end.nitrogenBar[index - 1],
      targetBar: target,
    };
  }
  /** Ideal free gas left above a chosen gauge marker. No ascent, stop or shared-gas allowance is implicit. */
  function cylinder(input) {
    pressure(input);
    const start = bounded(input.startBar, 0, 420, 'Check cylinder fill pressure.', 'startBar');
    const reserve = bounded(input.markerBar, 0, 420, 'Check the pressure marker.', 'markerBar');
    if (reserve >= start)
      reject('Choose a pressure marker below the starting pressure.', 'markerBar', 'startBar');
    const rmv = bounded(input.rmvLMin, 1, 150, 'Use 1–150 L/min per diver.', 'rmvLMin');
    const factor = profile.capacity(input.tank);
    const availableL = (start - reserve) * factor;
    const usageLMin = gas.volume(input.depthM, input.depthM, 1, input.stationBar, rmv, input.density);
    return {
      availableL,
      usageLMin,
      minutes: availableL / usageLMin,
      barMin: usageLMin / factor,
      capacityLBar: factor,
      aboveRating: input.tank.ratedPsi !== undefined && start > input.tank.ratedPsi * psiBar + 1e-8,
    };
  }
  /** Segment volume for a chosen response, shared ascent and optional pause. No decompression calculation. */
  function reserve(input) {
    const site = water(input);
    const group = bounded(input.divers, 1, 6, 'Use one to six divers sharing the supply.', 'divers');
    if (!Number.isInteger(group)) reject('Enter a whole number of divers.', 'divers');
    const rmv = bounded(input.rmvLMin, 1, 150, 'Use 1–150 L/min per diver.', 'rmvLMin');
    const response = bounded(
      input.responseMin,
      0,
      30,
      'Use a response time from 0 to 30 minutes.',
      'responseMin',
    );
    const depth = bounded(input.depthM, 1, 120, 'Enter a depth from 1 to 120 m.', 'depthM');
    const up = bounded(
      input.upMMin,
      1,
      20,
      'Enter a comparison ascent rate from 1 to 20 m/min.',
      'upMMin',
    );
    const stop = bounded(
      input.pauseM,
      0,
      depth,
      'Enter a pause depth between the surface and the bottom.',
      'pauseM',
      'depthM',
    );
    const pause = bounded(
      input.pauseMin,
      0,
      60,
      'Use a pause duration from 0 to 60 minutes.',
      'pauseMin',
    );
    if (pause > 0 && stop === 0) reject('Enter a depth for the underwater pause.', 'pauseM');
    const leg = (a, b, t) => gas.volume(a, b, t, site.stationBar, rmv * group, site.density);
    const responseL = leg(depth, depth, response);
    const ascentL = leg(depth, stop, (depth - stop) / up) + leg(stop, 0, stop / up);
    const pauseL = leg(stop, stop, pause);
    const totalL = ascentL + responseL + pauseL;
    return {
      responseL,
      ascentL,
      pauseL,
      totalL,
      dropBar: totalL / profile.capacity(input.tank),
      minutes: response + depth / up + pause,
    };
  }
  /** Weather-free comparison and pressure ratio. The station input remains explicit for every other calculation. */
  function altitude({ elevationM, depthM, density }) {
    const estimateBar = model.atmosphere(elevationM);
    const site = water({ stationBar: atm, density });
    const value = bounded(depthM, 0, 120, 'Use a depth from 0 to 120 m.', 'depthM');
    const ratio = (estimateBar + site.barPerM * value) / estimateBar;
    return {
      estimateBar,
      ratio,
      seaLevelEquivalentM: site.depth(ratio * atm),
      ambientBar: estimateBar * ratio,
    };
  }
  // Older schedule readers cannot attest to the whole leg. Keep other calculators usable.
  const checked = (method) => (input) => {
    if (planning?.intervalVersion !== 1)
      reject('The interval check is unavailable. Reload this edition before studying a profile.');
    return planning[method](input);
  };
  const handlers = Object.freeze({
    pressure,
    oxygen,
    breathing,
    consumption,
    weight,
    lift,
    bubble,
    uptake,
    cylinder,
    reserve,
    altitude,
    ndl: checked('noStop'),
    plan: checked('plan'),
  });
  return Object.freeze({
    ...handlers,
    handlers,
    psiBar,
    kgPerLb,
    cubicFoot,
    footM,
    atm,
    comparePressure: gas.comparePressure,
  });
})(
  typeof module !== 'undefined' ? require('./gas.js') : GasExample,
  typeof module !== 'undefined' ? require('./profile.js') : DiveProfile,
  typeof module !== 'undefined' ? require('./estimates.js') : QuickEstimates,
  typeof module !== 'undefined' ? require('./exposure.js') : DiveExposure,
  typeof module !== 'undefined'
    ? require('./planning.js')
    : typeof DivePlanning === 'undefined'
      ? null
      : DivePlanning,
);
if (typeof module !== 'undefined') module.exports = DiveTools;
