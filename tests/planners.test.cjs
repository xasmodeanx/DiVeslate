// DS-T010/011/015/021/022. Run with node --test after python3 tools/build.py.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');
const dist = path.resolve(__dirname, '../dist');
const sites = require('../planners/catalog.json');
const read = (file) => fs.readFileSync(file, 'utf8');
const shared = path.resolve(__dirname, '../planners/shared/src');

/** Load the shipped invitation and terrain adapters in their browser order. */
function guide(id) {
  const root = path.join(dist, 'sites', id);
  const entry = sites.find((site) => site.id === id);
  if (entry.family === 'grid') {
    const invitation = require(path.join(root, 'src/outing.js'));
    const route = require(path.join(root, 'src/itinerary.js'));
    const model = require(path.join(root, 'src/grid.js'));
    const config = require(path.join(root, 'src/config.js'));
    const grid = model(config.guide);
    assert.ok(grid.vertices.length && grid.indices.length);
    for (const stop of config.guide.stops) assert.ok(grid.at(stop.cell));
    return { guide: { standard: model.example(config, invitation, route) }, invitation, route };
  }
  const files = ['src/config.js', 'src/outing.js'];
  if (id === 'trinidad') files.splice(1, 0, 'src/site.js');
  const context = {
    structuredClone,
    atob,
    btoa,
    TextEncoder,
    TextDecoder,
    PlanLimits: require(path.join(root, 'src/clearance.js')),
  };
  if (id === 'blue-hole') files.push('explore/spring.js');
  else {
    files.push('src/' + id + '.js');
    if (id === 'juniper') files.push('src/site.js');
  }
  files.splice(id === 'blue-hole' ? files.length - 1 : files.length, 0, 'src/itinerary.js');
  // Capture the site's actual inputs without instantiating the dialog.
  const local = id === 'blue-hole' ? 'explore/' : 'src/';
  files.push('src/guest-plan.js', local + 'guide.js');
  if (entry.family === 'lake') files.push('src/briefing-lake.js');
  files.push(local + 'presenter.js');
  context.SiteBriefing = { mount: (select, element, config) => config };
  const code = files.map((f) => read(path.join(root, f))).join('\n');
  const name = { juniper: 'Juniper', trinidad: 'Trinidad', 'blue-hole': 'Spring' }[id];
  return vm.runInNewContext(
    code +
      '\n;({guide:' +
      name +
      ', invitation:' +
      name +
      '.invitation || Outing, route:' +
      name +
      '.itinerary || Itinerary, briefing:createPresenter()})',
    context,
  );
}
const all = Object.fromEntries(sites.map((s) => [s.id, guide(s.id)]));

