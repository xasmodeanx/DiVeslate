// DS-T004/006/070/071/072. Numerical examples only, with no route or exposure from a real group.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { app, fixture, fits } = require('./fixture.cjs');
function controls(page) {
  const button = (name) => page.getByRole('button', { name, exact: true });
  const field = (id) => page.locator('main [name="' + id + '"]');
  const ready = () => page.locator('.run-summary').waitFor();
  const measured = () => page.locator('.road-chart canvas').waitFor();
  const result = page.locator('.lab-results .result-lead');
  const set = async (ids) => {
    for (const [name, value] of Object.entries(ids)) await field(name).first().fill(String(value));
  };
  async function waypoints() {
    await field('afterMin').nth(0).fill('30');
    await field('elevationM').nth(0).fill('9600');
    await field('afterMin').nth(1).fill('65');
    await field('elevationM').nth(1).fill('7900');
  }
  async function confirm() {
    await field('historyComplete').check();
    await field('routeComplete').check();
    await measured();
  }
  return { button, field, ready, measured, result, set, waypoints, confirm };
}

for (const w of [390, 1440]) {
  test(
    'reviewing an earlier exposure retains and recomputes the full sequence at ' + w + 'px',
    async (t) => {
      const { page } = await fixture(t, w, 850);
      const { button, field, ready, measured, result, set, waypoints, confirm } = controls(page);
      await page.goto(app + '#lab');
      await field('site').selectOption('trinidad');
      await set({ bottomMin: 24 });
      await ready();
      await button('Add a repeat dive').click();
      await set({ interval: 58, bottomMin: 17, depthM: 43 });
      await ready();
      await button('Add diver to road study').click();
      await waypoints();
      await confirm();
      const before = await result.locator('strong').innerText();
      await button('Edit profile').click();
      await ready();
      await button('Return to previous dive').click();
      assert.equal(await field('bottomMin').inputValue(), '24');
      await set({ bottomMin: 30 });
      await ready();
      assert.ok(
        await button('Update diver in road study').isDisabled(),
        'An incomplete sequence must not replace the group history.',
      );
      await button('Review dive 2').click();
      await ready();
      assert.equal(await field('interval').inputValue(), '58');
      assert.equal(await field('bottomMin').inputValue(), '17');
      assert.equal(await field('depthM').inputValue(), '43');
      await button('Update diver in road study').click();
      await field('historyComplete').waitFor();
      assert.equal(await field('historyComplete').isChecked(), false);
      assert.equal(await result.count(), 0);
      assert.equal(await field('afterMin').nth(1).inputValue(), '65');
      await confirm();
      assert.notEqual(await result.locator('strong').innerText(), before);
      await button('Edit profile').click();
      await ready();
      await button('Remove dive 2').click();
      await button('Keep dive').click();
      assert.equal(await field('interval').inputValue(), '58');
      await button('Remove dive 2').click();
      await button('Remove last dive').click();
      await ready();
      assert.equal(await field('bottomMin').inputValue(), '30');
      await page.locator('main a[href="#lab/road"]').click();
      await field('historyComplete').waitFor();
      assert.equal(await result.count(), 0);
      await page.getByText('Original history retained', { exact: true }).waitFor();
      await button('Edit profile').click();
      await ready();
      assert.equal(await field('interval').inputValue(), '58');
      await button('Remove dive 2').click();
      await button('Remove last dive').click();
      await ready();
      await button('Update diver in road study').click();
      await confirm();
      await measured();
      await button('Edit profile').click();
      await ready();
      assert.equal(await field('interval').count(), 0);
      await fits(page);
    },
  );
}
for (const w of [390, 1440]) {
  test(
    'two divers, a higher pass, incomplete history and out-of-order times at ' + w + 'px',
    async (t) => {
      const { page } = await fixture(t, w, 846);
      const { button, field, ready, measured, result, set, waypoints, confirm } = controls(page);
      await page.goto(app + '#tools/ndl');
      await field('site').selectOption('trinidad');
      await set({ depthM: 72 });
      await button(/Inspect \d+ min in profile lab/).click();
      await ready();
      assert.equal(await field('site').inputValue(), 'trinidad');
      assert.equal(await field('depthM').inputValue(), '72');
      await button('Add diver to road study').click();
      await field('waitMin').waitFor();
      assert.equal(await result.count(), 0);
      await button('Build another diver’s profile').click();
      await ready();
      assert.equal(await field('site').inputValue(), 'trinidad');
      await set({ bottomMin: 18 });
      await ready();
      await button('Add diver to road study').click();
      await set({ since0: 19, since1: 2 });
      await waypoints();
      await confirm();
      assert.match(await result.innerText(), /positive margin cannot tell you/);
      assert.match(await page.locator('.lab-results').innerText(), /9,600 ft/);
      const table = page.locator('.lab-results .data-scroll').first();
      assert.match(await table.innerText(), /Diver 1/);
      assert.match(await table.innerText(), /Diver 2/);
      const selector = page.getByLabel('Inspect diver');
      const graph = page.getByLabel('Road graph');
      const slider = page.getByLabel('Minutes along route');
      await selector.selectOption('0');
      await graph.selectOption('gf');
      await slider.press('ArrowRight');
      const picked = await slider.inputValue();
      await page.locator('.road-delays button').nth(2).click();
      await page.locator('.wide-rows tbody tr.lead-row th').filter({ hasText: '180 min' }).waitFor();
      assert.equal(await selector.inputValue(), '0');
      assert.equal(await slider.inputValue(), picked);
      assert.equal(await graph.inputValue(), 'gf');
      await field('afterMin').nth(1).fill('25');
      assert.equal(await result.count(), 0);
      assert.equal(await field('routeComplete').isChecked(), false);
      await field('routeComplete').check();
      await page
        .getByText(/Times must increase/)
        .last()
        .waitFor();
      await field('afterMin').nth(1).fill('65');
      await field('routeComplete').check();
      await measured();
      await field('elevationM').nth(0).fill('');
      assert.equal(await result.count(), 0);
      await field('elevationM').nth(0).fill('9600');
      await confirm();
      await field('since0').fill('');
      assert.equal(await result.count(), 0);
      assert.equal(await field('historyComplete').isChecked(), false);
      await field('since0').fill('20');
      await confirm();
      await button('Edit profile').first().click();
      await ready();
      await button('Update diver in road study').click();
      await field('since0').waitFor();
      assert.equal(await field('since0').inputValue(), '20');
      assert.equal(await field('historyComplete').isChecked(), false);
      assert.equal(await result.count(), 0);
      await fits(page);
    },
  );
}
test('a changed departure station retains waypoints and invalidates both checks', async (t) => {
  const { page } = await fixture(t);
  const { button, field, ready, waypoints, confirm, result } = controls(page);
  await page.goto(app + '#lab');
  await field('site').selectOption('juniper');
  await ready();
  await button('Add diver to road study').click();
  await waypoints();
  await confirm();
  for (const [site, height] of [
    ['trinidad', '6178'],
    ['juniper', '4858'],
    ['blue-hole', '4600'],
  ]) {
    await button('Edit profile').click();
    await field('site').selectOption(site);
    await ready();
    await button('Update diver in road study').click();
    await field('startElevationM').waitFor();
    assert.equal(await field('startElevationM').inputValue(), height);
    assert.equal(await field('afterMin').nth(1).inputValue(), '65');
    assert.equal(await field('routeComplete').isChecked(), false);
    assert.equal(await field('historyComplete').isChecked(), false);
    await field('historyComplete').check();
    await page.getByText('No route comparison', { exact: true }).first().waitFor();
    assert.equal(await result.count(), 0);
    await confirm();
  }
});
test('a capped search supplies a bounded profile, arrival failure sends nothing, sole 3 m stops stay visible', async (t) => {
  const { page } = await fixture(t);
  const { button, field, ready, set } = controls(page);
  await page.goto(app + '#tools');
  await page.locator('[data-unit=SI]').first().click();
  for (const [depth, rate, expect] of [
    [5, 18, 360],
    [55, 5, null],
    [18, 18, 'limit'],
  ]) {
    await page.goto(app + '#tools/ndl');
    await set({ depthM: depth, downMMin: rate });
    const body = await page.locator('.calc-output').innerText();
    if (expect === null) {
      assert.ok(body.includes('No hold to compare'));
      assert.equal(await page.locator('.calc-output button').count(), 0);
      await page.goto(app + '#tools');
      await page.locator('a[href="#tools/ndl"]').first().waitFor();
      continue;
    }
    const target =
      expect === 'limit' ? parseInt(await page.locator('[data-answer]').innerText()) + 1 : expect;
    await button('Inspect ' + target + ' min in profile lab').click();
    await ready();
    assert.equal(await field('bottomMin').inputValue(), String(target));
  }
  await set({ bottomMin: 44, depthM: 18, downMMin: 20, upMMin: 10, gfHigh: 80, gfLow: 80 });
  await field('lastStopM').selectOption('6');
  await page
    .getByText(/one 3 m stop/)
    .first()
    .waitFor();
});

