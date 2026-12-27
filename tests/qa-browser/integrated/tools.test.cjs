// DS-T004/005/021/060–065/070. Compare the actual dashboard forms with a separate CLI process.
// The independent numeric references and boundary cases live in tests/physics.test.cjs.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { app, fixture, fits } = require('./fixture.cjs');
const command = (...args) => JSON.parse(execFileSync(process.execPath, ['tools/calculate.cjs', ...args]));
function evaluate(name, input) {
  const raw = execFileSync(process.execPath, ['tools/calculate.cjs', name], {
    input: JSON.stringify(input),
  });
  return JSON.parse(raw).result;
}
const field = (p, id) => p.locator('main [name="' + id + '"]').first();
const button = (p, name) => p.getByRole('button', { name, exact: true });
const answer = (p) => p.locator('[data-answer]');
const open = async (p, id) => {
  await p.goto(app + '#tools/' + id);
  await p.locator('[data-answer=' + id + ']').waitFor();
};
const measurements = (text) =>
  [...text.replaceAll(',', '').matchAll(/[+-]?\d+(\.\d+)?/g)].map((m) => Number(m[0]));
const compare = (actual, target, tolerance = 0) => {
  assert.equal(actual.length, target.length);
  for (const [i, value] of target.entries()) {
    assert.ok(
      Math.abs(actual[i] - value) <= tolerance + 1e-8,
      actual + ' compared with ' + target + ' within ' + tolerance,
    );
  }
};
const profiles = {
  mod: ['oxygen', (r) => r.modFloorM],
  ppo2: ['oxygen', (r) => r.oxygenAta, 0.0005],
  ean: ['oxygen', (r) => r.wholeO2Percent],
  narcosis: ['breathing', (r) => r.endBothM, 0.05],
  density: ['breathing', (r) => r.densityGL, 0.0005],
  sac: ['consumption', (r) => r.litresMin, 0.005],
  cylinder: ['cylinder', (r) => r.minutes, 0.05],
  reserve: ['reserve', (r) => r.totalL, 0.005],
  lift: ['lift', (r) => r.changeKg, 0.005],
  pressure: ['pressure', (r) => r.ambientBar, 0.0005],
  weight: ['weight', (r) => [...new Set([r.lowLb, r.highLb])], 0.05],
  altitude: ['altitude', (r) => r.estimateBar, 0.00005],
  ndl: ['ndl', (r) => r.limitMin],
};
for (const [width, height] of [
  [320, 690],
  [1440, 900],
]) {
  test(
    'all 13 calculators agree with the CLI through form entry and fail closed at ' + width + 'px',
    async (t) => {
      const { page } = await fixture(t, width, height, {
        options: { colorScheme: width < 500 ? 'light' : 'dark' },
      });
      await page.goto(app + '#tools');
      await page.locator('.tool-card').first().waitFor();
      const links = await page
        .locator('.tool-card')
        .evaluateAll((els) => els.map((n) => n.hash.split('/').at(-1)));
      assert.deepEqual(links.sort(), Object.keys(profiles).sort());
      for (const [id, [name, output, tolerance]] of Object.entries(profiles)) {
        await open(page, id);
        const input = command('--example', name);
        const expected = output(evaluate(name, input));
        await page
          .locator('[data-unit=' + (id === 'weight' ? 'US' : 'SI') + ']')
          .first()
          .click();
        if (input.tank) {
          await field(page, 'capacity').selectOption('water');
          await field(page, 'waterL').fill(String(input.tank.waterL));
        }
        const settings = { ...input, ...input.mix };
        const targets = await page
          .locator('main input[name]:visible,main select[name]:visible')
          .evaluateAll((els) => els.map((n) => [n.name, n.localName]));
        for (const [key, tag] of targets) {
          if (key === 'site' || key === 'capacity' || !Object.hasOwn(settings, key)) continue;
          const value = String(settings[key]);
          if (tag === 'select') await field(page, key).selectOption(value);
          else await field(page, key).fill(value);
        }
        await page.locator('[data-answer=' + id + ']').waitFor();
        const actual = measurements(await answer(page).innerText());
        compare(actual, Array.isArray(expected) ? expected : [expected], tolerance);
        await fits(page);
        const initial = page.locator('main .calc-controls input[name]:visible').first();
        await initial.fill('');
        await page.locator('.calc-output').getByText('No result', { exact: true }).waitFor();
        assert.equal(await answer(page).count(), 0);
        assert.equal(await page.locator('.tool-graph canvas').count(), 0);
        await fits(page);
      }
    },
  );
  test(
    'SAC transfers the site, density, tank and unrounded rate after unit switches at ' + width + 'px',
    async (t) => {
      const { page: p } = await fixture(t, width, height);
      const get = (id) => field(p, id);
      await open(p, 'sac');
      await get('site').selectOption('trinidad');
      await get('density').selectOption('1025');
      await get('capacity').selectOption('water');
      await get('waterL').fill('15');
      await get('depthM').fill('66.6');
      const us = await answer(p).innerText();
      await p.locator('[data-unit=SI]').first().click();
      assert.equal(await get('depthM').inputValue(), '20.29968');
      await p.locator('[data-unit=US]').first().click();
      assert.equal(await get('depthM').inputValue(), '66.6');
      await button(p, 'Use RMV in cylinder supply').click();
      await get('markerBar').waitFor();
      for (const [id, value] of [
        ['site', 'trinidad'],
        ['density', '1025'],
        ['waterL', '15'],
        ['depthM', '66.6'],
      ])
        assert.equal(await get(id).inputValue(), value);
      compare([Number(await get('rmvLMin').inputValue())], measurements(us), 0.0051);
      await get('startBar').fill('');
      assert.equal(await answer(p).count(), 0);
      await get('startBar').fill('20.0');
      assert.equal(await answer(p).count(), 0);
      await get('startBar').fill('3000');
      await answer(p).waitFor();
      await p.getByLabel('Choose a tool').selectOption('mod');
      await get('limitAta').waitFor();
      await get('depthM').fill('120');
      assert.match(await p.locator('.calc-output .callout').first().innerText(), /Above/);
      await get('limitAta').fill('1,4');
      assert.equal(await answer(p).count(), 0);
      assert.equal(await p.locator('canvas').count(), 0);
    },
  );
}
test('a past ballast check belongs only to its original diver, suit and water', async (t) => {
  const { page } = await fixture(t, 390, 844);
  await open(page, 'weight');
  await page.locator('[data-unit=SI]').first().click();
  const lead = field(page, 'lastLb');
  for (const [target, value] of [
    ['suit', 'wet5'],
    ['waterType', 'salt'],
    ['bodyLb', '65'],
  ]) {
    await lead.fill('8');
    await page.locator('main .calc-output').getByText('Last check', { exact: true }).waitFor();
    if (target === 'bodyLb') await field(page, target).fill(value);
    else await field(page, target).selectOption(value);
    assert.equal(await lead.inputValue(), '');
  }
});
test('exactly at 1.40 ATA and a measured increment above produce consistent UI warnings', async (t) => {
  const { page } = await fixture(t, 390, 844);
  const errors = [];
  await page.goto(app + '#tools');
  await page.locator('[data-unit=SI]').first().click();
  for (const id of ['mod', 'ppo2', 'density', 'narcosis', 'ndl']) {
    await open(page, id);
    const get = (key) => field(page, key);
    await get('depthM').fill('16');
    if (await get('he').count()) await get('he').fill('0');
    await get('o2').fill('60');
    for (const p of ['0.795186', '0.795187']) {
      await get('stationBar').fill(p);
      const result = await page.locator('.calc-output').innerText();
      assert.ok(await answer(page).count(), id + ' shows a result');
      if (
        (p === '0.795187') !==
        /Above the chosen limit|Check oxygen exposure|Check the breathing gas/.test(result)
      )
        errors.push([id, p]);
    }
  }
  assert.deepEqual(errors, []);
});

