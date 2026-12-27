// DS-REQ-021/030/034. An optical bench for comparing two water paths.
// Shape, wavelength and a written reading identify each channel without relying on hue.
(() => {
  'use strict';
  if (!DS.activities || typeof DiveOptics === 'undefined') return;
  const { fmt, depth } = DS;
  const { palette } = DS.teaching;
  const { activity, ray, viewer } = DS.activities;
  const distance = (v) => depth(v, 3);
  const percent = (v) => (v < 0.0001 ? '<0.01%' : fmt(100 * v, 2) + '%');
  const channels = [
    ['Red', 'triangle', '650 nm', 0xf8736f],
    ['Green', 'square', '550 nm', 0x49edac],
    ['Blue', 'circle', '450 nm', 0x5788ff],
  ];

  /** Three geometric swatches driven in linear light. Upright board, one
   * ideal return at its central reference. The housings are enlarged. */
  function scene(s) {
    const p = palette(s);
    const { root, block, cyl, ring, ball } = s;
    const origin = [0, 0.255, 0];
    const panel = s.group(root, [0, -0.95, -0.12]);
    const width = 3.84;
    const height = 1.72;
    block(panel, p.iron, [width, height, 0.22], [0, 0, 0]);
    block(panel, p.dark, [width - 0.17, height - 0.16, 0.16], [0, 0, 0.086]);
    for (const side of [-1, 1]) {
      block(panel, p.steel, [width + 0.075, 0.075, 0.32], [0, (side * height) / 2, 0]);
      block(panel, p.steel, [0.075, height, 0.3], [(side * width) / 2, 0, 0]);
      for (const k of [-1, 1]) {
        const x = side * (width / 2 - 0.11);
        const y = k * (height / 2 - 0.11);
        cyl(panel, p.steel, 0.055, 0.04, [x, y, 0.145], 'z', 6);
        cyl(panel, p.black, 0.021, 0.04, [x, y, 0.166], 'z', 6);
      }
    }
    // Two feet on a graduated base support the stationary target.
    for (const x of [-1.45, 1.45]) {
      cyl(panel, p.steel, 0.083, 0.48, [x, -1.06, 0]);
      cyl(panel, p.iron, 0.24, 0.13, [x, -1.27, 0]);
    }
    block(panel, p.dark, [4.55, 0.12, 1.13], [0, -1.39, 0]);
    block(panel, p.steel, [4.52, 0.07, 1.14], [0, -1.31, 0]);
    for (let j = 0; j < 33; j++)
      block(
        panel,
        j % 4 ? p.iron : p.black,
        [0.018, 0.012, j % 4 ? 0.11 : 0.21],
        [(j - 16) * 0.12, -1.272, 0.45],
      );
    const fills = channels.map(([, name, , color], i) => {
      const x = (i - 1) * 1.17;
      const fill = s.flat(color);
      const original = fill.color.clone();
      const piece = s.group(panel, [x, 0, 0.175]);
      if (name === 'square') {
        block(piece, p.steel, [0.88, 0.88, 0.04], [0, 0, 0]);
        block(piece, fill, [0.78, 0.78, 0.05], [0, 0, 0.03]);
      } else {
        const sides = name === 'triangle' ? 3 : 60;
        const r = name === 'triangle' ? 0.6 : 0.437;
        const up = name === 'triangle' ? -0.11 : 0;
        for (const [material, size, z] of [
          [p.steel, r + 0.05, 0],
          [fill, r, 0.035],
        ]) {
          const disk = cyl(piece, material, size, 0.045, [0, up, z], 'z', sides);
          if (name === 'triangle') disk.rotation.y = Math.PI;
        }
      }
      // Identity strip stays lit as a small reference below each sample.
      block(piece, s.flat(color), [0.75, 0.106, 0.025], [0, -0.64, 0.01]);
      return (f) => fill.color.copy(original).multiplyScalar(f);
    });
    cyl(root, p.iron, 0.07, 0.34, [0, 0.08, 0]);
    ball(root, p.pale, 0.135, origin);
    ring(root, p.steel, 0.155, 0.021, origin);
    const lamp = s.group(root);
    cyl(lamp, p.iron, 0.3, 0.92, [0, -0.48, 0]);
    cyl(lamp, p.brass, 0.37, 0.24, [0, -0.12, 0]);
    cyl(lamp, p.pale, 0.28, 0.04, [0, 0.008, 0]);
    ring(lamp, p.gold, 0.32, 0.028, [0, 0, 0], 'y');
    for (let j = 0; j < 5; j++) cyl(lamp, p.black, 0.32, 0.076, [0, -0.31 - j * 0.115, 0]);
    cyl(lamp, p.steel, 0.325, 0.139, [0, -0.91, 0]);
    const eye = viewer(s, p, root);
    eye.scale.setScalar(1.45);
    const optic = s.T.Vector3;
    const unitY = new optic(0, 1, 0);
    const gap = 0.555;
    function rail(object, x, tilt, mat, incoming, label, side) {
      const v = new optic(x, tilt, -0.58).normalize();
      const base = new optic(...origin);
      const axis = s.group(root, origin);
      axis.quaternion.setFromUnitVectors(unitY, v);
      const normal = new optic(0, 0, -0.28);
      const offset = normal.applyQuaternion(axis.quaternion.clone().invert());
      const guide = s.group(axis, offset.toArray());
      cyl(guide, p.steel, 0.023, 10 * gap, [0, 5 * gap, 0]);
      for (let t = 1; t <= 20; t++) {
        const size = t % 2 ? 0.038 : 0.064;
        cyl(guide, t % 2 ? p.iron : mat, size, 0.043, [0, (gap * t) / 2, 0]);
      }
      // Both white arrows indicate direction. The samples below carry
      // the three wavelength-specific intensities.
      const light = ray(s, root, p.pale, { width: 0.038 });
      const labelAnchor = s.group(root);
      const pin = s.pin(labelAnchor, [0, 0, 0], label, side);
      const beam = s.mesh(
        axis,
        new s.T.CylinderGeometry(0.245, 0.07, 1, 24, 1, true),
        s.flat(0xdff7ff, 0.1),
      );
      object.quaternion.setFromUnitVectors(unitY, v.clone().negate());
      return (metres, on) => {
        object.position.copy(base).addScaledVector(v, metres * gap);
        labelAnchor.position.copy(object.position).addScaledVector(v, 0.3);
        pin.firstChild.textContent = label + ' · ' + depth(metres, 2);
        const end = object.position.toArray();
        light(incoming ? end : origin, incoming ? origin : end, on);
        beam.scale.y = metres * gap;
        beam.position.y = (metres * gap) / 2;
        beam.visible = on;
      };
    }
    const lampPath = rail(lamp, -0.88, 0.51, p.gold, true, 'Lamp', 'left');
    const eyePath = rail(eye, 0.88, 0.51, p.ice, false, 'Eye', 'right');
    const frame = () => s.frame(12.2, 7.6, [0.08, 0.15], [0, 0.5, 0]);
    frame();
    return {
      update({ lampM, eyeM, light }, shown, action) {
        if (action === 'reset') frame();
        lampPath(lampM, shown);
        eyePath(eyeM, shown);
        fills.forEach((f, i) => f(shown ? light.fraction[i] : 1));
        s.paint();
      },
    };
  }

  activity({
    id: 'color-path',
    title: 'Bring the light closer',
    tag: 'Light underwater',
    shape: 'sun',
    description:
      'Light hits the white point above the panel. The three shapes show how much of each wavelength reaches the eye. Try moving the lamp.',
    question: 'Which shape loses the most light?',
    action: 'Show the return',
    hide: 'See original colors',
    inputs: [
      {
        key: 'lampM',
        name: 'Lamp to target',
        min: 1,
        max: 10,
        step: 0.25,
        value: 6,
        format: (v) => depth(v, 2),
        units: 'depth',
      },
      {
        key: 'eyeM',
        name: 'Target to eye',
        min: 1,
        max: 10,
        step: 0.25,
        value: 4,
        format: (v) => depth(v, 2),
        units: 'depth',
      },
    ],
    presets: [
      ['Near lamp', { lampM: 1 }, 'sun'],
      ['Far lamp', { lampM: 10 }, 'sun'],
      ['Swap distances', ({ lampM, eyeM }) => ({ lampM: eyeM, eyeM: lampM }), 'arrow-right'],
    ],
    calculate: ({ lampM, eyeM }) => ({ lampM, eyeM, light: DiveOptics.lightPath(lampM, eyeM) }),
    explain({ lampM, eyeM, light }, shown) {
      const path =
        'The light travels ' +
        distance(lampM) +
        ' to the target and ' +
        distance(eyeM) +
        ' to the eye. That’s ' +
        distance(light.totalM) +
        ' through water.';
      if (!shown)
        return {
          heading: 'Start with the original colors',
          text:
            path +
            ' Which will fade most, the red triangle, green square or blue circle? The strips below them stay at their original brightness.',
          rows: [
            ['Lamp path', distance(lampM)],
            ['Eye path', distance(eyeM)],
            ['Total path', distance(light.totalM)],
          ],
        };
      const rows = channels.map(([name, , wave], i) => [name + ' · ' + wave, percent(light.fraction[i])]);
      const values =
        channels.map(([name, symbol], i) => name + ' ' + symbol + ' ' + rows[i][1]).join(', ') + '.';
      return {
        heading: 'Light remaining after both legs',
        text:
          path +
          ' ' +
          values +
          ' Compare each shape with its original strip. Swapping the two distances keeps the total path and all three readings the same.',
        rows,
      };
    },
    limit:
      'The same amount of light starts at each wavelength. The result isolates absorption in pure water and assumes ideal reflection. The shapes show relative fading. Actual colors depend on beam spread, particles and the viewer.',
    diagram: scene,
  });
})();
