// DS-T014. Invoked by tests/extension.py --browser only, inside a disposable tree.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { files } = require('../../../dist/manifest.json');
const { app, guide, fixture, captureLink, fits, renderFrames } = require('./fixture.cjs');
const quarry = guide('lake-4');

test('fourth guide has its own terrain, pressure and route, with gaps in the depth grid', async (t) => {
  const { page: p } = await fixture(t, 360, 720);
  await p.goto(app + '#sites');
  await p.getByRole('searchbox', { name: 'Find a dive site' }).fill('split ridge');
  const card = p.locator('a.site-card:visible');
  assert.equal(await card.count(), 1);
  await card.click();
  await p.locator('#start-plan').waitFor();
  assert.match(await p.innerText('#welcome-title'), /Practice Quarry/);
  await fits(p, '#welcome');
  const renderers = ['vendor/OrbitControls.js', 'vendor/three.min.js'];
  const expected = Object.fromEntries(
    renderers.map((file) => [file, files['sites/lake-4/' + file].slice(0, 16)]),
  );
  assert.deepEqual(await p.evaluate(() => globalThis.DiveAssetVersions), expected);
  assert.equal(await p.evaluate(() => typeof globalThis.DiveCatalog), 'undefined');
  assert.equal(await p.locator('script[src*="three.min.js"]').count(), 0);
  await p.click('#walk');
  const model = p.locator('#model canvas');
  await model.waitFor();
  for (const file of renderers)
    assert.equal(
      await p.locator('script[src^="' + file + '"]').evaluate((script) => script.src),
      quarry + file + '?ds=' + expected[file],
    );
  await renderFrames(p);
  const bytes = () => model.evaluate((node) => node.toDataURL());
  const initial = await bytes();
  await model.focus();
  await model.press('ArrowLeft');
  await model.press('ArrowUp');
  await renderFrames(p);
  assert.notEqual(await bytes(), initial);
  await p.click('#next-stop');
  assert.equal(await p.innerText('#model-heading'), 'Split ridge');
  assert.match(await p.innerText('#stop-copy'), /32.8 ft/);
  await fits(p);
  await p.click('#open-world');
  await p.getByRole('button', { name: 'Bowl rim' }).click();
  assert.match(await p.innerText('#stop-copy'), /19.7 ft/);
  await p.locator('nav [data-tab=dossier]').click();
  assert.match(await p.innerText('#itinerary'), /0.73 bar absolute/);
  assert.doesNotMatch(await p.innerText('#itinerary'), /Colorado|CPW|Truck|Wreck|tree|Blue Hole/);
  await p.goto(quarry + require('../../original-invitations.json').juniper[0]);
  await p.waitForSelector('#link-error:visible');
  assert.equal(await p.isVisible('#arrival'), false);
});

test('fourth guide issues a portable reviewed link and rejects different sites', async (t) => {
  const { page: p } = await fixture(t, 1440, 900);
  await captureLink(p);
  await p.goto(quarry);
  await p.click('#start-plan');
  await p.fill('#date', '2027-09-14');
  await p.fill('#time', '08:30');
  await p.fill('#meet', 'Quarry station');
  await p.click('#step-next');
  await p.click('#step-next');
  assert.equal(await p.inputValue('#altitude'), '8888');
  if (!(await p.locator('[data-gear="kind"]').count())) await p.click('#add-diver');
  const field = (key) => p.locator('[data-gear="' + key + '"]').first();
  await field('kind').selectOption('AL80');
  await field('start').fill('3000');
  await field('amount').fill('12');
  assert.match(await p.innerText('#gas-check'), /Estimated pressures/);
  await p.click('#build-swim');
  await p.click('#apply-swim');
  await p.waitForSelector('#draft-swim:visible');
  await p.click('#step-next');
  await p.click('#step-next');
  await p.waitForSelector('#proof:visible');
  const plan = await p.innerText('#itinerary');
  assert.match(plan, /Watch the ridge/);
  await p.click('#send-proof');
  await p.click('#copyLink');
  await p.waitForFunction(() => !!globalThis.testLink);
  const link = await p.evaluate(() => globalThis.testLink);
  assert.ok(link.startsWith(quarry + '#invite=3.'));
  const { page: q } = await fixture(t, 320, 640);
  await q.goto(app);
  await q.getByRole('button', { name: 'Open invitation', exact: true }).first().click();
  await q.locator('#notice input').fill(link.replace(app, 'https://xasmodeanx.github.io/DiVeslate/'));
  await q.locator('#notice input').press('Enter');
  await q.waitForSelector('#arrival:visible');
  await q.click('#visit');
  assert.equal(await q.innerText('#itinerary'), plan);
  await q.click('#guest-units');
  assert.match(await q.innerText('#itinerary'), /10 m/);
  await fits(q);
  for (const site of ['blue-hole', 'juniper', 'trinidad']) {
    await q.goto(guide(site) + new URL(link).hash);
    await q.waitForSelector('#link-error:visible');
    assert.equal(await q.isVisible('#arrival'), false);
  }
});