test('Next session uses the selected role, including a filter without upcoming classes', async (t) => {
  const { page } = await fixture(t, 390, 844);
  await page.goto(app + '#schedule');
  const role = page.getByLabel('Filter class roles');
  const title = page.locator('.next-class strong');
  await role.selectOption('participant');
  assert.equal(await title.innerText(), 'Equipment lab');
  await button(page, 'Next session').click();
  assert.equal(await page.locator('.agenda-card').count(), 1);
  assert.match(await page.locator('.agenda-card h3').innerText(), /Equipment lab/);
  await role.selectOption('unconfirmed');
  assert.equal(await title.count(), 0);
  await role.selectOption('teach');
  await button(page, 'Next month').click();
  await button(page, 'Next session').click();
  assert.match(await page.locator('.agenda-card h3').innerText(), /Workshop/);
});

for (const width of [390, 1440]) {
  test(
    'target mix and selected cylinder keep distinct results and exact limits at ' + width + 'px',
    async (t) => {
      const { page } = await fixture(t, width, 844);
      await open(page, 'ean');
      const set = (id, value) => field(page, id).fill(String(value));
      const units = (mode) =>
        page
          .locator('[data-unit=' + mode + ']')
          .first()
          .click();
      await units('SI');
      await set('stationBar', '1.01325');
      await field(page, 'density').selectOption('1000');
      await set('depthM', 20);
      await set('limitAta', '1.4');
      const stats = page.locator('.calc-output .stat');
      for (const [o2, mod, pp] of [
        [32, 34, '0.939'],
        [47, 20, '1.38'],
      ]) {
        await set('o2', o2);
        assert.match(await answer(page).innerText(), /47% O₂/);
        const result = (name) =>
          stats.filter({ hasText: name + ' for ' + o2 + '% O₂' }).locator('strong');
        const m = result('MOD');
        assert.equal(await m.count(), 1);
        assert.equal(await m.innerText(), mod + ' m');
        assert.equal(await result('ppO₂').innerText(), pp + ' ATA');
        await fits(page);
      }
      await set('depthM', '3.5');
      await set('o2', '100');
      await set('stationBar', '1.07531725');
      assert.equal(await answer(page).innerText(), '100% O₂');
      assert.doesNotMatch(await page.locator('.calc-output').innerText(), /Above 100%/);
      await set('stationBar', '1.07531724');
      assert.match(await page.locator('.calc-output').innerText(), /Above 100%/);
      await set('stationBar', '1.07531726');
      assert.equal(await answer(page).innerText(), '99% O₂');
      await set('depthM', '16');
      await set('stationBar', '0.795186');
      await set('o2', '60');
      await set('limitAta', '1.399');
      for (const unit of ['US', 'SI']) {
        await units(unit);
        assert.equal(await field(page, 'limitAta').inputValue(), '1.399');
        assert.equal(await answer(page).innerText(), '59% O₂');
        await set('limitAta', await field(page, 'limitAta').inputValue());
        assert.equal(await answer(page).innerText(), '59% O₂');
      }
      await set('limitAta', '1.4');
      assert.equal(await answer(page).innerText(), '60% O₂');
      await units('US');
      const depth = field(page, 'depthM');
      assert.equal(await depth.locator('..').getAttribute('data-rounded'), 'true');
      await depth.focus();
      assert.ok(Math.abs(Number(await depth.inputValue()) * 0.3048 - 16) < 1e-12);
      await units('SI');
      assert.equal(await depth.inputValue(), '16');
      await set('o2', '60.000012');
      await set('stationBar', '0.7951860029');
      await units('US');
      assert.equal(await field(page, 'o2').inputValue(), '60.000012');
      assert.equal(await field(page, 'stationBar').inputValue(), '0.7951860029');
      await fits(page);
    },
  );
}

