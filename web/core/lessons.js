// DS-REQ-003/032/033/034. Explicit class data. Nothing here reads an owner record or a network.
const DiveLessons = (() => {
  'use strict';
  const samples = [
    {
      title: 'Pressure on the way down',
      caption: 'Air pockets, ears and buoyancy',
      pages: [
        [
          'boyle',
          'What changes first?',
          'Take a two-litre air pocket below the surface. Predict its size when the pressure doubles.',
        ],
        [
          'ears',
          'What balances the eardrum?',
          'Water pressure acts on one side. Where can air enter to balance the other side?',
        ],
        [
          'buoyancy',
          'What happens to lift?',
          'A sealed bladder helps an instrument float. Would the same amount of gas keep it balanced deeper down?',
        ],
        [
          'dalton',
          'What stays the same in a mix?',
          'The gas contains 32% oxygen. Compare the oxygen fraction and oxygen pressure at two different depths.',
        ],
      ],
    },
    {
      title: 'Following a breath',
      caption: 'Equipment and breathing gases',
      pages: [
        [
          'regulator',
          'Where does cylinder pressure fall?',
          'Point to the first stage. What do you expect to change when the diver takes a breath?',
        ],
        [
          'regulator',
          'Which way does gas go?',
          'Look inside the second stage. Trace an inhalation and find the separate way out for exhaled gas.',
        ],
        [
          'temperature',
          'Can pressure change on land?',
          'Hold the volume fixed. How does temperature affect the pressure of this ideal gas?',
        ],
        [
          'henry',
          'How quickly does gas move?',
          'Pick two compartments with different half-times. Which moves closer to its new nitrogen pressure first?',
        ],
      ],
    },
    {
      title: 'Seeing depth',
      caption: 'Scale, perspective and reading a log',
      pages: [
        [
          'lane',
          'How deep is a pool length?',
          'Stand a familiar lane upright. Compare distance traveled with distance below the start.',
        ],
        [
          'frames',
          'Which platform is deeper?',
          'Choose a platform before you tilt the view. How can the surface help you check?',
        ],
        [
          'depth-band',
          'Where was the diver?',
          'A log gives us the time and depth. How many positions could fit those two facts?',
        ],
        [
          'basin',
          'Half full or half deep?',
          'Lower the waterline by half. Would straight walls and sloping walls leave the same amount of water?',
        ],
      ],
    },
    {
      title: 'Looking into the water',
      caption: 'Sky, depth, color and balance',
      pages: [
        [
          'sky-window',
          'Where did the horizon go?',
          'Look up from under the surface. As you turn away from vertical, when do you lose sight of the sky?',
        ],
        [
          'shell-view',
          'Where does the line cross?',
          'Picture a line straight up from the pearl. Extend the ray in air back into the tank. Where would the lines cross?',
        ],
        [
          'color-path',
          'Which shape loses the most light?',
          'Light goes from lamp to target and from target to eye. Which shape will fade most? Bring the lamp closer. What changes?',
        ],
        [
          'trim',
          'Can a neutral object still tip?',
          'The arrows show lift and weight. Which end will tip when you let go? Slide the weight to the other side and try again.',
        ],
      ],
    },
  ];
  // The discussion starts before the reveal. The same starting art and
  // description appear in the private preview and the audience slide.
  const predictions = Object.freeze({
    frames: 'Seen from above, the amber platform is nearer and the blue platform is farther away.',
    boyle: 'Two pistons hold the same volume of gas at the surface.',
    ears: 'At rest, pressure is balanced on either side of the eardrum.',
    henry: 'Sixteen compartments at the start of the comparison.',
    'sky-window': 'A white line runs from the eye to the surface of a tank.',
    'shell-view': 'The ray points up from the surface to an eye above the water.',
    'color-path':
      'The red triangle, green square and blue circle match the original brightness of the strips below them.',
    trim: 'A carrier is held level. The sliding weight is toward the triangle end.',
  });
  const cards = {
    regulator: [
      'Inside a regulator',
      'Follow the two stages',
      'The first stage reduces cylinder pressure to intermediate pressure. On an inhalation, the second stage supplies gas near the surrounding pressure. Exhaled gas leaves through a separate valve.',
      'The first stage connects by hose to a round second stage with a mouthpiece.',
    ],
    boyle: [
      'Boyle’s law',
      'Double the pressure, halve the volume',
      'At a fixed temperature, 2 L at 1 ATA takes up 1 L at 2 ATA. The same amount of gas takes up less room.',
      'The gas under the right piston takes up half as much room as the gas on the left.',
    ],
    dalton: [
      'Oxygen at depth',
      'One fraction, different pressures',
      'Oxygen pressure equals the oxygen fraction times absolute pressure. In a 32% oxygen mix at 3 ATA, oxygen contributes 0.96 ATA.',
      'Colored dots mix in the chamber. Beside it, two segments of a gauge add up to the total pressure.',
    ],
    temperature: [
      'Heat and pressure',
      'Which variable can move?',
      'With a freely moving piston, warming an ideal gas at constant pressure increases volume. Lock the piston and warming it increases pressure instead.',
      'Two gas samples held at the same volume by locked pistons.',
    ],
    henry: [
      'Dissolved nitrogen',
      'One half-time closes half the gap',
      'The compartment with the shorter half-time closes the gap faster. After one of its own half-times, half its starting gap remains. After two, a quarter remains.',
      'Tubes with shorter half-times are closer to their target rings. The highlighted tube is halfway from its start to its ring.',
    ],
    buoyancy: [
      'Finding neutral buoyancy',
      'Lift depends on displacement',
      'The upward force equals the weight of displaced water. A flexible sealed bladder takes up less room as pressure increases.',
      'Opposing arrows show lift and weight acting on an instrument with a flexible bladder.',
    ],
    ears: [
      'Why ears need to clear',
      'Air reaches the middle ear through a passage',
      'Equalize gently, early and often. Stop descending if you feel discomfort. Never force equalization. If your ears won’t clear, end the dive.',
      'An open passage leads to the middle ear, behind the eardrum.',
    ],
    'depth-band': [
      'Where was the diver?',
      'Depth alone leaves many possibilities',
      'A depth sensor places the diver below the surface at a given time. Positions A and B can both match the same reading.',
      'Two possible positions on opposite sides of a tank lie in the same horizontal layer.',
    ],
    frames: [
      'Which platform is deeper?',
      'Perspective can be misleading',
      'Blue platform B is deeper. Looking from above can make the nearer deck look lower. Compare both with the horizontal layer through amber deck A.',
      'The blue deck is below the horizontal layer through the amber deck.',
    ],
    lane: [
      'Stand a pool lane upright',
      'Distance and depth differ',
      'A journey out and back covers two lengths. The endpoint is at the same level as the start. The lane is a ruler for this comparison.',
      'A tilted pool lane and a vertical scale show the difference between length and depth.',
    ],
    basin: [
      'Half full or half deep?',
      'Compare horizontal slices',
      'Halving the water height in a cylinder leaves half the water. In a point-down cone it leaves one eighth. The cross-sectional area changes with height.',
      'A cone is wider at the surface than at its base. The water fills the narrow end.',
    ],
    'sky-window': [
      'A circle of sky',
      'Light near the horizon',
      'The sky ends about 49° from vertical. That gives a window about 97° across. Beyond it, a flat surface reflects light from underwater.',
      'A bright circle marks the edge of the sky. A ray bends as it enters the water inside the circle.',
    ],
    'shell-view': [
      'Where is the shell?',
      'Trace a ray back from the eye',
      'The dashed line crosses above the pearl. The crossing changes with the angle. Looking nearly straight down, the pearl appears about three quarters as deep.',
      'A slanted ray bends at the surface. Its dashed line continues back to the vertical through the pearl.',
    ],
    'color-path': [
      'Bring the light closer',
      'Count both legs',
      'The red triangle fades most. The lamp-to-target and target-to-eye distances both count. A closer lamp shortens the first part, so all three readings rise.',
      'The red triangle is dark compared with its strip. The green square and blue circle keep more light.',
    ],
    trim: [
      'Which end will tip?',
      'The same mass in a different place',
      'The triangle end tips down. Moving the weight shifts the center of gravity. Lift and weight are equal but start on separate lines. The carrier turns until they line up.',
      'The triangle is lower than the square. The arrows point up and down along the same line.',
    ],
  };
  const requireValid = (ok) => {
    if (!ok) throw RangeError('Lesson unavailable');
  };
  const target = (id) => typeof id === 'string' && Object.hasOwn(cards, id);
  const integer = (v, limit) => Number.isInteger(v) && v >= 0 && v < limit;
  /** Use a local calendar date, as the independent source review does. No claims about revoked offline copies. */
  function inDate(until, now = new Date()) {
    const today = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-');
    return (
      typeof until === 'string' &&
      /^\d{4}-\d\d-\d\d$/.test(until) &&
      Number.isFinite(Date.parse(until)) &&
      new Date(until).toISOString().slice(0, 10) === until &&
      until >= today
    );
  }
  const pageImage = (v) =>
    typeof v === 'string' &&
    v.length < 12 * 1024 * 1024 &&
    v.startsWith('/9j/') &&
    v.length % 4 === 0 &&
    !/[^a-zA-Z0-9/+=]/.test(v);
  function validateDecks(value) {
    requireValid(
      value?.format === 'diveslate-decks-1' && Array.isArray(value.decks) && value.decks.length <= 5000,
    );
    const ids = new Set();
    for (const deck of value.decks) {
      requireValid(
        typeof deck.title === 'string' &&
          typeof deck.id === 'string' &&
          !ids.has(deck.id) &&
          Array.isArray(deck.pages) &&
          deck.pages.length > 0 &&
          deck.pages.length <= 3000 &&
          deck.pages.every(pageImage),
      );
      ids.add(deck.id);
    }
    return value;
  }
  /** Make the class copy by constructing only the fields the viewer needs. An owner title never defaults into it. */
  function selectLesson(model) {
    const units = model.units === 'SI' ? 'SI' : 'US';
    if (model.kind === 'clip') {
      requireValid(
        typeof model.media === 'string' &&
          model.media.startsWith('blob:') &&
          Array.isArray(model.cues) &&
          model.cues.length >= 1 &&
          model.cues.length <= 80,
      );
      let last = -1;
      const cues = model.cues.map((c) => {
        requireValid(
          Number.isFinite(c.second) &&
            c.second >= 0 &&
            c.second > last &&
            typeof c.prompt === 'string' &&
            c.prompt.trim().length >= 1 &&
            c.prompt.length <= 280 &&
            target(c.demo),
        );
        last = c.second;
        return { second: c.second, prompt: c.prompt.trim(), demo: c.demo };
      });
      return { units, kind: 'clip', media: model.media, cues };
    }
    let content, count;
    if (model.kind === 'sample') {
      requireValid(integer(model.id, samples.length));
      count = samples[model.id].pages.length;
      content = { kind: 'sample', id: model.id };
    } else {
      requireValid(
        model.kind === 'pages' &&
          inDate(model.until) &&
          Array.isArray(model.pages) &&
          model.pages.length > 0 &&
          model.pages.length <= 3000 &&
          model.pages.every(pageImage),
      );
      count = model.pages.length;
      content = { kind: 'pages', pages: model.pages.slice(), until: model.until };
    }
    requireValid(
      integer(model.start, count) &&
        Array.isArray(model.links) &&
        model.links.length === count &&
        model.links.every(target),
    );
    return { ...content, units, start: model.start, links: model.links.slice() };
  }
  return Object.freeze({ samples, cards, predictions, selectLesson, validateDecks, inDate, target });
})();
if (typeof module !== 'undefined') module.exports = DiveLessons;