test('reference, trimix and repeated profiles clear obsolete output on interruption', async (t) => {
  const { page } = await fixture(t, 320, 690);
  const { button, field, ready, set } = controls(page);
  await page.goto(app + '#lab');
  const example = page.getByLabel('Load a profile example');
  await example.selectOption('reference');
  await ready();
  await page.getByLabel('Profile graph').selectOption('tissues');
  await page.getByText('Inspect all tissue pressures').click();
  await page.locator('.tissue-table tbody tr').first().waitFor();
  assert.equal(await page.locator('.tissue-table tbody tr').count(), 16);
  await fits(page);
  await example.selectOption('trimix');
  await ready();
  await set({ bottomMin: '' });
  assert.equal(await page.locator('canvas').count(), 0);
  assert.equal(await button('Add diver to road study').isDisabled(), true);
  await set({ bottomMin: 22 });
  await set({ bottomMin: 33 });
  await ready();
  await button('Add a repeat dive').click();
  assert.equal(await field('interval').inputValue(), '60');
  await ready();
  await fits(page);
  await page.setViewportSize({ width: 690, height: 320 });
  await fits(page);
  await set({ interval: '' });
  await page.getByText('No profile available', { exact: true }).waitFor();
  assert.equal(await button('Add diver to road study').isDisabled(), true);
  await field('interval').fill('80');
  await ready();
  assert.equal(await button('Add diver to road study').isDisabled(), false);
});

