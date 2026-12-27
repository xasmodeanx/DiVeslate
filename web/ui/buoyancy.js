// DS-REQ-021/030/034/060. A submerged instrument plus a flexible sealed gas space.
(() => {
  'use strict';
  const { box, el, fmt, depth } = DS;
  const { register, range, note, choices } = DS.experiments;
  const { fresh, sea, pressure, pad, foot, liters, reset, watch, palette, arrow, readings } = DS.teaching;
  const { gravity } = GasExample;
  const { stat, quantity } = DS.fields;
  const massKg = 7.5,
    solidL = 5;
  /** One sealed bladder on the same rigid instrument. A static comparison at each depth. */
  function model(s, p) {
    const { cyl, ring, ball, block, tube, group } = s;
    const craft = group(undefined, [0, -0.94, 0]),
      pod = group(craft);
    cyl(pod, p.amber, 0.86, 2.78, undefined, 'x');
    for (const sign of [-1, 1]) {
      ball(pod, p.iron, 0.852, [1.39 * sign, 0, 0]).scale.x = 0.79;
      cyl(pod, p.dark, 0.91, 0.33, [1.36 * sign, 0, 0], 'x');
      ring(pod, p.steel, 0.89, 0.043, [1.22 * sign, 0, 0], 'x');
      ring(pod, p.steel, 0.877, 0.034, [1.53 * sign, 0, 0], 'x');
      ring(pod, p.gold, 0.847, 0.025, [1.65 * sign, 0, 0], 'x');
      for (const z of [-0.43, 0.43]) {
        block(pod, p.iron, [0.22, 0.64, 0.21], [sign * 0.96, -0.86, z]);
        block(pod, p.dark, [0.56, 0.18, 0.32], [sign * 0.96, -1.21, z]);
        tube(
          pod,
          p.steel,
          [
            [sign * 1.14, 0.66, z],
            [sign * 1.09, 0.95, z],
            [sign * 0.89, 1.02, z],
          ],
          0.046,
        );
      }
      for (let i = 0; i < 14; i++) {
        const a = (i * Math.PI) / 7;
        cyl(pod, p.steel, 0.052, 0.05, [1.52 * sign, 0.818 * Math.cos(a), 0.818 * Math.sin(a)], 'x', 6);
      }
    }
    block(pod, p.dark, [1.32, 0.54, 0.23], [0, 0.02, 0.85]);
    for (const x of [-0.47, -0.24, 0, 0.23, 0.46])
      block(pod, p.glow, [0.083, 0.19, 0.047], [x, 0.02, 0.98]);
    block(pod, p.iron, [2.18, 0.2, 1.29], [0, 1.06, 0]);
    cyl(pod, p.steel, 0.36, 0.37, [0, 1.22, 0]);
    const bag = group(craft);
    const lens = ball(bag, s.glass(0x22dbcd, 0.57), 1, undefined, 48);
    lens.scale.set(1.48, 0.98, 0.92);
    for (const a of [0, 0.92, -0.92]) {
      const strap = ring(bag, p.dark, 1, 0.023, undefined, 'x');
      strap.scale.set(0.93, 0.99, 1);
      strap.rotation.y += a;
      strap.scale.x = Math.hypot(0.93 * Math.cos(a), 1.48 * Math.sin(a));
    }
    const strap = ring(bag, p.glow, 1, 0.023, undefined, 'y');
    strap.scale.set(1.49, 0.92, 1);
    const valve = group(bag, [0, 0.99, 0]);
    cyl(valve, p.iron, 0.22, 0.14);
    cyl(valve, p.amber, 0.165, 0.084, [0, 0.099, 0]);
    const up = arrow(s, s.root, p.glow, [-2.72, -1.64, 0]);
    const down = arrow(s, s.root, p.gold, [2.72, 0.98, 0], Math.PI);
    const useScale = 1.36 / 7.5;
    down.set(useScale * massKg);
    s.pin(down.obj, [0, 0, 0], 'Weight', 'top');
    const pin = s.group();
    s.pin(pin, [0, 0, 0], 'Lift', 'top');
    s.frame(8.89, 7.93, [0.46, 0.19], [0, 0.45, 0]);
    return (volume, totalKg) => {
      const size = Math.cbrt(volume / 5);
      bag.scale.setScalar(size);
      bag.position.y = 1.35 + 0.98 * size;
      up.set(totalKg * useScale);
      pin.position.copy(up.obj.position);
      pin.position.y += totalKg * useScale;
    };
  }
  function view(s, controls, detail) {
    const p = palette(s),
      display = readings(s);
    const draw = model(s, p);
    let water = fresh,
      depthM = 10,
      volumeL = 5;
    const waterType = choices(
      'Water density',
      [
        ['fresh', 'Fresh water'],
        ['sea', 'Salt water'],
      ],
      'fresh',
      (v) => {
        water = v === 'fresh' ? fresh : sea;
        refresh();
      },
    );
    const slider = range(
      'Depth',
      0,
      30,
      0.25,
      depthM,
      (v) => depth(v, 2),
      (v) => {
        depthM = v;
        refresh();
      },
      'depth',
    );
    const gas = range(
      'Sealed gas at the surface',
      1,
      12,
      0.05,
      volumeL,
      liters,
      (v) => {
        volumeL = v;
        refresh();
      },
      'L',
    );
    const numbers = box('detail-grid');
    const result = el('p', { class: 'result-copy' });
    function refresh() {
      const { ambientBar } = pressure(depthM, water);
      const out = DiveTools.bubble({
        volumeL,
        fromBar: water.stationBar,
        toBar: ambientBar,
        fromC: 20,
        toC: 20,
      });
      const displacedL = solidL + out.finalL;
      const displaced = DiveTools.lift({ fromDensity: 1000, toDensity: water.density, displacedL });
      const net = (displaced.toKg - massKg) * gravity;
      const direction = Math.abs(net) < 0.005 ? 'Balanced' : net > 0 ? 'Upward' : 'Downward';
      slider.update();
      draw(out.finalL, displaced.toKg);
      display(
        ['Bladder at depth', liters(out.finalL)],
        [direction + ' force', fmt(Math.abs(net), 2) + ' N', net < 0 ? 'amber' : ''],
      );
      result.textContent =
        'The instrument displaces ' +
        liters(displacedL) +
        ' of water. It ' +
        (direction === 'Balanced'
          ? 'balances here.'
          : net > 0
            ? 'tends to rise if released.'
            : 'tends to sink if released.');
      numbers.replaceChildren(
        stat('Lift · teal', fmt(displaced.toKg * gravity, 2) + ' N'),
        stat('Weight · amber', fmt(massKg * gravity, 2) + ' N'),
        stat('Displaced mass', quantity(displaced.toKg, 'weight')),
        stat('Fixed mass', quantity(massKg, 'weight')),
      );
      s.paint();
    }
    controls.append(
      pad(
        'Can you balance the two arrows?',
        waterType.host,
        slider.host,
        gas.host,
        result,
        reset(() => {
          water = fresh;
          waterType.set('fresh');
          depthM = 10;
          slider.set(10);
          volumeL = 5;
          gas.set(5);
          refresh();
        }),
      ),
    );
    detail.append(
      note(
        'Start balanced',
        'Set fresh water, the surface and 2.5 L of gas. Add depth without changing anything else. What happens if you switch to salt water?',
      ),
      pad(
        'Buoyant force',
        numbers,
        el(
          'p',
          {},
          'The upward force equals the weight of the water pushed aside. The gas compresses with depth. The rigid housing still displaces 5 L.',
        ),
        foot(
          'Stationary, fully submerged instrument at sea level. Gas mass, temperature changes, bladder stiffness and drag are omitted. Fresh water is 1,000 kg/m³. Salt water is 1,025 kg/m³. The drawing is schematic.',
        ),
      ),
    );
    return watch(refresh);
  }
  register({
    id: 'buoyancy',
    title: 'Finding neutral buoyancy',
    shape: 'life-buoy',
    tag: 'In the water',
    description:
      'Balance a submerged instrument. Then change its depth, the trapped gas or the water around it.',
    view,
  });
})();
