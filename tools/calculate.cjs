#!/usr/bin/env node
// DS-REQ-021/023/060-065/070-072. Local interface to the same modules used by the dashboard.
'use strict';
const { studyText, failureText } = require('./study-text.cjs');
const tools = require('../planners/shared/src/toolbox.js');
const road = require('../planners/shared/src/road.js');
const planning = require('../planners/shared/src/planning.js');
const site = { stationBar: 1.01325, density: 1000, depthM: 20 };
const tank = { waterL: 12 };
const examplePlan = {
  ...site,
  mix: { o2: 21, he: 0 },
  history: 'equilibrium',
  gfLow: 30,
  gfHigh: 85,
  downMMin: 20,
  upMMin: 10,
  bottomMin: 22,
  rmvLMin: 18,
};
const examples = {
  pressure: site,
  oxygen: { ...site, limitAta: 1.4, mix: { o2: 32, he: 0 } },
  breathing: { ...site, mix: { o2: 21, he: 35 }, temperatureC: 20 },
  consumption: { ...site, tank, minutes: 25, startBar: 200, endBar: 100 },
  weight: { bodyLb: 160, waterType: 'fresh', tankType: 'al80', suit: 'wet7' },
  lift: { fromDensity: 1000, toDensity: 1025, displacedL: 100 },
  bubble: { volumeL: 1, fromBar: 1.01325, toBar: 2.0265, fromC: 20, toC: 20 },
  uptake: { ...site, mix: { o2: 21, he: 0 }, minutes: 4, compartment: 1 },
  cylinder: { ...site, tank, startBar: 200, markerBar: 60, rmvLMin: 18 },
  reserve: { ...site, tank, divers: 2, rmvLMin: 30, responseMin: 1, upMMin: 9, pauseM: 5, pauseMin: 3 },
  altitude: { depthM: 10, elevationM: 1500, density: 1000 },
  ndl: examplePlan,
  plan: examplePlan,
  approach: {
    initialBar: 1.01325,
    stages: [
      { toBar: 0.85, minutes: 75 },
      { toBar: 0.85, minutes: 180 },
    ],
  },
  exposures: {
    ...site,
    history: 'equilibrium',
    legs: [
      { toM: 15, minutes: 1, mix: { o2: 21, he: 0 } },
      { toM: 15, minutes: 18, mix: { o2: 21, he: 0 } },
      { toM: 0, minutes: 2, mix: { o2: 21, he: 0 } },
    ],
  },
};
function example(name) {
  if (name === 'road')
    return {
      stationBar: site.stationBar,
      source: 'elevations',
      startElevationM: 0,
      routeComplete: true,
      historyComplete: true,
      waitMin: 60,
      gfHigh: 85,
      compareMin: [0, 120],
      waypoints: [
        { afterMin: 60, elevationM: 1000 },
        { afterMin: 90, elevationM: 800 },
      ],
      divers: [{ sinceMin: 10, surface: road.exposures(examples.exposures).state }],
    };
  return examples[name];
}
const names = { ...tools.handlers, road: road.study, approach: road.approach, exposures: road.exposures };
const units = {
  depth: 'm',
  time: 'min',
  station: 'bar absolute',
  cylinder: 'bar gauge',
  volume: 'L at 1 atm',
  rate: 'L/min',
  density: 'kg/m³',
  mix: 'percent',
  temperature: '°C',
  oxygenLimit: 'ATA',
  gfSettings: 'percent',
  gfOutput: 'fraction',
};
const advice = {
  weight: 'Starting estimate only. Single AL80. Check fit and weighting in water with an instructor.',
  breathing: 'Two narcotic-gas conventions. Neither predicts a person’s impairment.',
  cylinder: 'Linear capacity estimate. This omits ascent and decompression needs.',
  reserve: 'The selected segments cannot establish a complete required reserve.',
  oxygen: 'Dry gas. A chosen oxygen limit alone cannot establish an appropriate depth or gas.',
  altitude: 'Weather-free standard atmosphere. Use measured local pressure when available.',
  road: road.disclaimer,
  plan: planning.warning,
  ndl: planning.warning,
  exposures: 'This replays the supplied exposure without judging its adequacy or safety.',
};
/** One input object, one structured success or error. Never persist or echo raw inputs on error. */
function evaluate(name, input) {
  if (!Object.hasOwn(names, name)) throw RangeError('Choose a tool from --list.');
  if (!input || Array.isArray(input) || typeof input !== 'object')
    throw RangeError('Supply a JSON object.');
  const result = names[name](input);
  return {
    ok: true,
    tool: name,
    version: 1,
    units,
    assumptions: 'See docs/MODEL.md for units, source tables, model and scope.',
    warnings: [advice[name] || 'For study only.', ...(result.warnings || [])],
    result,
  };
}
function human(reply) {
  if (!reply.ok) return 'No result · ' + reply.error;
  const study = studyText(reply);
  if (study) return study;
  const readable = Object.entries(reply.result).map(([key, value]) => {
    if (Array.isArray(value) && value.length > 12) return key + ' · ' + value.length + ' rows (see JSON)';
    return (
      key + ' · ' + (typeof value === 'number' ? Number(value.toPrecision(10)) : JSON.stringify(value))
    );
  });
  return [reply.tool + ' · study', ...readable, ...reply.warnings, reply.assumptions].join('\n');
}
async function main(args) {
  const mode = args.includes('--human');
  if (args.length === 1 && args[0] === '--list') {
    console.log(Object.keys(names).join(' '));
    return;
  }
  try {
    const positional = args.filter((arg) => arg !== '--human' && arg !== '--example');
    if (args.length > 2 || positional.length !== 1)
      throw RangeError('Choose --list, --example TOOL or TOOL with optional --human.');
    const [name] = positional;
    if (!Object.hasOwn(names, name)) throw RangeError('Choose a tool from --list.');
    if (args.includes('--example')) {
      console.log(JSON.stringify(example(name), null, 2));
      return;
    }
    let source = '';
    process.stdin.setEncoding('utf8');
    for await (const chunk of process.stdin) {
      source += chunk;
      if (source.length > 4_000_000) throw RangeError('Choose a smaller input.');
    }
    const reply = evaluate(name, JSON.parse(source));
    console.log(mode ? human(reply) : JSON.stringify(reply));
  } catch (error) {
    const response = {
      ok: false,
      ...(['interval-crossing', 'interval-unresolved'].includes(error?.code) ? { code: error.code } : {}),
      error: error instanceof RangeError ? error.message : 'Supply a valid JSON input. See --example.',
    };
    console.log(mode ? failureText(response, error) : JSON.stringify(response));
    process.exitCode = 1;
  }
}
module.exports = Object.freeze({ evaluate, example, human });
if (require.main === module) void main(process.argv.slice(2));
