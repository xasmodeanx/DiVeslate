// DS-REQ-021/030/034. The interactive direction and the model camera are independent.
(() => {
  'use strict';
  if (!DS.activities || typeof DiveOptics === 'undefined') return;
  const { fmt, depth } = DS;
  const { palette } = DS.teaching;
  const { viewer, ray, activity } = DS.activities;
  const { criticalDeg } = DiveOptics;
  const rad = Math.PI / 180;
  const angle = (v) => fmt(v, 2) + '°';
  const distance = (m) => depth(m, 3);

  /** A transparent section of water. The dials and posts are landmarks.
   * All measurements are made in the section through the centre of the eye. */
  function surface(s, p) {
    const { root, cyl, ring, block } = s;
    const deck = s.group(root, [1.45, 0, 0]);
    const top = s.flat(0x3987a9, 0.19);
    cyl(deck, top, 4.4, 0.012, [0, -0.006, 0], 'y', 120);
    ring(deck, p.steel, 4.4, 0.017, [0, 0, 0], 'y');
    ring(deck, p.steel, 4.41, 0.038, [0, -0.065, 0], 'y');
    for (let i = 0; i < 72; i++) {
      const tick = s.group(deck);
      tick.rotation.y = (i * Math.PI) / 36;
      block(tick, i % 9 ? p.steel : p.gold, [0.017, 0.02, i % 9 ? 0.1 : 0.22], [0, 0.016, 4.28]);
    }
    // A few simple survey marks at the back give a stable point of reference.
    for (let i = 0; i < 4; i++) {
      const a = Math.PI * (1.1 + i * 0.23);
      const x = Math.sin(a) * 4.41;
      const z = Math.cos(a) * 4.41;
      cyl(deck, p.steel, 0.023, 2.91, [x, -1.46, z]);
      cyl(deck, p.mint, 0.056, 0.08, [x, -2.9, z]);
    }
    ring(deck, p.iron, 4.4, 0.054, [0, -2.92, 0], 'y');
    ring(deck, p.blue, 4.37, 0.025, [0, -2.84, 0], 'y');
    const plinth = cyl(deck, p.dark, 4.4, 0.18, [0, -3, 0], 'y', 96);
    for (let j = 0; j < 3; j++) ring(plinth, p.iron, 2.18 + j * 0.74, 0.014, [0, 0.09, 0], 'y');
    return deck;
  }

  /** Optical bench viewed from outside the water. The illuminated ring is
   * centred on the observer's vertical. All rays point toward the eye. */
  function windowScene(s) {
    const p = palette(s);
    const { root, cyl, ring, block, ball } = s;
    const tank = surface(s, p);
    s.pin(tank, [-2.64, 0, -3.52], 'Tank rim', 'top');
    const water = s.group(root);
    const marker = s.group(water);
    const glass = viewer(s, p, water);
    const eye = s.group(water);
    const axis = ray(s, water, p.steel, { dashed: true, width: 0.012, head: false });
    const normal = ray(s, water, p.ice, { dashed: true, width: 0.014, head: false });
    const incident = ray(s, water, p.gold);
    const reflected = ray(s, water, p.glow);
    const line = ray(s, water, p.pale);
    const edge = ring(water, p.glow, 1, 0.016, [0, 0.03, 0], 'y');
    const patch = cyl(water, s.flat(0x6eeada, 0.16), 1, 0.012, [0, 0.018, 0], 'y', 96);
    const centre = ring(water, p.ice, 0.095, 0.015, [0, 0.035, 0], 'y');
    const cross = ball(water, p.pale, 0.073, [0, 0, 0]);
    const field = s.mesh(water, new s.T.ConeGeometry(1, 1, 84, 1, true), s.flat(0x5bded3, 0.085));
    field.rotation.z = Math.PI;
    // The shapes identify the two different sources even without colour.
    const star = s.group(water);
    ball(star, p.gold, 0.142, [0, 0, 0]);
    ring(star, p.gold, 0.214, 0.013, [0, 0, 0]);
    for (let i = 0; i < 12; i++) {
      const arm = s.group(star);
      arm.rotation.z = (i * Math.PI) / 6;
      block(arm, p.gold, [0.022, 0.105, 0.023], [0, 0.32, 0]);
    }
    const beacon = s.group(water);
    const lamp = block(beacon, p.iron, [0.38, 0.34, 0.34], [0, 0, 0]);
    block(lamp, p.glow, [0.43, 0.11, 0.38], [0, 0, 0]);
    block(lamp, p.mint, [0.31, 0.09, 0.31], [0, 0.2, 0]);
    ring(lamp, p.steel, 0.13, 0.016, [0, -0.2, 0]);
    const horizon = s.group(water);
    cyl(horizon, p.amber, 0.066, 0.64, [0, 0.32, 0]);
    cyl(horizon, p.pale, 0.068, 0.115, [0, 0.43, 0]);
    block(horizon, p.coral, [0.34, 0.18, 0.034], [0.172, 0.55, 0]);
    const sourcePin = s.pin(marker, [0, 0.06, 0], 'Light', 'top');
    s.pin(eye, [0, 0, 0], 'Eye', 'left');
    const rimPin = s.pin(centre, [0, 0, 0], 'Sky edge', 'left');
    // Keep the near edge of the base in frame at landscape aspect ratios.
    const frame = () => s.frame(10.45, 8.58, [0.15, 0.34], [1.34, -1.38, 0]);
    frame();
    return {
      update(state, shown, action) {
        const { d, sight, path } = state;
        if (action === 'reset') frame();
        const theta = sight * rad;
        const outside = path.kind === 'reflection';
        const limit = path.kind === 'horizon';
        const turn = outside ? theta : path.skyDeg * rad;
        const hit = [path.surfaceXM, 0, 0];
        const point = [
          path.surfaceXM + 1.46 * Math.sin(turn),
          (outside ? -1 : 1) * 1.46 * Math.cos(turn),
          0,
        ];
        const viewerAt = [0, -d, 0];
        glass.position.set(...viewerAt);
        glass.rotation.z = -theta;
        eye.position.set(...viewerAt);
        axis([0, 1, 0], viewerAt);
        normal([hit[0], 0.82, 0], [hit[0], -0.82, 0], shown && sight > 0);
        line(hit, viewerAt);
        cross.position.set(...hit);
        centre.position.x = -path.radiusM;
        rimPin.style.display = shown ? '' : 'none';
        marker.position.set(...point);
        marker.visible = shown;
        sourcePin.firstChild.textContent = outside ? 'Beacon below' : limit ? 'Horizon' : 'Sky light';
        star.position.copy(marker.position);
        star.visible = shown && !outside && !limit;
        beacon.position.copy(marker.position);
        beacon.visible = shown && outside;
        horizon.position.copy(marker.position);
        horizon.visible = shown && limit;
        marker.position.y += limit ? 0.64 : outside ? 0.18 : 0.29;
        incident(point, hit, shown && !outside);
        reflected(point, hit, shown && outside);
        edge.scale.set(path.radiusM, 1, path.radiusM);
        patch.scale.copy(edge.scale);
        field.position.y = -d / 2;
        field.scale.set(path.radiusM, d, path.radiusM);
        edge.visible = patch.visible = field.visible = centre.visible = shown;
        s.paint();
      },
    };
  }

  activity({
    id: 'sky-window',
    title: 'A circle of sky',
    tag: 'Light underwater',
    shape: 'sun',
    description:
      'Look up through a flat surface. Which directions show the sky, and which show the water below?',
    question: 'What will reach the eye?',
    action: 'Trace the light',
    hide: 'Hide the source',
    inputs: [
      {
        key: 'sight',
        name: 'Look away from vertical',
        min: 0,
        max: 65,
        step: 1,
        value: 40,
        format: angle,
      },
      {
        key: 'd',
        name: 'Eye depth',
        min: 1,
        max: 2,
        step: 0.05,
        value: 2,
        format: (v) => depth(v, 2),
        units: 'depth',
      },
    ],
    presets: [
      ['Overhead', { sight: 0 }, 'sun'],
      ['Horizon', { sight: criticalDeg }, 'eye'],
      ['Past the sky edge', { sight: 58 }, 'fish'],
    ],
    calculate: ({ d, sight }) => ({ d, sight, path: DiveOptics.windowAt(d, sight) }),
    explain({ d, sight, path }, shown) {
      const first = ['From vertical', angle(sight)];
      if (!shown)
        return {
          heading: 'Make a prediction',
          text: 'Follow the white line up from the eye. The outside ring is the tank wall. Will light from the sky reach the eye along this line?',
          rows: [first, ['Eye depth', distance(d)]],
        };
      const outside = path.kind === 'reflection';
      const edge = path.kind === 'horizon';
      const heading = outside
        ? 'A reflection from below'
        : edge
          ? 'The horizon skims the surface'
          : 'A ray from the sky';
      const start = outside
        ? 'Light from the beacon reflects completely. It arrives at the same angle it hit the surface, ' +
          angle(sight) +
          ' from vertical.'
        : edge
          ? 'The limiting ray in air lies along the surface. In water the line reaches the eye at ' +
            angle(criticalDeg) +
            ' from vertical.'
          : 'The ray arrives at ' +
            angle(path.skyDeg) +
            ' from vertical in air. It reaches the eye at ' +
            angle(sight) +
            ' in water.';
      return {
        heading,
        text:
          start +
          ' The bright ring marks the sky edge. The full window spans ' +
          angle(path.widthDeg) +
          '. At an eye depth of ' +
          distance(d) +
          ', its surface radius is ' +
          distance(path.radiusM) +
          '. Change the depth. Which stays the same, the angle or the radius?',
        rows: [
          ['Full angle', angle(path.widthDeg), 'mint'],
          ['Radius', distance(path.radiusM)],
        ],
      };
    },
    limit:
      'Snell’s window over a submerged eye. Flat water, air index 1 and water index 4/3. Some light can also reflect inside the window. The view turns independently of the eye.',
    diagram: windowScene,
  });
})();
