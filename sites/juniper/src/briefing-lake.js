// DS-REQ-015. Shared lake context. A predicted light level at meeting time
// cannot establish visibility at entry or at the end of the dive.
function lakeBriefing($, el, site, routes, fallback, localCheck) {
  'use strict';
  if (
    typeof SiteBriefing === 'undefined' ||
    typeof DiveGuide === 'undefined' ||
    typeof DiveGuide.flag !== 'function' ||
    typeof Outing === 'undefined' ||
    typeof site.flag !== 'function' ||
    !site.restriction
  )
    return null;
  return SiteBriefing.mount($, el, {
    site,
    outing: Outing,
    itinerary: typeof Itinerary === 'undefined' ? null : Itinerary,
    when: DiveGuide.when,
    approach: (goal) => routes[goal] || fallback,
    conditions(e, { say, check }) {
      const night = DiveGuide.dark(site, e);
      const [boats, recognition, radius, outlet] = DiveGuide.flag(site, e.system === 'SI');
      return [
        [
          'Boats and the shoreline',
          say(boats),
          say(recognition),
          say(radius + ' Show me where that boundary would be.'),
          say(outlet),
          check(localCheck),
          check(
            'Check the park rules and posted closures. Walk the flag position and the boundary with the team.',
          ),
        ],
        [
          'How much light will we have?',
          say(
            night
              ? 'It may already be dark when we meet. Let’s check access and how we’d find our way out.'
              : 'How much light do we expect on our way back? Let’s check conditions at the water.',
          ),
          check(
            'Check park hours and the time of sunset. If darkness is possible, confirm training, lights, backups and signals before deciding whether to dive.',
          ),
        ],
      ];
    },
    departure: site.guide.care,
  });
}
