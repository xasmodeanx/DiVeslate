// DS-REQ-021/030/034. The shell and the marked point are fixed.
// The eye follows one ray. Its backward extension is a separate dashed line.
(() => {
  'use strict';
  if (!DS.activities || typeof DiveOptics === 'undefined') return;
  const { fmt, depth } = DS;
  const { palette } = DS.teaching;
  const { ray, viewer, activity } = DS.activities;
  const rad = Math.PI / 180;
  const d = (m) => depth(m, 3);
  const degrees = (v) => fmt(v, 2) + '°';
  const pearlDepth = 4;
  const nearAngle = 8;
  const neighbor = DiveOptics.shellAt(pearlDepth, nearAngle);

  /** A fluted shell, sampled as a radial fan. The small pearl on the front
   * lip marks the point whose position the experiment measures. */
  function scallop(s, p, parent) {
    const geometry = new s.T.BufferGeometry();
    const coords = [],
      faces = [],
      colors = [];
    const pale = new s.T.Color(0xffe5c6).convertSRGBToLinear();
    const pink = new s.T.Color(0xf37850).convertSRGBToLinear();
    const arc = 120;
    const exterior = 25;
    for (let j = 0; j <= exterior; j++) {
      const h = j / exterior;
      for (let i = 0; i <= arc; i++) {
        const a = (i / arc - 0.5) * 2.6;
        const fold = Math.cos((i / arc) * Math.PI * 28);
        const span = (0.1 + h) * (0.86 + 0.022 * fold) * (1 - 0.11 * a * a);
        coords.push(
          span * Math.sin(a),
          span * Math.cos(a) - 0.25,
          -0.34 + 0.19 * Math.sin(Math.PI * h) + 0.028 * fold,
        );
        const value = pale.clone().lerp(pink, (1 - 0.76 * h) * (0.73 + 0.27 * fold));
        colors.push(value.r, value.g, value.b);
        if (i < arc && j < exterior) {
          const k = j * (arc + 1) + i;
          faces.push(k, k + 1, k + arc + 1, k + arc + 1, k + 1, k + arc + 2);
        }
      }
    }
    geometry.setIndex(faces);
    geometry.setAttribute('position', new s.T.Float32BufferAttribute(coords, 3));
    geometry.setAttribute('color', new s.T.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    const glaze = s.material(0xffffff, 0.13, 0.36, { vertexColors: true, side: s.T.DoubleSide });
    s.mesh(parent, geometry, glaze);
    s.ball(parent, p.pale, 0.085, [0, 0, 0]);
    s.ring(parent, p.gold, 0.11, 0.014, [0, 0, 0]);
  }

  function scene(s) {
    const p = palette(s);
    const { root, block, cyl, ring, ball } = s;
    const basin = s.group(root, [1.8, 0, 0]);
    const x = 8.3,
      z = 3.35;
    block(basin, p.dark, [x, 0.19, z], [0, -4.46, 0]);
    block(basin, p.iron, [x + 0.1, 0.14, z + 0.13], [0, -4.62, 0]);
    block(basin, p.water, [x, 0.025, z], [0, 0, 0]);
    block(basin, s.flat(0x217cab, 0.16), [x, 4.36, 0.025], [0, -2.18, -z / 2]);
    for (const side of [-1, 1]) {
      block(basin, p.ice, [x, 0.032, 0.034], [0, 0, (side * z) / 2]);
      block(basin, p.mint, [x, 0.036, 0.036], [0, -4.36, (side * z) / 2]);
      block(basin, p.glass, [0.024, 4.36, z], [(side * x) / 2, -2.18, 0]);
      for (const sign of [-1, 1])
        cyl(basin, p.steel, 0.037, 4.4, [(side * x) / 2, -2.17, (sign * z) / 2]);
    }
    // A level scale and a textured floor make the fixed frame visible during orbit.
    for (let i = 1; i <= 16; i++) {
      const mark = i % 4 === 0;
      block(basin, mark ? p.ice : p.steel, [mark ? 0.43 : 0.23, 0.018, 0.026], [-3.86, -i / 4, 1.667]);
      if (mark) block(basin, p.iron, [x, 0.014, 0.016], [0, -i / 4, -z / 2 + 0.025]);
    }
    for (let i = 0; i < 27; i++) {
      const l = 0.07 + (i % 6) * 0.033;
      const rock = ball(
        basin,
        i % 5 ? p.iron : p.steel,
        l,
        [3.82 * Math.sin(i * 2.41), -4.31, 1.27 * Math.cos(i * 1.57)],
        10,
      );
      rock.scale.set(1.2, 0.54, 1);
    }
    const shell = s.group(root, [0, -4, 0]);
    scallop(s, p, shell);
    const axis = ray(s, root, p.steel, { dashed: true, head: false, width: 0.015 });
    axis([0, -4, 0], [0, 0.9, 0]);
    const camera = viewer(s, p, root);
    const pupil = s.group(root);
    const normal = ray(s, root, p.ice, { dashed: true, head: false, width: 0.014 });
    const fromWater = ray(s, root, p.gold);
    const intoAir = ray(s, root, p.gold);
    const extension = ray(s, root, p.glow, { dashed: true, head: false, width: 0.032 });
    // At normal incidence a single ray lies along the whole reference
    // vertical. A nearby ray from the same point makes the limit visible.
    const neighborHit = [neighbor.surfaceXM, 0, 0];
    const neighborAir = neighbor.airDeg * rad;
    const other = s.group(root);
    ray(s, other, p.pale, { width: 0.02 })([0, -pearlDepth, 0], neighborHit);
    const nearby = [neighbor.surfaceXM + 1.54 * Math.sin(neighborAir), 1.54 * Math.cos(neighborAir), 0];
    ray(s, other, p.pale, { width: 0.02 })(neighborHit, nearby);
    const compare = ring(other, p.ice, 0.116, 0.025, nearby);
    ray(s, other, p.glow, { dashed: true, head: false, width: 0.027 })(neighborHit, [
      0,
      -neighbor.axisM,
      0,
    ]);
    const hit = ball(root, p.gold, 0.06, [0, 0, 0]);
    const guess = ring(root, p.violet, 0.24, 0.029, [0, -2, 0], 'y');
    const crossing = s.group(root);
    ring(crossing, p.glow, 0.21, 0.029, [0, 0, 0]);
    ring(crossing, p.glow, 0.21, 0.022, [0, 0, 0], 'y');
    ball(crossing, p.glow, 0.058, [0, 0, 0]);
    s.pin(shell, [0.14, 0.02, 0], 'Shell', 'right');
    s.pin(pupil, [0, 0, 0], 'Eye in air', 'left');
    s.pin(compare, [0.1, 0, 0], 'Nearby view', 'right');
    const tag = s.pin(crossing, [0, 0, 0], 'Line crossing', 'left');
    s.pin(guess, [0.21, 0, 0], 'Your guess', 'right');
    const frame = () => s.frame(10.1, 8.55, [0.17, 0.1], [1.8, -1.2, 0]);
    frame();
    return {
      update({ angle, eye, prediction }, shown, action) {
        if (action === 'reset') frame();
        const incidence = [eye.surfaceXM, 0, 0];
        const tilt = eye.airDeg * rad;
        const pos = [eye.surfaceXM + 1.98 * Math.sin(tilt), 1.98 * Math.cos(tilt), 0];
        camera.position.set(...pos);
        camera.rotation.z = Math.PI - tilt;
        pupil.position.set(...pos);
        hit.position.set(...incidence);
        normal([eye.surfaceXM, 0.9, 0], [eye.surfaceXM, -0.95, 0], shown && angle > 0);
        fromWater([0, -4, 0], incidence, shown);
        intoAir(incidence, pos);
        hit.visible = true;
        other.visible = shown && angle === 0;
        crossing.position.set(0, -eye.axisM, 0);
        crossing.visible = shown;
        tag.firstChild.textContent = angle === 0 ? 'Apparent depth' : 'Line crossing';
        extension(incidence, [0, -eye.axisM, 0], shown && angle > 0);
        guess.position.y = -prediction;
        guess.visible = !shown || Math.abs(prediction - eye.axisM) > 0.09;
        s.paint();
      },
    };
  }

  activity({
    id: 'shell-view',
    title: 'Where is the shell?',
    tag: 'Light underwater',
    shape: 'eye',
    description:
      'Look into the water from above. How deep does the pearl appear as you change your viewing angle?',
    question: 'Place your guess',
    action: 'Show the crossing',
    hide: 'Try another guess',
    inputs: [
      { key: 'angle', name: 'Ray angle in water', min: 0, max: 40, step: 1, value: 30, format: degrees },
      {
        key: 'prediction',
        name: 'My depth estimate',
        min: 0.5,
        max: pearlDepth,
        step: 0.05,
        value: 3.5,
        format: (v) => depth(v, 2),
        units: 'depth',
      },
    ],
    presets: [
      ['Straight down', { angle: 0 }, 'eye'],
      ['From the side', { angle: 30 }, 'fish'],
    ],
    calculate: ({ angle, prediction }) => ({
      angle,
      prediction,
      eye: DiveOptics.shellAt(pearlDepth, angle),
    }),
    explain({ angle, prediction, eye }, shown) {
      if (!shown)
        return {
          heading: angle ? 'Follow the light backward' : 'Imagine a nearby view',
          text:
            'The pearl stays ' +
            d(eye.depthM) +
            ' below the surface. ' +
            (angle
              ? 'Extend the line from the eye straight through the water. Where would it meet the vertical above the pearl?'
              : 'The straight-down ray lies along the whole vertical. What depth would a ray just off vertical suggest?'),
          rows: [
            ['Your guess', d(prediction)],
            ['Actual depth', d(eye.depthM), 'amber'],
          ],
        };
      const words =
        angle === 0
          ? 'The vertical ray alone gives no depth cue. The white ray goes to a different viewpoint. It leaves the pearl at ' +
            degrees(nearAngle) +
            '. Its dashed extension crosses at ' +
            d(neighbor.axisM) +
            '. As the angle approaches zero, the crossing approaches ' +
            d(eye.normalM) +
            '.'
          : 'The light bends from ' +
            degrees(angle) +
            ' in water to ' +
            degrees(eye.airDeg) +
            ' in air. The dashed extension crosses the vertical at ' +
            d(eye.axisM) +
            '. A different slant gives a different crossing.';
      return {
        heading: angle === 0 ? 'The near-vertical estimate' : 'The shell hasn’t moved',
        text: words + ' The pearl stays at ' + d(eye.depthM) + '. You chose ' + d(prediction) + '.',
        rows: [
          [angle === 0 ? 'Apparent depth' : 'Line crossing', d(eye.axisM)],
          ['Actual depth', d(eye.depthM), 'amber'],
        ],
      };
    },
    limit:
      'Measure depth from the flat surface and angles from vertical. This example has no glass or mask. A sloping ray gives one crossing. The near-vertical limit gives the apparent depth estimate.',
    diagram: scene,
  });
})();
