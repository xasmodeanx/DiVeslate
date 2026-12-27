// DS-REQ-021/030/034. Neutral carrier, two equal vertical forces, fixed mass.
// The rail and the hull rotate. The level marks and the force directions do not.
(() => {
  'use strict';
  if (!DS.activities || typeof DiveTrim === 'undefined') return;
  const { btn, text, icon, fmt, depth } = DS;
  const { palette, arrow } = DS.teaching;
  const rig = DiveTrim(GasExample.gravity);
  const distance = (m) => depth(m, 3);
  const kg = (v) => DS.fields.quantity(v, 'weight', 2);
  const end = (x) => (x > 0 ? 'triangle' : x < 0 ? 'square' : 'center');
  const position = (m) => depth(m, 2) + ' · ' + end(m);

  /** A small instrument sled. Its ends retain different silhouettes in orbit. */
  function carrier(s, p) {
    const { cyl, ring, block, ball } = s;
    const hull = s.group();
    const rail = s.group(hull, [0, -1.28, 0.74]);
    // Paired lift pods, a perforated instrument rail and a sample canister.
    for (const sign of [-1, 1]) {
      const frame = s.group(hull, [0, 0, sign * 0.68]);
      cyl(frame, p.amber, 0.38, 5.98, [0, 0.19, 0], 'x');
      for (const x of [-2.35, -1.9, 1.9, 2.35]) {
        cyl(frame, p.iron, 0.414, 0.13, [x, 0.19, 0], 'x');
        ring(frame, p.steel, 0.41, 0.026, [x - 0.062, 0.19, 0], 'x');
      }
      for (const k of [-1, 1]) {
        ball(frame, p.brass, 0.38, [k * 2.98, 0.19, 0]);
        block(frame, p.steel, [0.18, 1.85, 0.18], [k * 3.47, -0.71, 0]);
        block(frame, p.dark, [0.25, 0.25, 0.26], [k * 3.47, -1.53, 0]);
        block(frame, p.black, [0.22, 0.38, 0.33], [k * 3.38, 0.18, 0]);
        for (const y of [-0.72, -1.52]) cyl(frame, p.steel, 0.072, 6.96, [0, y, 0], 'x');
      }
      cyl(hull, p.iron, 0.135, 1.62, [sign * 3.48, -0.85, 0], 'z');
      cyl(hull, p.steel, 0.105, 1.64, [sign * 3.48, 0.18, 0], 'z');
      const anchor = s.group(hull, [sign * 3.93, -0.61, 0]);
      if (sign > 0) {
        const cap = cyl(anchor, p.mint, 0.58, 1.48, [0, 0, 0], 'z', 3);
        cap.rotation.order = 'ZXY';
        cap.rotation.z = -Math.PI / 2;
        s.pin(anchor, [0.29, 0, 0], 'Triangle', 'right');
      } else {
        block(anchor, p.violet, [0.78, 0.78, 1.48], [0, 0, 0]);
        s.pin(anchor, [-0.29, 0, 0], 'Square', 'left');
      }
      for (let i = 0; i < 2; i++) {
        const face = s.group(anchor, [0, 0, i === 0 ? -0.756 : 0.756]);
        cyl(face, p.iron, 0.119, 0.05, [0, 0, 0], 'z', 6);
        cyl(face, p.steel, 0.06, 0.067, [0, 0, 0], 'z', 6);
      }
    }
    const camera = s.group(hull, [0, -0.72, -0.04]);
    cyl(camera, p.blue, 0.48, 3.78, [0, 0, 0], 'x');
    for (const x of [-1.87, -1.61, -0.52, 0.52, 1.61, 1.87])
      ring(camera, p.steel, 0.477, 0.058, [x, 0, 0], 'x');
    for (let i = -30; i <= 30; i++) {
      const mark = i % 10 === 0;
      block(
        rail,
        mark ? p.pale : p.steel,
        [mark ? 0.036 : 0.014, mark ? 0.17 : 0.088, 0.022],
        [i / 10, 0.27, 0.04],
      );
    }
    // A transparent fixed case encloses the sliding weight. Its outer
    // volume stays constant as the weight moves along the rail.
    block(rail, p.glass, [6.8, 0.86, 1.92], [0, 0, -0.69]);
    for (const k of [-1, 1]) {
      block(rail, p.steel, [6.8, 0.041, 0.047], [0, k * 0.43, 0.27]);
      block(rail, p.iron, [0.044, 0.86, 1.93], [3.38 * k, 0, -0.69]);
    }
    const mass = s.group(rail, [0, 0, 0]);
    block(mass, p.dark, [0.71, 0.72, 1.63], [0, 0, -0.71]);
    block(mass, p.brass, [0.59, 0.51, 0.14], [0, 0, 0.13]);
    for (let i = 0; i < 4; i++) block(mass, p.iron, [0.46, 0.043, 0.045], [0, -0.128 + 0.087 * i, 0.201]);
    const slider = s.pin(mass, [0, 0.04, 0.24], 'Sliding mass', 'bottom');
    return { hull, mass, slider };
  }

  function scene(s) {
    const p = palette(s);
    const { root, ring, block } = s;
    const { hull, mass, slider } = carrier(s, p);
    const fixed = s.group(root, [0, -0.8, -1.58]);
    block(fixed, p.steel, [10.9, 0.022, 0.032], [0, 0, 0]);
    for (const k of [-1, 1]) {
      for (let i = 1; i <= 3; i++) {
        const length = i === 2 ? 0.63 : 0.4;
        block(fixed, p.ice, [length, 0.03, 0.025], [k * 4.95, i * 0.18, 0]);
        block(fixed, p.ice, [length, 0.03, 0.025], [k * 4.95, -i * 0.18, 0]);
      }
    }
    const dial = ring(fixed, p.iron, 3.19, 0.028, [0, 0, 0]);
    for (let i = 0; i < 72; i++) {
      const a = (i * Math.PI) / 36;
      const tick = block(
        dial,
        i % 3 ? p.iron : p.steel,
        [0.021, i % 3 ? 0.11 : 0.21, 0.022],
        [3.06 * Math.sin(a), 3.06 * Math.cos(a), 0],
      );
      tick.rotation.z = -a;
    }
    // Show both force origins through the casing. Each stays locked to
    // its own center during the turn.
    function ink(color) {
      const m = s.flat(color);
      m.transparent = true;
      m.depthTest = m.depthWrite = false;
      return m;
    }
    const liftInk = ink(0x57ffde),
      weightInk = ink(0xffc16c);
    const up = arrow(s, root, liftInk, [0, 0, 0], 0, 2.38);
    const down = arrow(s, root, weightInk, [0, 0, 0], Math.PI, 2.38);
    s.pin(up.obj, [0, 2.28, 0], 'Lift', 'right');
    s.pin(down.obj, [0, 2.28, 0], 'Weight', 'left');
    const buoyant = s.ball(hull, liftInk, 0.108, [0, 0, 0]);
    const centre = s.ball(hull, weightInk, 0.108, [0, 0, 0]);
    for (const o of [up.obj, down.obj, buoyant, centre]) o.renderOrder = 10;
    // Start square on for an honest comparison with the level marks.
    const frame = () => s.frame(13.25, 8.6, [0, 0], [0, -0.65, 0]);
    frame();

    let angle = 0,
      rate = 0,
      previous = 0,
      state;
    const pause = btn('Pause motion', toggle, 'pause', 'plain-button stage-transport');
    s.transport(pause);
    function controls() {
      const active = s.playing;
      pause.replaceChildren(
        icon(active ? 'pause' : 'play', 16),
        text(active ? 'Pause motion' : 'Resume motion'),
      );
    }
    function toggle() {
      if (s.playing) s.pause();
      else {
        previous = 0;
        s.play(move);
      }
      controls();
    }
    function pose() {
      const balance = state.balance;
      const offset = 10 * balance.offsetM;
      const gap = 10 * balance.gapM;
      // Fixed centre of gravity at the release position. Transform the
      // centre of buoyancy around it, with both forces vertical in world space.
      const cx = offset;
      const cy = -gap;
      const bx = cx - offset * Math.cos(angle) - gap * Math.sin(angle);
      const by = cy - offset * Math.sin(angle) + gap * Math.cos(angle);
      hull.rotation.z = angle;
      hull.position.set(bx, by, 0);
      mass.position.x = 10 * state.travel;
      centre.position.set(offset, -gap, 0);
      up.obj.position.set(bx, by, 0);
      down.obj.position.set(cx, cy, 0);
      s.paint();
    }
    function settle() {
      angle = (state.balance.pitchDeg * Math.PI) / 180;
      rate = 0;
      s.pause();
      pause.hidden = true;
      pose();
    }
    function move(time) {
      const result = rig.motion(state.balance, angle, rate, time - previous);
      previous = time;
      angle = result.angle;
      rate = result.rate;
      if (Math.abs(angle - (state.balance.pitchDeg * Math.PI) / 180) < 0.0007 && Math.abs(rate) < 0.002)
        settle();
      else pose();
    }
    return {
      update(next, shown, action) {
        state = next;
        slider.firstChild.textContent = kg(rig.sliderKg);
        if (action === 'units') return;
        if (action === 'reset') frame();
        s.pause();
        angle = rate = previous = 0;
        pause.hidden = true;
        if (!shown) pose();
        else if (
          action !== 'reveal' ||
          !state.travel ||
          matchMedia('(prefers-reduced-motion: reduce)').matches
        )
          settle();
        else {
          pose();
          pause.hidden = false;
          s.play(move);
          controls();
        }
      },
      dispose() {
        s.pause();
      },
    };
  }

  DS.activities.activity({
    id: 'trim',
    title: 'Which end will tip?',
    tag: 'Buoyancy and trim',
    shape: 'weight',
    description:
      'This submerged carrier has just enough lift to balance its weight. Slide the weight inside its case. Can it still tip?',
    question: 'Predict the tilt',
    action: 'Release the carrier',
    hide: 'Hold level again',
    holdToMove: true,
    inputs: [
      {
        key: 'travel',
        name: 'Position along the rail',
        min: -0.3,
        max: 0.3,
        step: 0.01,
        value: 0.1,
        format: position,
        units: 'depth',
      },
    ],
    presets: [
      ['Square end', { travel: -0.2 }, 'move-horizontal'],
      ['Center the weight', { travel: 0 }, 'target'],
      ['Triangle end', { travel: 0.2 }, 'move-horizontal'],
    ],
    calculate: ({ travel }) => ({ travel, balance: rig.carrier(travel) }),
    explain({ travel, balance }, shown) {
      const side = end(travel);
      const load = kg(rig.sliderKg);
      const lift = fmt(balance.liftN, 2) + ' N';
      if (!shown)
        return {
          heading: 'The rig is being held level',
          text:
            'The ' +
            load +
            ' slider is part of the ' +
            kg(rig.massKg) +
            ' total mass. ' +
            (travel
              ? 'It sits ' +
                distance(Math.abs(travel)) +
                ' toward the ' +
                side +
                '. The center of gravity shifts ' +
                distance(Math.abs(balance.offsetM)) +
                ' that way.'
              : 'It sits at the center. The center of gravity stays put.') +
            ' Compare the lines of lift and weight. Which end, if either, will go down?',
          rows: [
            ['Total mass', kg(rig.massKg)],
            ['Center shift', distance(Math.abs(balance.offsetM))],
          ],
        };
      const pitch = fmt(Math.abs(balance.pitchDeg), 2) + '°';
      const direction = travel ? 'The ' + side + ' tips down' : 'The rig stays level';
      const reason = travel
        ? 'The center of gravity moved ' +
          distance(Math.abs(balance.offsetM)) +
          ' toward the ' +
          side +
          '. The two forces started on separate lines, so they turned the rig. The initial torque was ' +
          fmt(Math.abs(balance.torqueNm), 3) +
          ' N·m.'
        : 'Lift and weight already act along the same line.';
      return {
        heading: direction,
        text:
          reason +
          ' The rig settles at ' +
          pitch +
          ' with the center of gravity below the center of buoyancy. Lift and weight are each ' +
          lift +
          '. Hold level again to replay this position.',
        rows: [
          ['Final tilt', pitch],
          ['Net lift', '0 N'],
        ],
      };
    },
    limit: ({ balance }) =>
      'This schematic carrier displaces the same amount of water as the weight moves inside its sealed case. At level, its center of gravity is ' +
      distance(balance.gapM) +
      ' below the center of buoyancy. Torque measures the turning effect. Motion is illustrative. Use separate checks for diver weighting.',
    diagram: scene,
  });
})();
