// DS-T001–005/010/011/022. Search, orientation changes, direct entry and the public-private split.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { app, fixture, fits } = require('./fixture.cjs');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const focused = (page) =>
  page.evaluate(() => document.activeElement.id || document.activeElement.localName);
const links = require('../../original-invitations.json');

for (const [width, height] of [
  [320, 690],
  [390, 844],
  [834, 1112],
  [1440, 910],
]) {
  test('search and keyboard recovery, site filters and orientation at ' + width + 'px', async (t) => {
    const { page: p } = await fixture(t, width, height, { options: { colorScheme: 'light' } });
    await p.goto(app);
    await p.locator('main h1').waitFor();
    await p.keyboard.press('Tab');
    assert.ok(await p.locator('.skip').evaluate((n) => document.activeElement === n));
    await p.keyboard.press('Enter');
    assert.equal(await focused(p), 'content');
    await p.keyboard.press('/');
    const text = p.locator('#find input');
    await text.waitFor();
    assert.equal(await focused(p), 'input');
    await text.fill('no items 3779');
    await p.locator('#find [role=status]').waitFor();
    await text.fill('oxygen pressure');
    await text.press('ArrowDown');
    assert.equal(await focused(p), 'a');
    await p.keyboard.press('Enter');
    await p.locator('[data-answer=ppo2]').waitFor();
    assert.equal(await focused(p), 'h1');
    await text.waitFor({ state: 'detached' });
    const back = p.locator('main .tool-back a');
    await back.focus();
    await p.keyboard.press('/');
    await text.fill('Trinidad');
    await p.keyboard.press('Escape');
    await p.locator('#find[open]').waitFor({ state: 'detached' });
    assert.ok(await back.evaluate((n) => n === document.activeElement));
    if (width < 700) {
      await button(p, 'More').click();
      await p.locator('#menu[open] [data-dest=sites]').click();
    } else await p.locator('[data-dest=sites]:visible').first().click();
    const input = p.getByLabel('Find a dive site');
    await input.fill('Blue Hole');
    assert.equal(await p.locator('main .site-card:visible').count(), 1);
    assert.equal(await p.locator('main .site-card:visible h2').innerText(), 'Blue Hole');
    await p.setViewportSize({ width: height, height: width });
    assert.equal(await input.inputValue(), 'Blue Hole');
    await fits(p);
    await input.fill('training pond 845');
    await button(p, 'Clear filters').click();
    assert.equal(await p.locator('main .site-card:visible').count(), Object.keys(links).length);
    assert.equal(await focused(p), 'input');
    await fits(p);
    await p.goBack();
    await p.locator('[data-answer=ppo2]').waitFor();
    await fits(p);
  });
}
test('public previews have no owner file inputs, unseal path or persisted personal content', async (t) => {
  const { page, calls } = await fixture(t, 390, 844);
  for (const mode of [
    'private',
    'schedule',
    'replay',
    'reference',
    'teach',
    'tools',
    'lab',
    'lab/road',
  ]) {
    await page.goto(app + '#' + mode);
    await page.locator('main[data-path="#' + mode + '"] h1').waitFor();
    assert.equal(await page.locator('#sealed,#unlock-file,input[type=file]').count(), 0);
    assert.equal(await page.evaluate(() => DS.privateMode), false);
    assert.ok(await page.evaluate(() => !DS.vault));
    assert.ok(
      !/ROSTER_PRIVATE_TEST|HISTORY_PRIVATE_TEST|PRIVATE_PROMPT_MARKER/.test(
        await page.locator('body').innerText(),
      ),
    );
  }
  assert.equal(
    calls.filter((v) => /\.key$|\.pdf$|\/private\/|\.jsonl$|\.pnf$|\.json\.gz/i.test(v)).length,
    0,
  );
});
test('the invitation form discards bad text when closed and never follows an unknown origin', async (t) => {
  const { page } = await fixture(t, 390, 844);
  await page.goto(app);
  await button(page, 'Open invitation').click();
  const input = page.locator('#notice input');
  const marker = 'PRIVATE_NEVER_NAVIGATE';
  await input.fill('https://example.invalid/' + marker + '/' + links.trinidad.at(-1));
  await button(page.locator('#notice'), 'Open invitation').click();
  await page
    .locator('#notice [role=alert]')
    .filter({ hasText: /complete invitation/ })
    .waitFor();
  await page.keyboard.press('Escape');
  await input.waitFor({ state: 'detached' });
  assert.equal(page.url(), app);
  assert.ok(
    await page.evaluate((token) => {
      const saved = [
        document.documentElement.outerHTML,
        location.href,
        JSON.stringify(history.state),
        JSON.stringify(localStorage),
        JSON.stringify(sessionStorage),
      ];
      return saved.every((s) => !s.includes(token));
    }, marker),
  );
});
test('search recognizes field abbreviations and accented or subscripted spelling', async (t) => {
  const { page } = await fixture(t, 390, 844);
  await page.goto(app);
  await button(page, 'Search DiveSlate').click();
  for (const [query, href] of [
    ['ppo2', '#tools/ppo2'],
    ['ppO₂', '#tools/ppo2'],
    ['buhlmann', '#lab'],
    ['ZH-L16C', '#lab'],
    ['MOD', '#tools/mod'],
    ['NDL', '#tools/ndl'],
    ['EANx', '#tools/ean'],
    ['RMV', '#tools/sac'],
    ['end', '#tools/narcosis'],
    ['DS360', '#schedule'],
    ['PEG', '#teach'],
    ['bluehole', 'sites/blue-hole/'],
  ]) {
    await page.locator('#find input').fill(query);
    assert.equal(await page.locator('#find a.command').first().getAttribute('href'), href, query);
  }
});

for (const width of [320, 345, 360, 375]) {
  test('touch alone opens search and finds classroom topics on a ' + width + 'px phone', async (t) => {
    const { page } = await fixture(t, width, 740);
    await page.goto(app);
    const search = button(page, 'Search DiveSlate');
    await search.waitFor({ timeout: 2800 });
    const size = await search.boundingBox();
    assert.ok(size.x >= 0 && size.x + size.width <= width + 1);
    await fits(page);
    await search.tap();
    for (const [query, href] of [
      ['ear', '#classroom/ears'],
      ['equalization', '#classroom/ears'],
      ['first stage', '#classroom/regulator'],
      ['gas laws', '#classroom/boyle'],
      ['planning', '#lab'],
      ['higher altitude', '#lab/road'],
    ]) {
      await page.locator('#find input').fill(query);
      const link = page.locator('#find a.command').first();
      assert.equal(await link.count(), 1, query);
      assert.equal(await link.getAttribute('href'), href, query);
    }
    await page.locator('#find a.command').first().tap();
    assert.ok(page.url().endsWith('#lab/road'));
    await page.locator('main[data-view=lab]').waitFor();
    await fits(page);
  });
}
