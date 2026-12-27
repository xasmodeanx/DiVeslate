// DS-T030/034. Independent expected order, teaching actions and release observations.
const topics = [
  {
    id: 'sky-window',
    word: 'Snell',
    action: 'Trace the light',
    result: /A ray from the sky/,
    pin: 'Eye',
  },
  {
    id: 'shell-view',
    word: 'pearl',
    action: 'Show the crossing',
    result: /The shell hasn’t moved/,
    pin: 'Eye in air',
  },
  {
    id: 'color-path',
    word: 'absorption',
    action: 'Show the return',
    result: /Light remaining after both legs/,
    pin: 'Lamp',
  },
  {
    id: 'trim',
    word: 'torque',
    action: 'Release the carrier',
    result: /The triangle tips down/,
    pin: 'Triangle',
  },
];
const activities = [
  'regulator',
  'boyle',
  'dalton',
  'temperature',
  'henry',
  'buoyancy',
  'ears',
  'depth-band',
  'frames',
  'lane',
  'basin',
  ...topics.map((v) => v.id),
];
module.exports = { topics, activities };
