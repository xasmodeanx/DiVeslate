// DS-T001/004/012/014/022. Exercise the shared step contract and each built entry.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const T = require('../web/vendor/three.min.js');
const control = require('../web/core/camera.js');

test('DS-T022 only mapped movement keys belong to the active camera', () => {
  for (const direction of ['Up', 'Down', 'Left', 'Right']) {
    const key = 'Arrow' + direction;
    assert.equal(control.command({ key }), direction.toLowerCase());
    assert.equal(control.command({ key, shiftKey: true }), 'pan' + direction);
    assert.equal(control.command({ key, shiftKey: true }, false), null);
  }
  for (const [key, expected] of Object.entries({
    '+': 'nearer',
    '=': 'nearer',
    '-': 'farther',
    Home: 'restore',
  }))
    assert.equal(control.command({ key }), expected);
  assert.equal(control.command({ key: '+', shiftKey: true }), 'nearer');
  assert.equal(control.command({ key: 'Home', shiftKey: true }), null);
  for (const key of ['Escape', 'Tab', ' ', 'Arrow', '1', 'constructor', 'toString', 'PageUp', 'End'])
    assert.equal(control.command({ key }), null);
  for (const flag of ['ctrlKey', 'metaKey', 'altKey', 'defaultPrevented', 'isComposing'])
    for (const key of ['+', '-', '=', 'ArrowDown', 'Home'])
      control.keydown({ key, [flag]: true }, () => assert.fail('Should leave this key alone'));
  const calls = [];
  control.keydown(
    {
      key: 'ArrowRight',
      preventDefault: () => calls.push('prevent'),
      stopPropagation: () => calls.push('stop'),
    },
    (name) => calls.push(name),
  );
  assert.deepEqual(calls, ['prevent', 'stop', 'right']);
});

test('DS-T012 inverse steps restore the eye, orientation and target at an oblique bearing', () => {
  const camera = new T.PerspectiveCamera(44, 0.9, 0.1, 1000);
  const eye = new T.Vector3(12, 4, 10);
  const center = new T.Vector3(3, -1, -8);
  camera.position.copy(eye);
  const controls = {
    minPolarAngle: 0.08,
    maxPolarAngle: 2,
    target: center.clone(),
    update() {
      camera.lookAt(this.target);
      camera.updateMatrixWorld();
    },
  };
  controls.update();
  const first = camera.quaternion.clone();
  function step(name) {
    control.orbit(T, camera, controls, name);
  }
  for (const [a, b] of [
    ['nearer', 'farther'],
    ['right', 'left'],
    ['up', 'down'],
    ['panRight', 'panLeft'],
    ['panDown', 'panUp'],
  ]) {
    step(a);
    assert.ok(camera.position.distanceTo(eye) > 1);
    const direction = camera.position.clone().sub(eye).applyQuaternion(first.clone().invert());
    if (a === 'nearer') assert.ok(camera.position.distanceTo(center) < eye.distanceTo(center));
    if (a === 'right' || a === 'panRight') assert.ok(direction.x > 0);
    if (a === 'up') assert.ok(direction.y > 0);
    if (a === 'panDown') assert.ok(direction.y < 0);
    if (a.startsWith('pan')) {
      assert.ok(controls.target.distanceTo(center) > 1);
      assert.ok(Math.abs(camera.quaternion.dot(first)) > 1 - 1e-10);
    } else assert.ok(controls.target.distanceTo(center) < 1e-10);
    step(b);
    assert.ok(camera.position.distanceTo(eye) < 1e-10);
    assert.ok(controls.target.distanceTo(center) < 1e-10);
    assert.ok(Math.abs(camera.quaternion.dot(first)) > 1 - 1e-10);
  }
  for (let n = 0; n < 40; n++) step('up');
  const polar = new T.Spherical().setFromVector3(camera.position.clone().sub(center));
  assert.ok(Math.abs(polar.phi - controls.minPolarAngle) < 1e-9);
  assert.throws(() => step('restore'), /Unknown/);
});