for (const { id, altitudeFt, stationBar } of sites) {
  const dir = path.join(dist, 'sites', id);
  const { guide: source, invitation, route } = all[id];
  const demo = {
    ...structuredClone(source.standard),
    host: '',
    message: '',
    date: '2027-10-01',
    time: '08:00',
    meet: 'Synthetic starting point',
  };
  test('DS-REQ-011 ' + id + ' canonical links are site-bound and exclude private data', () => {
    assert.equal(+demo.profile.altitude[0], altitudeFt);
    assert.equal(demo.leader, undefined);
    assert.equal(source.authorProId, undefined);
    for (const timed of [false, true]) {
      const input = structuredClone(demo);
      if (timed) {
        const { minutes, maxM } = route.describe(route.sample);
        input.profile.duration = [String(minutes), 'min'];
        input.profile.depth = [String(maxM), 'm'];
        input.swim = structuredClone(route.sample);
      }
      const fragment = invitation.encode({ ...input, notes: 'EXCLUDED', equipment: ['EXCLUDED'] });
      const raw = Buffer.from(fragment.split('.')[1], 'base64url').toString();
      assert.doesNotMatch(raw, /EXCLUDED/);
      assert.deepEqual(structuredClone(invitation.decode(fragment)), input);
      for (const [key, other] of Object.entries(all))
        if (key !== id) assert.throws(() => other.invitation.decode(fragment));
      assert.throws(() =>
        invitation.decode(fragment.slice(0, -1) + (fragment.endsWith('x') ? 'y' : 'x')),
      );
    }
    for (const date of ['2027-02-29', '2027-03-14']) {
      assert.throws(() => invitation.encode({ ...demo, date, time: '02:30' }));
    }
    assert.throws(() => invitation.encode({ ...demo, date: '2027-11-07', time: '01:30' }));
  });
  test('DS-REQ-021 ' + id + ' shares the exact gas, tissue, team and invitation logic', () => {
    const gas = require(path.join(dir, 'src/gas.js'));
    assert.equal(gas.local, stationBar);
    const expected = stationBar + (10 * 9.80665 * 1000) / 100000;
    const point = gas.pressure(10, gas.local, 0.32);
    assert.ok(Math.abs(point.oxygenAta - (expected * 0.32) / 1.01325) < 1e-12);
    const predicted = gas.example({ feet: 45, stationBar, oxygen: 32 });
    assert.ok(Math.abs(predicted.bottom.ambientBar - (stationBar + 13.716 * 0.0980665)) < 1e-12);
    for (const name of [
      'gas',
      'profile',
      'nitrogen',
      'limits',
      'estimates',
      'team',
      'clearance',
      'planner',
      'settings',
      'outing',
      'session',
      'guest-plan',
      'briefing',
      'proposal-fields',
      'outing-steps',
      'outing-share',
      'visits',
    ]) {
      assert.equal(read(path.join(dir, 'src', name + '.js')), read(path.join(shared, name + '.js')));
    }
    const team = [
      { title: 'Example', diver: { tank: { waterL: 12 }, rate: { litresMin: 14 }, startBar: 210 } },
    ];
    const limits = require(path.join(dir, 'src/clearance.js'));
    const adapter = id === 'blue-hole' ? source : undefined;
    assert.equal(limits.check(demo.profile, undefined, team, adapter).message, undefined);
    assert.equal(
      limits.check({ ...demo.profile, altitude: ['0', 'ft'] }, undefined, team, adapter).key,
      'restore-height',
    );
    assert.ok(limits.check(demo.profile, undefined, [], adapter).message);
  });
  test('DS-REQ-010 ' + id + ' all local guide assets and scripts resolve under the site root', () => {
    const html = read(path.join(dir, 'index.html'));
    const dependencies = html.matchAll(/<(?:script[^>]*\bsrc|link rel="stylesheet" href)="([^"]+)"/g);
    for (const [, raw] of dependencies) {
      const [relative, query] = raw.replaceAll('&amp;', '&').split('?');
      assert.ok(query, raw);
      const hash = require('node:crypto').createHash('sha256');
      const bytes = fs.readFileSync(path.resolve(dir, relative));
      assert.equal(
        new URLSearchParams(query).get('ds'),
        hash.update(bytes).digest('hex').slice(0, 16),
        raw,
      );
    }
    for (const [, url] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      if (/^(https:|tel:|#)/.test(url)) continue;
      const file = path.resolve(dir, url.split(/[?#]/)[0]);
      assert.ok(file.startsWith(dist + path.sep) || file === dist);
      assert.ok(
        fs.statSync(file).isDirectory()
          ? fs.existsSync(path.join(file, 'index.html'))
          : fs.statSync(file).size > 0,
      );
      if (file.endsWith('.js')) new vm.Script(read(file), { filename: file });
    }
    assert.match(html, /data-theme="night"/);
    assert.ok(html.includes('href="../../#sites"'));
  });
}
test('DS-REQ-011 the lake cannot use timing labels from another route', () => {
  const { guide, invitation: trip, route } = all.trinidad;
  const input = {
    ...structuredClone(guide.standard),
    date: '2027-07-04',
    host: '',
    message: '',
    meet: 'Test',
    time: '08:00',
    swim: route.sample,
  };
  const stale = vm.runInNewContext(read(path.join(shared, 'outing.js')) + '\n;Outing', {
    DiveSiteConfig: sites.find((s) => s.id === 'trinidad'),
    Itinerary: all.juniper.route,
    structuredClone,
    TextEncoder,
    TextDecoder,
    btoa,
    atob,
  });
  assert.throws(() => stale.decode(trip.encode(input)), /Timed swim unavailable/);
});
test('DS-REQ-001 a refreshed dashboard requests the matching scripts, styles and icon', () => {
  const source = read(path.resolve(__dirname, '../web/index.html'));
  const served = read(path.join(dist, 'index.html'));
  const { files } = JSON.parse(read(path.join(dist, 'manifest.json')));
  const count = (markup) =>
    [...markup.matchAll(/<(?:script\b|link\b[^>]+(?:stylesheet|icon))[^>]*>/gi)].length;
  const references = [
    ...source.matchAll(/<(?:script defer src|link rel="(?:stylesheet|icon)" href)="([^"]+)"/g),
  ];
  assert.equal(references.length, count(source));
  assert.equal(references.length, count(served));
  assert.ok(references.some(([, name]) => name === 'config.js'));
  assert.ok(references.some(([, name]) => name === 'ui/app.js'));
  assert.ok(references.some(([, name]) => name === 'classroom.css'));
  assert.ok(references.some(([, name]) => name === 'assets/mark.svg'));
  let expected = source;
  for (const [, name] of references) {
    assert.match(name, /^[\w/-]+\.(js|css|svg)$/);
    assert.ok(Object.hasOwn(files, name));
    expected = expected.replace('"' + name + '"', '"' + name + '?ds=' + files[name].slice(0, 16) + '"');
  }
  assert.ok(served === expected, 'Only the matching byte digest may change each startup URL');
});

test('DS-REQ-001/030 only the bundled artwork and two renderer files get runtime cache keys', () => {
  const { files } = JSON.parse(read(path.join(dist, 'manifest.json')));
  const context = {};
  vm.runInNewContext(read(path.join(dist, 'config.js')), context);
  const keys = context.DiveAssetVersions;
  assert.ok(Object.isFrozen(keys));
  const paths = Object.keys(files).filter((p) => p.startsWith('assets/'));
  paths.push('vendor/three.min.js', 'vendor/OrbitControls.js');
  assert.deepEqual(Object.keys(keys).sort(), paths.sort());
  for (const name of paths) assert.equal(keys[name], files[name].slice(0, 16));
  for (const id of ['boyle', 'frames']) {
    const name = 'assets/demo-' + id;
    assert.ok(keys[name + '-start.webp']);
    assert.ok(keys[name + '.webp']);
    assert.notEqual(keys[name + '-start.webp'], keys[name + '.webp']);
  }
});

test('DS-REQ-003 all public documents use local scripts and the public manifest accounts for every byte', () => {
  const { files } = JSON.parse(read(path.join(dist, 'manifest.json')));
  const hash = require('node:crypto').createHash;
  for (const [name, digest] of Object.entries(files)) {
    const file = fs.readFileSync(path.join(dist, name));
    assert.equal(hash('sha256').update(file).digest('hex'), digest);
    if (name.endsWith('.html')) {
      assert.doesNotMatch(file.toString(), /<script[^>]*\bsrc\s*=\s*['"](?:https?:)?\/\//i);
      assert.doesNotMatch(file.toString(), /data-mode="owner"|WORKSPACE_PRIVATE_SENTINEL/);
    }
  }
});

// Encoded by the pinned standalone guides in tools/compat.py with synthetic
// dates and meeting fields. Independent bytes catch symmetric reader/writer changes.
test('DS-REQ-011 unmodified standalone invitations remain site-specific, including untimed v1', () => {
  for (const [id, frames] of Object.entries(require('./original-invitations.json'))) {
    const { invitation } = all[id];
    for (const [n, hash] of frames.entries()) {
      assert.ok(hash.startsWith('#invite=' + (id === 'blue-hole' ? 'bh1' : n + 1) + '.'));
      const received = invitation.decode(hash);
      assert.equal(received.meet, 'Meeting ' + (id === 'blue-hole' ? 'blue' : id));
      assert.equal(received.time, id !== 'blue-hole' && n === 0 ? undefined : '08:00');
      assert.equal(Boolean(received.swim), n === frames.length - 1);
      assert.equal(invitation.encode(received), hash);
      for (const [name, other] of Object.entries(all))
        if (name !== id) assert.throws(() => other.invitation.decode(hash));
    }
  }
});

// DS-T015. The exact adapter, codec and route distributed at each legacy entry point.
for (const [site, links] of Object.entries(require('./original-invitations.json'))) {
  const { guide: model, briefing: local, invitation, route } = all[site];
  const dir = path.join(dist, 'sites', site);
  const { deck, source } = require(path.join(dir, 'src/briefing.js'));
  const toText = (entries, tone) =>
    entries
      .flatMap(([, ...lines]) =>
        lines.filter(([style]) => !tone || tone === style).map(([, , value]) => value),
      )
      .join('\n');

  test('DS-REQ-015 ' + site + ' loads common prompts before the local adapter and controller', () => {
    const localPath = site === 'blue-hole' ? 'explore/' : 'src/';
    const scripts = [...read(path.join(dir, 'index.html')).matchAll(/<script src="([^"?]+)/g)].map(
      (m) => m[1],
    );
    const chain = [
      'src/briefing.js',
      ...(site === 'blue-hole' ? [] : ['src/briefing-lake.js']),
      localPath + 'presenter.js',
      localPath + 'app.js',
    ];
    assert.deepEqual(
      scripts.filter((x) => chain.includes(x)),
      chain,
    );
    for (const script of chain) assert.ok(fs.statSync(path.join(dir, script)).isFile());
    assert.equal(source(local, model.standard), model.name + ' · Example dive');
    const practice = toText(deck(local, model.standard, false), 'say');
    assert.match(practice, /sample dive limits and gas pressures\. The site rules still apply/);
    if (site !== 'blue-hole') {
      assert.match(practice, /identifiable from at least 100 yards/);
      assert.match(practice, /within 100 feet of the flag/);
      assert.match(practice, /at least 100 feet away from dam outlet structures/);
    }
    for (const [depth, system, expected] of [
      [['9.144', 'm'], 'US', '30 ft'],
      [['9.144001', 'm'], 'US', '9.144001 m'],
      [['30', 'ft'], 'SI', '9.144 m'],
      [['30.000001', 'ft'], 'SI', '30.000001 ft'],
      [['.75', 'ft'], 'SI', '0.2286 m'],
      [['0.000001', 'm'], 'US', '0.000001 m'],
    ])
      assert.equal(invitation.spokenDepth(depth, system), expected);
    const cases = links.map((v) => invitation.decode(v));
    for (const e of cases) {
      assert.ok(source(local, e, 'received').startsWith(model.name + ' · Received proposal'));
      const words = toText(deck(local, e, false));
      assert.doesNotMatch(words, /undefined|NaN|[Ee]valuation|[Ss]core|minimum across|points each|SSI/);
      if (!e.swim) assert.match(words, /turn time still open/i);
    }
  });

  test(
    'DS-REQ-015 ' + site + ' distinguishes the timed stop and exact source pressures across units',
    () => {
      const timed = invitation.decode(links.at(-1));
      const original = structuredClone(timed);
      const pre = deck(local, timed, false);
      const spoken = toText(pre, 'say');
      const { stages } = route.describe(timed.swim);
      const stop = stages.find((s) => s.kind === 'hold');
      const length = timed.swim[5] / 10;
      const depth = timed.system === 'SI' ? stop.m + ' m' : +(stop.m / 0.3048).toFixed(6) + ' ft';
      assert.ok(
        spoken.includes('proposed stop on the way up is at ' + depth + ' for ' + length + ' minutes.'),
        depth,
      );
      assert.deepEqual(structuredClone(timed), original);
      const alt = structuredClone(timed);
      alt.system = 'SI';
      // Deliberately very close pressures. Preserve source values just as in the guest proposal.
      alt.profile.start = ['2500.000002', 'psi'];
      alt.profile.turn = ['2500.000001', 'psi'];
      alt.profile.reserve = ['2500', 'psi'];
      const parsed = invitation.decode(invitation.encode(alt));
      const copy = toText(deck(local, parsed, false), 'say');
      for (const key of ['start', 'turn', 'reserve'])
        assert.ok(copy.includes(alt.profile[key].join(' ') + ' (≈ '));
      assert.match(copy, /bar\)/);
      assert.match(copy, /proposed stop on the way up is at [.\d]+ m for /);
      assert.doesNotMatch(toText(deck(local, parsed, true)), /2500|1[5]00|turn pressure/);
      if (site !== 'blue-hole') {
        assert.match(copy, /91\.44 metres/);
        assert.match(copy, /within 30\.48 metres of the flag/);
      }
    },
  );
  if (site === 'blue-hole') continue;
  test('DS-REQ-015 ' + site + ' leaves absent limits open and treats meeting light as uncertain', () => {
    const e = invitation.decode(links.at(-1));
    const { swim: ignored, ...plain } = structuredClone(e);
    assert.ok(ignored);
    plain.profile = { oxygen: ['21', '%'] };
    plain.time = '23:00';
    const evening = invitation.decode(invitation.encode(plain));
    const spoken = toText(deck(local, evening, false), 'say');
    assert.match(spoken, /may already be dark/);
    assert.match(spoken, /values are missing/);
    assert.match(spoken, /still need a reserve/);
    assert.match(spoken, /agree on a time/);
    assert.doesNotMatch(spoken, /psi|bar\b|undefined|NaN|proposed stop|minutes after/);
    delete plain.time;
    plain.profile = {};
    const morning = invitation.decode(invitation.encode(plain));
    const words = toText(deck(local, morning, false), 'say');
    assert.doesNotMatch(words, /dark when we meet|daylight|undefined|NaN/);
    assert.match(words, /choose a maximum depth/);
  });
}

test('DS-REQ-015 cached lake paragraphs preserve restrictions, missing rules are explicit', () => {
  for (const site of ['trinidad', 'juniper']) {
    const folder = path.join(dist, 'sites', site, 'src');
    const archive = read(path.join(folder, site + '.js'));
    const name = site === 'trinidad' ? 'Trinidad' : 'Juniper';
    const context = { DiveGuide: {}, Site: { altitudeFt: 5000 }, GuestPlan: { when() {} } };
    const newer = vm.runInNewContext(archive + '\n;' + name, context);
    const text = newer.safety(false);
    assert.match(text, /identifiable from at least 100 yards/);
    assert.match(newer.safety(true), /within 30\.48 metres of the flag/);
    assert.ok(text.includes(newer.restriction));
    const helper = vm.runInNewContext(read(path.join(folder, 'guide.js')) + '\n;DiveGuide', {
      GuestPlan: {},
    });
    const older = { safety: (metric) => 'Old rules ' + (metric ? 'SI' : 'US') };
    assert.equal(helper.flag(older, true).join(' '), 'Old rules SI');
    // A partially updated module may delegate the paragraph back to this
    // guide. Do not call it again when the new restriction is already present.
    const mixed = {
      restriction: newer.restriction,
      safety(metric) {
        return helper.flag(this, metric).join(' ');
      },
    };
    const fallback = helper.flag(mixed, false).join(' ');
    assert.match(fallback, /Park rules could not load/);
    assert.ok(fallback.includes(newer.restriction));
    assert.match(helper.flag({}, false).join(' '), /Park rules could not load/);
    assert.doesNotMatch(helper.flag({}, false).join(' '), /undefined/);
    context.DiveGuide = helper;
    assert.match(newer.safety(false), /100 yards/);
  }
});