test('a displayed pressure keeps the correct side of the limit and identifies the cylinder', async (t) => {
  const { page } = await fixture(t, 390, 844);
  for (const id of ['ppo2', 'ean']) {
    await open(page, id);
    await field(page, 'depthM').fill('114.42');
    await field(page, 'o2').fill('32');
    const graph = page.locator('.gas-reading');
    const label = await graph.innerText();
    assert.match(label, /32% O₂ .*Above 1.4 ATA/);
    const coordinates = page.locator('.ds-plot-coords');
    assert.equal(await coordinates.textContent(), '');
    assert.doesNotMatch(label, /1.4 ATA · Above 1.4 ATA/);
    const warning = page.locator('.calc-output').getByText(/The entered 32%/);
    assert.equal(await warning.count(), 1);
    if (id === 'ean') assert.equal(await answer(page).innerText(), '31% O₂');
    await field(page, 'o2').fill('32.0001');
    const mix = page.getByLabel('Compare oxygen mix', { exact: true });
    const entries = await mix.locator('option').allTextContents();
    assert.match(entries[0], /32\.0001% O₂/);
    assert.ok(entries.includes('32% O₂'));
    assert.match(await graph.innerText(), /32\.0001% O₂ · 1\.4001 ATA · Above 1\.4 ATA/);
    assert.equal(await coordinates.textContent(), '');
    assert.ok((await mix.boundingBox()).width >= 200);
    await fits(page);
  }
});

