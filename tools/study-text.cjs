// DS-REQ-023/070–072. Local presentation only. Keep the complete machine result unchanged.
'use strict';
const { readableMix } = require('../planners/shared/src/planning.js');
const value = (n) => String(Number(n.toPrecision(7)));
const minutes = (n) => value(n) + ' min';
const pressure = (n) => value(n) + ' bar';
const signed = (n) => (n > 0 ? '+' : '') + value(n);
function wrap(lines) {
  const result = [];
  for (const line of lines) {
    let row = '';
    for (const word of line.split(' ')) {
      if (row && row.length + 1 + word.length > 80) {
        result.push(row);
        row = '';
      }
      row += (row ? ' ' : '') + word;
    }
    result.push(row);
  }
  return result.join('\n');
}

function drive(r) {
  const lines = [
    r.model + ' · comparison GF setting ' + value(r.gfHigh) + '%',
    (r.track.estimated ? 'Pressures estimated from elevation' : 'Entered pressures') +
      ' · ' +
      minutes(r.track.destination.afterMin) +
      ' drive',
    'Already out at the common clock, before any group delay',
    ...r.divers.map((d) => 'Diver ' + d.number + ' · ' + minutes(d.sinceMin)),
    ...(r.comparisons.some((row) => row.maxGF < 0)
      ? ['A negative tissue GF means inert gas pressure in that tissue is below ambient pressure.']
      : []),
    'Each sampled reading uses time since departure.',
  ];
  for (const row of r.comparisons) {
    const { peak, worst } = row;
    lines.push(
      '',
      'Additional group delay · ' +
        minutes(row.waitMin) +
        (row.waitMin === r.waitMin ? ' · selected' : ''),
      'Minimum sampled margin · ' + signed(worst.marginBar) + ' bar',
      'Diver ' +
        row.limitingDiver +
        ' · tissue ' +
        worst.compartment +
        ' · ' +
        minutes(worst.afterMin) +
        ' into the drive',
      'Peak sampled tissue GF · ' + value(row.maxGF * 100) + '%',
      'Diver ' +
        row.peakDiver +
        ' · tissue ' +
        peak.gfCompartment +
        ' · ' +
        minutes(peak.afterMin) +
        ' into the drive',
    );
  }
  return lines;
}

function witness(p) {
  return 'Tissue ' + p.compartment + ' · margin ' + signed(p.marginBar) + ' bar';
}

function search(r) {
  const lines = [
    'ZH-L16C · ' + value(r.depthM) + ' m · comparison GF setting ' + value(r.gfHigh) + '%',
    'Descent · ' + minutes(r.descentMin) + ' · direct ascent · ' + minutes(r.ascentMin),
    'Oxygen pressure at depth · ' + value(r.ppO2Ata) + ' ATA',
    'Ascent starts are measured from the start of descent.',
  ];
  if (r.status === 'capped')
    return [
      ...lines,
      'Tested through ' + minutes(r.throughMin) + '. The no-stop boundary remains unknown.',
    ];
  const at = r.witness;
  lines.push(
    r.limitMin === null
      ? 'No whole minute passed.'
      : 'Last whole minute that passed · ' + minutes(r.limitMin),
    'First failed ascent start · ' +
      minutes(r.firstFailMin) +
      (r.status === 'on arrival' ? ' · on arrival' : ''),
    'Observed exceedance · ' +
      minutes(at.afterMin) +
      ' after ascent began' +
      (at.atSurface ? ' · at the surface' : ''),
    witness(at),
    'The crossing could have started earlier.',
  );
  return lines;
}

function profile(r) {
  const { coverage, minAscentMarginBar, stepSec } = r.audit;
  return [
    r.model + ' · ' + r.policy + ' · GF settings ' + value(r.gfLow) + '% / ' + value(r.gfHigh) + '%',
    'Surface · ' + pressure(r.stationBar) + ' absolute · ' + value(r.density) + ' kg/m³',
    'Depth · ' + value(r.depthM) + ' m · initial bottom time including descent · ' + minutes(r.bottomMin),
    'Elapsed time · ' + minutes(r.runtimeMin) + ' · time at model stops · ' + minutes(r.stopMin),
    'Return intervals checked · ' +
      coverage.legs +
      (coverage.legs === 1 ? ' leg · tolerance ' : ' legs · tolerance ') +
      pressure(coverage.allowanceBar),
    'Minimum sampled ascent margin · ' + signed(minAscentMarginBar) + ' bar',
    'Separate numerical replay · nominal ' + value(stepSec) + '-second grid',
    ...(r.stops.length
      ? [
          'Model stops in this simulation',
          ...r.stops.map(
            (s) =>
              value(s.depthM) +
              ' m · ' +
              minutes(s.minutes) +
              ' · ' +
              readableMix(s.mix) +
              ' · GF ' +
              value(s.gf * 100) +
              '%',
          ),
        ]
      : ['No model stops.']),
  ];
}

function studyText(reply) {
  const topic = {
    road: ['Road study', drive],
    ndl: ['No-stop study', search],
    plan: ['Profile study', profile],
  }[reply.tool];
  if (!topic) return null;
  return wrap([
    topic[0],
    ...reply.warnings.flatMap((line) => line.split(/(?<=\.) /)),
    '',
    ...topic[1](reply.result),
    '',
    reply.assumptions,
    'Omit `--human` for complete JSON.',
  ]);
}

// Only computed finite diagnostics from a witnessed crossing, never the raw request.
function failureText(reply, error) {
  const lines = ['No result · ' + reply.error];
  if (
    reply.code === 'interval-crossing' &&
    [error.startMin, error.afterMin, error.marginBar, error.compartment].every(Number.isFinite)
  ) {
    lines.push(
      'Observed exceedance · ' + minutes(error.startMin + error.afterMin) + ' from the start of descent',
      witness(error),
      'The crossing could have started earlier.',
    );
  }
  return wrap(lines);
}
module.exports = { studyText, failureText };
