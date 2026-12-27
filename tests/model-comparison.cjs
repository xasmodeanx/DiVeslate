// DS-REQ-070/071/072. Synthetic inputs only, one JSON request per line from validate_model.py.
const readline = require('node:readline');
const P = require('../planners/shared/src/planning.js');
const M = require('../planners/shared/src/exposure.js');

function sample(state, gf) {
  const result = M.ceiling(state, gf, true);
  return [
    state.ambientBar,
    ...state.nitrogenBar,
    ...state.heliumBar,
    ...result.tissues.map((t) => t.requiredBar),
  ];
}

function compare(q) {
  if (q.search) return P.noStop(q.search);
  if (q.legs) {
    let state = M.equilibrium(q.stationBar);
    const samples = [sample(state, q.gf)];
    for (const leg of q.legs) {
      state = M.advance(state, leg.toBar, leg.minutes, leg.mix);
      samples.push(sample(state, q.gf));
    }
    return { samples };
  }
  const result = P.plan(q);
  const replay = P.replay(result, Math.max(1, Math.ceil(result.runtimeMin / 2250)));
  const audit = (timeMin) => {
    const after = result.steps.findIndex((s) => s.timeMin >= timeMin - 1e-8);
    if (after < 0) throw Error('No step at the reference time');
    const b = result.steps[after],
      a = result.steps[after - 1];
    if (Math.abs(b.timeMin - timeMin) < 1e-8) return b;
    return P.interpolate(a, b, (timeMin - a.timeMin) / (b.timeMin - a.timeMin));
  };
  const points = q.times.map(audit);
  return {
    intervals: result.steps.flatMap((b, i) => {
      if (!['ascent', 'stop'].includes(b.phase)) return [];
      const a = result.steps[i - 1];
      return [
        [a.timeMin, b.timeMin, a.state.ambientBar, b.state.ambientBar, a.gf, b.gf, b.mix.o2, b.mix.he],
      ];
    }),
    samples: points.map((p) => sample(p.state, p.gf)),
    factors: points.map((p) => p.gf),
    stops: result.stops.map((row) => [row.depthM, row.minutes]),
    runtimeMin: result.runtimeMin,
    minimum: replay.minAscentMarginBar,
    checked: replay.points.length,
    depths: result.steps.map((s) => s.depthM),
  };
}
const source = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
source.on('line', (line) => {
  try {
    console.log(JSON.stringify(compare(JSON.parse(line))));
  } catch (error) {
    console.log(JSON.stringify({ failure: error.message }));
  }
});