test('oxygen, density and narcosis use one low surface screen, even at depth', async (t) => {
  const { page } = await fixture(t, 390, 844);
  for (const id of ['density', 'narcosis', 'ppo2']) {
    await open(page, id);
    const set = (key, value) => field(page, key).fill(String(value));
    if (await field(page, 'he').count()) await set('he', 0);
    for (const [o2, depth, low] of [
      [12, 0, true],
      [12, 35, true],
      [16, 0, false],
      [15.999999, 35, true],
      [16.000001, 35, false],
    ]) {
      await set('depthM', depth);
      await set('o2', o2);
      assert.equal(await answer(page).count(), 1, id);
      assert.equal(
        await page
          .locator('.calc-output')
          .getByText('Low surface oxygen pressure', { exact: true })
          .count(),
        low ? 1 : 0,
        id + ' ' + o2,
      );
    }
    await set('stationBar', 0.81);
    await set('o2', 18);
    assert.equal(
      await page
        .locator('.calc-output')
        .getByText('Low surface oxygen pressure', { exact: true })
        .count(),
      1,
      id,
    );
  }
});
for (const width of [320, 390, 1024, 1440]) {
  test(
    'the complete converted value stays readable after End and Select All at ' + width + 'px',
    async (t) => {
      const { page } = await fixture(t, width, 840);
      await open(page, 'reserve');
      const input = field(page, 'rmvLMin');
      const val = await input.inputValue();
      assert.ok(val.length > 10);
      const full = input.locator('../..').locator('.full-number');
      for (const key of ['End', 'Control+a']) {
        await input.press(key);
        assert.equal(await input.inputValue(), val);
        assert.ok(await input.evaluate((x) => x.scrollWidth <= x.clientWidth + 1));
        assert.equal(await full.isVisible(), false);
      }
      // A long new entry in a narrow two-column field still needs a readable
      // copy. Typing must not resize the grid under the user's fingers.
      const small = field(page, 'depthM');
      const typed = '60.123456789123456';
      await small.fill(typed);
      await small.press('End');
      const extra = small.locator('../..').locator('.full-number');
      const fitsInline = await small.evaluate((x) => x.scrollWidth <= x.clientWidth + 1);
      assert.equal(await extra.isVisible(), !fitsInline);
      if (!fitsInline) assert.ok((await extra.innerText()).includes(typed));
      await input.fill('1.09');
      assert.ok(!(await full.isVisible()));
      await fits(page);
    },
  );
}

test('each calculator marks the rejected value, links its error, then accepts a correction', async (t) => {
  const { page } = await fixture(t, 390, 844);
  const rejected = {
    mod: ['limitAta', '1.61'],
    ppo2: ['o2', '101'],
    ean: ['depthM', '-1'],
    narcosis: ['he', '100'],
    density: ['temperatureC', '300'],
    sac: ['minutes', '0'],
    cylinder: ['rmvLMin', '0'],
    reserve: ['divers', '1.5'],
    lift: ['displacedL', '-1'],
    pressure: ['stationBar', '9'],
    weight: ['bodyLb', '0'],
    altitude: ['elevationM', '50000'],
    ndl: ['gfHigh', '101'],
  };
  assert.deepEqual(Object.keys(rejected).sort(), Object.keys(profiles).sort());
  for (const [id, [key, value]] of Object.entries(rejected)) {
    await open(page, id);
    const control = field(page, key),
      before = await control.inputValue();
    for (const bad of [value, '']) {
      await control.fill(bad);
      assert.equal(await answer(page).count(), 0, id);
      assert.equal(await control.getAttribute('aria-invalid'), 'true', key);
      const error = await control.getAttribute('aria-describedby');
      assert.match(await page.locator('#' + error).innerText(), /^No result · /);
    }
    await control.fill(before);
    await answer(page).waitFor();
    assert.equal(await control.getAttribute('aria-describedby'), null);
    assert.notEqual(await control.getAttribute('aria-invalid'), 'true');
    await fits(page);
  }
  await open(page, 'density');
  await field(page, 'o2').fill('71');
  assert.equal(await field(page, 'o2').getAttribute('aria-invalid'), 'true');
  assert.equal(await field(page, 'he').getAttribute('aria-invalid'), 'true');
  await field(page, 'he').fill('29');
  await answer(page).waitFor();
  assert.equal(await page.locator('[aria-invalid=true]').count(), 0);
});