test('a road pressure survives unit changes, same-value re-entry and editing the dive', async (t) => {
  const { page } = await fixture(t);
  const { button, field, ready, confirm, result, set, measured } = controls(page);
  await page.goto(app + '#lab');
  const unit = (mode) =>
    page
      .locator('[data-unit=' + mode + ']')
      .first()
      .click();
  await unit('SI');
  await field('site').selectOption('trinidad');
  await set({ depthM: 35, bottomMin: 40 });
  await ready();
  await button('Add diver to road study').click();
  await field('source').selectOption('pressures');
  for (const [i, time, pressure] of [
    [0, '25', '0.6752'],
    [1, '40', '0.78'],
  ]) {
    await field('afterMin').nth(i).fill(time);
    await field('bar').nth(i).fill(pressure);
  }
  await confirm();
  const margin = () => result.locator('strong').innerText();
  const reading = await margin();
  assert.match(reading, /[-−]0\.004/);
  const bar = field('bar').first();
  await unit('US');
  await measured();
  assert.equal(await bar.inputValue(), '0.6752');
  assert.equal(await margin(), reading);
  await bar.fill(await bar.inputValue());
  await confirm();
  assert.equal(await margin(), reading);
  await button('Edit profile').click();
  await ready();
  await button('Update diver in road study').click();
  assert.equal(await bar.inputValue(), '0.6752');
  await confirm();
  assert.equal(await margin(), reading);
  await bar.fill('0.68');
  await confirm();
  assert.notEqual(await margin(), reading);
  await field('since0').fill('42000');
  await confirm();
  await measured();
  await fits(page);
});

