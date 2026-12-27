// DS-REQ-060–070. Render computed quantities, scope and source assumptions from shared modules.
(() => {
  'use strict';
  const { el, box, text, icon, link, btn, heading, callout, fmt, section } = DS;
  const {
    quantity: q,
    stat,
    form,
    environment,
    cylinder,
    tank,
    display,
    label,
    pressureText,
    send,
    take,
  } = DS.fields;
  const T = DiveTools;
  const catalog = [
    [
      'mod',
      'Nitrox & MOD',
      'cylinder',
      'Compare maximum operating depth and oxygen pressure.',
      'Breathing gas',
    ],
    [
      'ean',
      'Target mix',
      'flask-conical',
      'Find the oxygen percentage corresponding to depth and ppO₂.',
      'Breathing gas',
    ],
    [
      'ppo2',
      'Oxygen pressure',
      'gauge',
      'Read partial pressure in ATA and bar at a chosen depth.',
      'Breathing gas',
    ],
    [
      'narcosis',
      'Narcosis & EAD',
      'atom',
      'Compare two equivalent narcotic depths and equivalent air depth.',
      'Breathing gas',
    ],
    [
      'density',
      'Gas density',
      'wind',
      'Compare a mix with air at the same pressure and temperature.',
      'Breathing gas',
    ],
    [
      'sac',
      'SAC & RMV',
      'timer',
      'Measure consumption from a timed cylinder pressure drop.',
      'Supply & team',
    ],
    [
      'cylinder',
      'Cylinder supply',
      'gauge',
      'How long would a chosen pressure interval last at one depth?',
      'Supply & team',
    ],
    [
      'reserve',
      'Shared gas',
      'users-round',
      'Compare gas use during a response, an ascent and a pause.',
      'Supply & team',
    ],
    [
      'weight',
      'Weight check',
      'weight',
      'Estimate a starting range for an AL80 and the suit you’re wearing.',
      'Water & equipment',
    ],
    [
      'lift',
      'Buoyancy change',
      'waves',
      'See what changes when the same kit moves to denser water.',
      'Water & equipment',
    ],
    [
      'pressure',
      'Water pressure',
      'droplets',
      'Compare absolute pressure, gauge pressure and depth.',
      'Water & equipment',
    ],
    [
      'altitude',
      'Altitude & pressure',
      'mountain',
      'Estimate station pressure using a standard atmosphere.',
      'Profile studies',
    ],
    [
      'ndl',
      'No-stop limits',
      'clock-3',
      'Explore the first whole minute that changes a model ascent.',
      'Profile studies',
    ],
  ].map(([id, title, shape, description, group]) => ({ id, title, shape, description, group }));
  const related = (label, href) => el('a', { class: 'more', href }, label, icon('arrow-up-right', 16));
  const sources = {
    oxygen: ['DAN · Breathing gases', 'https://dan.org/alert-diver/article/breathing-gases/'],
    sac: [
      'DAN · Estimating air consumption',
      'https://dan.org/alert-diver/article/estimating-your-air-consumption/',
    ],
    weight: [
      'Alberta Underwater Council · Diver safety',
      'https://www.albertaunderwatercouncil.com/diver-safety',
    ],
    limits: ['DAN · Weight Up!', 'https://dan.org/alert-diver/article/weight-up/'],
    pressure: ['NOAA · Pressure definitions', 'https://www.weather.gov/bou/pressure_definitions'],
    altitude: ['DAN · Diving at altitude', 'https://dan.org/alert-diver/article/diving-at-altitude/'],
    model: ['DecoTengu · Model comparison', 'https://wrobell.dcmod.org/decotengu/usage.html'],
    end: [
      'GUE · General standards §2.2',
      'https://www.gue.com/files/Standards_and_Procedures/GUE-Standards-v10.4.pdf#page=13',
    ],
    ideal: [
      'NASA · Ideal gas equation',
      'https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/equation-of-state-ideal-gas-2/',
    ],
  };
  const reading = (ids) =>
    el(
      'details',
      { class: 'math-note' },
      el('summary', {}, 'Reference notes'),
      box(
        'stack',
        ...ids.map((id) =>
          DS.privateMode
            ? text(sources[id][0])
            : el(
                'a',
                { href: sources[id][1], target: '_blank', rel: 'noopener noreferrer', class: 'more' },
                sources[id][0],
                icon('external-link', 15),
              ),
        ),
        DS.privateMode
          ? text('Check the model notes in your local checkout.', 'muted small')
          : el(
              'a',
              {
                href: 'https://github.com/xasmodeanx/DiVeslate/blob/main/docs/MODEL.md',
                class: 'more',
                target: '_blank',
                rel: 'noopener noreferrer',
              },
              'Equations, units & limits',
              icon('external-link', 15),
            ),
      ),
    );
  const number = (n, unit, digits = 2) => fmt(n, digits) + ' ' + unit;
  function targetText(value) {
    if (value > 100) return 'Above 100%';
    if (Math.floor(Number(value.toFixed(3))) > Math.floor(value)) return '< ' + Math.ceil(value) + '% O₂';
    return fmt(value, 3) + '% O₂';
  }
  const vertical = (values) =>
    box(
      'tool-stats',
      values.map((row) => stat(...row)),
    );
  const comparison = (name, desc) => box('calculation-note', el('strong', {}, name), el('p', {}, desc));
  const range = (low, high, type) =>
    low === high ? q(low, type, 1) : fmt(display(low, type), 1) + '–' + q(high, type, 1);
  const approxDepth = (m) => (m === null ? 'Below surface pressure' : q(m, 'depth', 1));
  const gases = new Set(['mod', 'ppo2', 'ean']);
  const breathing = new Set(['density', 'narcosis']);
  const situation = new Set([
    'mod',
    'ppo2',
    'ean',
    'density',
    'narcosis',
    'sac',
    'pressure',
    'ndl',
    'cylinder',
    'reserve',
  ]);
  const tankModes = new Set(['sac', 'cylinder', 'reserve']);
  /** A one-screen directory with direct links and keyboard search through the global command list. */
  function gallery(root) {
    root.append(
      heading(
        'Planning tools',
        'Toolbox',
        'Choose a calculation. Set the site conditions and check the assumptions next to each result.',
        link('Profile lab', '#lab', 'activity'),
      ),
    );
    root.append(
      box(
        'tool-feature',
        el(
          'a',
          { href: '#lab', class: 'feature-lab' },
          box('symbol', icon('activity', 28)),
          box(
            '',
            text('ZH-L16C · Study', 'eyebrow'),
            el('h2', {}, 'Build a profile'),
            el('p', {}, 'Compare tissues, gas switches and model stops in 3D.'),
          ),
          icon('arrow-up-right'),
        ),
        el(
          'a',
          { href: '#lab/road', class: 'feature-lab road' },
          box('symbol', icon('mountain-snow', 28)),
          box(
            '',
            text('After the dive', 'eyebrow'),
            el('h2', {}, 'Drive to higher ground'),
            el('p', {}, 'Compare group histories, time at the surface and the passes along a route.'),
          ),
          icon('arrow-up-right'),
        ),
      ),
    );
    for (const group of new Set(catalog.map((c) => c.group))) {
      root.append(
        el(
          'section',
          { class: 'group' },
          section(group),
          box(
            'tool-grid',
            catalog
              .filter((c) => c.group === group)
              .map((c) =>
                el(
                  'a',
                  { class: 'tool-card', href: '#tools/' + c.id },
                  box('symbol', icon(c.shape, 21)),
                  box('', el('h3', {}, c.title), el('p', {}, c.description)),
                  icon('chevron-right', 16),
                ),
              ),
          ),
        ),
      );
    }
    root.append(
      box(
        'group',
        callout(
          'For learning and comparison',
          'Check your training, measured conditions and equipment. These examples cannot establish a safe dive or travel time.',
          'warn',
        ),
      ),
    );
  }

  /** Numeric fields are canonical in memory. Inactive controls are excluded, including prior cylinder choices. */
  function controls(id, F, seed) {
    const n = F.number;
    const list = [];
    const grid = (...rows) => box('form-grid', rows);
    const depth = (name = 'Depth') =>
      n('depthM', name, seed.depthM ?? (DS.metric ? 20 : 60 * T.footM), 'depth');
    const o2 = (def = 32) => n('o2', 'Oxygen', seed.o2 ?? def, '%');
    const he = (def = 0) => n('he', 'Helium', seed.he ?? def, '%');
    const start = () =>
      n('startBar', 'Start pressure', seed.startBar ?? (DS.metric ? 200 : 3000 * T.psiBar), 'gauge');
    const speed = () => n('upMMin', 'Ascent rate', seed.upMMin ?? 9, 'speed');
    const rmv = (base = 18) => n('rmvLMin', 'RMV per diver', seed.rmvLMin ?? base, 'rmv');
    if (gases.has(id))
      list.push(
        grid(depth('Target depth'), o2()),
        n(
          'limitAta',
          'Chosen ppO₂ limit',
          seed.limitAta ?? 1.4,
          'ATA',
          'An example limit. Follow your training and phase-specific limits.',
        ),
      );
    if (breathing.has(id))
      list.push(
        grid(depth(), n('temperatureC', 'Gas temperature', seed.temperatureC ?? 20, 'temp')),
        grid(o2(21), he(35)),
      );
    if (id === 'sac')
      list.push(
        grid(start(), n('endBar', 'End pressure', DS.metric ? 100 : 1500 * T.psiBar, 'gauge')),
        grid(n('minutes', 'Elapsed time', 25, 'min'), depth('Mean depth')),
      );
    if (id === 'pressure') list.push(depth());
    if (id === 'cylinder')
      list.push(
        grid(start(), n('markerBar', 'Pressure marker', DS.metric ? 60 : 900 * T.psiBar, 'gauge')),
        grid(depth(), rmv()),
      );
    if (id === 'reserve')
      list.push(
        grid(depth(), n('divers', 'Divers sharing', 2)),
        grid(rmv(30), n('responseMin', 'Response time', 1, 'min')),
        grid(speed(), n('pauseM', 'Pause depth', 5, 'depth')),
        n('pauseMin', 'Pause duration', 3, 'min'),
      );
    const clearCheck = () => F.set('lastLb', null);
    if (id === 'weight')
      list.push(
        n('bodyLb', 'Body weight without gear', DS.metric ? 75 / T.kgPerLb : 165, 'mass', '', {
          changed: clearCheck,
        }),
        F.pick(
          'suit',
          'Exposure suit',
          [
            ['wet3', '3 mm wetsuit'],
            ['wet5', '5 mm wetsuit'],
            ['wet6', '6 mm full · guide estimate'],
            ['wet7', '7 mm with hood & gloves'],
            ['neoprene', 'Neoprene drysuit'],
            ['light', 'Shell with light layers · guide estimate'],
            ['heavy', 'Shell with heavy layers'],
          ],
          'wet7',
          clearCheck,
        ),
        F.pick(
          'waterType',
          'Water',
          [
            ['fresh', 'Fresh water'],
            ['salt', 'Salt water'],
          ],
          'fresh',
          clearCheck,
        ),
        n(
          'lastLb',
          'Lead on your last check',
          null,
          'mass',
          'Optional. Use a check with the same kit and water. Changing weight, suit or water clears this field.',
          { optional: true },
        ),
      );
    if (id === 'lift')
      list.push(
        n(
          'displacedL',
          'Displaced water',
          100,
          'L',
          'Use the measured displacement of your rig or another object.',
        ),
        grid(
          n('fromDensity', 'First water', 1000, 'kg/m³'),
          n('toDensity', 'Second water', 1025, 'kg/m³'),
        ),
      );
    if (id === 'altitude')
      list.push(
        n('elevationM', 'Site elevation', DS.metric ? 1500 : 5000 * T.footM, 'altitude'),
        grid(
          depth(),
          F.pick(
            'density',
            'Water',
            [
              ['1000', 'Fresh water'],
              ['1025', 'Salt water'],
            ],
            '1000',
          ),
        ),
      );
    if (id === 'ndl')
      list.push(
        depth(),
        grid(o2(21), he()),
        grid(n('downMMin', 'Descent rate', seed.downMMin ?? 18, 'speed'), speed()),
        n(
          'gfHigh',
          'Gradient factor high',
          seed.gfHigh ?? 85,
          '%',
          'The study starts at equilibrium on air at this station. It excludes earlier dives and recent altitude changes.',
        ),
      );
    if (tankModes.has(id)) list.push(cylinder(F, seed));
    if (situation.has(id)) list.push(environment(F, seed, id === 'ndl'));
    return list;
  }
  /** One analytic gas relationship in three physical dimensions, including the selected fill. */
  function oxygenPlot(v, host, previous) {
    const levels = [v.mix.o2, ...[21, 32, 36, 50].filter((x) => x !== v.mix.o2)];
    const end = Math.min(150, Math.max(40, v.depthM + 5));
    const depths = [
      ...new Set([v.depthM, ...Array.from({ length: 101 }, (_, j) => (end * j) / 100)]),
    ].sort((a, b) => a - b);
    const lines = levels.map((o2, i) => ({
      color: o2 === v.mix.o2 ? '#5ae4d2' : ['#8bacd2', '#bba5ff', '#f9b871', '#c2bd81'][i - 1],
      points: depths.map((depthM) => {
        const value = T.oxygen({ ...v, depthM, mix: { o2, he: 0 } });
        return [display(depthM, 'depth'), value.oxygenAta, o2];
      }),
    }));
    for (const o2 of [Math.min(...levels), Math.max(...levels)])
      lines.push({
        dashed: true,
        annotation: true,
        color: '#ff9c83',
        points: [
          [0, v.limitAta, o2],
          [display(end, 'depth'), v.limitAta, o2],
        ],
      });
    const axes = [
      { label: 'Depth · ' + label('depth'), min: 0 },
      { label: 'ppO₂ · ATA', min: 0, format: (value) => fmt(value, 3) },
      { label: 'Oxygen · %' },
    ];
    // Only a display-unit change supplies a previous chart. Its canonical
    // depth and mix grids are identical, so the cursor has the same meaning.
    let cursor = previous ? previous.index : depths.indexOf(v.depthM);
    const picker = DS.select(
      levels.map((percent, index) => [index, percent + '% O₂' + (index ? '' : ' · entered')]),
      0,
      (value) => inspect(cursor, +value),
      { 'aria-label': 'Compare oxygen mix' },
    );
    const position = DS.modelView.sampleControl(
      'Comparison depth',
      depths.map((m) => display(m, 'depth')),
      (i) => inspect(i, +picker.value),
    );
    const reading = el('output', { class: 'gas-reading' });
    const view = {
      title: 'Depth, mix & oxygen pressure',
      lines,
      axes,
      externalReading: true,
      pickSeries: true,
      cursor,
      onPick: inspect,
    };
    const chart = previous?.chart ?? DivePlot.create(host, view);
    if (previous) {
      host.append(chart.mount);
      chart.update(view);
    }
    function inspect(index, series) {
      cursor = index;
      picker.value = String(series);
      const pp = lines[series].points[index][1];
      const depth = q(depths[index], 'depth', 2);
      const words = depth + ' · ' + levels[series] + '% O₂ · ' + pressureText(pp, v.limitAta);
      const above = T.oxygen({
        ...v,
        depthM: depths[index],
        mix: { o2: levels[series], he: 0 },
      }).aboveLimit;
      reading.classList.toggle('over-limit', above);
      reading.textContent = words + (above ? ' · Above ' + v.limitAta + ' ATA' : '');
      position.set(index, reading.textContent);
      chart.select(index, series);
    }
    host.append(box('gas-compare', picker, position.slider, reading));
    inspect(cursor, previous?.series ?? 0);
    return {
      chart,
      get index() {
        return cursor;
      },
      get series() {
        return +picker.value;
      },
    };
  }
  /** Display a bounded result, assumptions and cautions together. Never display a previous result on error. */
  function result(id, data) {
    const v = { ...data, density: Number(data.density), mix: { o2: data.o2, he: data.he ?? 0 } };
    if (tankModes.has(id)) v.tank = tank(data);
    const items = [],
      details = [],
      notices = [],
      links = [];
    let name,
      value,
      subtitle = '',
      refs = [],
      graph = false;
    const extra = (...rows) => items.push(...rows);
    const note = (title, body) => details.push(comparison(title, body));
    const warn = (title, body) => notices.push(callout(title, body, 'warn'));
    const lowSurface = (ata) => {
      if (T.comparePressure(ata, 0.16) < 0)
        warn(
          'Low surface oxygen pressure',
          'With ' +
            v.mix.o2 +
            '% O₂, surface ppO₂ is ' +
            pressureText(ata, 0.16) +
            '. This is below the 0.16 ATA study threshold. Check the breathing gas, altitude and need for travel gas.',
        );
    };
    if (gases.has(id)) {
      const x = T.oxygen(v);
      const mod =
        x.modStatus === 'outside'
          ? 'Outside range'
          : x.modM === null
            ? 'No depth'
            : DS.metric
              ? x.modFloorM + ' m'
              : x.modFloorFt + ' ft';
      const pp = pressureText(x.oxygenAta, v.limitAta);
      const mix = x.wholeO2Percent === null ? 'No air or EAN' : fmt(x.wholeO2Percent, 0) + '% O₂';
      const primary = {
        mod: [
          'Maximum operating depth',
          mod,
          x.modStatus === 'within'
            ? 'Whole ' + (DS.metric ? 'metres' : 'feet') + ' rounded down at the chosen limit.'
            : 'No MOD is available within the supported depth range.',
        ],
        ppo2: ['Oxygen partial pressure', pp, number(x.oxygenBar, 'bar', 3) + ' in dry gas.'],
        ean: [
          'Oxygen at or below target',
          mix,
          x.wholeO2Percent === null
            ? 'The target is below 21% oxygen.'
            : 'Whole percent rounded down, capped at 100%.',
        ],
      }[id];
      [name, value, subtitle] = primary;
      const entered = v.mix.o2 + '% O₂';
      if (id !== 'mod') extra(['MOD for ' + entered, mod]);
      if (id !== 'ppo2')
        extra(['ppO₂ for ' + entered, pp, number(x.oxygenBar, 'bar', 3) + ' at target depth']);
      if (id !== 'ean') extra(['Highest whole % at or below limit', mix]);
      extra(
        ['Ambient', number(x.ambientBar, 'bar', 3), number(x.ambientAta, 'ATA', 3)],
        ['Calculated O₂ at limit', targetText(x.fractionAtTargetPct)],
      );
      if (x.modM === null)
        warn(
          'Above the limit at the surface',
          'The entered ' + entered + ' exceeds ' + v.limitAta + ' ATA before descent.',
        );
      else if (x.modStatus === 'outside')
        warn(
          'Beyond the calculator range',
          'The theoretical depth is beyond 150 m (492 ft). No operating depth is shown.',
        );
      else if (x.aboveLimit)
        warn(
          'Above the chosen limit',
          'The entered ' + entered + ' gives ' + pp + ' at this depth, above ' + v.limitAta + ' ATA.',
        );
      if (x.wholeO2Percent === null)
        warn(
          'Outside enriched air',
          'No oxygen percentage from 21% to 100% fits the chosen limit. A different gas requires its own checks and training.',
        );
      lowSurface(x.minPpO2Ata);
      note(
        'What changes with depth',
        'Multiply absolute ambient pressure by the oxygen fraction. For MOD, divide your limit by that fraction and subtract surface pressure before converting back to depth.',
      );
      note(
        'Before using a mix',
        'Analyze and label the cylinder. A partial pressure comparison omits exposure time, decompression and other gas constraints.',
      );
      links.push(related('Try the oxygen demo', '#classroom/dalton'));
      graph = true;
      refs = ['oxygen'];
    } else if (breathing.has(id)) {
      const x = T.breathing(v);
      [name, value, subtitle] =
        id === 'density'
          ? [
              'Ideal dry gas density',
              number(x.densityGL, 'g/L', 3),
              'At the entered pressure and gas temperature.',
            ]
          : [
              'Equivalent narcotic depth',
              approxDepth(x.endBothM),
              'This comparison counts oxygen and nitrogen as narcotic.',
            ];
      extra(
        ['END · O₂ + N₂', approxDepth(x.endBothM)],
        ['END · N₂ only', approxDepth(x.endNitrogenM)],
        ['Equivalent air depth', approxDepth(x.eadM)],
        ['Oxygen pressure', pressureText(x.oxygenAta, x.oxygenAta < 0.16 ? 0.16 : 1.4)],
        ['Mix density', number(x.densityGL, 'g/L')],
        ['Air density', number(x.airGL, 'g/L')],
      );
      note(
        'Two assumptions',
        'One convention counts oxygen and nitrogen. The other counts nitrogen alone. Both compare against air with 79% nitrogen at the same station. Below surface pressure means there is no matching underwater depth.',
      );
      note(
        'One comparison at a time',
        'Equivalent air depth matches nitrogen pressure. Neither END nor density predicts personal impairment or work of breathing. Density uses the ideal gas law.',
      );
      lowSurface(x.surfaceOxygenAta);
      if (T.comparePressure(x.oxygenAta, 1.4) > 0)
        warn(
          'Check oxygen exposure',
          'The unrounded pressure exceeds 1.40 ATA at depth. Compare the gas with each phase’s oxygen limit.',
        );
      refs = ['end', 'ideal', 'oxygen'];
    } else if (id === 'pressure') {
      const x = T.pressure(v);
      name = 'Absolute pressure';
      value = number(x.ambientBar, 'bar', 3);
      subtitle = number(x.ambientAta, 'ATA', 3) + ' including the atmosphere.';
      extra(['Water alone', number(x.gaugeBar, 'bar', 3)], ['Surface ratio', fmt(x.ratio, 3) + '×']);
      note(
        'Why the surface matters',
        'Pressure at depth equals local station pressure plus the weight of the water column per unit area. A weather report adjusted to sea level gives a different value.',
      );
      links.push(related('Try Boyle’s law', '#classroom/boyle'));
      refs = ['pressure'];
    } else if (id === 'sac') {
      const x = T.consumption(v);
      name = 'Respiratory minute volume';
      value = q(x.litresMin, 'rmv', 2);
      subtitle = 'Surface-equivalent volume at 1 atm.';
      extra(
        ['Pressure SAC', q(x.barMin, 'sac', 2)],
        ['Interval gas used', q(x.usedL, 'volume', 2)],
        ['Mean pressure', number(x.ambientBar, 'bar', 3)],
        ['Reference', '1.01325 bar'],
      );
      if (x.aboveRating)
        warn('Above rated fill', 'Check this cylinder’s pressure rating and your entries.');
      note(
        'Pressure versus volume',
        'SAC is a pressure rate tied to this cylinder. RMV converts it to a volume rate. Both use a pressure drop divided by time and corrected for mean absolute pressure.',
      );
      note(
        'Choose one interval',
        'Use time-weighted mean depth and stable gauge readings from the same supply. Leaks, inflation and temperature can change the apparent consumption.',
      );
      links.push(
        btn(
          'Use RMV in cylinder supply',
          () => send('tools/cylinder', { ...v, rmvLMin: x.litresMin }),
          'arrow-right',
        ),
      );
      refs = ['sac'];
    } else if (id === 'cylinder') {
      const x = T.cylinder(v);
      name = 'Time to pressure marker';
      value = number(x.minutes, 'min', 1);
      subtitle = 'Constant depth, one diver and constant RMV.';
      extra(
        ['Available gas', q(x.availableL, 'volume')],
        ['Use at depth', q(x.usageLMin, 'rmv')],
        ['Pressure drop', q(x.barMin, 'sac')],
      );
      if (x.aboveRating) warn('Above rated fill', 'Check the cylinder rating.');
      warn(
        'No return allowance',
        'This consumes gas down to your marker at one depth. It includes no transit, shared gas, stops or emergency reserve.',
      );
      note(
        'Capacity model',
        'Rated volume uses a linear pressure ratio. Internal volume uses ideal gas expansion at the same temperature. Both use 1 atm for free gas.',
      );
      refs = ['sac'];
    } else if (id === 'reserve') {
      const x = T.reserve(v);
      name = 'Shared gas use';
      value = q(x.totalL, 'volume');
      subtitle = number(x.minutes, 'min', 1) + ' across the selected segments.';
      extra(
        ['Gauge drop', q(x.dropBar, 'gauge', 1)],
        ['Response', q(x.responseL, 'volume')],
        ['Travel', q(x.ascentL, 'volume')],
        ['Pause', q(x.pauseL, 'volume')],
      );
      warn(
        'Segment estimate only',
        'This assumes a single shared supply. It does not determine a required reserve, decompression stops, extra delays or a complete emergency plan.',
      );
      note(
        'How it adds up',
        'Volume at each leg equals total breathing rate times the duration times mean pressure in ATA. The sum is converted to a drop on the selected cylinder.',
      );
      refs = ['sac'];
    } else if (id === 'weight') {
      const x = T.weight({ ...v, tankType: 'al80' });
      name = 'Starting estimate';
      value = range(x.lowLb, x.highLb, 'mass');
      subtitle = 'Single AL80 · ' + (v.waterType === 'salt' ? 'Salt water' : 'Fresh water');
      extra(
        ['Freshwater base', range(x.baseLowLb, x.baseHighLb, 'mass')],
        ['Water adjustment', q(x.additionalLb, 'mass', 1)],
      );
      if (v.lastLb !== null) {
        if (v.lastLb < 0 || v.lastLb > 180)
          throw Object.assign(RangeError('Check the lead from your last weighting.'), {
            fields: ['lastLb'],
          });
        extra(['Last check', q(v.lastLb, 'mass', 1)]);
      }
      if (!x.sourceTable)
        warn(
          'Guide estimate',
          'This suit allowance is inherited from the site guides. The cited source table does not specify this combination.',
        );
      if (v.waterType === 'salt')
        note(
          'Saltwater adjustment',
          'The table uses rounded body weight in pounds. This example uses its ' +
            x.tableWeightLb +
            ' lb band.',
        );
      warn(
        'Check in the water',
        'Check with a qualified professional in controlled shallow water, wearing the full kit. Account for a lighter cylinder at the end. Body composition, layers and the backplate all matter.',
      );
      note(
        'Record the result',
        'Keep the verified weight with the actual suit, cylinder, undergarments and water type. Recheck after a change.',
      );
      refs = ['weight', 'limits'];
    } else if (id === 'lift') {
      const x = T.lift(v);
      name = 'Change in uplift';
      value = (x.changeKg > 0 ? '+' : '') + q(x.changeKg, 'weight', 2);
      subtitle = 'Equivalent mass of displaced water.';
      extra(
        ['First water', q(x.fromKg, 'weight')],
        ['Second water', q(x.toKg, 'weight')],
        ['Force change', number(x.changeN, 'N', 1)],
      );
      note(
        'Fixed volume',
        'Buoyant force is the weight of displaced water. This comparison holds volume constant. A compressible suit or bladder changes with depth.',
      );
      links.push(related('See the buoyancy demo', '#classroom/buoyancy'));
      refs = ['limits'];
    } else if (id === 'altitude') {
      const x = T.altitude(v);
      name = 'Estimated station pressure';
      value = number(x.estimateBar, 'bar', 4);
      subtitle = 'Standard atmosphere · no weather correction.';
      extra(
        ['Ambient at depth', number(x.ambientBar, 'bar', 3)],
        ['Pressure ratio', fmt(x.ratio, 3) + '×'],
        ['Same ratio at sea level', q(x.seaLevelEquivalentM, 'depth', 1)],
      );
      warn(
        'Use local measurements',
        'A pressure ratio cannot establish depth limits, a dive profile or a wait before driving. Recent altitude changes and earlier dives matter.',
      );
      links.push(related('Open the road study', '#lab/road'));
      refs = ['pressure', 'altitude'];
    } else if (id === 'ndl') {
      const input = { ...v, gfLow: Math.min(v.gfHigh, 30), history: 'equilibrium' };
      const x = DS.fields.study('ndl', input);
      name = 'No-stop model estimate';
      value =
        x.status === 'capped'
          ? 'Through ' + x.throughMin + ' min'
          : x.limitMin === null
            ? 'No whole minute'
            : x.limitMin + ' min';
      subtitle =
        'Time from the start of descent. ZH-L16C at a constant high GF for direct ascent on ' +
        DivePlanning.readableMix(v.mix) +
        '.';
      extra(
        ['Descent', number(x.descentMin, 'min')],
        ['At depth', x.levelMin == null ? 'Unresolved' : number(x.levelMin, 'min')],
        [
          'Start of first failed ascent',
          Number.isFinite(x.firstFailMin) ? number(x.firstFailMin, 'min') : 'Beyond search',
        ],
        ['ppO₂ at depth', pressureText(x.ppO2Ata, x.ppO2Ata < 0.16 ? 0.16 : 1.4)],
      );
      if (T.comparePressure(x.ppO2Ata, 1.4) > 0 || T.comparePressure(x.surfaceOxygenAta, 0.16) < 0)
        warn(
          'Check the breathing gas',
          'This example crosses an oxygen pressure screen. The model estimate does not account for oxygen toxicity or hypoxia.',
        );
      warn(
        'Single-dive study only',
        'Earlier dives, travel, acclimatization and oxygen exposure are outside this estimate. Use your training and appropriate dive computer. No clearance is given.',
      );
      note(
        'How the boundary is found',
        'The model tests a direct ascent on the same mix at arrival, then at each whole minute from the start of descent. The search ends at the first failure or 360 minutes.',
      );
      if (x.witness) {
        const at = x.witness.afterMin;
        const position =
          at === 0
            ? 'at the start of that ascent'
            : x.witness.atSurface
              ? 'at the surface'
              : (at < 0.01 ? 'less than 0.01 min' : number(at, 'min')) + ' into that ascent';
        note(
          'What failed',
          'For an ascent starting at ' +
            number(x.firstFailMin, 'min') +
            ', tissue ' +
            x.limitingCompartment +
            ' exceeded its model limit ' +
            position +
            '. The crossing could have started earlier. The model uses 16 numbered tissues to represent gas uptake and release at different rates.',
        );
      }
      if (x.status === 'on arrival')
        warn(
          'No hold to compare',
          'An ascent that starts as soon as the descent ends fails this check. The profile lab requires time at depth.',
        );
      else {
        const capped = x.status === 'capped';
        const bottomMin = capped ? x.throughMin : x.firstFailMin;
        note(
          'What opens in the lab',
          capped
            ? 'The search stopped at ' +
                bottomMin +
                ' minutes. The lab opens that same elapsed time. The no-stop boundary is unknown.'
            : 'The lab opens ' +
                bottomMin +
                ' minutes. Inspect this profile in the lab. A stop table is withheld if the model finds a crossing or cannot finish its checks.',
        );
        links.push(
          btn(
            'Inspect ' + bottomMin + ' min in profile lab',
            () => send('lab', { ...input, bottomMin }),
            'activity',
          ),
        );
      }
      refs = ['model', 'altitude'];
    }
    return { name, value, subtitle, items, details, notices, links, refs, graph, v };
  }
  function calculator(root, entry) {
    const { id, title, description } = entry;
    const seed = take('tools/' + id) || {};
    const F = form(show);
    const picker = DS.select(
      catalog.map((r) => [r.id, r.title]),
      id,
      (name) => {
        location.hash = 'tools/' + name;
      },
      { 'aria-label': 'Choose a tool' },
    );
    const panel = box(
      'panel calc-controls stack',
      box('section-title', el('h2', {}, 'Your inputs'), icon(entry.shape)),
      controls(id, F, seed),
    );
    const output = el('section', {
      class: 'calc-output stack',
      'aria-label': 'Calculation result',
      tabindex: -1,
    });
    const live = el('span', { role: 'status', class: 'tool-preview', id: 'tool-status' });
    const jump = btn(
      'See result',
      () => {
        output.focus({ preventScroll: true });
        output.scrollIntoView({ block: 'start' });
      },
      'arrow-down',
      'button',
    );
    const flow = box('calc-preview', live, jump);
    const head = box('tool-back', link('All tools', '#tools', 'arrow-left', 'more'), picker);
    const graph = box('tool-graph');
    let plot;
    function show(origin) {
      output.replaceChildren();
      const previous = origin === 'units' ? plot : null;
      if (!previous) plot?.chart.dispose();
      plot = null;
      graph.replaceChildren();
      try {
        const r = result(id, F.values());
        F.feedback(live.id);
        live.textContent =
          r.name +
          ' · ' +
          r.value +
          (r.notices.length ? ' · ' + r.notices[0].querySelector('strong').textContent : '');
        flow.classList.toggle('preview-caution', !!r.notices.length);
        output.append(
          box(
            'result-lead',
            text(r.name, 'eyebrow'),
            el('strong', { 'data-answer': id }, r.value),
            el('p', {}, r.subtitle),
          ),
          ...r.notices,
          vertical(r.items),
          ...r.details,
        );
        if (r.links.length) output.append(box('actions', r.links));
        output.append(reading(r.refs));
        if (r.graph) {
          try {
            plot = oxygenPlot(r.v, graph, previous);
            graph.append(
              el(
                'p',
                { class: 'footnote' },
                'Teal traces your mix. The dashed lines mark your chosen limit. Tap any curve or move the slider to compare a reading. Your calculation above stays the same.',
              ),
            );
          } catch {
            previous?.chart.dispose();
            graph.replaceChildren(callout('Graph unavailable', 'Use the values above.'));
          }
        }
      } catch (error) {
        previous?.chart.dispose();
        const message =
          error instanceof RangeError ? F.describe(error) : 'Check this combination of inputs.';
        live.textContent = 'No result · ' + message;
        flow.classList.add('preview-caution');
        F.feedback(live.id, error);
        output.replaceChildren(callout('No result', message, 'warn'));
      }
    }
    root.append(
      head,
      heading('Toolbox', title, description),
      flow,
      box('calc-layout', panel, output),
      graph,
    );
    DS.onLeave(() => {
      plot?.chart.dispose();
      F.dispose();
    });
    show();
  }
  function view(root, [id]) {
    const item = catalog.find((c) => c.id === id);
    if (item) calculator(root, item);
    else gallery(root);
  }
  DS.register('tools', 'Toolbox', 'calculator', view, 'Gas, ballast, pressure and no-stop estimates');
  const names = {
    mod: ['MOD', 'Nitrox'],
    ean: ['EANx', 'EAN'],
    sac: ['SAC', 'RMV'],
    narcosis: ['END', 'EAD'],
    ndl: ['NDL', 'NDLs', 'no decompression limit'],
    weight: ['ballast', 'weights'],
  };
  for (const tool of catalog)
    DS.commands.push({
      label: tool.title,
      href: '#tools/' + tool.id,
      shape: tool.shape,
      subtitle: tool.description,
      tags: names[tool.id],
    });
})();
