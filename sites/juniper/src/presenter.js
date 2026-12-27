// DS-REQ-015. Only Juniper Breaks landmarks belong in this adapter.
function createPresenter($, el) {
  'use strict';
  if (typeof lakeBriefing !== 'function') return null;
  return lakeBriefing($, el, Juniper, {
    'Truck & trailer': 'See the V in the shoreline below the pullout? One option is to follow the east wall toward the truck and trailer. We might turn before we see either one.',
    'East wall': 'Look for the V in the shoreline. Let’s trace a possible route along the east wall and back to that inlet.',
    Wildlife: 'If conditions allow, we can look for crayfish between the rocks. Let’s pick a way back to the inlet first.',
    'Shore orientation': 'Let’s walk from the pullout to the inlet together and see what the water level has changed.',
  }, 'See the V in the shore below the pullout? Let’s choose a route from the inlet together.',
  'Check the slope and footing from Picnic Road. Recheck the water level and the walk back with gear.');
}
