// DS-REQ-015. Blue Hole owns its invitation and elapsed route.
function createPresenter($, el) {
  'use strict';
  if (typeof SiteBriefing === 'undefined' || typeof DiveGuide === 'undefined' ||
      typeof Spring === 'undefined') return null;
  const routes = {
    'Training frames': 'See the floats? The training frames hang below them. Let’s check which ones are in use and pick a clear route.',
    'Wall observation': 'We can look toward the rock ledges from open water. Show me how we’ll keep our distance.',
    'Buoyancy practice': 'Let’s pick a clear patch of open water for buoyancy practice. Where can we stay clear of other groups?',
  };
  return SiteBriefing.mount($, el, {
    site: Spring, outing: Spring.invitation, itinerary: Spring.itinerary, when: DiveGuide.when,
    approach: (goal) => routes[goal] || 'Let’s find a clear route in open water and point out our way back.',
    conditions(e, {say, check}) {
      return [
        ['Open water only',
          say('The cave is closed. Stay in open water. Give other groups and their lines room, and watch for swimmers overhead.'),
          say(Spring.access),
          check('Confirm today’s permit conditions, visibility, entry and exit points with the center. Check access hours and light for the entire dive.')],
      ];
    },
    departure: 'Count the group and the gear again before leaving the center. Return borrowed equipment.',
  });
}
