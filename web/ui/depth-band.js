// DS-REQ-030/034/051/052. A depth-only record and two different positions consistent with it.
(() => {
  'use strict';
  const { el, btn, fmt, depth } = DS;
  const { register, range, choices, note } = DS.experiments;
  const { watch, pad, foot, reset, palette, readings } = DS.teaching;
  const { tank, frame, layer, diver } = DS.pool;
  const depthSamples = [2, 3.5, 6, 7, 7.5, 9, 10, 9.5, 8, 8, 7, 6.5, 5, 4.5, 4];
  /** A small artificial basin. It carries no geographical identity or real track. */
  function floor(s, p, w, d, h) {
    const terrain = new s.T.PlaneGeometry(w, d, 22, 16);
    terrain.rotateX(-Math.PI / 2);
    const pos = terrain.attributes.position;
    const color = [];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i);
      const y =
        0.082 * Math.cos(7 * x + 3 * z) +
        0.037 * Math.sin(x * 1.5 + z * 9) +
        Math.pow((x * x + z * z) / 36, 2) * 0.34;
      pos.setY(i, y);
      color.push(0.084 + y * 0.19, 0.19 + y * 0.44, 0.199 + y * 0.32);
    }
    terrain.setAttribute('color', new s.T.Float32BufferAttribute(color, 3));
    terrain.computeVertexNormals();
    const m = s.material(0xffffff, 0.02, 0.91, {
      vertexColors: true,
      flatShading: true,
      side: s.T.DoubleSide,
    });
    s.mesh(s.root, terrain, m, [0, -h + 0.12, 0]);
    for (let i = 0; i < 18; i++) {
      const offset = i * 2.4;
      const b = s.mesh(
        s.root,
        new s.T.DodecahedronGeometry(0.1 + (i % 5) * 0.066),
        i % 2 ? p.iron : p.dark,
        [Math.sin(offset) * 4.25, -h + 0.18, Math.cos(offset) * 2.24],
      );
      b.rotation.z = (i % 3) * 0.4;
      b.scale.x = 1 + (i % 4) * 0.19;
    }
  }
  function locate(s, controls, detail) {
    const p = palette(s),
      display = readings(s);
    const w = 10,
      h = 6,
      d = 6;
    tank(s, p, w, h, d);
    floor(s, p, w, d, h);
    const slice = layer(s, p, w, d);
    const positions = [
      [-2.32, 0.89, p.amber, 'A'],
      [2.23, -0.83, p.sky, 'B'],
    ].map(([x, z, color, id], i) => {
      const pos = s.part(s.group(slice, [x, 0, z]), id);
      const body = diver(s, p, pos, color);
      body.rotation.y = i ? Math.PI + 0.3 : -0.2;
      const ring = s.ring(pos, color, 1.31, 0.049, [0, 0, 0], 'y');
      s.pin(pos, [0, 0.44, 0], id, 'top');
      return { ring, body, color, id };
    });
    for (const d of [-1, 1]) {
      const line = frame(s, p, s.root, d * 3.98, -4.51, -2.09, d < 0 ? p.violet : p.light, 0.57);
      line.float.rotation.y = -0.2;
    }
    s.frame(14.7, 11, [0.28, 0.31], [0, -2.65, 0]);
    let sample = 6,
      picked = '';
    const slider = range(
      'Sample time',
      0,
      depthSamples.length - 1,
      1,
      sample,
      (v) => v + ' min',
      (v) => {
        sample = v;
        refresh();
      },
      'min',
    );
    const reply = el('p', { class: 'result-copy', role: 'status' });
    const choose = choices(
      'Which position fits?',
      [
        ['A', 'A · Amber'],
        ['B', 'B · Blue'],
        ['both', 'Both'],
      ],
      '',
      guess,
    );
    function guess(id) {
      picked = id;
      choose.set(id);
      reply.textContent =
        id === 'both'
          ? 'Both match. A depth sensor places the diver on this layer. It can’t tell which side of the tank they chose.'
          : id
            ? 'Position ' + id + ' fits. Could the other position fit the same reading?'
            : '';
      refresh();
    }
    function refresh() {
      const here = depthSamples[sample];
      display(['Elapsed time', fmt(sample) + ' min', 'blue'], ['Recorded depth', depth(here)]);
      slice.position.y = -here / 2;
      for (const { ring, body, color, id } of positions) {
        const selected = picked === 'both' || picked === id;
        ring.material = selected ? p.glow : color;
        ring.scale.setScalar(selected ? 1.12 : 1);
        body.position.y = 0.012;
      }
      s.paint();
    }
    s.select(guess);
    controls.append(
      pad(
        'Which position fits this reading?',
        slider.host,
        choose.host,
        reply,
        reset(() => {
          sample = 6;
          slider.set(sample);
          guess('');
        }),
      ),
    );
    detail.append(
      note(
        'One reading, two possibilities',
        'Drag through time. The teal layer follows the depth sensor. Turn the view until you can compare the two divers from above.',
      ),
      pad(
        'What the log can tell us',
        el(
          'p',
          {},
          'A depth log records how far below the surface the sensor was. A compass, video or underwater positioning system may supply other evidence.',
        ),
        foot(
          'Invented samples at one-minute intervals. Each diver marks a possible position at the chosen moment. Neither position nor horizontal movement was recorded.',
        ),
      ),
    );
    return watch(refresh);
  }
  /** Perspective can invert the apparent order. Reveal one level reference through the first frame. */
  function frames(s, controls, detail) {
    const p = palette(s);
    tank(s, p, 10, 6, 6);
    const boards = [
      frame(s, p, s.root, -2.22, -3.25, 1.56, p.amber, 1.29),
      frame(s, p, s.root, 2.22, -3.75, -1.56, p.sky, 1.29),
    ];
    const front = () => s.frame(14.6, 10.43, [0.05, 0.49], [0, -2.49, 0]);
    const level = () => s.frame(13.8, 8.1, [0, 0], [0, -2.72, 0]);
    const plane = layer(s, p, 10, 6);
    plane.position.y = -3.25;
    plane.visible = false;
    const tags = boards.map(({ platform }, i) => s.pin(platform, [0, 0.52, 0], i ? 'B' : 'A', 'top'));
    let show = false,
      answer = '';
    const prompt = el('p', { class: 'result-copy', role: 'status' });
    const tryIt = choices(
      'Predict the deeper platform',
      [
        ['a', 'A · Amber'],
        ['b', 'B · Blue'],
        ['same', 'Same depth'],
      ],
      '',
      (id) => {
        answer = id;
        show = false;
        refresh();
      },
    );
    const result = btn(
      'Compare at water level',
      () => {
        level();
        show = true;
        refresh();
      },
      'move-horizontal',
      'button primary',
    );
    const first = btn('Return to the high view', front, 'rotate-3d');
    function refresh() {
      for (const [i, tag] of tags.entries()) {
        const y = boards[i].platform.position.y;
        tag.firstChild.textContent = (i ? 'B' : 'A') + (show ? ' · ' + depth(-2 * y) : '');
      }
      plane.visible = show;
      if (!show)
        prompt.textContent = answer
          ? 'You picked ' +
            { a: 'A', b: 'B', same: 'equal depths' }[answer] +
            '. Line up the decks with one horizontal layer and check.'
          : '';
      else
        prompt.textContent =
          (answer === 'b' ? 'You found it. ' : '') +
          'B is ' +
          depth(1) +
          ' deeper. The teal layer crosses A. B sits below it even when the view from above suggests otherwise.';
      s.paint();
    }
    controls.append(
      pad(
        'Which deck hangs deeper?',
        tryIt.host,
        result,
        prompt,
        first,
        reset(() => {
          front();
          show = false;
          answer = '';
          tryIt.set('');
          refresh();
        }),
      ),
    );
    detail.append(
      note(
        'What changes when you tilt the camera?',
        'A nearer object can look lower from above. The water surface and the two decks stay put when you move your eye.',
      ),
      foot(
        'Two invented training platforms. One horizontal unit and one vertical unit use the same scale. The readings refer to the top of each deck.',
      ),
    );
    front();
    return watch(refresh);
  }
  register({
    id: 'depth-band',
    title: 'Where was the diver?',
    tag: 'Reading a site',
    shape: 'crosshair',
    description: 'Scrub a depth log. Pick a position for the diver and test the other possibility.',
    view: locate,
  });
  register({
    id: 'frames',
    title: 'Which platform is deeper?',
    tag: 'Reading a site',
    shape: 'layers-3',
    description: 'Make a prediction from above. Rotate the view and check it against a level surface.',
    view: frames,
  });
})();
