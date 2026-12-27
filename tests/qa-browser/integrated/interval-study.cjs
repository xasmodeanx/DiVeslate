// DS-T070/071/072. Run the same constructed comparison on the public and offline editors.
'use strict';
const assert = require('node:assert/strict');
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

// DS-F38. Use fields the public editor accepts. The sample grid remains positive
// in this nearby variation of the full precision fixture in intervals.test.cjs.
async function crossingProfile(page) {
  const { button, field, set, ready } = controls(page);
  await page.locator('[data-unit=SI]').first().click();
  await field('site').selectOption('reference');
  await set({
    stationBar: 0.8018,
    depthM: 24,
    bottomMin: 14.6724,
    downMMin: 20,
    upMMin: 12,
    gfLow: 10,
    gfHigh: 50,
    o2: 21,
    he: 0,
  });
  await button('Add ascent switch').click();
  const row = page.locator('.dynamic-row').last();
  await row.locator('[name=depthM]').selectOption('12');
  await row.locator('[name=o2]').fill('18');
  await row.locator('[name=he]').fill('45');
  await ready();
}

async function rejectGroupEdit(page) {
  const { button, field, ready, confirm, result, set } = controls(page);
  await crossingProfile(page);
  await button('Add diver to road study').click();
  await field('source').selectOption('pressures');
  for (const [i, time, pressure] of [
    [0, '25', '0.7652'],
    [1, '40', '0.78'],
  ]) {
    await field('afterMin').nth(i).fill(time);
    await field('bar').nth(i).fill(pressure);
  }
  await confirm();
  const reading = await result.locator('strong').innerText();
  await button('Edit profile').click();
  await ready();
  await set({ bottomMin: 14.6734 });
  await page
    .locator('.lab-results')
    .getByText(/The group keeps its earlier history/)
    .waitFor();
  assert.equal(await button('Update diver in road study').isDisabled(), true);
  assert.equal(await page.locator('.lab-results table, .lab-results canvas').count(), 0);
  await page.getByRole('link', { name: 'Road study · 1 in group' }).click();
  await page.getByText('Original history retained', { exact: true }).waitFor();
  assert.equal(await field('historyComplete').isChecked(), false);
  assert.equal(await result.count(), 0);
  assert.equal(await field('bar').first().inputValue(), '0.7652');
  await confirm();
  assert.equal(await result.locator('strong').innerText(), reading);
  await button('Edit profile').click();
  await ready();
  assert.equal(await field('bottomMin').inputValue(), '14.6724');
}
// DS-F45. The time below is a numerical regression, never a recommended surface interval.
async function repeatSwitch(page) {
  const { button, field, set, ready } = controls(page);
  const summary = page.locator('.lab-results .run-summary');
  await page.locator('[data-unit=SI]').first().click();
  await set({
    stationBar: 0.8,
    depthM: 30,
    bottomMin: 25,
    downMMin: 20,
    upMMin: 10,
    gfLow: 30,
    gfHigh: 85,
    rmvLMin: 18,
    o2: 21,
    he: 0,
  });
  await ready();
  await button('Add a repeat dive').click();
  await set({ depthM: 12, bottomMin: 10, interval: 5 });
  await ready();
  const original = await summary.innerText();
  assert.match(original, /11:12/);
  await field('hasTravel').check();
  await set({ travelDepth: 1, travelO2: 21, travelHe: 0 });
  await page.locator('.lab-results .run-summary, .lab-results .callout').first().waitFor();
  assert.equal(await summary.count(), 1);
  assert.equal(await summary.innerText(), original);
  await page.getByText('Full sequence', { exact: true }).click();
  await button('Change gas at 0:03').press('Enter');
  assert.match(
    await page.locator('.lab-results input[type=range]').getAttribute('aria-valuetext'),
    /0:03 elapsed, Change gas, 1 m/,
  );
  await field('travelO2').fill('19');
  await ready();
  await page
    .locator('.lab-results')
    .getByText(/Oxygen falls below the study/)
    .waitFor();
  assert.equal(await button('Add diver to road study').isEnabled(), true);
  await button('Add diver to road study').click();
  await field('historyComplete').waitFor();
  await button('Edit profile').click();
  await ready();
  assert.equal(await field('interval').inputValue(), '5');
  assert.equal(await field('travelO2').inputValue(), '19');
  assert.equal(await field('travelDepth').inputValue(), '1');
}
module.exports = { controls, crossingProfile, rejectGroupEdit, repeatSwitch };
