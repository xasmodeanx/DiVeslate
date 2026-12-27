// DS-REQ-015. Illustrations cannot establish the position of a landmark.
function createPresenter($, el) {
  'use strict';
  if (typeof lakeBriefing !== 'function') return null;
  return lakeBriefing($, el, Trinidad, {
    'Sunken tree': 'That tree off South Shore is part of the illustration. At the lake, we’ll need a landmark we can see for ourselves.',
    'Shale shelf': 'The picture shows a shale shelf. At South Shore we’ll need to find our own reference for the return.',
    Wildlife: 'Look out from South Shore. Where could we watch for fish and still keep track of our way back?',
    'Shore orientation': 'Let’s walk the South Shore waterline. How much of the point can we see today?',
  }, 'Let’s choose a route here at South Shore. The tree and rocks on the screen are illustrations.',
  'Verify South Shore access and parking. The pin can be in the water. Check the shoreline and footing in person.');
}
