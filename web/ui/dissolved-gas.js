// DS-REQ-021/030/034/070. Constant-pressure model steps for uptake and washout.
(() => {
  'use strict';
  const { box, el, fmt, field, select, depth } = DS;
  const { register, choices, range, note } = DS.experiments;
  const { sea, pressure, watch, pad, foot, reset, readings, palette, column } = DS.teaching;
  const { halves } = Nitrogen;
  const { rest, equilibrium, advance } = DiveExposure;
  const bar = (value) => fmt(value, 3) + ' bar';
  /** Start at equilibrium on air, then expose all compartments to a different, fixed nitrogen tension. */
  function step(depthM, minutes, release) {
    const surface = equilibrium(sea.stationBar);
    const deepBar = pressure(depthM).ambientBar;
    const atDepth = DiveExposure.airEquilibrium(deepBar);
    const [from, target] = release ? [atDepth, surface] : [surface, atDepth];
    const state = advance({ ...from, ambientBar: target.ambientBar }, target.ambientBar, minutes, rest);
    return { from: from.nitrogenBar[0], target: target.nitrogenBar[0], tensions: state.nitrogenBar };
  }
  function view(s, controls, detail) {
    const p = palette(s),
      display = readings(s);
    let minutes = 16,
      depthM = 20,
      release = false,
      index = 1;
    const rack = s.group(undefined, [0, -1.8, 0]);
    s.block(rack, p.dark, [10.26, 0.38, 2.55], [0, -0.2, 0]);
    s.block(rack, p.steel, [10.28, 0.055, 2.57], [0, -0.067, 0]);
    s.block(rack, p.iron, [10.37, 0.1, 2.6], [0, -0.19, 0]);
    const glasses = Array.from(halves, (_, i) => {
      const tube = s.part(s.group(rack, [(i - 7.5) * 0.612, 0, i % 2 ? 0.5 : -0.5]), 'T' + i);
      s.cyl(tube, p.iron, 0.299, 0.16, [0, 0.06, 0]);
      s.cyl(tube, p.glass, 0.25, 4.26, [0, 2.18, 0]);
      s.cyl(tube, p.steel, 0.265, 0.09, [0, 4.345, 0]);
      s.ring(tube, p.ice, 0.25, 0.015, [0, 4.24, 0], 'y');
      s.ring(tube, p.iron, 0.274, 0.032, [0, 0.13, 0], 'y');
      const hot = s.group(tube);
      s.ring(hot, p.gold, 0.27, 0.04, [0, 4.39, 0], 'y');
      s.ring(hot, p.gold, 0.297, 0.025, [0, 0.18, 0], 'y');
      const target = s.ring(tube, p.glow, 0.267, 0.023, [0, 1, 0], 'y');
      const plain = column(s, tube, p.blue, 0.225),
        chosen = column(s, tube, p.amber, 0.225);
      return { tube, hot, target, plain, chosen };
    });
    const focus = s.group(rack);
    const tag = s.pin(focus, [0, 4.43, 0], 'T2', 'top');
    s.frame(12.91, 7.8, [0.32, 0.32], [0, 0.7, 0]);
    const choice = select(
      halves.map((t, i) => [i, 'T' + (i + 1) + ' · ' + fmt(t) + ' min half-time']),
      index,
      changeIndex,
      { 'aria-label': 'Select a compartment' },
    );
    const mode = choices(
      'Direction of the change',
      [
        ['gain', 'Uptake'],
        ['loss', 'Washout'],
      ],
      'gain',
      (value) => {
        release = value === 'loss';
        update();
      },
    );
    const depthSlider = range(
      'Higher pressure at',
      5,
      36,
      0.5,
      depthM,
      (v) => depth(v, 2),
      (v) => {
        depthM = v;
        update();
      },
      'depth',
    );
    const duration = range(
      'Elapsed time',
      0,
      1440,
      0.1,
      minutes,
      (v) => fmt(v) + ' min',
      (v) => {
        minutes = v;
        update();
      },
      'min',
    );
    const presets = choices(
      'Use half-times',
      [
        [0, 'Start'],
        [1, '1 half-time'],
        [2, '2 half-times'],
      ],
      -1,
      (n) => setTime(n * halves[index]),
    );
    const answer = el('p', { class: 'result-copy' });
    const numbers = box('detail-grid');
    const more = el('details', {}, el('summary', {}, 'Compare all 16 compartments'));
    const table = el('table', { class: 'tissue-table' });
    more.append(box('demo-table', table));
    function changeIndex(value) {
      index = Number(value);
      choice.value = String(index);
      update();
    }
    function setTime(value) {
      minutes = value;
      duration.set(value);
      update();
    }
    s.select((id) => changeIndex(id.slice(1)));
    function update() {
      depthSlider.update();
      const { from, target, tensions } = step(depthM, minutes, release);
      const fraction = minutes === 0 ? 0 : (tensions[index] - from) / (target - from);
      const t = halves[index];
      const n = minutes / t;
      const percent = fraction > 0.99995 ? 'Over 99.99%' : fmt(fraction * 100, 2) + '%';
      display(
        ['T' + (index + 1) + ' · nitrogen', bar(tensions[index]), 'amber'],
        ['Change completed', percent],
      );
      const k = 1.12;
      glasses.forEach(({ tube, hot, plain, chosen, target: marker }, i) => {
        const selected = i === index;
        hot.visible = selected;
        marker.position.y = 0.17 + k * target;
        plain(selected ? 0 : k * tensions[i], 0.17);
        chosen(selected ? k * tensions[i] : 0, 0.17);
        if (selected) focus.position.copy(tube.position);
      });
      tag.firstChild.textContent = 'T' + (index + 1);
      presets.set([0, 1, 2].find((v) => Math.abs(n - v) < 1e-8));
      numbers.replaceChildren(
        DS.fields.stat('Start', bar(from)),
        DS.fields.stat('Target · teal ring', bar(target)),
      );
      answer.textContent =
        'After ' +
        fmt(minutes) +
        ' min, T' +
        (index + 1) +
        ' has covered ' +
        percent.toLowerCase() +
        ' of the pressure change. Its half-time is ' +
        fmt(t) +
        ' min.';
      table.replaceChildren(
        el(
          'thead',
          {},
          el(
            'tr',
            {},
            ['Model', 'Half-time', 'N₂ tension'].map((v) => el('th', { scope: 'col' }, v)),
          ),
        ),
        el(
          'tbody',
          {},
          tensions.map((v, i) =>
            el(
              'tr',
              { 'data-active': String(i === index) },
              el('th', { scope: 'row' }, 'T' + (i + 1)),
              el('td', {}, fmt(halves[i]) + ' min'),
              el('td', {}, bar(v)),
            ),
          ),
        ),
      );
      s.paint();
    }
    controls.append(
      pad(
        'Watch the gap close',
        mode.host,
        field('Select a compartment', choice),
        depthSlider.host,
        duration.host,
        presets.host,
        answer,
        reset(() => {
          release = false;
          mode.set('gain');
          depthM = 20;
          depthSlider.set(depthM);
          index = 1;
          choice.value = String(index);
          setTime(16);
        }),
      ),
    );
    detail.append(
      note(
        'How much is left after two half-times?',
        'Each half-time halves the remaining difference from the new equilibrium. Tap another tube. It has the same target and a different clock.',
      ),
      pad(
        'Nitrogen in solution',
        numbers,
        el(
          'p',
          {},
          'Henry’s law relates the equilibrium amount of a dissolved gas to its partial pressure at a fixed temperature. The tubes show modeled nitrogen tension. The half-times describe how quickly it changes.',
        ),
        more,
        foot(
          'An ideal step between two equilibria, with no transit. ZH-L16C, 16 compartments, 79.02% inert gas, salt water, sea level. Each tube is a mathematical model. No actual tissue, dive or ascent is depicted.',
        ),
      ),
    );
    return watch(update);
  }
  register({
    id: 'henry',
    title: 'Dissolved nitrogen',
    tag: 'Gas laws',
    shape: 'beaker',
    description:
      'Pick a compartment. See how far nitrogen moves toward a new equilibrium in one half-time, then two.',
    view,
  });
})();
