// DS-REQ-021/030/034/062–064. Same gas-law functions in the toolbox and on screen.
(() => {
  'use strict';
  const { el, box, text, fmt, depth } = DS;
  const { pressureText } = DS.fields;
  const { register, range, choices, note } = DS.experiments;
  const {
    sea,
    pressure,
    at,
    ata,
    liters,
    pad,
    foot,
    reset,
    readings,
    watch,
    palette,
    vessel,
    arrow,
    column,
  } = DS.teaching;
  const { stat } = DS.fields;
  const { atm } = DiveTools;
  const formula = (value) => el('p', { class: 'math-rule' }, value);
  const ideal = 'One sealed sample of ideal gas. The dots stand for the same amount of gas throughout.';
  /** Side-by-side sealed piston chambers. The mobile wall tracks volume, not a sphere diameter. */
  function piston(stage, p, x, initial) {
    const { group, ball, ring, cyl } = stage;
    const body = group(undefined, [x, -2.23, 0]);
    const tint = initial ? p.sky : p.mint;
    vessel(stage, p, body, 1.16, 4.85, tint, 25);
    const sample = column(
      stage,
      body,
      initial ? stage.glass(0x3aacec, 0.21) : stage.glass(0x18f6c3, 0.26),
      1.14,
    );
    const lid = group(body);
    cyl(lid, p.steel, 1.148, 0.22, [0, 0.11, 0]);
    cyl(lid, p.iron, 1.155, 0.085, [0, 0.105, 0]);
    cyl(lid, tint, 1.08, 0.064, [0, 0.248, 0]);
    ring(lid, p.dark, 0.85, 0.046, [0, 0.291, 0], 'y');
    cyl(lid, p.iron, 0.38, 0.17, [0, 0.33, 0]);
    cyl(lid, p.brass, 0.26, 0.065, [0, 0.44, 0], 'y', 8);
    const dots = Array.from({ length: 60 }, (_, i) => {
      const angle = i * 2.399963;
      const distance = 0.2 + 0.78 * Math.sqrt(((i * 19) % 60) / 60);
      return ball(
        body,
        i % 4 === 1 ? (initial ? p.blue : p.mint) : p.pale,
        0.057,
        [Math.cos(angle) * distance, 0, Math.sin(angle) * distance],
        12,
      );
    });
    const arrows = initial
      ? []
      : [-0.74, 0.74].map((dx) => arrow(stage, lid, p.gold, [dx, 1.28, 0.2], Math.PI));
    const tag = stage.pin(body, [0, 4.94, 0], initial ? 'Start' : 'Test', 'top');
    return (ratio, difference, label) => {
      const height = ratio * 3.58;
      sample(height);
      lid.position.y = height;
      for (const [i, item] of dots.entries())
        item.position.y = 0.09 + ((height - 0.18) * (i + 0.5)) / dots.length;
      for (const a of arrows) {
        const length = 0.42 + Math.min(1, Math.abs(difference) * 0.53);
        a.obj.rotation.z = difference < 0 ? 0 : Math.PI;
        a.obj.position.y = difference < 0 ? 0.38 : 0.38 + length;
        a.obj.visible = Math.abs(difference) > 0.001;
        if (a.obj.visible) a.set(length);
      }
      tag.firstChild.textContent = label;
    };
  }
  function pistonPair(s) {
    const p = palette(s);
    const a = piston(s, p, -1.93, true),
      b = piston(s, p, 1.93, false);
    s.block(s.root, p.dark, [7.36, 0.23, 3.15], [0, -2.63, 0]);
    s.block(s.root, p.iron, [7.44, 0.045, 3.2], [0, -2.51, 0]);
    s.block(s.root, p.sky, [2.3, 0.043, 0.05], [-1.94, -2.63, 1.59]);
    s.block(s.root, p.mint, [2.3, 0.043, 0.05], [1.94, -2.63, 1.59]);
    s.frame(9, 7.84, [0.27, 0.21], [0, 0.27, 0]);
    return { a, b };
  }
  function boyle(s, controls, detail) {
    const pair = pistonPair(s),
      display = readings(s);
    let ambient = 2;
    const equation = formula('');
    const info = el('p', { class: 'result-copy' });
    const slider = range(
      'Take the sample deeper',
      1,
      5,
      0.025,
      ambient,
      (value) => depth(at(value), 2),
      (value) => {
        ambient = value;
        refresh();
      },
      'depth',
      (value) => at(value),
    );
    const stop = choices(
      'Absolute pressure',
      [
        [1, '1 ATA'],
        [2, '2 ATA'],
        [3, '3 ATA'],
        [4, '4 ATA'],
      ],
      ambient,
      (value) => {
        ambient = value;
        slider.set(value);
        refresh();
      },
    );
    function refresh() {
      const result = DiveTools.bubble({
        volumeL: 2,
        fromBar: atm,
        toBar: pressure(at(ambient)).ambientBar,
        fromC: 20,
        toC: 20,
      });
      pair.a(1, 0, '2 L');
      pair.b(result.ratio, ambient - 1, liters(result.finalL));
      stop.set(ambient);
      slider.update();
      display(['Absolute pressure', ata(ambient), 'blue'], ['Air pocket', liters(result.finalL)]);
      equation.textContent = '2 L × 1 ATA ÷ ' + fmt(ambient, 3) + ' ATA = ' + liters(result.finalL);
      info.textContent =
        'The pocket keeps ' +
        fmt(result.ratio * 100, 1) +
        '% of its surface volume. A spherical bubble would keep ' +
        fmt(result.radiusRatio * 100, 1) +
        '% of its radius.';
      s.paint();
    }
    controls.append(
      pad(
        'Compress a pocket of air',
        slider.host,
        stop.host,
        info,
        reset(() => {
          ambient = 1;
          slider.set(1);
          refresh();
        }),
      ),
    );
    detail.append(
      note(
        'If pressure doubles, what halves?',
        'Compare 1 to 2 ATA. Then try 2 to 3. The volume change is largest near the surface for equal changes in pressure.',
      ),
      pad(
        'Boyle’s law',
        equation,
        el(
          'p',
          {},
          'At a fixed temperature, absolute pressure times volume stays constant. The blue sample stays at the surface.',
        ),
        foot(
          ideal +
            ' Sea-level pressure and salt water at 1,025 kg/m³. The amber arrows show added pressure.',
        ),
      ),
    );
    return watch(refresh);
  }
  function warmth(s, controls, detail) {
    const pair = pistonPair(s),
      display = readings(s);
    let temp = 60,
      rigid = false;
    const title = el('h2');
    const equation = formula(''),
      info = el('p', { class: 'result-copy' });
    const slider = range(
      'Temperature after the change',
      -20,
      90,
      1,
      temp,
      (value) => DS.temp(value),
      (value) => {
        temp = value;
        refresh();
      },
      'temp',
    );
    const vesselMode = choices(
      'What stays constant?',
      [
        ['flex', 'Free piston'],
        ['rigid', 'Locked piston'],
      ],
      'flex',
      (value) => {
        rigid = value === 'rigid';
        refresh();
      },
    );
    // The question deliberately doubles a Celsius reading. Match both
    // positions to the slider even when it is labeled in Fahrenheit.
    const puzzle = note('Would doubling the Celsius reading double the volume?', '');
    const baseline = foot('');
    const compare = (c) => (DS.metric ? DS.temp(c) : c + ' °C (' + DS.temp(c) + ')');
    function refresh() {
      const out = DiveTools.bubble({ volumeL: 2, fromBar: atm, toBar: atm, fromC: 20, toC: temp });
      puzzle.querySelector('p').textContent =
        'With the piston free, set ' +
        compare(20) +
        ', then ' +
        compare(40) +
        '. Gas-law ratios use absolute temperature in kelvins.';
      baseline.textContent =
        ideal +
        ' Both start at ' +
        DS.temp(20) +
        ' and 1 ATA. This low-pressure model does not describe a real cylinder fill.';
      const value = rigid ? ata(out.fixedVolumeBar / atm) : liters(out.finalL);
      pair.a(1, 0, rigid ? '1 ATA' : '2 L');
      pair.b(rigid ? 1 : out.ratio, 0, value);
      slider.update();
      title.textContent = rigid ? 'Gay-Lussac’s law' : 'Charles’s law';
      display(
        ['Absolute temperature', fmt(temp + 273.15, 2) + ' K', 'amber'],
        [rigid ? 'Pressure' : 'Volume', value],
      );
      equation.textContent =
        (rigid ? '1 ATA' : '2 L') + ' × ' + fmt(temp + 273.15, 2) + ' K ÷ 293.15 K = ' + value;
      info.textContent =
        (rigid ? 'The piston holds at 2 L. The pressure ' : 'Pressure holds at 1 ATA. The volume ') +
        (temp === 20
          ? 'returns to the starting value.'
          : (temp < 20 ? 'falls' : 'rises') + ' by ' + fmt(Math.abs((out.ratio - 1) * 100)) + '%.');
      s.paint();
    }
    controls.append(
      pad(
        'What can move?',
        vesselMode.host,
        slider.host,
        info,
        reset(() => {
          temp = 20;
          rigid = false;
          vesselMode.set('flex');
          slider.set(20);
          refresh();
        }),
      ),
    );
    detail.append(puzzle, box('demo-pad', title, equation, baseline));
    return watch(refresh);
  }
  /** A gas sample shows composition. A separate segmented instrument compares partial pressures. */
  function dalton(s, controls, detail) {
    const p = palette(s),
      display = readings(s);
    let depthM = 24,
      o2 = 32,
      limitAta = 1.4;
    const tank = s.group(undefined, [-1.59, -0.1, 0]);
    s.cyl(tank, p.water, 1.38, 2.9);
    for (const a of [-1, 1]) {
      const cap = s.ball(tank, p.glass, 1.38, [0, 1.45 * a, 0]);
      cap.scale.y = 0.51;
      s.ring(tank, p.iron, 1.38, 0.08, [0, a * 1.47, 0], 'y');
      s.ring(tank, p.steel, 1.38, 0.035, [0, a * 1.35, 0], 'y');
    }
    s.cyl(tank, p.iron, 1, 0.15, [0, -2.08, 0]);
    s.cyl(tank, p.steel, 0.5, 0.25, [0, 2.16, 0]);
    s.cyl(tank, p.dark, 0.36, 0.21, [0, 2.35, 0]);
    s.ring(tank, p.mint, 0.35, 0.035, [0, 2.4, 0], 'y');
    const beads = Array.from({ length: 100 }, (_, i) => {
      const a = i * 2.399963;
      const r = 1.18 * Math.sqrt(((i * 19) % 100) / 100);
      return s.ball(tank, p.sky, 0.122, [Math.cos(a) * r, (i - 49.5) * 0.029, Math.sin(a) * r], 15);
    });
    const gauge = s.group(undefined, [1.73, -2.18, 0]);
    vessel(s, p, gauge, 0.76, 4.58, p.mint, 21);
    const oxygen = column(s, gauge, p.mint, 0.72),
      nitrogen = column(s, gauge, p.blue, 0.72);
    const tick = s.group(gauge);
    s.ring(tick, p.gold, 0.83, 0.045, [0, 0, 0], 'y');
    s.block(tick, p.gold, [0.39, 0.05, 0.04], [0.95, 0, 0.085]);
    const tag = s.pin(gauge, [0, 4.68, 0], 'Total', 'top');
    s.pin(tank, [0, 2.55, 0], '100 dots', 'top');
    s.frame(8.5, 7.44, [-0.28, 0.215], [0, 0.15, 0]);
    const info = el('p', { class: 'result-copy' }),
      formulaText = formula(''),
      more = box('detail-grid');
    const depthSlider = range(
      'Depth',
      0,
      55,
      0.25,
      depthM,
      (v) => depth(v, 2),
      (v) => {
        depthM = v;
        refresh();
      },
      'depth',
    );
    const mix = range(
      'Oxygen in the mix',
      21,
      50,
      1,
      o2,
      (v) => v + '%',
      (v) => {
        o2 = v;
        refresh();
      },
      'percent',
    );
    const presets = choices(
      'Set an oxygen fraction',
      [
        [21, 'Air*'],
        [32, 'EAN32'],
        [36, 'EAN36'],
        [50, 'EAN50'],
      ],
      32,
      (value) => {
        o2 = value;
        mix.set(o2);
        refresh();
      },
    );
    const limits = choices(
      'Illustrative ppO₂ comparison',
      [
        [1.2, '1.2 ATA'],
        [1.4, '1.4 ATA'],
        [1.6, '1.6 ATA'],
      ],
      1.4,
      (value) => {
        limitAta = value;
        refresh();
      },
    );
    function refresh() {
      const out = DiveTools.oxygen({ ...sea, depthM, mix: { o2, he: 0 }, limitAta });
      const whole = DS.metric ? out.modFloorM + ' m' : out.modFloorFt + ' ft';
      const n2 = out.ambientAta - out.oxygenAta;
      const ppO2 = pressureText(out.oxygenAta, limitAta);
      const k = 4.58 / 7;
      for (const [i, item] of beads.entries()) item.material = (i * 53) % 100 < o2 ? p.mint : p.sky;
      tick.position.y = k * limitAta;
      oxygen(k * out.oxygenAta);
      nitrogen(k * n2, k * out.oxygenAta);
      tag.firstChild.textContent = ata(out.ambientAta);
      presets.set(o2);
      limits.set(limitAta);
      depthSlider.update();
      display(
        ['Oxygen · ppO₂', ppO2, out.aboveLimit ? 'warn' : ''],
        ['MOD · rounded down', whole, 'amber'],
      );
      more.replaceChildren(stat('Oxygen · teal', ppO2), stat('Nitrogen · blue', ata(n2)));
      info.textContent =
        (out.aboveLimit ? 'Above' : out.atLimit ? 'At' : 'Below') +
        ' the ' +
        ata(limitAta) +
        ' comparison line. The line applies to oxygen alone.';
      info.classList.toggle('alert-copy', out.aboveLimit);
      formulaText.textContent = fmt(o2 / 100, 2) + ' × ' + fmt(out.ambientAta, 6) + ' ATA ≈ ' + ppO2;
      s.paint();
    }
    controls.append(
      pad(
        'Mix, depth and oxygen',
        mix.host,
        presets.host,
        depthSlider.host,
        text('Compare oxygen pressure with', 'small muted'),
        limits.host,
        info,
        reset(() => {
          depthM = 24;
          o2 = 32;
          limitAta = 1.4;
          mix.set(o2);
          depthSlider.set(depthM);
          refresh();
        }),
      ),
    );
    detail.append(
      note(
        'Can a gas stay the same and deliver more oxygen?',
        'Follow the 100 dots as depth changes. The fraction stays fixed. The partial pressure of each gas rises. The gauge separates their contributions.',
      ),
      pad(
        'Dalton’s law',
        more,
        formulaText,
        foot(
          '* Air is simplified to 21% oxygen and 79% nitrogen. The pressure gauge shows parts of the same dry mixture. The gases remain mixed. Salt water at 1,025 kg/m³ and 1 ATA at the surface.',
        ),
      ),
      note(
        'A comparison for class',
        'Maximum operating depth here solves for one oxygen pressure. It does not set a permitted dive depth. Exposure time, breathing effort, training and other limits still matter.',
        'caution',
      ),
    );
    return watch(refresh);
  }
  register({
    id: 'boyle',
    title: 'Boyle’s law',
    shape: 'flask-conical',
    tag: 'Gas laws',
    description: 'Take a pocket of air down and back up. Which changes more, its volume or its radius?',
    view: boyle,
  });
  register({
    id: 'dalton',
    title: 'Oxygen at depth',
    shape: 'atom',
    tag: 'Gas laws',
    description:
      'Adjust the mix and depth to see Dalton’s law, ppO₂ and maximum operating depth together.',
    view: dalton,
  });
  register({
    id: 'temperature',
    title: 'Heat and pressure',
    shape: 'thermometer',
    tag: 'Gas laws',
    description: 'Heat the same sample twice. Let the piston move, then lock it in place.',
    view: warmth,
  });
})();
