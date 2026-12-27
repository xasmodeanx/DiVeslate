// DS-REQ-030/034. Rigid rotation preserves length. A basin's volume integrates horizontal area.
(() => {
  'use strict';
  const { el, btn, depth, fmt, field, select } = DS;
  const { register, range, choices, note } = DS.experiments;
  const { watch, pad, foot, reset, palette, readings } = DS.teaching;
  /** Pool lane, measured from the face of one wall to the other. Tilt only the measuring stick. */
  function lane(s, controls, detail) {
    const p = palette(s),
      display = readings(s);
    const sizes = [
      ['25', '25 metres'],
      ['22.86', '25 yards'],
      ['50', '50 metres'],
    ];
    let length = 25,
      angle = 30,
      distance = 0;
    const rig = s.group();
    const start = s.group(rig, [-4.2, 0, 0]),
      turn = s.group(rig, [4.2, 0, 0]);
    const cursor = s.group(rig);
    s.ring(cursor, p.gold, 0.38, 0.055, undefined, 'x');
    s.ball(cursor, p.amber, 0.23);
    s.ring(cursor, p.iron, 0.236, 0.026, undefined, 'x');
    s.block(rig, p.water, [8.4, 0.12, 1.83], [0, -0.24, 0]);
    s.block(rig, p.black, [7.52, 0.056, 0.166], [0, -0.157, 0]);
    for (const sign of [-1, 1]) {
      s.block(rig, p.black, [0.16, 0.051, 0.81], [3.7 * sign, -0.151, 0]);
      s.block(rig, p.steel, [0.1, 0.743, 1.99], [4.25 * sign, 0.015, 0]);
      s.block(rig, sign < 0 ? p.mint : p.amber, [0.11, 0.063, 2.01], [4.25 * sign, 0.405, 0]);
      s.cyl(rig, p.iron, 0.025, 8.4, [0, 0.038, 0.872 * sign], 'x');
      for (let i = 0; i < 48; i++) {
        const x = ((i + 0.5) / 48) * 8.4 - 4.2;
        const color = i < 6 || i > 41 ? p.amber : i % 6 < 3 ? p.blue : p.light;
        s.cyl(rig, color, 0.096, 0.155, [x, 0.038, 0.872 * sign], 'x', 12);
      }
      for (let i = 1; i < 10; i++)
        s.block(rig, p.pale, [0.028, 0.023, 0.27], [(i / 10 - 0.5) * 8.4, -0.16, sign * 0.45]);
    }
    const gauge = s.group();
    s.cyl(gauge, p.steel, 0.023, 8.4, [0, -4.2, 0]);
    for (let i = 0; i <= 10; i++)
      s.block(gauge, p.ice, [i % 5 === 0 ? 0.55 : 0.2, 0.036, 0.051], [0, -0.84 * i, 0]);
    const horizontal = s.group();
    s.block(horizontal, p.mint, [10, 0.048, 0.043], [0, 0, -1.19]);
    s.block(horizontal, s.flat(0x55e6d5, 0.13), [10, 0.029, 2.36]);
    const projection = s.group();
    s.block(projection, p.gold, [0.73, 0.077, 0.133]);
    const marker = s.pin(turn, [0.25, 0, 0], 'Turn');
    s.pin(start, [-0.05, 0, 0], 'Start', 'top');
    s.frame(14.3, 13.7, [0.43, 0.29], [0, 0.1, 0]);
    const size = select(sizes, '25', (value) => {
      length = Number(value);
      refresh();
    });
    const slider = range(
      'Stand the lane upright',
      0,
      90,
      1,
      angle,
      (v) => v + '°',
      (v) => {
        angle = v;
        refresh();
      },
      'degrees',
    );
    const travel = range(
      'Move the marker out and back',
      0,
      200,
      1,
      distance,
      (v) => depth((v / 100) * length, 2),
      (v) => {
        distance = v;
        refresh();
      },
      'depth',
      (v) => (v / 100) * length,
    );
    const poses = choices(
      'Lane position',
      [
        [0, 'Across'],
        [45, 'Tilt'],
        [90, 'Upright'],
      ],
      angle,
      (v) => {
        angle = v;
        slider.set(v);
        refresh();
      },
    );
    const jump = btn(
      'Move to the turn',
      () => {
        distance = 100;
        travel.set(distance);
        refresh();
      },
      'flip-vertical-2',
    );
    const info = el('p', { class: 'result-copy' });
    function refresh() {
      travel.update();
      poses.set(angle);
      const radians = (angle * Math.PI) / 180;
      rig.rotation.z = -radians;
      const rise = Math.sin(radians);
      horizontal.position.y = rise * 4.2;
      gauge.position.set(-4.86, rise * 4.2, -1.168);
      gauge.visible = angle > 23;
      const fraction = (100 - Math.abs(distance - 100)) / 100;
      cursor.position.x = 8.4 * (fraction - 0.5);
      const vertical = length * rise * fraction;
      projection.position.set(-4.86, rise * (4.2 - 8.4 * fraction), -1.168);
      projection.visible = gauge.visible;
      marker.firstChild.textContent = distance === 100 ? 'Turn here' : 'Turn';
      display(
        ['Distance along lane', depth((distance / 100) * length), 'amber'],
        ['Below start', depth(vertical)],
      );
      info.textContent =
        'The far wall is ' +
        depth(length * rise) +
        ' below the start. A round trip along this lane measures ' +
        depth(2 * length) +
        '.';
      s.paint();
    }
    controls.append(
      pad(
        'Where would the turn be?',
        field('Pool length', size),
        slider.host,
        poses.host,
        travel.host,
        jump,
        info,
        reset(() => {
          distance = 0;
          angle = 30;
          length = 25;
          size.value = '25';
          slider.set(angle);
          travel.set(distance);
          refresh();
        }),
      ),
    );
    detail.append(
      note(
        'How far did you go?',
        'Stand the lane upright and move the marker to the turn. Bring it halfway back. Compare the distance traveled with how far it is below the start.',
      ),
      foot(
        'A movable ruler for scale. The marker shows distance only. This is not a swimming exercise, a breath-hold challenge or a dive plan.',
      ),
    );
    return watch(refresh);
  }

  /** A conical frustum with a base radius b, a rim radius r and a water height h in [0,1].
   * The common factor πH/3 cancels when dividing by full capacity. */
  const waterFraction = (b, r, h) => {
    const top = b + (r - b) * h;
    return (h * (b * b + b * top + top * top)) / (b * b + b * r + r * r);
  };
  function basin(s, controls, detail) {
    const p = palette(s),
      display = readings(s);
    let percent = 50,
      shape = 'slope',
      guess = '';
    const sizes = { straight: 1, slope: 0.34, point: 0 };
    const radii = () => sizes[shape];
    const size = 3.54,
      h = 4.1;
    const pool = s.group(undefined, [0, -2.04, 0]);
    const body = s.group(pool);
    const wire = s.flat(0xa6dadf, 0.52);
    const water = s.glass(0x16bce1, 0.61);
    for (let i = 0; i < 15; i++) {
      const a = (i * Math.PI * 2) / 15;
      s.cyl(pool, p.steel, 0.065, 0.26, [Math.cos(a) * (size + 0.14), h, Math.sin(a) * (size + 0.14)]);
    }
    s.ring(pool, p.steel, size + 0.045, 0.095, [0, h, 0], 'y');
    s.ring(pool, p.mint, size + 0.025, 0.032, [0, h + 0.095, 0], 'y');
    s.cyl(pool, p.iron, 3.76, 0.21, [0, -0.19, 0]);
    s.ring(pool, p.steel, 3.72, 0.051, [0, -0.069, 0], 'y');
    s.cyl(pool, p.steel, 0.047, h, [size + 0.46, h * 0.5, 0]);
    for (let i = 0; i <= 10; i++)
      s.block(
        pool,
        i % 5 ? p.ice : p.pale,
        [i % 5 ? 0.24 : 0.47, 0.033, 0.047],
        [size + 0.47, (h * i) / 10, 0],
      );
    const marker = s.group(pool);
    s.block(marker, p.gold, [0.91, 0.068, 0.072], [size + 0.19, 0, 0]);
    s.ring(marker, p.gold, 0.14, 0.054, [size + 0.46, 0, 0], 'y');
    const tag = s.pin(marker, [size + 0.43, 0, 0], '50%', 'top');
    const bowls = {};
    for (const [key, ratio] of Object.entries(sizes)) {
      const bowl = s.group(body);
      const walls = s.cyl(bowl, p.glass, size, h, [0, h * 0.5, 0], 'y', 80, size * ratio);
      for (let i = 0; i < 9; i++) {
        const a = (i * Math.PI * 2) / 9;
        s.tube(
          bowl,
          wire,
          [
            [Math.sin(a) * size * ratio, 0, Math.cos(a) * size * ratio],
            [Math.sin(a) * size, h, Math.cos(a) * size],
          ],
          0.017,
          7,
          6,
        );
      }
      for (let i = 0; i <= 8; i++) {
        const t = i / 8,
          r = (ratio + (1 - ratio) * t) * size;
        if (r > 0.01)
          s.ring(bowl, i % 4 === 0 ? p.steel : wire, r, i % 4 === 0 ? 0.034 : 0.014, [0, h * t, 0], 'y');
      }
      // Update the same frustum vertices instead of making a new geometry on every input.
      const waterShape = new s.T.CylinderGeometry(1, 1, 1, 80, 1);
      const fill = s.mesh(bowl, waterShape, water);
      const base = waterShape.attributes.position.array.slice();
      const edge = s.ring(bowl, p.glow, 1, 0.016, undefined, 'y');
      bowls[key] = (visible, t) => {
        bowl.visible = visible;
        if (!visible) return;
        walls.renderOrder = 1;
        fill.visible = edge.visible = t > 0.001;
        if (!t) return;
        const radius = size * (ratio + t * (1 - ratio));
        const pos = waterShape.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const k = i * 3,
            y = base[k + 1] + 0.5;
          const r = (y > 0.5 ? radius : ratio * size) * 0.984;
          pos.setXYZ(i, base[k] * r, y * h * t, base[k + 2] * r);
        }
        pos.needsUpdate = true;
        waterShape.computeVertexNormals();
        waterShape.computeBoundingSphere();
        edge.position.y = h * t;
        edge.scale.set(radius, 1, radius);
      };
    }
    s.frame(11.79, 8.99, [-0.36, 0.27], [0.25, 0.1, 0]);
    const forms = choices(
      'Basin shape',
      [
        ['straight', 'Straight sides'],
        ['slope', 'Sloping sides'],
        ['point', 'Cone'],
      ],
      shape,
      (value) => {
        shape = value;
        guess = '';
        refresh();
      },
    );
    const predictions = choices(
      'At half height, how much water remains?',
      [
        ['less', 'Less than half'],
        ['half', 'Half'],
        ['more', 'More'],
      ],
      '',
      (value) => {
        guess = value;
        refresh();
      },
    );
    const slider = range(
      'Water height',
      0,
      100,
      1,
      percent,
      (v) => v + '%',
      (v) => {
        percent = v;
        refresh();
      },
      'percent',
    );
    const result = el('p', { class: 'result-copy', role: 'status' });
    function refresh() {
      const t = percent / 100,
        b = radii();
      const amount = waterFraction(b, 1, t);
      const half = waterFraction(b, 1, 0.5);
      const exact = half === 0.5 ? 'half' : half < 0.5 ? 'less' : 'more';
      display(
        ['Height remaining', percent + '%', 'amber'],
        ['Water remaining', !guess ? 'Predict first' : fmt(amount * 100, 2) + '%'],
      );
      for (const [key, draw] of Object.entries(bowls)) draw(key === shape, t);
      tag.firstChild.textContent = percent + '%';
      marker.position.y = h * t;
      predictions.set(guess);
      result.textContent = guess
        ? (guess === exact ? 'You called it. ' : 'Check the width near the bottom. ') +
          'At half height the basin holds ' +
          fmt(half * 100, 2) +
          '% of its full volume.'
        : '';
      s.paint();
    }
    controls.append(
      pad(
        'Guess before you measure',
        forms.host,
        el('p', {}, 'At half the full height, how much water remains?'),
        predictions.host,
        result,
        slider.host,
        reset(() => {
          shape = 'slope';
          forms.set(shape);
          percent = 50;
          slider.set(percent);
          guess = '';
          refresh();
        }),
      ),
    );
    detail.append(
      note(
        'Are all layers the same size?',
        'Stand the walls straight, then let them slope. Move the waterline the same amount near the top and near the bottom. Compare the changes in volume.',
      ),
      foot(
        'Ideal circular basins. Volume is the sum of horizontal slices. The sloping basin has a base radius 34% of its rim radius. The cone ends in a point. No surveyed lake data are used.',
      ),
    );
    refresh();
  }
  register({
    id: 'lane',
    title: 'Stand a pool lane upright',
    tag: 'Reading a site',
    shape: 'waves-ladder',
    description: 'Turn a familiar pool length into a vertical ruler. How far down is the far wall?',
    view: lane,
  });
  register({
    id: 'basin',
    title: 'Half full or half deep?',
    tag: 'Reading a site',
    shape: 'droplets',
    description: 'Predict the volume left in the basin, then drag the waterline to find out.',
    view: basin,
  });
})();
