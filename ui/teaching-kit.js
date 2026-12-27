// DS-REQ-021/030/034. Common physical quantities, classroom readouts and apparatus.
(() => {
  'use strict';
  const { el, box, btn, fmt } = DS;
  const { atm } = DiveTools;
  const sea = Object.freeze({ density: 1025, stationBar: atm });
  const fresh = Object.freeze({ density: 1000, stationBar: atm });
  const pressure = (depthM, water = sea) => DiveTools.pressure({ ...water, depthM });
  const at = (ata, water = sea) => GasExample.depthAt(ata * atm, water.stationBar, water.density);
  const air = Object.freeze({ o2: 21, he: 0 });
  const ata = (value) => fmt(value, 3) + ' ATA';
  const liters = (value) => fmt(value, 3) + ' L';
  const foot = (words) => el('p', { class: 'footnote' }, words);
  const pad = (name, ...content) => box('demo-pad', el('h2', {}, name), content);
  const reset = (fn) => btn('Reset experiment', fn, 'rotate-ccw', 'plain-button');
  /** Keep the numeric outcome legible on a phone even when the control panel scrolls. */
  function readings(stage, count = 2) {
    const rows = Array.from({ length: count }, () => {
      const label = el('span'),
        value = el('strong');
      return { label, value, host: box('reading', label, value) };
    });
    const rack = box(
      'demo-readings',
      rows.map((v) => v.host),
    );
    stage.stage.after(rack);
    return (...items) =>
      rows.forEach(({ label, value, host }, i) => {
        const [title, amount, accent = ''] = items[i];
        label.textContent = title;
        value.textContent = amount;
        host.dataset.tone = accent;
      });
  }
  /** Subscribe for as long as a scene is live. Unlike an app route a lesson may mount several scenes. */
  function watch(fn) {
    fn();
    document.addEventListener('diveunits', fn);
    return () => document.removeEventListener('diveunits', fn);
  }
  /** Reuse the same material palette on all pieces of an experiment. */
  function palette(s) {
    return {
      brass: s.material(0xf7aa4e, 0.63, 0.29),
      steel: s.material(0xaacddd, 0.78, 0.26),
      iron: s.material(0x274055, 0.55, 0.39),
      dark: s.material(0x132839, 0.33, 0.38),
      light: s.material(0xcadfea, 0.18, 0.3),
      black: s.material(0x06121e, 0.1, 0.49),
      mint: s.material(0x36ded1, 0.29, 0.24),
      sky: s.material(0x61bbf4, 0.14, 0.34),
      violet: s.material(0xb5a1fb, 0.28, 0.26),
      blue: s.material(0x2577b9, 0.29, 0.3),
      amber: s.material(0xffac52, 0.24, 0.32),
      coral: s.material(0xfb866c, 0.2, 0.28),
      pale: s.flat(0xe6fff9),
      glow: s.flat(0x57ffde),
      gold: s.flat(0xffc16c),
      ice: s.flat(0x86d7ff),
      glass: s.glass(0x81ebff, 0.12),
      water: s.glass(0x40bde4, 0.18),
      haze: s.glass(0x85ffc6, 0.28),
    };
  }
  /** Round instrument base with inset ring, rubber foot, vertical graduations and transparent tube. */
  function vessel(s, p, parent, r, h, accent = p.mint, ticks = 20) {
    const { cyl, ring, block } = s;
    cyl(parent, p.black, r + 0.09, 0.14, [0, -0.22, 0]);
    cyl(parent, p.steel, r + 0.16, 0.22, [0, -0.095, 0]);
    cyl(parent, p.iron, r + 0.18, 0.11, [0, -0.095, 0]);
    ring(parent, accent, r + 0.07, 0.028, [0, 0.018, 0], 'y');
    cyl(parent, p.glass, r, h, [0, h / 2, 0]);
    ring(parent, p.steel, r, 0.055, [0, h, 0], 'y');
    ring(parent, p.ice, r, 0.015, [0, h - 0.08, 0], 'y');
    for (const end of [-1, 1]) {
      cyl(parent, p.steel, 0.032, h, [end * (r + 0.075), h / 2, 0]);
      cyl(parent, p.iron, 0.068, 0.085, [end * (r + 0.075), h + 0.012, 0]);
      cyl(parent, p.brass, 0.043, 0.06, [end * (r + 0.075), h + 0.068, 0], 'y', 6);
    }
    for (let i = 0; i <= ticks; i++) {
      const length = i % 5 === 0 ? 0.28 : 0.13;
      block(
        parent,
        i % 5 === 0 ? p.pale : p.ice,
        [length, 0.016, 0.025],
        [-r * 0.48, (i * h) / ticks, r * 0.88],
      );
    }
  }
  /** An arrow whose tip always points in local +Y. Use a group rotation for a different direction. */
  function arrow(s, parent, m, at, angle = 0, length = 1) {
    const obj = s.group(parent, at);
    obj.rotation.z = angle;
    const shaft = s.cyl(obj, m, 0.045, 0.74, [0, 0.37, 0]);
    const tip = s.cyl(obj, m, 0.006, 0.26, [0, 0.87, 0], 'y', 24, 0.16);
    function set(d) {
      obj.visible = d > 0.002;
      const head = Math.min(0.26, d * 0.42);
      shaft.scale.y = (d - head) / 0.74;
      shaft.position.y = (d - head) / 2;
      tip.scale.set(head / 0.26, head / 0.26, head / 0.26);
      tip.position.y = d - head / 2;
    }
    set(length);
    return { obj, set };
  }
  /** Move a full-width fluid column. The zero end always stays on the instrument base. */
  function column(s, parent, m, r) {
    const fill = s.cyl(parent, m, r, 1);
    return (height, start = 0) => {
      fill.visible = height > 1e-7;
      fill.position.y = start + height / 2;
      fill.scale.y = Math.max(height, 0.0001);
    };
  }
  DS.teaching = {
    sea,
    fresh,
    air,
    pressure,
    at,
    ata,
    liters,
    foot,
    pad,
    reset,
    readings,
    watch,
    palette,
    vessel,
    arrow,
    column,
  };
})();
