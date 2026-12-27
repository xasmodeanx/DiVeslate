// DS-REQ-072. Group post-dive road exposure study. No timing advice, clearance or DCS probabilities.
// Compare pressure trajectories and independent histories. Keep individual clock origins explicit.
const DiveJourney = ((M, P) => {
  'use strict';
  const { bounded, reject, rest, ceiling, advance, atmosphere } = M;
  const disclaimer =
    'Pressure comparison only. Road readings are sampled up to 15 seconds apart. Values between samples can differ. A positive margin cannot clear the drive. No safe departure time is calculated.';
  /** Keep route edits, but never carry a confirmation or start elevation across origins. */
  function bindRoute(previous, origin, elevationM) {
    const old = previous?.origin;
    if (old && old.site === origin.site && old.stationBar === origin.stationBar) return previous;
    return {
      ...previous,
      origin: { site: origin.site, stationBar: origin.stationBar },
      startElevationM: elevationM,
      routeComplete: false,
      historyComplete: false,
    };
  }
  /** Replay owner-specified exposures. Every leg has a duration, end depth and analysed gas. */
  function exposures(profile) {
    const site = M.water(profile);
    if (!P) reject('The exposure model is unavailable. Reload this edition before comparing histories.');
    let state = P.starting(profile.history, site.stationBar);
    if (!Array.isArray(profile.legs) || profile.legs.length < 2 || profile.legs.length > 50000)
      reject('Supply each exposure and the return to the surface.');
    let elapsed = 0,
      deepest = 0,
      prior = 0;
    for (const leg of profile.legs) {
      const end = site.pressure(leg?.toM);
      bounded(leg.minutes, 0.001, 43200, 'Each history segment needs an elapsed time.');
      if (elapsed + leg.minutes > 86400) reject('Exposure history exceeds 60 days.');
      if (leg.toM === 0 && prior === 0 && leg.mix !== undefined)
        reject('Surface intervals use air. Leave the breathing mix off this interval.');
      const gas = leg.toM === 0 && prior === 0 ? rest : leg.mix;
      if (!gas) reject('The breathing gas is missing for an underwater segment.');
      state = advance(state, end, leg.minutes, gas);
      elapsed += leg.minutes;
      deepest = Math.max(deepest, leg.toM);
      prior = leg.toM;
    }
    if (!deepest || prior !== 0) reject('History must include a dive and end at the surface.');
    return { state, elapsedMin: elapsed, deepestM: deepest };
  }

  /** Air transport between known pressures before a dive. No instantaneous altitude resets. */
  function approach({ initialBar, stages }) {
    let state = M.equilibrium(initialBar);
    if (!Array.isArray(stages) || stages.length < 1 || stages.length > 100)
      reject('Describe the approach and any time at the site.');
    for (const row of stages) {
      bounded(row.minutes, 0.01, 43200, 'Enter the duration of every stage of arrival.');
      state = advance(
        state,
        bounded(row.toBar, 0.4, 1.1, 'Use absolute surface air pressures.'),
        row.minutes,
        rest,
      );
    }
    return state;
  }

  /** Translate a timed route to station pressures. Keep weather measurements and an ISA estimate distinct. */
  function route({ stationBar, source, startElevationM, waypoints, routeComplete }) {
    bounded(stationBar, 0.65, 1.1, 'Enter actual or illustrative surface pressure in bar.');
    if (routeComplete !== true)
      reject('Include every climb, pass, stop and the destination before comparing this route.');
    if (!['elevations', 'pressures'].includes(source))
      reject('Specify pressure readings or elevation estimates.');
    if (!Array.isArray(waypoints) || !waypoints.length || waypoints.length > 500)
      reject('Describe the entire route in travel order.');
    const estimated = source === 'elevations';
    const base = estimated ? atmosphere(startElevationM) : null;
    const points = [{ afterMin: 0, bar: stationBar, elevationM: estimated ? startElevationM : null }];
    for (const entry of waypoints) {
      const afterMin = bounded(entry?.afterMin, 0, 1440, 'Use elapsed travel time through 24 hours.');
      if (afterMin - points.at(-1).afterMin < 0.01)
        reject('Times must increase along the drive. Include the elapsed time to each pass.');
      if ((estimated && entry.bar !== undefined) || (!estimated && entry.elevationM !== undefined))
        reject('Do not mix pressure readings and elevation estimates in a route.');
      const p = estimated ? (stationBar * atmosphere(entry.elevationM)) / base : entry.bar;
      points.push({
        afterMin,
        bar: bounded(p, 0.4, 1.1, 'Each route point requires an absolute pressure in range.'),
        elevationM: estimated ? entry.elevationM : null,
      });
    }
    const summit = points.reduce((a, b) => (a.bar <= b.bar ? a : b));
    return { source, estimated, points, summit, destination: points.at(-1) };
  }

  /** Each person supplies their own state when they surfaced, with minutes out before the common clock. */
  function diversAt(input) {
    if (input.historyComplete !== true)
      reject('Account for each diver’s earlier dives, intervals and acclimatization.');
    if (!Array.isArray(input.divers) || input.divers.length < 1 || input.divers.length > 12)
      reject('Supply 1 to 12 individual exposure histories.');
    return input.divers.map((person, i) => {
      const sinceMin = bounded(
        person?.sinceMin,
        0,
        43200,
        'Give each diver’s time since surfacing at the common clock.',
      );
      const state = M.validate(person.surface);
      if (Math.abs(state.ambientBar - input.stationBar) > 1e-8)
        reject('The group must start at the same site pressure.');
      return { number: i + 1, sinceMin, state };
    });
  }

  /** One sample per 15 seconds or less on road legs, plus the selected wait and all exact waypoints. */
  function traverse(person, track, waitMin, gf, keep = true) {
    const start = track.points[0];
    // The clock offset and the chosen delay have independent duration limits.
    // End the first exposure at the group clock before adding the common wait.
    const atClock = advance(person.state, start.bar, person.sinceMin, rest);
    let state = advance(atClock, start.bar, waitMin, rest);
    const series = [];
    let worst = null,
      peak = null,
      last = null;
    function measure(current, t) {
      const info = ceiling(current, gf);
      const point = {
        afterMin: t,
        bar: current.ambientBar,
        marginBar: info.marginBar,
        compartment: info.compartment,
        maxGF: info.maxGF,
        requiredBar: info.requiredBar,
        gfCompartment: info.gfCompartment,
      };
      if (!worst || point.marginBar < worst.marginBar) worst = point;
      if (!peak || point.maxGF > peak.maxGF) peak = point;
      if (keep) series.push(point);
      last = point;
    }
    measure(state, 0);
    const departure = last;
    for (let i = 1; i < track.points.length; i++) {
      const a = track.points[i - 1],
        b = track.points[i],
        minutes = b.afterMin - a.afterMin;
      const n = Math.ceil(minutes * 4);
      for (let j = 1; j <= n; j++) {
        const t = (minutes * j) / n;
        const bar = j === n ? b.bar : a.bar + ((b.bar - a.bar) * j) / n;
        const current = advance(state, bar, t, rest);
        measure(current, a.afterMin + t);
        if (j === n) state = current;
      }
    }
    return {
      number: person.number,
      sinceMin: person.sinceMin,
      elapsedAtDepartureMin: person.sinceMin + waitMin,
      departure,
      worst,
      peak,
      arrival: last,
      ...(keep ? { series, final: state } : {}),
    };
  }

  /** Compare the same timed pressure course across independent people and chosen delays. No optimized departure. */
  function study(input) {
    const track = route(input);
    const people = diversAt(input);
    const gf = bounded(input.gfHigh, 1, 100, 'Specify a comparison gradient factor in percent.') / 100;
    const checkWait = (value) =>
      bounded(value, 0, 4320, 'Choose a comparison delay between 0 and 72 hours.');
    const waitMin = checkWait(input.waitMin);
    const scenarios = input.compareMin === undefined ? [] : input.compareMin;
    if (!Array.isArray(scenarios) || scenarios.length > 16) reject('Compare at most 16 other delays.');
    const waits = [...new Set([waitMin, ...Array.from(scenarios, checkWait)])].sort((a, b) => a - b);
    const run = (minutes, retain) => {
      const rows = people.map((p) => traverse(p, track, minutes, gf, retain));
      const limiting = rows.reduce((a, b) => (a.worst.marginBar <= b.worst.marginBar ? a : b));
      const highest = rows.reduce((a, b) => (a.peak.maxGF >= b.peak.maxGF ? a : b));
      return {
        waitMin: minutes,
        limitingDiver: limiting.number,
        worst: limiting.worst,
        maxGF: highest.peak.maxGF,
        peakDiver: highest.number,
        peak: highest.peak,
        divers: rows,
      };
    };
    const selected = run(waitMin, true);
    return {
      model: 'ZH-L16C',
      disclaimer,
      gfHigh: input.gfHigh,
      track,
      stepSec: 15,
      ...selected,
      comparisons: waits.map((m) => {
        const row = m === waitMin ? selected : run(m, false);
        return {
          waitMin: m,
          limitingDiver: row.limitingDiver,
          worst: row.worst,
          maxGF: row.maxGF,
          peakDiver: row.peakDiver,
          peak: row.peak,
        };
      }),
    };
  }
  return Object.freeze({ disclaimer, bindRoute, exposures, approach, route, study });
})(
  typeof module !== 'undefined' ? require('./exposure.js') : DiveExposure,
  typeof module !== 'undefined'
    ? require('./planning.js')
    : typeof DivePlanning === 'undefined'
      ? null
      : DivePlanning,
);
if (typeof module !== 'undefined') module.exports = DiveJourney;
