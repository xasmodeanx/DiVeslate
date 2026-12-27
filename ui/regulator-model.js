// DS-REQ-031. Original illustrative piston regulator, organized by mechanical assembly.
// Distances are design coordinates, not machining dimensions. No service procedure is represented.
(() => {
  'use strict';
  function regulator(stage) {
    const { T, group, part, material, glass, flat, cyl, ring, ball, block, tube, curve } = stage;
    const pi = Math.PI;
    const steel = material(0xd6e4ec, 0.9, 0.22),
      aluminum = material(0x859fb1, 0.78, 0.28);
    const gunmetal = material(0x394856, 0.76, 0.24),
      rubber = material(0x0b1821, 0.04, 0.66);
    const graphite = material(0x202d3b, 0.28, 0.33),
      grooves = material(0x070e16, 0.15, 0.41);
    const copper = material(0xfcb575, 0.74, 0.27),
      brass = material(0xffc369, 0.7, 0.31);
    const jade = material(0x28dfc6, 0.5, 0.26, { emissive: 0x072822 });
    const membrane = material(0x77dbc8, 0.13, 0.28, {
      side: T.DoubleSide,
      transparent: true,
      opacity: 0.78,
    });
    const blueGlass = glass(0x74c3ee, 0.26),
      cutSteel = material(0x779fb9, 0.65, 0.37, { side: T.DoubleSide });
    const first = group(),
      second = group(),
      bridge = part(group(), 'hose');
    const shells = [];
    const sections = new Map();
    const explode = [];
    const assembly = (parent, key, at, delta = [0, 0, 0]) => {
      const section = part(group(parent, at), key);
      sections.set(key, section);
      explode.push({ section, at, delta });
      return section;
    };
    // Recessed fasteners, sealing bands, tool flats and shallow ribs distinguish material and function.
    function bolt(parent, x, y, z, r = 0.076) {
      cyl(parent, steel, r, 0.055, [x, y, z], 'z', 12);
      cyl(parent, grooves, r * 0.47, 0.019, [x, y, z + 0.03], 'z', 6);
    }
    function barrel(parent, r, length, at, axis = 'x') {
      const direction = axis === 'x' ? pi / 2 : pi;
      const back = cyl(parent, cutSteel, r, length, at, axis, 56, r, pi, direction);
      const front = cyl(parent, gunmetal, r, length, at, axis, 56, r, pi, direction + pi);
      shells.push(front);
      return back;
    }
    function coil(parent, r, span, coils, at, wire = 0.045, metal = steel) {
      const points = Array.from({ length: coils * 14 + 1 }, (_, i) => {
        const a = (i * pi) / 7;
        return [(i * span) / (14 * coils), r * Math.cos(a), r * Math.sin(a)];
      });
      const spring = group(parent, at);
      tube(spring, metal, points, wire, coils * 24, 8);
      return spring;
    }
    function bands(p, m, r, t, from, n, step, axis = 'x', offset = [0, 0, 0]) {
      for (let i = 0; i < n; i++) {
        const pos = [...offset];
        pos[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += from + i * step;
        ring(p, m, r, t, pos, axis);
      }
    }
    // First stage from cylinder fitting to the ambient spring chamber and intermediate-pressure port.
    const din = assembly(first, 'inlet', [-2.22, 0, 0], [-1.65, 0, 0]);
    cyl(din, steel, 0.41, 1.13, [0, 0, 0], 'x');
    cyl(din, steel, 0.54, 0.47, [0.22, 0, 0], 'x', 8);
    bands(din, gunmetal, 0.411, 0.018, -0.51, 7, 0.062);
    ring(din, rubber, 0.35, 0.051, [-0.563, 0, 0], 'x');
    cyl(din, copper, 0.304, 0.034, [-0.57, 0, 0], 'x');
    cyl(din, rubber, 0.73, 0.43, [0.28, 0, 0], 'x', 40);
    for (let i = 0; i < 30; i++) {
      const a = (2 * pi * i) / 30;
      const rib = block(
        din,
        graphite,
        [0.39, 0.055, 0.114],
        [0.28, 0.723 * Math.cos(a), 0.723 * Math.sin(a)],
      );
      rib.rotation.x = a;
    }
    cyl(din, aluminum, 0.65, 0.13, [0.55, 0, 0], 'x', 12);
    const hp = assembly(first, 'seat', [-1.1, 0, 0], [-0.94, 0, 0]);
    cyl(hp, gunmetal, 0.8, 0.69, [0, 0, 0], 'x', 16);
    cyl(hp, steel, 0.858, 0.18, [-0.3, 0, 0], 'x');
    ring(hp, grooves, 0.818, 0.038, [-0.18, 0, 0], 'x');
    ring(hp, steel, 0.8, 0.027, [-0.117, 0, 0], 'x');
    cyl(hp, brass, 0.44, 0.4, [0.44, 0, 0], 'x', 16);
    cyl(hp, rubber, 0.264, 0.126, [0.62, 0, 0], 'x');
    cyl(hp, copper, 0.33, 0.6, [0, -0.9, 0], 'y', 6);
    cyl(hp, steel, 0.347, 0.12, [0, -1.09, 0], 'y', 8);
    const hpFace = group(hp, [0, 0, 0.82]);
    cyl(hpFace, aluminum, 0.274, 0.19, [0, 0, 0], 'z', 8);
    cyl(hpFace, grooves, 0.156, 0.04, [0, 0, 0.1], 'z', 6);
    ring(hpFace, brass, 0.2, 0.018, [0, 0, 0.124]);
    const center = assembly(first, 'spring', [0, 0, 0], [-0.3, 0, 0]);
    barrel(center, 1.02, 1.78, [0.234, 0, 0]);
    ring(center, steel, 0.993, 0.079, [-0.64, 0, 0], 'x');
    cyl(center, gunmetal, 0.82, 0.123, [-0.525, 0, 0], 'x');
    ring(center, jade, 0.995, 0.043, [1.01, 0, 0], 'x');
    const spring = coil(center, 0.672, 1.29, 6, [-0.408, 0, 0], 0.089, copper);
    const pistonBody = assembly(first, 'piston', [0, 0, 0], [0.67, 0, 0]);
    const piston = group(pistonBody);
    cyl(piston, aluminum, 0.191, 1.405, [0.282, 0, 0], 'x');
    cyl(piston, steel, 0.256, 0.12, [-0.341, 0, 0], 'x');
    cyl(piston, steel, 0.91, 0.22, [0.931, 0, 0], 'x');
    cyl(piston, gunmetal, 0.96, 0.08, [0.96, 0, 0], 'x');
    ring(piston, rubber, 0.943, 0.043, [0.96, 0, 0], 'x');
    cyl(piston, copper, 0.424, 0.12, [1.082, 0, 0], 'x');
    const ip = assembly(first, 'chamber', [1.73, 0, 0], [1.76, 0, 0]);
    barrel(ip, 1.012, 1.18, [0, 0, 0]);
    cyl(ip, blueGlass, 0.918, 0.95, [-0.08, 0, 0], 'x');
    ring(ip, steel, 0.97, 0.079, [-0.575, 0, 0], 'x');
    cyl(ip, gunmetal, 1.026, 0.258, [0.46, 0, 0], 'x', 40);
    cyl(ip, steel, 0.951, 0.103, [0.634, 0, 0], 'x', 24);
    cyl(ip, aluminum, 0.695, 0.133, [0.746, 0, 0], 'x', 8);
    cyl(ip, graphite, 0.394, 0.112, [0.83, 0, 0], 'x', 8);
    ring(ip, jade, 0.568, 0.041, [0.802, 0, 0], 'x');
    cyl(ip, brass, 0.33, 0.49, [-0.1, 0.969, 0], 'y', 8);
    cyl(ip, steel, 0.34, 0.18, [-0.1, 1.241, 0], 'y', 10);
    cyl(ip, graphite, 0.285, 0.29, [-0.1, 1.384, 0], 'y');
    bands(ip, steel, 0.284, 0.026, 1.3, 3, 0.07, 'y', [-0.1, 0, 0]);
    for (const x of [-0.3, 0.073]) {
      cyl(ip, gunmetal, 0.16, 0.28, [x, -0.978, 0], 'y', 8);
      cyl(ip, steel, 0.18, 0.098, [x, -1.173, 0], 'y', 10);
    }
    // The bridge bends smoothly between two fixed, crimped hose ends.
    const hosePath = [
      [-1.72, 1.2, 0],
      [-1.69, 1.92, -0.13],
      [-1.16, 2.49, -0.4],
      [-0.22, 2.54, -0.57],
      [0.3, 2.03, -0.59],
      [0.22, 0.695, -0.42],
      [0.52, 0.075, -0.16],
      [1.38, 0.01, 0],
    ];
    const hose = curve(hosePath);
    tube(bridge, rubber, hose, 0.194, 84, 16);
    tube(
      bridge,
      graphite,
      hosePath.map(([x, y, z]) => [x, y, z + 0.169]),
      0.032,
      72,
      6,
    );
    bands(bridge, graphite, 0.202, 0.032, 1.24, 6, 0.083, 'y', [-1.714, 0, 0]);
    // Second stage. Front (+z) is the purge face. The mouthpiece goes to the diver behind it.
    const rear = assembly(second, 'mouth', [0, 0, -0.67], [0, 0.05, -1.45]);
    cyl(rear, graphite, 1.42, 0.56, [0, 0, 0], 'z', 48, 1.07);
    cyl(rear, gunmetal, 0.57, 0.62, [0, 0.14, -0.412], 'z');
    cyl(rear, rubber, 0.47, 0.86, [0, 0.14, -0.96], 'z').scale.x = 1.35;
    bands(rear, graphite, 0.464, 0.073, -0.76, 4, -0.13, 'z', [0, 0.14, 0]);
    const mouth = ball(rear, rubber, 0.69, [0, 0.17, -1.439]);
    mouth.scale.set(1.52, 0.75, 0.39);
    for (const dir of [-1, 1]) {
      const bite = group(rear, [dir * 0.6, 0.09, -1.75]);
      bite.rotation.y = -dir * 0.23;
      block(bite, graphite, [0.34, 0.168, 0.64], [0, 0, 0]);
      for (let i = 0; i < 4; i++) block(bite, grooves, [0.34, 0.247, 0.068], [0, 0, -0.237 + 0.15 * i]);
    }
    const body = assembly(second, 'housing', [0, 0, 0], [0, 0, -0.34]);
    barrel(body, 1.56, 1.04, [0, 0, 0], 'z');
    ring(body, grooves, 1.427, 0.169, [0, 0, -0.44]);
    ring(body, gunmetal, 1.529, 0.073, [0, 0, 0.47]);
    ring(body, jade, 1.541, 0.035, [0, 0, 0.512]);
    const inlet = assembly(second, 'valve', [0, 0, 0], [-0.98, 0.24, 0.08]);
    cyl(inlet, steel, 0.225, 1.24, [-1.665, 0.19, 0.012], 'x');
    cyl(inlet, gunmetal, 0.352, 0.36, [-1.636, 0.19, 0], 'x', 8);
    cyl(inlet, steel, 0.33, 0.26, [-1.94, 0.19, 0], 'x', 6);
    ring(inlet, jade, 0.274, 0.036, [-2.12, 0.19, 0], 'x');
    cyl(inlet, graphite, 0.24, 0.37, [-2.274, 0.19, 0], 'x');
    bands(inlet, grooves, 0.235, 0.037, -2.49, 5, 0.09, 'x', [0, 0.19, 0]);
    cyl(inlet, brass, 0.286, 0.609, [-1.029, 0.19, 0], 'x', 8);
    cyl(inlet, brass, 0.274, 0.22, [0.653, 0.19, 0], 'x', 12);
    cyl(inlet, aluminum, 0.145, 1.254, [-0.151, 0.19, 0], 'x');
    const poppet = group(inlet);
    cyl(poppet, grooves, 0.25, 0.11, [-0.665, 0.19, 0], 'x');
    cyl(poppet, copper, 0.211, 0.094, [-0.558, 0.19, 0], 'x');
    const popSpring = coil(inlet, 0.22, 0.913, 6, [-0.475, 0.19, 0], 0.033, steel);
    const leverArm = assembly(second, 'lever', [0, 0.21, 0.114], [0, -0.07, 0.84]);
    const lever = group(leverArm);
    for (const s of [-1, 1]) {
      const wire = tube(
        lever,
        brass,
        [
          [s * 0.22, -0.14, -0.055],
          [s * 0.234, -0.36, 0.28],
          [s * 0.15, -0.641, 0.478],
          [0, -0.67, 0.485],
        ],
        0.047,
        16,
        8,
      );
      wire.renderOrder = 2;
    }
    cyl(lever, steel, 0.088, 0.563, [0, -0.68, 0.48], 'x');
    const diaphragmUnit = assembly(second, 'diaphragm', [0, 0, 0.595], [0, 0, 2.003]);
    ring(diaphragmUnit, rubber, 1.403, 0.089, [0, 0, 0]);
    const diaphragm = group(diaphragmUnit);
    const diaphragmGeom = new T.CircleGeometry(1.39, 72);
    stage.mesh(diaphragm, diaphragmGeom, membrane);
    for (let i = 1; i <= 4; i++) ring(diaphragm, membrane, 0.75 + i * 0.125, 0.041, [0, 0, 0]);
    cyl(diaphragm, steel, 0.447, 0.092, [0, -0.11, 0.017], 'z');
    cyl(diaphragm, graphite, 0.32, 0.035, [0, -0.11, 0.08], 'z');
    const outer = assembly(second, 'cover', [0, 0, 0.802], [0, 0, 3.25]);
    ring(outer, aluminum, 1.48, 0.103, [0, 0, 0]);
    ring(outer, graphite, 1.315, 0.126, [0, 0, 0.073]);
    cyl(outer, graphite, 0.76, 0.25, [0, 0, 0.124], 'z', 32);
    ring(outer, jade, 0.723, 0.044, [0, 0, 0.244]);
    cyl(outer, grooves, 0.648, 0.125, [0, 0, 0.236], 'z', 40);
    // Radial open slots and purge pad. The front is deliberately removable for instruction.
    for (let i = 0; i < 20; i++) {
      const a = (i * pi) / 10;
      const arm = block(
        outer,
        graphite,
        [0.725, 0.11, 0.15],
        [Math.cos(a) * 1.018, Math.sin(a) * 1.018, 0.121],
      );
      arm.rotation.z = a;
      if (i % 4 === 0) bolt(outer, 1.462 * Math.cos(a), 1.462 * Math.sin(a), 0.115, 0.082);
    }
    for (let j = -1; j <= 1; j++)
      tube(
        outer,
        jade,
        [
          [-0.375, j * 0.177, 0.307],
          [-0.183, j * 0.177 + 0.084, 0.307],
          [0.118, j * 0.177 - 0.052, 0.307],
          [0.354, j * 0.177 + 0.018, 0.307],
        ],
        0.034,
        20,
        8,
      );
    const exhaust = assembly(second, 'exhaust', [0, -1.339, -0.25], [0, -0.91, -0.27]);
    cyl(exhaust, graphite, 0.636, 0.58, [0, -0.01, 0], 'y');
    const flap = cyl(exhaust, jade, 0.528, 0.071, [0, -0.253, 0], 'y');
    ring(exhaust, steel, 0.523, 0.052, [0, -0.246, 0], 'y');
    for (const dir of [-1, 1]) {
      const end = dir * 1.701;
      tube(
        exhaust,
        rubber,
        [
          [0, -0.27, 0],
          [dir * 0.38, -0.429, -0.012],
          [dir * 0.992, -0.437, -0.034],
          [end, -0.12, -0.08],
        ],
        0.278,
        28,
        20,
      );
      for (let i = 0; i < 4; i++) {
        const rim = ring(
          exhaust,
          i === 3 ? aluminum : graphite,
          0.276,
          0.043,
          [end - dir * i * 0.1, -0.118 - i * 0.047, -0.082],
          'x',
        );
        rim.rotation.z = dir * 0.42;
      }
    }
    // Small moving particles are an annotated path, not actual visible gas in a working regulator.
    const paths = [];
    function flow(parent, p, color, phase, count) {
      const path = curve(p),
        m = flat(color, 0.94);
      m.depthTest = false;
      const dots = Array.from({ length: count }, () => {
        const d = ball(parent, m, 0.076, [0, 0, 0], 10);
        d.renderOrder = 12;
        return d;
      });
      paths.push({ phase, path, dots });
    }
    flow(
      first,
      [
        [-2.87, 0, 0],
        [-1.14, 0, 0],
        [-0.446, 0, 0],
      ],
      0xffb26e,
      'inhale',
      6,
    );
    flow(
      first,
      [
        [-0.446, 0, 0],
        [0.05, 0, 0],
        [1.407, 0, 0],
        [1.633, 0.23, 0],
        [1.633, 1.45, 0],
      ],
      0x5deed3,
      'inhale',
      9,
    );
    flow(bridge, hosePath, 0x5deed3, 'inhale', 14);
    flow(
      second,
      [
        [-2.48, 0.19, 0],
        [-1.131, 0.19, 0],
        [-0.61, 0.19, 0],
      ],
      0x5deed3,
      'inhale',
      5,
    );
    flow(
      second,
      [
        [-0.6, 0.15, 0],
        [0.28, -0.04, 0.2],
        [0.735, -0.21, -0.398],
        [0.19, 0.189, -1.44],
        [0, 0.15, -2.346],
      ],
      0x9acfff,
      'inhale',
      8,
    );
    for (const d of [-1, 1])
      flow(
        second,
        [
          [0, 0.15, -2.35],
          [0.04, 0.14, -1.25],
          [0, -0.72, -0.24],
          [0, -1.64, -0.25],
          [d * 0.99, -1.716, -0.29],
          [d * 1.79, -1.32, -0.294],
          [d * 2.01, -0.796, -0.295],
        ],
        0xffc987,
        'exhale',
        11,
      );
    const pin1 = stage.pin(first, [0.075, 1.024, 0], '1 · First stage', 'top');
    const pin2 = stage.pin(second, [0.48, 1.53, 0], '2 · Second stage', 'top');
    let scope = 'whole',
      selected = null,
      apart = 0,
      open = false,
      phase = 'rest',
      cycle = 0;
    function pose(next) {
      phase = next;
      const inhale = phase === 'inhale' ? 1 : 0;
      const exhale = phase === 'exhale' ? 1 : 0;
      piston.position.x = 0.127 * inhale;
      spring.scale.x = 1 + 0.098 * inhale;
      poppet.position.x = 0.131 * inhale;
      popSpring.position.x = -0.475 + 0.131 * inhale;
      popSpring.scale.x = 1 - 0.141 * inhale;
      diaphragm.position.z = -0.178 * inhale + 0.044 * exhale;
      lever.rotation.x = 0.234 * inhale;
      flap.position.y = -0.253 - 0.159 * exhale;
      flap.rotation.z = 0.273 * exhale;
      particles(cycle);
      stage.paint();
    }
    function particles(t) {
      cycle = t;
      for (const line of paths)
        line.dots.forEach((dot, i) => {
          dot.visible = apart < 0.015 && phase === line.phase;
          if (dot.visible) dot.position.copy(line.path.getPointAt((i / line.dots.length + t * 0.46) % 1));
        });
    }
    function showCover() {
      outer.visible = !open || apart > 0.08 || (apart > 0 && selected === 'cover');
    }
    function layout(mode, gap, cut, fit = false) {
      const changed = scope !== mode;
      scope = mode;
      apart = gap;
      open = cut;
      first.visible = scope !== 'second';
      second.visible = scope !== 'first';
      bridge.visible = scope === 'whole' && apart < 0.015;
      pin1.style.display = pin2.style.display = mode === 'whole' ? '' : 'none';
      first.position.set(mode === 'whole' ? -3.35 : 0, mode === 'whole' ? -0.19 : 0, 0);
      second.position.set(mode === 'whole' ? 3.33 : 0, mode === 'whole' ? -0.19 : 0, 0);

      for (const obj of shells) obj.visible = !open;
      showCover();
      diaphragmUnit.visible = true;
      membrane.opacity = open && gap < 0.08 ? 0.18 : 0.78;
      for (const { section, at, delta } of explode) {
        section.position.set(...at.map((v, i) => v + delta[i] * gap));
      }
      if (fit || changed) {
        if (mode === 'first') stage.frame(10.4, 4.83, [0.19, 0.258]);
        else if (mode === 'second') stage.frame(10.9, 7.02, [0.925, 0.265], [-0.23, -0.26, 0.6]);
        else stage.frame(13.65, 6.98, [-0.26, 0.208], [-0.48, 0.035, 0]);
      }
      particles(cycle);
      stage.paint();
    }
    const points = {
      inlet: [0, 0.62, 0],
      seat: [0, 0.8, 0],
      spring: [0, 0.73, 0],
      piston: [0.9, 0.72, 0],
      chamber: [0, 0.82, 0],
      diaphragm: [0, 1.19, 0],
      housing: [0, 1.4, 0],
      valve: [-1, 0.52, 0],
      lever: [0, -0.3, 0.475],
      cover: [0, 1.24, 0],
      mouth: [0.2, 0.42, -1.4],
      exhaust: [0.9, -0.33, 0],
    };
    const highlights = new Map();
    function highlight(key, name) {
      selected = key;
      showCover();
      for (const [id, p] of highlights) p.style.display = id === key ? '' : 'none';
      if (key && sections.has(key) && !highlights.has(key)) {
        highlights.set(key, stage.pin(sections.get(key), points[key], name, 'top'));
      }
      stage.paint();
    }
    return { layout, pose, particles, highlight };
  }
  DS.regulator = regulator;
})();