test('below-air oxygen is named by composition in the profile, gas totals and drive', async (t) => {
  const { page } = await fixture(t);
  const { button, field, ready } = controls(page);
  await page.goto(app + '#lab');
  const name = '18% O₂ / 82% N₂';
  await field('o2').first().fill('18');
  await ready();
  const main = page.locator('main');
  assert.ok((await main.textContent()).split(name).length >= 3);
  assert.doesNotMatch(await main.textContent(), /EAN18/);
  await button('Add diver to road study').click();
  await field('waitMin').waitFor();
  assert.ok((await main.textContent()).includes(name));
  assert.doesNotMatch(await main.textContent(), /EAN18/);
});

test('profile corrections target the earlier station and the exact travel or ascent mix', async (t) => {
  const { page } = await fixture(t, 390, 844);
  const { field, ready, set } = controls(page);
  await page.goto(app + '#lab');
  await ready();
  const status = page.locator('.tool-preview').filter({ hasText: 'No study' });
  async function marked(target, term, others) {
    await status.waitFor();
    assert.match(await status.innerText(), term);
    assert.equal(await target.getAttribute('aria-invalid'), 'true');
    assert.equal(await target.getAttribute('aria-describedby'), await status.getAttribute('id'));
    for (const other of others) assert.notEqual(await other.getAttribute('aria-invalid'), 'true');
  }
  await field('initial').selectOption('arrival');
  await set({ stationBar: 0.85, originBar: 0.39 });
  await marked(field('originBar'), /0\.4 to 1\.1 bar abs.*Earlier station pressure/, [
    field('stationBar'),
  ]);
  await set({ originBar: 0.4 });
  await ready();
  assert.notEqual(await field('originBar').getAttribute('aria-invalid'), 'true');
  await set({ stationBar: 0.64 });
  await marked(field('stationBar'), /0\.65 to 1\.1 bar abs.*Station pressure/, [field('originBar')]);
  await set({ stationBar: 0.85, originBar: 1.01325 });
  await ready();
  await field('hasTravel').check();
  for (const key of ['travelO2', 'travelHe', 'travelDepth']) {
    assert.ok(await field(key).isVisible());
    assert.ok(await field(key).isEnabled());
  }
  await field('travelO2').fill('101');
  await marked(field('travelO2'), /Travel O₂/, [field('o2').first()]);
  await field('hasTravel').uncheck();
  assert.ok(await field('travelO2').isHidden());
  assert.ok(await field('travelO2').isDisabled());
  await ready();
  await field('hasTravel').check();
  await marked(field('travelO2'), /Travel O₂/, [field('o2').first()]);
  await field('travelO2').fill('29');
  await ready();
  assert.match(await page.locator('.lab-results').innerText(), /EAN29/);
  await field('hasTravel').uncheck();
  await ready();
  assert.doesNotMatch(await page.locator('.lab-results').innerText(), /EAN29/);
  await page.getByLabel('Load a profile example').selectOption('trimix');
  await ready();
  const oxygen = field('o2');
  const original = await oxygen.nth(2).inputValue();
  await oxygen.nth(2).fill('101');
  await marked(oxygen.nth(2), /Switch 2.*Oxygen/, [oxygen.nth(0), oxygen.nth(1)]);
  await oxygen.nth(2).fill(original);
  await ready();
  assert.equal(await page.locator('[aria-invalid=true]').count(), 0);
  await fits(page);
});
