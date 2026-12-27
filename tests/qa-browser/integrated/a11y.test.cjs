/* global DiveLessons */
// DS-T001/004/005. Automated rules complement keyboard, touch, contrast and participant review.
'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { app, fixture, guide, fits, renderFrames } = require('./fixture.cjs');

// Change the system setting with a view open. A bright native field or a new light
// dialog can defeat a dark page even when the shell keeps the same body background.
async function checkThemes(page, label) {
  const palette = [];
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    palette.push(
      await page.evaluate(() => {
        const nodes = document.querySelectorAll(
          'html,body,main,h1,dialog[open],input,select,textarea,canvas,[role=alert],.ds-plot,[data-answer]',
        );
        return [...nodes]
          .filter((node) => node.getClientRects().length)
          .map((node) => {
            const style = getComputedStyle(node);
            return [node.tagName, style.colorScheme, style.backgroundColor, style.color];
          });
      }),
    );
  }
  assert.ok(palette[0].length, label);
  assert.ok(
    palette[0].every((row) => row[1] === 'dark'),
    label + ' has a non-dark control',
  );
  assert.deepEqual(palette[0], palette[1], label);
}

test('all calculators, experiments and the invalid result retain a dark palette', async (t) => {
  const { page } = await fixture(t, 390, 844);
  for (const [route, selector, minimum] of [
    ['tools', '.tool-card', 13],
    ['classroom', '.demo-card', 15],
  ]) {
    await page.goto(app + '#' + route);
    await page
      .locator('main ' + selector)
      .first()
      .waitFor();
    const paths = await page
      .locator('main ' + selector)
      .evaluateAll((items) => [...new Set(items.map((item) => item.hash))]);
    assert.ok(paths.length >= minimum, route + ': ' + paths.length);
    if (route === 'classroom') {
      const expected = require('./activities.cjs').activities;
      assert.deepEqual(
        paths,
        expected.map((id) => '#classroom/' + id),
      );
      assert.deepEqual(await page.evaluate(() => Object.keys(DiveLessons.cards)), expected);
      assert.deepEqual(await page.evaluate(() => [...DS.experiments.experiments.keys()]), expected);
    }
    for (const path of paths) {
      await page.goto(app + path);
      await page
        .locator('main[data-path="' + path + '"] ' + (route === 'tools' ? '[data-answer]' : '.demo-pad'))
        .first()
        .waitFor();
      await checkThemes(page, path);
      if (path === '#tools/ppo2') {
        await page.locator('main [name=o2]').fill('');
        await page.locator('[data-answer]').waitFor({ state: 'detached' });
        await checkThemes(page, path + ' error');
      }
    }
  }
});

for (const w of [390, 1440]) {
  test('accessibility rules on the public dashboard and each plan at ' + w + 'px', async (t) => {
    const { page } = await fixture(t, w, w > 390 ? 920 : 844, {
      options: { colorScheme: w === 390 ? 'light' : 'dark' },
    });
    await page.addInitScript({ path: require.resolve('axe-core/axe.min.js') });
    const findings = [];
    async function inspect(label) {
      await page.evaluate(() => document.fonts.ready);
      await renderFrames(page);
      await fits(page);
      await checkThemes(page, label);
      await page.emulateMedia({ colorScheme: w === 390 ? 'light' : 'dark' });
      const issues = await page.evaluate(async () => {
        const report = await axe.run(document, {
          runOnly: {
            type: 'tag',
            values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
          },
          resultTypes: ['violations'],
        });
        return report.violations.map((v) => [v.id, v.impact, v.nodes.length, v.nodes[0].target]);
      });
      if (issues.length) findings.push({ label, issues });
    }
    for (const route of [
      'home',
      'sites',
      'tools',
      'tools/mod',
      'tools/weight',
      'tools/sac',
      'lab',
      'lab/road',
      'classroom',
      'classroom/regulator',
      'teach',
      'replay',
      'schedule',
      'reference',
      'private',
    ]) {
      await page.goto(app + '#' + route);
      await page.locator('main[data-path="#' + route + '"] h1').waitFor();
      if (route === 'classroom/regulator') await page.locator('.demo-pad').first().waitFor();
      await inspect(route);
      if (route === 'home') {
        await page.getByRole('button', { name: 'Search DiveSlate' }).click();
        await inspect('search');
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Open invitation', exact: true }).click();
        await inspect('open invitation');
        await page.keyboard.press('Escape');
      }
      if (route === 'teach') {
        await page.getByRole('button', { name: 'Start lesson', exact: true }).click();
        await inspect('presenter');
        await page.keyboard.press('Escape');
      }
    }
    for (const { id, action } of require('./activities.cjs').topics) {
      await page.goto(app + '#classroom/' + id);
      await page.locator('main[data-path="#classroom/' + id + '"] canvas').waitFor();
      await inspect(id + ' before answer');
      await page.getByRole('button', { name: action, exact: true }).click();
      await page.locator('.observation[data-revealed=true]').waitFor();
      await inspect(id + ' after answer');
    }
    for (const site of Object.keys(require('../../original-invitations.json'))) {
      await page.goto(guide(site));
      await page.locator('#visit').waitFor();
      await inspect(site + ' entry');
      await page.click('#visit');
      await page.locator('#dossier').waitFor();
      await inspect(site + ' plan');
    }
    assert.deepEqual(findings, []);
  });
}