test('switching display units keeps the comparison mix, depth and camera until an input changes', async (t) => {
  const { page } = await fixture(t, 320, 760);
  for (const id of ['ppo2', 'mod', 'ean']) {
    await open(page, id);
    await page.locator('[data-unit=SI]').first().click();
    const mix = page.getByLabel('Compare oxygen mix', { exact: true });
    await mix.selectOption({ label: '36% O₂' });
    const position = page.getByLabel('Comparison depth', { exact: true });
    await position.press('End');
    const canvas = page.locator('.ds-plot-canvas');
    await canvas.press('ArrowRight');
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const angle = await canvas.getAttribute('data-angle'),
      depthM = Number(await position.inputValue());
    const reading = page.locator('.gas-reading');
    const before = await reading.innerText(),
      entered = await field(page, 'o2').inputValue();
    assert.ok(entered !== '36');
    assert.match(before, /40 m · 36% O₂/);
    await page.locator('[data-unit=US]').first().click();
    assert.match(await reading.innerText(), /131.23 ft · 36% O₂/);
    assert.ok(Math.abs(Number(await position.inputValue()) * 0.3048 - depthM) < 1e-10);
    assert.equal(await canvas.getAttribute('data-angle'), angle);
    assert.equal(await field(page, 'o2').inputValue(), entered);
    await page.locator('[data-unit=SI]').first().click();
    assert.equal(await reading.innerText(), before);
    await field(page, 'o2').fill('31');
    assert.match(await reading.innerText(), /31% O₂/);
    assert.notEqual(Number(await position.inputValue()), depthM);
  }
});

test('correction ranges use the field units and both displayed endpoints are accepted', async (t) => {
  const { page } = await fixture(t, 390, 844);
  const status = page.getByRole('status').filter({ hasText: 'No result' });
  for (const [id, key, bad, units] of [
    ['density', 'temperatureC', '120', ['°F', '°C']],
    ['ndl', 'depthM', '-5', ['ft', 'm']],
    ['altitude', 'elevationM', '50000', ['ft', 'm']],
    ['reserve', 'upMMin', '0', ['ft/min', 'm/min']],
    ['lift', 'displacedL', '0', ['L', 'L']],
    ['weight', 'bodyLb', '10', ['lb', 'kg']],
    ['pressure', 'depthM', '-5', ['ft', 'm']],
  ]) {
    await open(page, id);
    const control = field(page, key);
    for (const [i, unit] of units.entries()) {
      await page
        .locator('[data-unit=' + (i === 0 ? 'US' : 'SI') + ']')
        .first()
        .click();
      await control.fill(bad);
      const correction = await status.innerText();
      assert.ok(correction.includes(' ' + unit + ' '), correction);
      const match = correction.match(/(-?[\d.]+) to (-?[\d.]+) /);
      assert.ok(match, correction);
      if (id === 'density') assert.deepEqual(match.slice(1), i ? ['-2', '45'] : ['28.4', '113']);
      for (const endpoint of match.slice(1)) {
        await control.fill(endpoint);
        assert.equal(await status.count(), 0, id + ' ' + endpoint + ' ' + unit);
        assert.equal(await answer(page).count(), 1);
      }
    }
  }
  await open(page, 'density');
  await page.locator('[data-unit=US]').first().click();
  for (const temperature of [28.39, 28.4, 113, 113.01]) {
    await field(page, 'temperatureC').fill(String(temperature));
    assert.equal(
      await answer(page).count(),
      Number(temperature === 28.4 || temperature === 113),
      String(temperature),
    );
  }
});