const dist = path.resolve(__dirname, '../dist');
const { files } = require('../dist/manifest.json');
const read = (name) => fs.readFileSync(path.join(dist, name), 'utf8');
const sites = require('../planners/catalog.json');
test('DS-T001 each map entry stamps the exact local camera dependencies and preserves edition keys', () => {
  const paths = Object.keys(files).filter((p) => p.startsWith('sites/') && p.endsWith('.html'));
  assert.ok(paths.includes('sites/blue-hole/terrain.html'));
  for (const entry of paths) {
    const body = read(entry);
    if (entry === 'sites/blue-hole/terrain/index.html') {
      assert.doesNotMatch(body, /<script/i);
      assert.match(body, /http-equiv="refresh" content="0;url=\.\.\/terrain\.html"/i);
      continue;
    }
    assert.match(body, /core\/camera\.js\?ds=[a-f0-9]{16}"/);
    for (const [, source] of body.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)) {
      const url = new URL(source.replaceAll('&amp;', '&'), 'https://example.org/' + entry);
      const name = url.pathname.slice(1);
      assert.equal(url.origin, 'https://example.org');
      assert.ok(files[name], name);
      assert.deepEqual(url.searchParams.getAll('ds'), [files[name].slice(0, 16)], name);
      if (entry.endsWith('terrain.html') && name.endsWith('pixels.js'))
        assert.equal(url.searchParams.get('edition'), '15-map');
    }
  }
});
for (const { id, family } of sites) {
  if (family === 'grid') continue;
  test('DS-T014 ' + id + ' resolves only site-local renderer and late module bytes', () => {
    const folder = 'sites/' + id + '/';
    const body = read(folder + 'index.html');
    const declared = body.match(/id="scene-modules" type="application\/json">([^<]+)/);
    const paths = ['vendor/OrbitControls.js', 'vendor/three.min.js'];
    if (declared) {
      const modules = JSON.parse(declared[1]);
      assert.ok(modules.includes('scene'));
      paths.push(...modules.map((n) => 'src/' + n + '.js'), 'src/field.js');
      if (modules.includes('reservoir')) paths.push('src/relief.js');
    }
    for (const root of ['https://example.org/sub/', 'file:///tmp/guide/']) {
      const context = { URL, document: { baseURI: root + folder + 'index.html' } };
      vm.runInNewContext(read(folder + 'src/config.js'), context);
      const { DiveSiteFile: asset, DiveAssetVersions: versions } = context;
      assert.ok(Object.isFrozen(versions));
      assert.deepEqual(Object.keys(versions).sort(), paths.sort());
      for (const name of paths) {
        const digest = files[folder + name].slice(0, 16);
        const query = name.startsWith('src/') ? '?v=Test1&retry=3' : '?retry=1';
        assert.equal(asset(name), root + folder + name + '?ds=' + digest);
        assert.equal(asset(name + query), root + folder + name + query + '&ds=' + digest);
      }
      for (const input of [
        '../src/scene.js',
        'src/app.js',
        'src/config.js',
        'vendor/three.min.js?ds=123',
        'vendor/three.min.js?v=Test?x',
        'vendor/three.min.js?v=Test#x',
        'https://example.org/a.js',
        '//other/a.js',
        'vendor/three.min.js?v=x&src=test',
        'vendor/three.min.js?retry=-1',
        '__proto__',
      ])
        assert.throws(() => asset(input), /Unknown site module/);
    }
  });
}

test('DS-T012 compass labels retain the actual camera angle on either side of north', () => {
  for (const [degrees, label] of [
    [-720, 0],
    [-0.2, 0],
    [-4.5921, 355],
    [10.3048, 10],
    [719.51, 0],
  ]) {
    assert.equal(control.direction(degrees), '≈' + label + '°');
    assert.equal(
      control.lakeView({ label: 'N', heading: degrees / 22.5 }),
      'Camera faces N ≈' + label + '°',
    );
  }
  for (const heading of [null, undefined, NaN, Infinity, '0']) {
    assert.equal(control.direction(heading), '');
    assert.equal(control.lakeView({ label: 'N', heading }), 'Camera faces N');
  }
});

