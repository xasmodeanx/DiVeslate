// JB-B6-1. The public site template stays separate from received and edited plans.
const Juniper = (() => {
// DS-REQ-015. Included in each Colorado lake's site definition. A stand-alone
// guest guide and a speaker use the same values, even with a cached reader.
function lakeFlag(metric, restriction) {
  const radius = metric ? '30.48 metres' : '100 feet';
  const range = metric ? '91.44 metres' : '100 yards';
  return [
    'Watch for boats and fishing line. Mark the descent point with a red flag with a white diagonal stripe.',
    'The flag must be identifiable from at least ' + range + ' away.',
    'As divers we stay within ' + radius + ' of the flag.',
    'Stay at least ' + radius + ' away from dam outlet structures. ' + restriction,
  ];
}

  const standard = {
    goal: 'Truck & trailer',
    system: 'US',
    profile: {
      altitude: ['4858', 'ft'],
      depth: ['45', 'ft'],
      duration: ['20', 'min'],
      oxygen: ['21', '%'],
      start: ['3000', 'psi'],
      turn: ['1500', 'psi'],
      reserve: ['500', 'psi'],
    },
  };
  return {
    standard,
    name: 'Juniper Breaks',
    siteCode: '916052',
    crew: 'Confirm the lead and sweep with your group',
    meeting: 'Picnic Road pullout',
    timezone: 'America/Denver',
    latitude: 38.2714019,
    longitude: -104.758087,
    passLabel: 'Lake Pueblo passes & alerts',
    guide: {
      title: (received,night) => night ? 'Our night at the lake' : received && !received.time ? 'Our dive at the lake' : 'Our day at the lake',
      timing:'From the V and back', tag:goal=>goal==='Truck & trailer'?['wreck','Wreck']:['shore','Shore'],
      landmark:'Around the cove',walkBack:'Back to the pullout',
      care:'Clean, drain and dry your gear before using it elsewhere.',
    },
    flag(metric) { return lakeFlag(metric, this.restriction); },
    safety(metric) { return this.flag(metric).join(' '); },
    restriction: 'Cliff jumping is prohibited here.',
    rulesLabel: 'Colorado water rules',
    shop: 'Diventures Colorado Springs',
    address: '4940 Rusina Road, Colorado Springs, CO 80907',
    shopUrl: 'https://www.diventures.com/locations/colorado-springs/',
    park: 'https://cpw.state.co.us/state-parks/lake-pueblo-state-park',
    rules: 'https://cpw.state.co.us/activities/water-activities',
    route: {
      'Truck & trailer':
        'We’ll enter at the V and follow the East Wall to the wreck area. We’ll look for the upside-down truck and follow the wall back.',
      'East wall': 'We’ll start at the V, follow the East Wall and retrace our path to the inlet.',
      Wildlife:
        'We’ll take our time among the rocks. Look for crayfish in the gaps and dark clam shells on the bottom.',
      'Shore orientation': 'We’ll get our bearings at the pullout and walk down to the inlet together.',
      'To discuss': 'We’ll choose our route together at the lake.',
    },
    landmarks: 'Look downhill from the pullout. That little V in the shore is our inlet.',
    afterDark:
      'We’ll compare lights and practice light signals before we get in. Watch for the glint of a crayfish between the rocks.',
    conditions:
      'Pueblo can go from sunshine to twilight in a few kicks. We’ll slow down and stay close so we can see each other.',
  };
})();
