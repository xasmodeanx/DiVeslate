// Synthetic outing builder for guest and 3D chart tests.
'use strict';
const assert = require('node:assert/strict');
const { guide } = require('./fixture.cjs');
const dock = (site) => 'Practice dock · ' + site;
const planText = async (p) => (await p.locator('#itinerary').innerText()).split('\n').filter(Boolean);
const gear = (page, name) => page.locator('[data-gear="' + name + '"]').first();
const fromOriginal = (site) => require('../../original-invitations.json')[site].at(-1);
async function prepare(p, site, { plain = false, invited = false, sender = '' } = {}) {
  await p.goto(guide(site) + (invited ? fromOriginal(site) : ''));
  await p.locator(invited ? '#arrival' : '#start-plan').waitFor();
  if (plain || invited) {
    await p.click('#visit');
    await p.click('#settings summary');
    await p.click('#pro');
    await p.locator('[data-tab=plan]').first().click();
  } else await p.click('#start-plan');
  await p.click('#step-next');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'date');
  await p.fill('#date', '2027-09-14');
  await p.fill('#time', '08:30');
  await p.fill('#meet', dock(site));
  if (sender) {
    await p.check('#personalize');
    await p.fill('#host', sender);
    await p.fill('#message', 'Meet at the practice dock before the briefing.');
  }
  await p.click('#step-next');
  const confirmation = p.waitForEvent('dialog').then(async (dialog) => {
    const label = dialog.message();
    await dialog.accept();
    assert.match(label, /Replace the route/);
  });
  await p.click(invited ? '#copyGroup' : '#standard-plan');
  await confirmation;
  if (invited) assert.match(await p.textContent('#draft-origin'), /Copied from/);
  await p.click('#step-next');
  await p.locator('#plot-bounds').waitFor();
}
async function tank(p, rate = true) {
  const kind = gear(p, 'kind');
  if (!(await kind.count())) await p.click('#add-diver');
  await kind.selectOption('AL80');
  await gear(p, 'start').fill('3000');
  if (rate) await gear(p, 'amount').fill('12');
}
module.exports = { dock, planText, gear, fromOriginal, prepare, tank };