test('DS-T012/022 lake readers share units without changing their terrain or labels', () => {
  const file = (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
  const shared = file('planners/families/lake/src/world.js');
  for (const site of ['juniper', 'trinidad']) {
    const source = (name) => file('dist/sites/' + site + '/src/' + name + '.js');
    assert.equal(source('world'), shared);
    const env = { atob };
    vm.runInNewContext(source('world'), env);
    const { leg, mount, mapControls } = env.DiveWorld;
    assert.equal(mapControls, 1);
    const pick = { source: 'Leg 1 end', reading: '5.3 ft deep', feet: 1.608667 / 0.3048 };
    const edit = (feet, mode = 'SI', attached = true) =>
      env.DiveWorld.reviewLimit({ ...pick, feet }, mode, '4857.83 ft', attached, site === 'trinidad');
    const metric = edit(pick.feet);
    assert.deepEqual(Array.from(metric.value), ['1.608667', 'm']);
    assert.equal(metric.action, 'Map · Leg 1 end · About 5.3 ft deep · Review draft limit in m');
    const point = env.DiveWorld.reviewLimit(
      { ...pick, source: 'Map point', reading: '1.6 m deep' },
      'US',
      '1480 m',
      false,
      false,
    );
    assert.equal(point.action, 'Map point · About 1.6 m deep · Review draft limit in ft');
    assert.match(point.review, /1\.6 m deep[\s\S]+5\.3 ft\?/);
    assert.doesNotMatch(metric.action, /1\.608667/);
    assert.match(
      metric.review,
      /1\.608667 m\?[\s\S]*timed swim[\s\S]*removes the swim[\s\S]*Total duration stays/,
    );
    assert.equal(metric.review.startsWith('This depth is illustrative.'), site === 'trinidad');
    assert.deepEqual(Array.from(edit(60).value), ['18.288', 'm']);
    // A button and a choice on the map must agree on eligibility. Rounding
    // is a display operation and can put two distinct depths on one label.
    const currentPoint = {};
    const read = (feet) =>
      env.DiveWorld.draftPoint(
        {
          p: currentPoint,
          saved: [{ number: 7, b: currentPoint }],
          point: () => feet.toFixed(1) + ' ft deep',
        },
        feet,
        4857.83,
      );
    for (const exact of [1, 60]) {
      assert.equal(read(exact).issue, '');
      assert.equal(read(exact).pick.feet, exact);
      assert.equal(read(exact).pick.source, 'Leg 7 end');
    }
    for (const outside of [60.0001, 60.01, 0.99, NaN]) {
      const result = read(outside);
      assert.ok(result.issue);
      assert.equal(result.pick, null);
      assert.equal(edit(outside), null);
    }
    assert.match(read(60.01).issue, /60 ft \(18\.288 m\)/);
    for (const ft of [-5, 0]) assert.match(read(ft).issue, /waterline/);
    assert.doesNotMatch(read(0.01).issue, /waterline/);
    assert.match(read(0.99).issue, /1 ft \(0\.3048 m\)/);
    assert.equal(edit(60.0001), null);
    assert.equal(edit(0.9999), null);
    assert.equal(edit(NaN), null);
    assert.equal(edit(10, 'other'), null);
    assert.deepEqual(Array.from(edit(pick.feet, 'US').value), ['5.3', 'ft']);
    assert.doesNotMatch(edit(1, 'US', false).review, /extra digits|timed swim/);
    const start = { x: 0, y: 0, z: 0 },
      end = { x: 3, y: -12, z: -4 };
    assert.deepEqual({ ...leg(start, end, 0, 0, 4.5) }, { feet: 13, cycles: 3, out: 37, back: 217 });
    assert.deepEqual({ ...leg(start, end, 0, -45, 4.5) }, { feet: 13, cycles: 3, out: 352, back: 172 });
    assert.equal(leg(start, { ...start, x: 3.1 }, 0, 0, 1).cycles, 3);
    assert.equal(leg(start, { ...start, x: 3.5 }, 0, 0, 1).cycles, 4);
    assert.equal(leg(start, { ...start, x: 0.009 }, 0, 0, 1).out, null);
    assert.equal(leg(start, { ...start, x: 0.01 }, 0, 0, 1).out, 90);
    assert.throws(() => leg(start, end, 0, 181, 1), /Invalid/);
    // A previous scene does not supply this contract. No listeners or geometry permitted.
    const parts = { measure: {}, gauge: {} };
    assert.equal(mount({ $: (id) => parts[id] }), null);
    assert.equal(parts.measure.hidden, true);
    assert.match(parts.gauge.textContent, /Ruler unavailable/);
    vm.runInNewContext(source('scene'), env);
    const model = env.createScene.rulerModel;
    const flags = { wreck: true, labels: true };
    const stale = { measure: {}, gauge: {} };
    assert.equal(mount({ model: model({}, flags), $: (id) => stale[id] }), null);
    assert.equal(stale.measure.hidden, true);
    if (site === 'juniper') {
      // Survey node 152,135. The vehicle layer substitutes its own substrate.
      const s = vm.runInNewContext(source('grid') + source('terrain') + source('site') + '\n;Site', env);
      const grid = env.readJuniperTerrain(env.JuniperGrid, s.wreck);
      const bed = model(grid, flags);
      const depth = () =>
        s.level.reference - s.level.origin - bed.bed(grid.x0 + 152 * 5, grid.z0 + 135 * 5);
      assert.ok(Math.abs(depth() - 52.9171) < 0.0001);
      flags.wreck = false;
      assert.ok(Math.abs(depth() - 49.27) < 0.0001);
      assert.equal(bed.limit(7456), 7456);
      assert.match(bed.uncovered, /surveyed/);
    } else {
      const bed = model({ surface: (...args) => args }, flags);
      assert.deepEqual(bed.bed(3, 4), [3, 4]);
      assert.equal(bed.limit(7456), 6400);
      assert.equal(bed.limit(114), 114);
      assert.equal(bed.allowed(), true);
      assert.match(bed.prompt, /illustrated/);
      assert.match(bed.note(), /fictional/);
      flags.lakeArea = 'dam';
      assert.equal(bed.allowed(), false);
      assert.match(bed.note(), /Estimated contours/);
    }
  }
});
