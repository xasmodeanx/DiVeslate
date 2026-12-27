// DS-REQ-011/021/022. Read-only views of one edition. Never consult form fields or local storage.
const DiveGuide = (() => {
  const { when } = GuestPlan;

  // Keep recognition distance, the divers’ radius and the outlet exclusion
  // distinct when the same park rules are spoken at the water.
  function flag(site, metric) {
    // A cached site object can still supply the whole original paragraph.
    if (typeof site.flag === 'function') return site.flag(metric);
    const legacy = !site.restriction && typeof site.safety === 'function' && site.safety(metric);
    return [
      legacy ||
        'Park rules could not load. Check the flag, outlet and access rules at the park before diving.',
      ...(site.restriction ? [site.restriction] : []),
    ];
  }

  // Approximate solar elevation for scene lighting only. Resolve civil time at
  // the site, independent of the viewer's timezone. Missing times use daylight.
  function dark(site, e) {
    if (!e?.time || e.status === 'Canceled') return false;
    const clock = new Intl.DateTimeFormat('en-GB', {
      timeZone: site.timezone,
      hour: '2-digit',
      minute: '2-digit',
    });
    const noon = Date.parse(e.date + 'T12:00Z');
    const [hh, mm] = clock.format(noon).split(':').map(Number);
    const [h, m] = e.time.split(':').map(Number);
    const minutes = h * 60 + m + (12 - hh) * 60 - mm;
    const day = 1 + (noon - Date.parse(e.date.slice(0, 4) + '-01-01T12:00Z')) / 86400000;
    const rad = Math.PI / 180;
    const declination = 23.44 * rad * Math.sin(((day - 81) * 2 * Math.PI) / 365.25);
    const phase = ((day - 81) * 2 * Math.PI) / 364;
    const correction = 9.87 * Math.sin(2 * phase) - 7.53 * Math.cos(phase) - 1.5 * Math.sin(phase);
    const angle = ((minutes + correction) / 4 + site.longitude - 180) * rad;
    return (
      Math.sin(site.latitude * rad) * Math.sin(declination) +
        Math.cos(site.latitude * rad) * Math.cos(declination) * Math.cos(angle) <
      0
    );
  }

  const directions = (to) =>
    'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(to);
  function mount(site, $, el, level, setUnits, showCodes) {
    const root = $('itinerary');
    const place = site.guide;
    const pin = directions(site.latitude + ',' + site.longitude);
    // The meeting can be elsewhere. Show the point on the welcome
    // screen and keep driving directions beside the parking advice.
    $('meet-pin').href = place.pinIsWater
      ? 'https://www.google.com/maps/search/?api=1&query=' +
        encodeURIComponent(site.latitude + ',' + site.longitude)
      : pin;
    let repaint, updateValues;
    function refreshUnits() {
      updateValues?.();
      const rule = $('flag-distance');
      if (rule) rule.textContent = flag(site, CoveSettings.metric()).join(' ');
      refreshMap();
    }
    function refreshMap() {
      repaint?.();
    }
    function link(parent, title, url, inline = false) {
      Object.assign(el('a', inline ? title : title + ' ↗', parent), {
        href: url,
        target: '_blank',
        rel: 'noopener noreferrer',
      });
    }
    // JB-060. Keep every section readable in order. Hashes belong to the outing.
    function display(received, source, proof = false) {
      const e = received || site.standard;
      // All parts of a proof initially use the recipient's proposed units.
      // Later display changes update this copy, including late map repaints.
      let units = proof ? e.system : $('display-units').value;
      const canceled = e.status === 'Canceled';
      root.replaceChildren();
      repaint = updateValues = null;
      if (canceled) {
        el('small', 'Canceled · ' + when(e), root);
        el('h1', 'Outing canceled', root);
        if (e.host) el('strong', e.host, root);
        el('p', Outing.cancellation, root);
        return;
      }
      const night = dark(site, e);
      const cover = el('div', '', root, 'plan-cover');
      Object.assign(el('img', '', cover), {
        src: 'assets/lake.svg?v=Trinidad4' + (night ? '#moon' : ''),
        alt: '',
      });
      cover.dataset.step = '0';
      const badge = el(
        'small',
        !received
          ? 'Example dive'
          : (source === 'Your preview' ? 'Preview · ' : '') + (e.time ? 'Meet · ' : '') + when(e),
        cover,
      );
      if (!received) badge.id = 'sample-label';
      el(
        'h1',
        e.goal === 'Shore orientation'
          ? 'Our walk along the shore'
          : e.goal === 'To discuss'
            ? 'Our visit to the lake'
            : place.title(received, night),
        cover,
      );
      function chapter(label, title, copy) {
        const block = el('article', '', root, 'stop-card');
        el('small', label, block);
        el('h2', title, block);
        if (copy) el('p', copy, block);
        return block;
      }
      function logButton(parent) {
        const button = el('button', 'MySSI QR codes', parent, 'primary wide');
        button.id = 'codes';
        button.onclick = showCodes;
      }
      // JB-189. Getting ready and entering the park are separate from
      // the meeting the organizer actually chose.
      const shore = e.goal === 'Shore orientation';
      if (!shore) {
        const kit = chapter('Before you leave', 'Need gear or tanks?');
        const rental = el('p', 'Reserve rentals and tanks with ', kit);
        link(rental, site.shop, site.shopUrl, true);
        rental.append(' and pick them up before heading to the lake.');
        const list = el('ul', '', kit, 'packing');
        for (const [label, items] of [
          [
            'Scuba kit',
            'Mask, snorkel, fins, boots, regulators, BCD, weights, a full tank, dive computer and surface marker buoy (SMB).',
          ],
          ['Light and cutting tool', 'Bring a dive torch and a line cutter for fishing line.'],
          [
            'Exposure protection',
            'Ask about the water temperature at depth. Choose a wetsuit or drysuit, hood and gloves for the conditions and your training.',
          ],
        ]) {
          const item = el('li', '', list);
          el('strong', label, item);
          item.append(items);
        }
        link(kit, 'Directions to the shop', directions(site.shop + ', ' + site.address));
      }
      const park = chapter('At the park', 'Passes & parking');
      for (const { pass } of DiveSiteConfig.localRules) {
        if (!pass) continue;
        const access = el('p', pass.before, park);
        link(access, pass.title, pass.href, true);
        access.append(pass.after);
      }
      link(park, site.passLabel, site.park);
      if (place.access) el('p', place.access, park);
      if (place.trailhead) link(park, place.trailhead, site.trailhead);
      const meet = chapter(
        'Meet the group',
        received ? e.meet || 'Check with your guide for the meeting point.' : site.meeting,
      );
      meet.dataset.step = '0';
      if (received && !e.time) el('p', 'Check with your guide for the meeting time.', meet);
      if (!received) {
        el('p', site.crew, meet);
        el('p', 'Confirm the date, time and a dry meeting spot with your guide.', meet);
      }
      if (e.host || e.message) {
        const welcome = el('blockquote', '', meet);
        if (e.host) el('strong', e.host, welcome);
        if (e.message) el('p', e.message, welcome);
      }
      if (received) {
        el('p', 'Confirm the meeting address with your guide before leaving.', meet, 'fine');
        el('h3', 'Dive site', meet);
      }
      if (place.pinIsWater)
        el(
          'p',
          'Water can cover the pin. Park where signs allow and check the entry with your guide.',
          meet,
          'fine',
        );
      link(
        meet,
        place.pinIsWater ? site.meeting + ' · Google Maps' : 'Lake parking · ' + site.meeting,
        pin,
      );
      const route = chapter(
        'At the water',
        e.goal === 'To discuss' ? 'Choosing a route' : (Outing.goalLabel?.(e.goal) ?? e.goal),
        site.route[e.goal],
      );
      route.dataset.step = '1';
      const goal = e.goal;
      if (goal !== 'Shore orientation') el('p', night ? site.afterDark : site.conditions, route);
      if (!shore) {
        const values = chapter(
          'At the briefing',
          'Proposed dive',
          'Check your computer’s altitude settings. Agree on limits with your guide at the lake.',
        );
        values.dataset.step = '2';
        if (e.profile.duration && e.profile.turn && !Outing.issue(e.profile) && !e.swim)
          el(
            'p',
            'The gas estimate assumes a turn at ' +
              +e.profile.duration[0] / 2 +
              ' min. Agree on the actual turn time and pressure with your guide. Allow time for the return, ascent and any stops.',
            values,
          );
        const tags = el('div', '', values, 'dive-types');
        tags.setAttribute('role', 'group');
        tags.setAttribute('aria-label', 'Dive types');
        el('strong', 'Prepare for', tags);
        if (night)
          el(
            'p',
            'Night preview follows the meeting time. Confirm how much light you’ll have at entry and exit.',
            values,
            'fine',
          );
        const types = [
          ['altitude', 'Altitude'],
          ['visibility', 'Limited Vis'],
          ['freshwater', 'Freshwater'],
          place.tag(goal),
        ];
        if (night) types.push(['night', 'Night']);
        for (const [term, text] of types) {
          const tag = el('button', text, tags);
          tag.dataset.term = term;
          tag.setAttribute('aria-haspopup', 'dialog');
        }
        updateValues = GuestPlan.limits({
          $,
          el,
          values,
          edition: e,
          Outing,
          Itinerary: typeof Itinerary === 'undefined' ? null : Itinerary,
          proof,
          setUnits,
          title: place.timing,
          changed: (system) => {
            units = system;
          },
          note: 'Minutes and seconds from descent. Confirm the route and available depth with your guide.',
        });
      }
      const landmarks = chapter(place.landmark, 'Get your bearings', site.landmarks);
      const chart = el('div', '', landmarks, 'atlas');
      if (shore)
        updateValues = () => {
          units = $('display-units').value;
        };
      // Neither the host's what-if slider nor the session's display scale
      // is part of an invitation. The shared map opens at its reference level.
      repaint = globalThis.CoveAtlas?.tour(chart, goal, level(), 0, undefined, () => units === 'SI');
      if (goal === 'Shore orientation') {
        const end = chapter(
          'On foot',
          place.walkBack,
          'Let’s pick our way back together. Which landmarks can you still see from the shore?',
        );
        logButton(end);
        return;
      }
      const team = chapter(
        'Buddy check',
        'Before we get wet',
        'We’ll pair up, check our gear, confirm who has the dive flag and practice signals. Anyone can call the dive.',
      );
      el('p', flag(site, units === 'SI').join(' '), team).id = 'flag-distance';
      link(team, site.rulesLabel, site.rules);
      for (const { links } of DiveSiteConfig.localRules)
        for (const rule of links) link(team, rule.title, rule.href);
      const after = chapter(
        'After the dive',
        'Back on shore',
        'We’ll count everyone in and warm up. Check the site before you log in MySSI' +
          (received && e.leader ? ' and add ' + Outing.buddyName(e) + ' as a buddy.' : '.'),
      );
      after.dataset.step = '3';
      el('p', place.care, after);
      logButton(after);
    }
    return { display, refreshMap, refreshUnits };
  }

  return { when, dark, flag, mount };
})();
