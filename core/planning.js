// DS-REQ-021/070/071. Open-circuit ZH-L16C schedule experiments. Never an operational plan.
// Reference policy, model constants, validation limits and examples are in docs/MODEL.md.
const DivePlanning = ((model, n2, gas, intervals) => {
  'use strict';
  const { bounded, reject, advance, ceiling, water, fractions } = model;
  const epsilon = 1e-9;
  const comparisonDensity = 0.09985 / gas.gradient(1);
  const warning = 'Model study only. No dive, ascent or travel clearance.';
  const noMatch = (a, b) => Math.abs(a - b) > epsilon;
  function readableMix(m) {
    if (m.he) return 'Tx ' + m.o2 + '/' + m.he;
    if (m.o2 < 21) return m.o2 + '% O₂ / ' + Number((100 - m.o2).toPrecision(15)) + '% N₂';
    if (m.o2 === 21) return 'Air';
    return m.o2 === 100 ? 'Oxygen' : 'EAN' + m.o2;
  }
  function mixOf(mix) {
    fractions(mix);
    return Object.freeze({ o2: mix.o2, he: mix.he });
  }
  /** Reject unknown starting history and implicit pressure resets between dives. */
  function starting(history, stationBar) {
    if (history === 'equilibrium') return model.equilibrium(stationBar);
    if (!history) reject('Choose an explicit equilibrium start or supply previous tissue pressures.');
    const input = model.validate(history);
    if (noMatch(input.ambientBar, stationBar))
      reject('The preceding exposure must end at this surface pressure.');
    return input;
  }
  /** Create a checked, immutable plan context. GF settings and gas contents are entered in percent. */
  function context(params) {
    if (!params || typeof params !== 'object') reject('Enter a profile.');
    const site = water(params);
    const start = starting(params.history, site.stationBar);
    const depth = bounded(params.depthM, 1, 120, 'Use a bottom depth from 1 to 120 m.', 'depthM');
    const down = bounded(params.downMMin, 1, 40, 'Descent rate must be 1–40 m/min.', 'downMMin');
    const up = bounded(params.upMMin, 1, 20, 'Ascent rate must be 1–20 m/min.', 'upMMin');
    const high = bounded(params.gfHigh, 1, 100, 'Enter GF high from 1 to 100%.', 'gfHigh') / 100;
    const low =
      bounded(
        params.gfLow,
        1,
        params.gfHigh,
        'GF low must be positive and no higher than GF high.',
        'gfLow',
      ) / 100;
    const mix = mixOf(params.mix);
    const descentMin = depth / down;
    const bottomBar = site.pressure(depth);
    if (ceiling(start, high).marginBar < -epsilon)
      reject('The initial state already crosses the surface model limit.');
    return { site, start, depth, down, up, high, low, mix, descentMin, bottomBar };
  }
  const intervalToleranceBar = 1e-8;
  function checks() {
    if (intervals?.version !== 1 || typeof intervals.session !== 'function')
      reject('The interval check is unavailable. Reload this edition before studying a profile.');
    return intervals.session();
  }
  function failure(result, phase, start = 0) {
    const issue = result.status === 'crossing';
    const name =
      phase === 'level'
        ? 'level hold'
        : phase === 'stop'
          ? 'stop'
          : phase === 'switch'
            ? 'gas change'
            : 'ascent';
    const activity = start > 0 ? ' starting at ' + Number(start.toFixed(2)) + ' min' : '';
    const text = issue
      ? 'The profile crossed the model ceiling during the ' +
        name +
        activity +
        '. A plot can miss a crossing between samples. No stop table is available.'
      : 'The model could not resolve the ' + name + activity + '. No result is available.';
    throw Object.assign(RangeError(text), {
      code: issue ? 'interval-crossing' : 'interval-unresolved',
      fields: [],
      phase,
      startMin: start,
      ...(issue
        ? { afterMin: result.afterMin, marginBar: result.marginBar, compartment: result.compartment }
        : {}),
    });
  }

  /** Test one direct ascent at a fixed high GF. A missing bound must not select a stop schedule. */
  function project(state, mix, site, up, gf, review) {
    const fromBar = state.ambientBar;
    const duration = site.depth(fromBar) / up;
    if (duration <= 0) reject('A direct ascent must start below the surface.');
    const final = advance(state, site.stationBar, duration, mix);
    const endpoint = ceiling(final, gf);
    let witness = null;
    if (mix.he === 0 && state.heliumBar.every((p) => p === 0)) {
      const peak = n2.ascent(
        state.nitrogenBar,
        site.stationBar,
        fromBar,
        fractions(mix).n2,
        duration,
        gf,
        0,
      );
      // The analytical check uses allowable-minus-actual tension. Convert that sign
      // test to the same ambient-pressure units and identify the controller at this instant.
      if (peak.bar < 0 || endpoint.marginBar < 0) {
        const afterMin = peak.bar < 0 ? peak.ascentMin : duration;
        const sample =
          afterMin === duration
            ? final
            : advance(
                state,
                fromBar + ((site.stationBar - fromBar) * afterMin) / duration,
                afterMin,
                mix,
              );
        const { compartment, marginBar } = ceiling(sample, gf);
        if (!(marginBar < 0)) failure({ status: 'unresolved' }, 'ascent');
        witness = { compartment, marginBar, afterMin };
      }
    } else {
      const result = review.check({
        from: state,
        toBar: site.stationBar,
        minutes: duration,
        mix,
        startGF: gf,
        endGF: gf,
      });
      if (result.status === 'crossing') {
        const { compartment, marginBar, afterMin } = result;
        witness = { compartment, marginBar, afterMin };
      } else if (result.status !== 'bounded') failure(result, 'ascent');
    }
    return { clears: !witness, final, endpoint, duration, witness };
  }
  function direct(state, mix, site, up, gf) {
    return project(state, mix, site, up, gf, checks());
  }
  /** A limiting compartment is witnessed on ascent. It need not control at the surface. */
  function failedAt(q) {
    return {
      limitingCompartment: q.witness.compartment,
      witness: { ...q.witness, atSurface: q.witness.afterMin === q.duration },
    };
  }
  /** Bound a square profile by the first whole-minute failure. Time starts when descent starts. */
  function noStop(params) {
    if (params?.switches?.length || params?.levels?.length || params?.travel)
      reject('Use one gas and one depth for a no-stop comparison.');
    const { site, start, depth, descentMin, up, high, mix, bottomBar } = context(params);
    const cap = bounded(
      params.capMin === undefined ? 360 : params.capMin,
      1,
      600,
      'Choose a 1–600 minute search bound.',
    );
    if (!Number.isInteger(cap) || cap <= descentMin)
      reject('The whole-minute search bound must follow descent.');
    const base = advance(start, bottomBar, descentMin, mix);
    let last = null;
    const review = checks();
    const test = (t) =>
      project(advance(base, bottomBar, t - descentMin, mix), mix, site, up, high, review);
    const common = {
      intervalVersion: 1,
      descentMin,
      ascentMin: depth / up,
      depthM: depth,
      gfHigh: high * 100,
      warning,
      ppO2Ata: gas.oxygenAt(bottomBar, mix.o2 / 100).oxygenAta,
      surfaceOxygenAta: gas.oxygenAt(site.stationBar, mix.o2 / 100).oxygenAta,
    };
    const first = test(descentMin);
    if (!first.clears)
      return {
        ...common,
        ...failedAt(first),
        status: 'on arrival',
        limitMin: null,
        firstFailMin: descentMin,
      };
    for (let minute = Math.floor(descentMin) + 1; minute <= cap; minute++) {
      const q = test(minute);
      if (!q.clears)
        return {
          ...common,
          status: 'boundary',
          limitMin: last,
          firstFailMin: minute,
          levelMin: last === null ? null : last - descentMin,
          ...failedAt(q),
        };
      last = minute;
    }
    return { ...common, status: 'capped', limitMin: null, throughMin: cap };
  }
  /** Validate switch order. Ascent switches use the stop grid. Travel gas, if specified, is descent-only. */
  function gases(params, c) {
    const switches = params.switches === undefined ? [] : params.switches;
    if (!Array.isArray(switches) || switches.length > 5) reject('Use up to five ascent gas changes.');
    let previous = c.depth;
    const changes = switches.map((entry) => {
      const m = entry?.depthM;
      if (!Number.isInteger(m) || m < 3 || m >= previous || m % 3 !== 0)
        reject(
          'Enter distinct switch depths in descending order at 3 m intervals below the surface and above the last level.',
        );
      previous = m;
      return { depthM: m, mix: mixOf(entry) };
    });
    const travel = params.travel;
    if (travel && (travel.depthM >= c.depth || !Number.isFinite(travel.depthM) || travel.depthM <= 0))
      reject('Set the descent gas change between the surface and the bottom.');
    return { changes, travel: travel ? { depthM: travel.depthM, mix: mixOf(travel) } : null };
  }
  /** Reconstruct any point of a linear leg, including true mixed tissue pressures and the active GF. */
  function interpolate(from, to, ratio) {
    bounded(ratio, 0, 1, 'Use a position inside the selected leg.');
    const lerp = (a, b) => (ratio === 1 ? b : a + (b - a) * ratio);
    const minutes = (to.timeMin - from.timeMin) * ratio;
    const ambientBar = lerp(from.state.ambientBar, to.state.ambientBar);
    const state = ratio === 1 ? to.state : advance(from.state, ambientBar, minutes, to.mix);
    return {
      timeMin: lerp(from.timeMin, to.timeMin),
      depthM: lerp(from.depthM, to.depthM),
      phase: to.phase,
      mix: to.mix,
      state,
      gf: lerp(from.gf, to.gf),
    };
  }
  // Last event before the first return leg. Use event order: a direct
  // departure and its preceding level can have the same clock and different GF.
  function returnBoundary(steps) {
    if (steps[0].phase !== 'start') {
      if (['ascent', 'stop', 'level', 'switch', 'departure'].includes(steps[0].phase)) return 0;
      reject('An isolated replay needs a starting return state.');
    }
    const level = steps.findIndex((s) => s.phase === 'level');
    const start = steps[level + 1]?.phase === 'departure' ? level + 1 : level;
    if (level < 1 || start >= steps.length - 1) reject('Unable to identify the return.');
    return start;
  }

  /** Independent replay of schedule segments at a maximum time step. Report margins without implying safety. */
  function replay(plan, stepSec = 10) {
    bounded(stepSec, 1, 120, 'Choose a sampling interval from 1 to 120 seconds.');
    if (!Array.isArray(plan?.steps) || plan.steps.length < 2) reject('Supply a generated schedule.');
    const site = water(plan);
    const points = [];
    let minMargin = Infinity,
      minBar = Infinity,
      peak = 0;
    const boundary = returnBoundary(plan.steps);
    const emit = (point, returning) => {
      const info = ceiling(point.state, point.gf);
      const ppO2Ata = gas.oxygenAt(point.state.ambientBar, point.mix.o2 / 100).oxygenAta;
      if (returning) minMargin = Math.min(minMargin, info.marginBar);
      minBar = Math.min(minBar, ppO2Ata);
      peak = Math.max(peak, ppO2Ata);
      points.push({
        ...point,
        ppO2Ata,
        lead: info.compartment,
        maxGF: info.maxGF,
        marginBar: info.marginBar,
        ceilingM: Math.max(0, site.depth(info.requiredBar)),
      });
    };
    emit(plan.steps[0], boundary === 0);
    for (let i = 1; i < plan.steps.length; i++) {
      const a = plan.steps[i - 1],
        b = plan.steps[i];
      const n = Math.max(1, Math.ceil((60 * (b.timeMin - a.timeMin)) / stepSec - 1e-7));
      if (points.length + n > 150000) reject('Choose a wider replay interval.');
      for (let j = 1; j <= n; j++) {
        emit(interpolate(a, b, j / n), i > boundary || (i === boundary && j === n));
      }
    }
    return { points, minAscentMarginBar: minMargin, minPpO2Ata: minBar, maxPpO2Ata: peak, stepSec };
  }

  /** Cover the return from the end of the initial bottom hold, even if the
   * first stop precedes any upward transit. Include subsequent level holds
   * and switches. A direct departure changes GF instantly before ascent.
   */
  function audit(steps, review) {
    const first = returnBoundary(steps) + 1;
    let legs = 0;
    for (let i = first; i < steps.length; i++) {
      const a = steps[i - 1],
        b = steps[i];
      if (b.phase === 'departure') continue;
      const result = review.check(
        {
          from: a.state,
          toBar: b.state.ambientBar,
          minutes: b.durationMin,
          mix: b.mix,
          startGF: a.gf,
          endGF: b.gf,
        },
        intervalToleranceBar,
      );
      if (result.status !== 'bounded') failure(result, b.phase, a.timeMin);
      legs++;
    }
    if (!legs) reject('Unable to check the ascent.');
    return { legs, allowanceBar: intervalToleranceBar, version: 1 };
  }

  /** Generate an educational stop table. The rounded grid is 3 m. Each stop occupies at least one minute. */
  function plan(params) {
    const c = context(params);
    const { site, start, down, up, high, low, mix, descentMin } = c;
    const bottomMin = bounded(
      params.bottomMin,
      descentMin,
      480,
      'Enter elapsed bottom time including descent, at most 480 min.',
    );
    if (bottomMin <= descentMin) reject('Elapsed bottom time must be longer than descent.');
    const rmv = bounded(params.rmvLMin, 1, 150, 'Enter breathing volume from 1 to 150 L/min.', 'rmvLMin');
    const last = params.lastStopM === undefined ? 3 : params.lastStopM;
    if (![3, 6].includes(last)) reject('This study supports 3 m or 6 m final stops.');
    const { changes, travel } = gases(params, c);
    const levels = params.levels === undefined ? [] : params.levels;
    if (!Array.isArray(levels) || levels.length > 8) reject('Use no more than eight additional levels.');
    let state = start,
      depth = 0,
      time = 0,
      active = travel?.mix || mix;
    const steps = [],
      stops = [],
      notifications = new Set(),
      volumes = new Map();
    let stopped = 0;
    const notes = () => {
      const ata = gas.oxygenAt(state.ambientBar, active.o2 / 100).oxygenAta;
      if (gas.comparePressure(ata, 0.16) < 0)
        notifications.add(
          'Oxygen falls below the study’s 0.16 ATA screen. Check gas selection and any travel gas.',
        );
      if (gas.comparePressure(ata, 1.6) > 0)
        notifications.add('Oxygen exceeds 1.60 ATA in this profile.');
      else if (gas.comparePressure(ata, 1.4) > 0)
        notifications.add('Oxygen exceeds 1.40 ATA in part of this profile. Check every gas and phase.');
    };
    const record = (phase, gf, minutes, gasL) => {
      notes();
      steps.push({
        phase,
        timeMin: time,
        durationMin: minutes,
        depthM: depth,
        mix: active,
        gf,
        state,
        gasL,
      });
    };
    function move(phase, to, minutes, gf = low) {
      if (minutes <= 0 || minutes > 1440 || time + minutes > 2160)
        reject('This schedule exceeds the study time range.');
      const litres = gas.volume(depth, to, minutes, site.stationBar, rmv, site.density);
      const label = readableMix(active);
      volumes.set(label, (volumes.get(label) || 0) + litres);
      state = advance(state, site.pressure(to), minutes, active);
      time += minutes;
      depth = to;
      record(phase, gf, minutes, litres);
    }
    function change(next, gf) {
      active = next;
      record('switch', gf, 0, 0);
    }
    record('start', low, 0, 0);
    if (travel) {
      move('descent', travel.depthM, travel.depthM / down);
      change(mix, low);
    }
    move('descent', c.depth, (c.depth - depth) / down);
    move('level', depth, bottomMin - time);
    for (const level of levels) {
      if (!Number.isFinite(level?.depthM) || level.depthM >= depth || level.depthM < 1)
        reject('Additional levels must be successively shallower.');
      const hold = bounded(level.holdMin, 0.1, 240, 'Enter 0.1–240 minutes per additional level.');
      if (site.pressure(level.depthM) < ceiling(state, low).requiredBar)
        reject('An added level crosses the model ceiling. Review the profile.');
      move('ascent', level.depthM, (depth - level.depthM) / up);
      move('level', depth, hold);
    }
    if (changes.some((e) => e.depthM >= depth))
      reject('Set every ascent switch shallower than the final level.');
    const leaveBottomMin = time;
    const review = checks();
    const nd = project(state, active, site, up, high, review);
    let firstStopM = null;
    if (nd.clears) {
      // The reference direct ascent uses the current gas and high GF throughout ascent.
      // Keep the level at GF low. A separate, instantaneous event prevents
      // replay from interpolating the ascent setting across the preceding hold.
      if (low !== high) record('departure', high, 0, 0);
      if (changes.length)
        notifications.add(
          'Direct ascent comparison stays on the last level gas. Ascent switches are unused.',
        );
      move('ascent', 0, nd.duration, high);
    } else {
      let sw = 0;
      const nextMix = (gf) => {
        if (changes[sw]?.depthM === depth) {
          change(changes[sw].mix, gf);
          sw++;
        }
      };
      while (depth > 0) {
        nextMix(low);
        const required = ceiling(state, low).requiredBar;
        const grid = 3 * Math.ceil(site.depth(required) / 3 - epsilon);
        const target = Math.max(grid, changes[sw]?.depthM || 0, 0);
        if (target >= depth - epsilon) break;
        move('ascent', target, (depth - target) / up);
      }
      if (depth > 0) {
        if (
          Math.abs(Math.round(depth / 3) * 3 - depth) > epsilon ||
          ceiling(state, low).marginBar < -epsilon
        )
          reject('The first stop is outside this schedule grid. No comparison available.');
        firstStopM = depth;
        if (firstStopM < last - epsilon)
          notifications.add(
            'The first modeled stop is at 3 m. The 6 m setting applies only when the stop sequence reaches 6 m. This profile uses one 3 m stop.',
          );
        const gfAt = (m) => low + (high - low) * (1 - m / firstStopM);
        while (depth > 0) {
          const gf = gfAt(depth);
          nextMix(gf);
          const target = depth === last ? 0 : Math.max(0, depth - 3);
          if (changes[sw]?.depthM > target)
            reject('An ascent switch lies inside the final ascent. Choose another switch or final stop.');
          const nextGF = gfAt(target);
          const bar = site.pressure(target);
          let minutes = 1;
          // Evaluate the next limit at departure, before advancing tissues through the transit.
          while (ceiling(advance(state, state.ambientBar, minutes, active), nextGF).requiredBar > bar) {
            if (++minutes > 720) reject('A stop exceeds this study’s time limit. No table is available.');
          }
          const arriving = time;
          move('stop', depth, minutes, gf);
          stops.push({
            depthM: depth,
            minutes,
            arrivalMin: arriving,
            departureMin: time,
            mix: active,
            gf,
            nextGF,
          });
          stopped += minutes;
          move('ascent', target, (depth - target) / up, nextGF);
        }
      }
    }
    const output = {
      model: 'ZH-L16C',
      policy: '3 m grid · departure test',
      stationBar: site.stationBar,
      density: site.density,
      gfLow: params.gfLow,
      gfHigh: params.gfHigh,
      depthM: c.depth,
      descentMin,
      bottomMin,
      leaveBottomMin,
      firstStopM,
      lastStopGridM: last,
      steps,
      stops,
      stopMin: stopped,
      runtimeMin: time,
      rmvLMin: rmv,
      gasLitres: Object.fromEntries(volumes),
      final: state,
      warning,
      warnings: [...notifications],
    };
    const coverage = audit(steps, review);
    // Keep the sampled audit as a separate cross-check and numerical regression.
    const verify = replay(output, 3);
    if (verify.minAscentMarginBar < -1e-8)
      reject('A sampled ascent point exceeds its model ceiling. No schedule is shown.');
    output.audit = {
      coverage,
      minAscentMarginBar: verify.minAscentMarginBar,
      minPpO2Ata: verify.minPpO2Ata,
      maxPpO2Ata: verify.maxPpO2Ata,
      stepSec: 3,
    };
    return output;
  }

  return Object.freeze({
    comparisonDensity,
    intervalVersion: intervals?.version === 1 ? 1 : 0,
    warning,
    starting,
    context,
    direct,
    readableMix,
    noStop,
    plan,
    replay,
    interpolate,
  });
})(
  typeof module !== 'undefined' ? require('./exposure.js') : DiveExposure,
  typeof module !== 'undefined' ? require('./nitrogen.js') : Nitrogen,
  typeof module !== 'undefined' ? require('./gas.js') : GasExample,
  typeof module !== 'undefined'
    ? require('./intervals.js')
    : typeof DiveIntervals === 'undefined'
      ? null
      : DiveIntervals,
);
if (typeof module !== 'undefined') module.exports = DivePlanning;
