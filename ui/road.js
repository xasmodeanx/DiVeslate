// DS-REQ-072. Keep the route, people and model context visible beside each comparison.
(() => {
  'use strict';
  const { el, box, text, btn, link, tool, heading, callout, icon, select, fmt } = DS;
  const { quantity: q, stat, form, send } = DS.fields;
  const { table, title, pct, minute, bar, margin: signed } = DS.modelView;
  const station = (p) => p.surface.ambientBar;
  const who = (i) => 'Diver ' + (i + 1);
  const colors = ['#62e6d3', '#f9b573', '#acacfd', '#df89bd', '#83c7ff', '#d0eb96'];
  const home = () => link('Profile lab', '#lab', 'arrow-left', 'more');
  function example(presets) {
    const people = [20, 29].map((depthM, i) => {
      const input = {
        ...presets('air'),
        site: 'custom',
        stationBar: 0.85,
        depthM,
        bottomMin: 25,
        history: 'equilibrium',
      };
      const plan = DS.fields.study('plan', input);
      return {
        surface: plan.final,
        site: 'custom',
        dives: [{ input, plan }],
        sinceMin: i === 0 ? 30 : 0,
      };
    });
    return {
      example: true,
      people,
      road: {
        source: 'elevations',
        startElevationM: 1450,
        routeComplete: true,
        historyComplete: true,
        gfHigh: 85,
        waitMin: 30,
        waypoints: [
          { afterMin: 20, elevationM: 2350 },
          { afterMin: 45, elevationM: 3150 },
          { afterMin: 90, elevationM: 2650 },
        ],
      },
    };
  }
  /** Display graph, limiting point and independent person clocks. A margin never triggers a permission verdict. */
  function view(host, study, isExample, selection) {
    const { track, divers } = study;
    const when = (p) => (p.afterMin === 0 ? 'At departure' : minute(p.afterMin) + ' into the drive');
    const graph = box('road-chart');
    const field = select(
      [
        ['margin', 'Pressure margin'],
        ['gf', 'Gradient factor'],
        ['pressure', 'Route pressure'],
      ],
      selection.field ?? 'margin',
      (v) => {
        selection.field = v;
        draw();
      },
      { 'aria-label': 'Road graph' },
    );
    const selector = select(
      divers.map((d, i) => [String(i), who(i)]),
      selection.diver ?? String(study.limitingDiver - 1),
      (v) => {
        selection.diver = v;
        draw();
        scrub(index);
      },
      { 'aria-label': 'Inspect diver' },
    );
    const readings = box('tool-stats');
    const control = DS.modelView.sampleControl(
      'Minutes along route',
      divers[0].series.map((p) => p.afterMin),
      scrub,
    );
    const initial =
      selection.time == null
        ? divers[study.limitingDiver - 1].series.indexOf(study.worst)
        : control.nearest(selection.time);
    const lead = box('study-current');
    let index = Math.max(initial, 0),
      plot;
    const label = track.estimated ? 'Estimated bar' : 'Absolute bar';
    const change = track.summit.elevationM;
    const key = box('road-key');
    function draw() {
      const rows = [...divers].sort(
        (a, b) => Number(b.number === +selector.value + 1) - Number(a.number === +selector.value + 1),
      );
      const reading = field.value;
      const lines = rows.map((d) => ({
        color: colors[(d.number - 1) % colors.length],
        dashed: d.number > 6,
        points: d.series.map((p) => [
          p.afterMin,
          reading === 'gf' ? p.maxGF * 100 : reading === 'margin' ? p.marginBar : p.bar,
          reading === 'pressure' ? p.requiredBar : d.number,
        ]),
      }));
      if (reading === 'pressure') lines.splice(1);
      const axes = [
        { label: 'Drive · min', min: 0 },
        { label: reading === 'gf' ? 'Maximum GF · %' : reading === 'margin' ? 'Margin · bar' : label },
        reading === 'pressure'
          ? { label: 'Model limit · bar' }
          : { label: 'Diver', min: 1, max: Math.max(2, divers.length) },
      ];
      key.replaceChildren(
        ...rows
          .filter((_, i) => reading !== 'pressure' || !i)
          .map((d) => {
            const tag = text(who(d.number - 1) + (d.number > 6 ? ' · dashed' : ''), 'badge');
            tag.style.color = colors[(d.number - 1) % colors.length];
            return tag;
          }),
      );
      const data = {
        title: reading === 'pressure' ? 'Ambient and model limit' : 'Along the drive',
        axes,
        lines,
        cursor: index,
        pickSeries: lines.length > 1,
        onPick: (i, lane) => {
          if (lane) {
            selector.value = String(rows[lane].number - 1);
            draw();
          }
          scrub(i);
        },
      };
      try {
        if (plot) plot.update(data);
        else plot = DivePlot.create(graph, data);
      } catch {
        plot?.dispose();
        plot = null;
        graph.replaceChildren(
          callout('Graph unavailable', 'Use the slider and tables to compare this study.'),
        );
      }
    }
    function scrub(i) {
      index = i;
      const d = divers[+selector.value],
        p = d.series[i];
      selection.time = p.afterMin;
      selection.diver = selector.value;
      const elapsed = d.elapsedAtDepartureMin + p.afterMin;
      control.set(i, when(p));
      const person = text(who(d.number - 1), 'badge');
      person.style.color = colors[(d.number - 1) % colors.length];
      lead.replaceChildren(
        person,
        el('strong', {}, when(p)),
        text(minute(elapsed) + ' since surfacing', 'muted small'),
      );
      readings.replaceChildren(
        stat(label, bar(p.bar)),
        stat('Model limit', bar(p.requiredBar), 'Tissue ' + p.compartment),
        stat('Pressure margin', signed(p.marginBar)),
        stat('Peak tissue GF', pct(p.maxGF)),
      );
      plot?.select(index);
    }
    host.append(
      box(
        'result-lead road-margin',
        text(
          (isExample ? 'Fictional group · ' : '') +
            'Selected delay · ' +
            minute(study.waitMin) +
            ' · model only',
          'eyebrow',
        ),
        el('strong', {}, signed(study.worst.marginBar)),
        el(
          'p',
          {},
          'Smallest sampled margin · ' + who(study.limitingDiver - 1) + ' · ' + when(study.worst) + '.',
        ),
        el(
          'p',
          { class: 'limit-cue' },
          'Even a positive margin cannot tell you when it’s safe to leave.',
        ),
      ),
      box(
        'calculation-note',
        el('strong', {}, 'Reading the margin'),
        el(
          'p',
          {},
          'Subtract the model limit at the selected gradient factor from ambient pressure. A negative margin means at least one simulated tissue exceeds that limit. A negative tissue GF means the inert gas pressure in that tissue is below ambient pressure.',
        ),
      ),
      box(
        'tool-stats',
        stat('Lowest pressure', bar(track.summit.bar), when(track.summit)),
        stat(
          track.estimated ? 'Highest point' : 'End of route',
          track.estimated ? q(change, 'altitude', 0) : bar(track.destination.bar),
          track.estimated ? 'Standard atmosphere estimate' : 'Supplied pressure',
        ),
      ),
      box(
        'profile-stage stack',
        box('lab-row road-controls', field, selector),
        graph,
        key,
        lead,
        control.slider,
        readings,
      ),
      box(
        'panel stack',
        title(
          'Compare the group',
          'Results account for each person’s time out of the water before the common delay.',
        ),
        table(
          'Individual histories at the selected delay',
          ['Diver', 'At departure', 'Lowest sampled margin', 'Point on drive', 'At destination'],
          divers.map((d, i) => [
            who(i),
            minute(d.elapsedAtDepartureMin),
            signed(d.worst.marginBar),
            minute(d.worst.afterMin),
            signed(d.arrival.marginBar),
          ]),
        ),
      ),
      box(
        'panel stack',
        title(
          'Compare delays',
          'Each row models the same route. The highlighted row follows your delay setting.',
        ),
        callout(
          'Model comparison only',
          'No row tells you when it’s safe to leave. The lowest sampled margin may come before the destination. The peak GF may belong to another diver. Values between samples can differ.',
          'warn',
        ),
        table(
          'Additional delay, lowest sampled margin and highest sampled GF',
          [
            'Delay',
            'Diver at minimum',
            'Margin',
            'Time at minimum',
            'Highest sampled GF',
            'Diver at peak',
            'Time at peak',
          ],
          study.comparisons.map((c) => [
            c.waitMin === study.waitMin
              ? box('chosen-delay', minute(c.waitMin), el('span', {}, 'Selected delay'))
              : minute(c.waitMin),
            who(c.limitingDiver - 1),
            signed(c.worst.marginBar),
            minute(c.worst.afterMin),
            pct(c.maxGF),
            who(c.peakDiver - 1),
            minute(c.peak.afterMin),
          ]),
          { lead: study.comparisons.findIndex((c) => c.waitMin === study.waitMin), wide: true },
        ),
      ),
      comparisonNotes(),
    );
    draw();
    scrub(index);
    return () => plot?.dispose();
  }
  function comparisonNotes() {
    return box(
      'stack',
      box(
        'calculation-note',
        el('strong', {}, 'What this comparison misses'),
        el(
          'p',
          {},
          'It follows a linear pressure change between each pair of road points, sampling at most 15 seconds apart. Missing passes, weather, time after arrival, individual health, exertion and other risk factors can change the outcome.',
        ),
      ),
      box(
        'calculation-note',
        el('strong', {}, 'Before going higher'),
        el(
          'p',
          {},
          'Use current dive records and the actual route with qualified dive and altitude guidance. A suggested interval for a flight does not evaluate this drive.',
        ),
      ),
      DS.privateMode
        ? text('See docs/MODEL.md for scope and references.', 'muted small')
        : el(
            'a',
            {
              class: 'more',
              href: 'https://dan.org/alert-diver/article/diving-at-altitude/',
              rel: 'noopener noreferrer',
              target: '_blank',
            },
            'DAN · Diving at altitude',
            icon('external-link', 16),
          ),
    );
  }

  /** Session-only route draft. Never store personal names, coordinates, weather or an assumed destination. */
  DS.drive = function (root, group, presets, resetGroup) {
    let cancel = () => {};
    function open() {
      cancel();
      root.replaceChildren();
      let session;
      try {
        session = group.people.length ? group : example(presets);
        // A retained profile could have come from an earlier editor or chart.
        for (const person of session.people) {
          if (!person.dives?.length || person.dives.some((d) => d.plan?.audit?.coverage?.version !== 1))
            throw RangeError(
              'The interval check is unavailable. Reload this edition before studying a profile.',
            );
        }
        if (typeof signed !== 'function')
          throw RangeError(
            'The road readings are unavailable. Reload this edition before comparing delays.',
          );
      } catch (error) {
        root.append(
          home(),
          callout(
            'No route comparison',
            error instanceof RangeError ? error.message : 'This profile is unavailable.',
            'warn',
          ),
        );
        return;
      }
      const demo = !!session.example;
      const people = session.people;
      const first = people[0].dives[0].input;
      const site = DiveCatalog.find((s) => s.id === first.site);
      const bar0 = station(people[0]);
      const anchor = { site: first.site, stationBar: bar0 };
      const settings = demo
        ? session.road
        : DiveJourney.bindRoute(
            session.road || { source: 'elevations', gfHigh: 85, waitMin: 0, waypoints: [{}, {}] },
            anchor,
            site ? site.altitudeFt * 0.3048 : null,
          );
      const moved = !demo && !!session.road && session.road !== settings;
      const F = form(schedule, { auto: false });
      const inputs = box('panel stack lab-controls');
      const results = el('section', {
        class: 'lab-results stack',
        tabindex: -1,
        'aria-label': 'Road comparison',
      });
      const indicators = el('span', { class: 'tool-preview', role: 'status' });
      const routeHost = box('dynamic-rows');
      const groupCards = box('dynamic-rows');
      const entries = [],
        descriptions = [];
      const selection = {};
      let timer = 0,
        cleanup = null,
        alive = true;
      const mode = () => F.get('source');
      const review = () => {
        if (!demo) F.set('routeComplete', false);
      };
      const setKind = () => {
        F.show('startElevationM', mode() === 'elevations');
        for (const entry of entries) {
          entry.fields.show('elevationM', mode() === 'elevations');
          entry.fields.show('bar', mode() === 'pressures');
        }
        review();
      };
      const newPoint = btn('Add a road point', () => addPoint({}, true), 'plus');
      function number() {
        entries.forEach((e, i) => {
          e.caption.textContent = i === entries.length - 1 ? 'Destination' : 'Road point ' + (i + 1);
        });
        newPoint.disabled = entries.length >= 30;
      }
      function addPoint(p, notify) {
        const fields = form(
          () => {
            review();
            schedule();
          },
          { auto: false },
        );
        const caption = el('strong');
        const remove = tool('Remove road point', 'trash-2', () => {
          const i = entries.indexOf(item);
          if (i < 0) return;
          entries.splice(i, 1);
          fields.dispose();
          card.remove();
          number();
          review();
          schedule();
          newPoint.focus();
        });
        const card = box(
          'dynamic-row',
          box('lab-row', caption, remove),
          box(
            'form-grid',
            fields.number('afterMin', 'From departure', p.afterMin, 'min'),
            fields.number('elevationM', 'Elevation', p.elevationM, 'altitude'),
            fields.number('bar', 'Pressure', p.bar, 'bar abs'),
          ),
        );
        const item = { caption, fields };
        entries.push(item);
        fields.show('elevationM', mode() === 'elevations');
        fields.show('bar', mode() === 'pressures');
        routeHost.append(card);
        number();
        if (notify) {
          review();
          schedule();
          fields.input('afterMin').focus();
        }
      }
      const pressureChoice = F.pick(
        'source',
        'Route values',
        [
          ['elevations', 'Elevations · estimate pressure'],
          ['pressures', 'Absolute station pressures'],
        ],
        settings.source,
        setKind,
      );
      const origin = F.number(
        'startElevationM',
        'Site elevation',
        settings.startElevationM,
        'altitude',
        'Check the starting elevation against the actual water level.',
        { changed: review },
      );
      F.show('startElevationM', mode() === 'elevations');
      const passed = F.tick(
        'routeComplete',
        demo
          ? 'Assume the example has every climb, pass, stop and destination.'
          : 'I included every climb, pass, stop and the destination.',
        settings.routeComplete,
      );
      const complete = F.tick(
        'historyComplete',
        demo
          ? 'Assume both example histories cover earlier dives, arrival and surface intervals.'
          : 'Each study accounts for earlier dives, arrival and surface intervals.',
        settings.historyComplete,
      );
      const delay = F.number(
        'waitMin',
        'Additional delay for everyone',
        settings.waitMin,
        'min',
        'Count from the shared starting clock, after each person’s own surface time.',
      );
      const gf = F.number(
        'gfHigh',
        'Comparison GF',
        settings.gfHigh,
        '%',
        'Fixed for the road segment. This choice changes the displayed margin.',
      );
      for (const point of settings.waypoints) addPoint(point, false);
      const description = (person) =>
        person.dives
          .map(
            (d, i) =>
              (i ? minute(d.input.interval) + ' at the surface. ' : '') +
              'Dive ' +
              (i + 1) +
              ' · ' +
              q(d.input.depthM, 'depth', 1) +
              ' · ' +
              minute(d.plan.runtimeMin) +
              ' · ' +
              DivePlanning.readableMix(d.input.mix),
          )
          .join('. ');
      for (const [i, person] of people.entries()) {
        const desc = el('p', { class: 'footnote' }, description(person));
        descriptions.push(desc);
        const at = F.number('since' + i, 'Already out at the common clock', person.sinceMin, 'min', '', {
          changed: () => {
            if (!demo) F.set('historyComplete', false);
          },
        });
        const actions = box('actions');
        if (!demo)
          actions.append(
            btn(
              'Edit profile',
              () => {
                if (group.road) group.road.historyComplete = false;
                person.pendingReview = true;
                group.editing = i;
                location.hash = 'lab';
              },
              'pen-line',
              'plain-button',
            ),
            tool('Remove ' + who(i), 'trash-2', () => {
              people.splice(i, 1);
              if (people.length === 0) resetGroup();
              else if (group.road) {
                group.road.historyComplete = false;
                if (i === 0) group.road.routeComplete = false;
              }
              open();
            }),
          );
        groupCards.append(
          box(
            'dynamic-row',
            box('lab-row', el('strong', {}, who(i)), actions),
            person.pendingReview &&
              callout(
                'Original history retained',
                'No update was applied to this diver. Check the dives below before confirming the group history.',
                'warn',
              ),
            desc,
            at,
          ),
        );
      }
      const addDiver = btn(
        'Build another diver’s profile',
        () => {
          send('lab', {
            ...presets('air'),
            site: first.site,
            stationBar: first.stationBar,
            density: first.density,
          });
        },
        'plus',
      );
      addDiver.disabled = people.length >= 12;
      inputs.append(
        box('lab-row', el('h2', {}, 'Surface time'), icon('clock-3', 19)),
        delay,
        gf,
        box(
          'form-section',
          box('subheading', icon('users-round', 19), 'Group histories'),
          groupCards,
          !demo && addDiver,
          complete,
        ),
        box(
          'form-section',
          box('subheading', icon('route', 19), demo ? 'Example route' : 'Your route'),
          el(
            'p',
            { class: 'footnote' },
            (site?.name || 'Initial station') +
              ' · ' +
              fmt(bar0, 5) +
              ' bar absolute. Include the highest pass, even when camp is lower.',
          ),
          moved &&
            callout(
              'Starting point changed',
              'The route still has your waypoints. Check the new starting elevation or pressure, the route and all histories again.',
              'warn',
            ),
          pressureChoice,
          origin,
          routeHost,
          newPoint,
          passed,
        ),
      );
      const preset = box(
        'road-delays',
        ...[0, 60, 180, 360, 720].map((v) =>
          btn(
            v ? fmt(v / 60, 0) + ' h' : 'Now',
            () => {
              F.set('waitMin', v);
              schedule();
            },
            null,
            'button',
          ),
        ),
      );
      delay.after(preset);
      if (!demo) {
        const clear = btn(
          'Remove the group',
          () => {
            DS.message(
              'Remove this study?',
              el(
                'p',
                {},
                'The group profiles and route exist only in this tab. Remove them and return to the fictional example?',
              ),
              box(
                'actions',
                btn('Keep study', () => document.getElementById('notice').close(), null, 'button'),
                btn(
                  'Remove group',
                  () => {
                    document.getElementById('notice').close();
                    resetGroup();
                    open();
                  },
                  'trash-2',
                ),
              ),
            );
          },
          'trash-2',
          'plain-button',
        );
        inputs.append(clear);
      }
      function read() {
        const values = F.values();
        const waypoints = entries.map((e) => e.fields.values());
        const divers = people.map((person, i) => ({
          surface: person.surface,
          sinceMin: values['since' + i],
        }));
        session.road = {
          origin: anchor,
          source: mode(),
          startElevationM: values.startElevationM,
          waypoints,
          waitMin: values.waitMin,
          gfHigh: values.gfHigh,
          routeComplete: values.routeComplete,
          historyComplete: values.historyComplete,
        };
        divers.forEach((d, i) => {
          people[i].sinceMin = d.sinceMin;
        });
        return {
          ...session.road,
          divers,
          stationBar: bar0,
          compareMin: [0, 30, 60, 120, 240, 360, 720, 1080, 1440, 2160, 2880],
        };
      }
      function compute() {
        if (!alive) return;
        try {
          const request = read();
          const study = DiveJourney.study(request);
          results.replaceChildren();
          cleanup = view(results, study, demo, selection);
          indicators.textContent =
            (demo ? 'Example · ' : '') +
            'Selected delay · ' +
            minute(study.waitMin) +
            ' · lowest sampled margin · ' +
            signed(study.worst.marginBar) +
            '. This cannot tell you when it’s safe to leave.';
        } catch (error) {
          const msg = error instanceof RangeError ? error.message : 'Check the inputs and history.';
          results.replaceChildren(callout('No route comparison', msg, 'warn'));
          indicators.textContent = 'No route comparison · ' + msg;
        }
      }
      function schedule() {
        if (!alive) return;
        clearTimeout(timer);
        cleanup?.();
        cleanup = null;
        results.replaceChildren(el('p', { class: 'muted' }, 'Checking the route…'));
        indicators.textContent = 'Checking the route…';
        // Keep valid sibling fields while a partial input is being edited.
        try {
          read();
        } catch {
          const value = (fields, id) => {
            try {
              return fields.get(id);
            } catch {
              return null;
            }
          };
          session.road = {
            origin: anchor,
            source: mode(),
            startElevationM: value(F, 'startElevationM'),
            gfHigh: value(F, 'gfHigh'),
            waitMin: value(F, 'waitMin'),
            historyComplete: false,
            routeComplete: false,
            waypoints: entries.map(({ fields }) => ({
              afterMin: value(fields, 'afterMin'),
              elevationM: value(fields, 'elevationM'),
              bar: value(fields, 'bar'),
            })),
          };
          for (const [i, person] of people.entries()) person.sinceMin = value(F, 'since' + i);
        }
        timer = setTimeout(compute, 135);
      }
      const units = () => {
        descriptions.forEach((p, i) => {
          p.textContent = description(people[i]);
        });
        schedule();
      };
      document.addEventListener('diveunits', units);
      const openResult = btn(
        'View study',
        () => {
          results.focus({ preventScroll: true });
          results.scrollIntoView({ block: 'start' });
        },
        'arrow-down',
      );
      root.append(
        home(),
        heading(
          'After the dive',
          'Road to altitude',
          'Compare how route pressure and time out of the water affect each diver’s modeled tissues.',
        ),
        callout(
          demo ? 'Fictional group and road' : 'Model study · this tab only',
          demo
            ? 'This example uses two invented profiles. Your draft is separate. The elevations and times are fictional. No comparison can tell you when to leave.'
            : 'Review the complete route and each history. No verified road or destination is filled in. Closing this tab clears the study. A model cannot determine whether the group can safely drive.',
          'warn',
        ),
        box(
          'lab-row lab-start',
          text(
            (demo ? 'Example' : 'Group') +
              ' · ' +
              people.length +
              ' diver' +
              (people.length === 1 ? '' : 's'),
            'eyebrow',
          ),
          demo ? link('Build a profile', '#lab', 'activity') : text('In memory only', 'muted small'),
        ),
        box('calc-preview', indicators, openResult),
        box('lab-layout', inputs, results),
      );
      compute();
      cancel = () => {
        alive = false;
        clearTimeout(timer);
        cleanup?.();
        entries.forEach((e) => e.fields.dispose());
        F.dispose();
        document.removeEventListener('diveunits', units);
      };
    }
    open();
    DS.onLeave(() => cancel());
  };
})();
