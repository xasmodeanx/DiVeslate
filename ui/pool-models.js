// DS-REQ-030/034/052. Synthetic scale models used in location and perception lessons.
(() => {
  'use strict';
  /** Small horizontal diver, local origin at mask depth. Left and right hand positions are independent. */
  function diver(s, p, parent, accent = p.mint) {
    const { group, ball, cyl, ring, block, tube } = s;
    const body = group(parent, [-0.11, -0.02, 0]);
    const hood = ball(body, p.dark, 0.19, [0.56, 0, 0]);
    hood.scale.set(1.11, 1.06, 1);
    ball(body, p.iron, 0.173, [0.63, -0.04, 0]);
    ring(body, accent, 0.18, 0.024, [0.57, 0.006, 0], 'y');
    const lens = ball(body, p.glass, 0.16, [0.72, 0.016, 0]);
    lens.scale.set(0.41, 0.56, 1.04);
    tube(
      body,
      p.black,
      [
        [0.72, -0.09, 0.08],
        [0.77, -0.18, 0.16],
        [0.61, -0.16, 0.29],
        [0.42, 0.14, 0.25],
        [0.31, 0.39, 0.08],
      ],
      0.022,
      28,
    );
    cyl(body, p.dark, 0.075, 0.075, [0.757, -0.094, 0], 'x');
    cyl(body, accent, 0.055, 0.016, [0.799, -0.094, 0], 'x');
    const torso = ball(body, p.black, 0.224, [0.11, -0.03, 0]);
    torso.scale.set(1.85, 0.78, 0.92);
    ring(body, accent, 0.197, 0.034, [-0.15, 0.005, 0], 'x');
    const vest = ball(body, p.iron, 0.3, [0, 0.059, 0]);
    vest.scale.set(1.17, 0.6, 1);
    cyl(body, p.steel, 0.123, 0.644, [-0.025, 0.257, 0], 'x');
    for (const d of [-1, 1]) {
      ball(body, p.steel, 0.123, [-0.025 + d * 0.32, 0.257, 0]).scale.x = 0.53;
      cyl(body, p.dark, 0.126, 0.072, [-0.04 + d * 0.16, 0.257, 0], 'x');
      tube(
        body,
        accent,
        [
          [-0.19, 0.07, d * 0.205],
          [0.09, 0.14, d * 0.273],
          [0.31, 0.074, d * 0.151],
        ],
        0.036,
      );
      tube(
        body,
        p.dark,
        [
          [0.29, 0.02, d * 0.14],
          [0.41, -0.14, d * 0.31],
          [0.59, -0.239, d * 0.21],
          [0.72, -0.226, d * 0.12],
        ],
        0.067,
        24,
      );
      ball(body, p.light, 0.071, [0.74, -0.218, d * 0.101]).scale.x = 1.29;
      const lift = d === 1 ? 0.05 : 0.2;
      tube(
        body,
        p.black,
        [
          [-0.15, -0.026, d * 0.085],
          [-0.523, -0.06, d * 0.119],
          [-0.77, lift, d * 0.162],
          [-0.886, lift + 0.015, d * 0.162],
        ],
        0.086,
        24,
      );
      ring(body, accent, 0.09, 0.014, [-0.47, -0.05, d * 0.119], 'x');
      block(body, p.iron, [0.16, 0.103, 0.143], [-0.86, lift + 0.024, d * 0.16]);
      const fin = group(body, [-1.09, lift + 0.023, d * 0.188]);
      fin.rotation.y = d * 0.142;
      fin.rotation.z = d * 0.12;
      const shape = new s.T.Shape();
      shape.moveTo(0.18, -0.061);
      shape.lineTo(0.18, 0.061);
      shape.lineTo(-0.258, 0.127);
      shape.lineTo(-0.203, 0);
      shape.lineTo(-0.258, -0.127);
      shape.closePath();
      const blade = s.mesh(
        fin,
        new s.T.ExtrudeGeometry(shape, { depth: 0.029, bevelEnabled: false }),
        accent,
      );
      blade.rotation.x = Math.PI / 2;
      for (const side of [-1, 1])
        tube(
          fin,
          p.iron,
          [
            [0.18, 0, 0.064 * side],
            [-0.22, 0, 0.119 * side],
          ],
          0.012,
          6,
        );
    }
    cyl(body, p.brass, 0.064, 0.083, [0.372, 0.257, 0], 'x');
    cyl(body, p.black, 0.06, 0.114, [0.384, 0.316, 0]);
    for (let j = 0; j < 4; j++) {
      const b = ball(
        body,
        p.water,
        0.034 + j * 0.01,
        [0.83 - 0.041 * j, 0.13 + 0.19 * j, Math.sin(j * 3) * 0.11],
        10,
      );
      b.scale.y = 0.84;
    }
    return body;
  }
  /** Transparent cutaway tank with a waterline and shared vertical scale. */
  function tank(s, p, width, height, deep, { bottom = true, steps = 6 } = {}) {
    const parent = s.group();
    const surface = 0;
    if (bottom) s.block(parent, p.iron, [width + 0.18, 0.25, deep + 0.18], [0, -height - 0.128, 0]);
    for (const side of [-1, 1]) {
      const y = -height / 2;
      s.block(parent, p.glass, [0.03, height, deep], [(side * width) / 2, y, 0]);
      for (const z of [-deep / 2, deep / 2]) {
        s.cyl(parent, p.steel, 0.035, height, [(side * width) / 2, y, z]);
        s.cyl(parent, p.steel, 0.046, width, [0, surface, z], 'x');
        s.cyl(parent, p.steel, 0.044, width, [0, -height, z], 'x');
      }
      s.cyl(parent, p.ice, 0.036, deep, [(side * width) / 2, surface, 0], 'z');
      s.cyl(parent, p.steel, 0.036, deep, [(side * width) / 2, -height, 0], 'z');
    }
    for (let i = 0; i <= steps; i++) {
      s.block(parent, p.ice, [0.31, 0.022, 0.042], [-width / 2 + 0.16, (-height * i) / steps, deep / 2]);
    }
    s.block(parent, s.glass(0x5fdafc, 0.077), [width, 0.03, deep]);
    for (let i = 1; i < 5; i++) {
      s.block(parent, s.flat(0x75d8f5, 0.21), [width, 0.016, 0.015], [0, 0, -deep / 2 + (i * deep) / 5]);
    }
    return parent;
  }
  /** Uniform training frames hang below floats. Top edge of deck lies at local y=0. */
  function frame(s, p, parent, x, y, z, material = p.mint, size = 1) {
    const { group, block, cyl, ball } = s;
    const float = group(parent, [x, 0, z]);
    ball(float, material, 0.206 * size, [0, 0.052, 0]);
    cyl(float, p.light, 0.21 * size, 0.081 * size, [0, 0.052, 0]);
    cyl(float, p.steel, 0.022, Math.abs(y), [0, y / 2, 0]);
    const platform = group(parent, [x, y, z]);
    platform.scale.setScalar(size);
    block(platform, p.iron, [2.24, 0.16, 1.42], [0, -0.086, 0]);
    for (let i = 0; i < 9; i++)
      block(platform, i % 3 === 1 ? p.light : p.steel, [0.207, 0.04, 1.298], [(i - 4) * 0.241, -0.02, 0]);
    for (const d of [-1, 1]) {
      block(platform, material, [2.25, 0.1, 0.096], [0, -0.062, d * 0.674]);
      for (const end of [-1, 1]) {
        cyl(platform, material, 0.041, 0.63, [end * 1.046, 0.28, d * 0.653]);
        cyl(platform, p.steel, 0.052, 0.1, [end * 1.046, 0.612, d * 0.653]);
      }
      cyl(platform, material, 0.045, 1.39, [d * 1.046, 0.639, 0], 'z');
    }
    return { float, platform };
  }
  /** Horizontal slice through the water. Its height is independent of the camera. */
  function layer(s, p, width, deep) {
    const slice = s.group();
    s.block(slice, s.glass(0x31dfd1, 0.212), [width, 0.029, deep]);
    for (const end of [-1, 1]) {
      s.block(slice, p.glow, [width, 0.034, 0.038], [0, 0, (end * deep) / 2]);
      s.block(slice, p.glow, [0.038, 0.034, deep], [(end * width) / 2, 0, 0]);
    }
    return slice;
  }
  DS.pool = { diver, tank, frame, layer };
})();
