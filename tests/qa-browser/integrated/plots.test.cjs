// DS-T004/006/051/052/071/072. Exercise the actual pointer path, never assign a camera angle directly.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { app, fixture, fits, renderFrames } = require('./fixture.cjs');
const { prepare, tank } = require('./plan.cjs');
const sites = Object.keys(require('../../original-invitations.json'));

async function rotate(page, host, phone, comparison = false) {
  const figure = host.locator('.ds-plot').first();
  const canvas = figure.locator('canvas');
  await canvas.waitFor();
  await canvas.evaluate((n) => n.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await renderFrames(page);
  const labels = await figure.locator('.ds-plot-axes').innerText();
  const reading = comparison ? host.locator('.gas-reading') : figure.locator('.ds-plot-coords');
  const sample = () => reading.innerText();
  const angle = async () =>
    String(await canvas.getAttribute('data-angle'))
      .split(',')
      .map(Number);
  const original = await sample(),
    start = await angle();
  assert.ok(await reading.isVisible(), 'A selected reading is visible');
  assert.match(original, comparison ? /[\d.,]+ (m|ft) · [\d.]+% O₂ · [\d.]+ ATA/ : /X .+Y .+Z /);
  const r = await canvas.boundingBox();
  const x = Math.round(r.x + r.width * 0.36),
    y = Math.round(r.y + r.height * 0.29);
  const dx = Math.round(Math.min(r.width * 0.22, 95)),
    dy = Math.round(Math.min(r.height * 0.25, 64));
  const data = () => canvas.evaluate((node) => node.toDataURL());
  const initial = await data();
  if (phone) {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    await touch('touchStart', [{ x, y }]);
    await touch('touchMove', [{ x: x + 14, y: y + 14 }]);
    await touch('touchMove', [{ x: x + dx, y: y + dy }]);
    await touch('touchEnd', []);
    await cdp.detach();
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 5 });
    await page.mouse.up();
  }
  await renderFrames(page);
  const change = await angle();
  assert.ok(
    Math.abs(change[0] - start[0]) > 0.04 && Math.abs(change[1] - start[1]) > 0.04,
    'Orbit changed in two directions',
  );
  assert.ok(initial !== (await data()), 'The plot was redrawn');
  assert.equal(await sample(), original);
  await canvas.press('Home');
  await renderFrames(page);
  assert.deepEqual(await angle(), start);
  await canvas.press('ArrowUp');
  await renderFrames(page);
  assert.ok((await angle())[1] > start[1]);
  await figure.getByRole('button', { name: 'Restore 3D view' }).click();
  await renderFrames(page);
  assert.deepEqual(await angle(), start);
  assert.equal(await sample(), original);
  assert.equal(await figure.locator('.ds-plot-axes').innerText(), labels);
  await fits(page);
  return original;
}

for (const phone of [true, false]) {
  const size = phone ? [390, 844] : [1440, 930];
  const mode = phone ? 'touch' : 'mouse';
  test(mode + ' · profile, tissue and route axes preserve elapsed time during rotation', async (t) => {
    const { page } = await fixture(t, ...size);
    for (const [route, graph, slider, fields] of [
      ['lab', 'Profile graph', 'Profile time in seconds', ['oxygen', 'gradient', 'ceiling', 'tissues']],
      ['lab/road', 'Road graph', 'Minutes along route', ['margin', 'gf', 'pressure']],
    ]) {
      await page.goto(app + '#' + route);
      const input = page.getByLabel(slider, { exact: true });
      const select = page.getByLabel(graph, { exact: true });
      await input.waitFor();
      const first = await input.inputValue();
      for (const field of fields) {
        await select.selectOption(field);
        const original = await input.getAttribute('aria-valuetext');
        await rotate(page, page.locator('main'), phone);
        assert.equal(await input.inputValue(), first);
        assert.equal(await input.getAttribute('aria-valuetext'), original);
      }
    }
  });
  test(mode + ' · logbook selection and gaps persist across camera and channel changes', async (t) => {
    const { page } = await fixture(t, ...size);
    await page.goto(app + '#replay');
    const channel = page.getByLabel('Third axis', { exact: true });
    const slider = page.getByLabel('Sample time in seconds', { exact: true });
    await slider.waitFor();
    const home = await slider.inputValue();
    const original = await slider.getAttribute('aria-valuetext');
    await rotate(page, page.locator('main'), phone);
    assert.equal(await slider.getAttribute('aria-valuetext'), original);
    assert.equal(await channel.locator('option').count(), 16);
    await channel.selectOption('tank0');
    const point = await rotate(page, page.locator('main'), phone);
    assert.ok(point.includes('Z '));
    assert.equal(await slider.inputValue(), home);
    await slider.press('Home');
    assert.equal(await slider.inputValue(), '0');
    assert.match(await slider.getAttribute('aria-valuetext'), /No reading/);
    assert.match(await page.locator('.ds-plot-coords').innerText(), /No complete reading/);
    await slider.press('ArrowRight');
    assert.equal(await slider.inputValue(), '2');
    await channel.selectOption('tank1');
    await page.getByText('No readings for this channel', { exact: true }).waitFor();
    assert.equal(await page.locator('.ds-plot').count(), 0);
    await channel.selectOption('temperature');
    await page.locator('.ds-plot').waitFor();
    assert.equal(await slider.inputValue(), '2');
    assert.match(await slider.getAttribute('aria-valuetext'), /77 °F/);
    await page.locator('[data-unit=SI]').first().click();
    assert.match(await slider.getAttribute('aria-valuetext'), /25 °C/);
    await fits(page);
  });
  for (const site of sites) {
    test(
      site +
        ' · ' +
        mode +
        ' rotates both the limits and simulated swim charts without advancing playback',
      async (t) => {
        const { page } = await fixture(t, ...size);
        await prepare(page, site);
        await tank(page);
        await rotate(page, page.locator('#plot-bounds'), phone);
        await page.click('#build-swim');
        const clock = page.locator('#replay-time');
        await clock.waitFor();
        const original = await clock.inputValue();
        await rotate(page, page.locator('.replay').first(), phone);
        assert.equal(await clock.inputValue(), original);
      },
    );
  }
}

// Observe the rendered reading dots, then send a real tap or click to a different line.
// This deliberately never reads or changes application state or a chart callback.
async function observeDots(page) {
  await page.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype;
    const arc = proto.arc;
    const fill = proto.fillRect;
    const points = new WeakMap();
    window.drawnDots = (node) => points.get(node) || [];
    proto.fillRect = function (x, y, w, h) {
      if (x === 0 && y === 0 && w > 100 && h > 100) points.set(this.canvas, []);
      return fill.apply(this, arguments);
    };
    proto.arc = function (x, y, r) {
      if (this.canvas.matches('.ds-plot-canvas')) points.get(this.canvas)?.push({ x, y, r });
      return arc.apply(this, arguments);
    };
  });
}
async function otherCurve(page, phone, choice) {
  const canvas = page.locator('.ds-plot-canvas').first();
  await canvas.evaluate((n) => n.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await renderFrames(page);
  const target = await canvas.evaluate((n) => {
    const dots = window.drawnDots(n),
      r = n.getBoundingClientRect();
    const selected = dots.find((d) => d.r === 9);
    if (!selected) return null;
    const distance = (d) => Math.hypot(selected.x - d.x, selected.y - d.y);
    const next = dots
      .filter((d) => d.r === 3 || d.r === 5.5)
      .sort((a, b) => distance(b) - distance(a))[0];
    if (!next || distance(next) < 3) return null;
    return { x: next.x + r.x, y: next.y + r.y };
  });
  assert.ok(target, 'Separate visible series and selected point');
  const before = await choice.inputValue();
  if (phone) await page.touchscreen.tap(target.x, target.y);
  else await page.mouse.click(target.x, target.y);
  await renderFrames(page);
  assert.notEqual(await choice.inputValue(), before, 'The clicked line becomes the selected reading');
}
for (const phone of [true, false]) {
  test(
    (phone ? 'touch' : 'mouse') +
      ' picks other gas curves, tissues and divers while preserving calculator inputs',
    async (t) => {
      const { page } = await fixture(t, phone ? 390 : 1440, phone ? 844 : 930);
      await observeDots(page);
      const label = (name) => page.getByLabel(name, { exact: true });
      for (const id of ['mod', 'ppo2', 'ean']) {
        await page.goto(app + '#tools/' + id);
        const mix = label('Compare oxygen mix');
        await page.locator('[data-answer=' + id + ']').waitFor();
        const from = await page.locator('main [name=depthM]').inputValue();
        const oxygen = await page.locator('main [name=o2]').inputValue();
        const answer = await page.locator('[data-answer]').innerText();
        await rotate(page, page.locator('main'), phone, true);
        await otherCurve(page, phone, mix);
        await mix.selectOption({ label: '50% O₂' });
        await label('Comparison depth').press('End');
        assert.match(await page.locator('.gas-reading').innerText(), /50% O₂.*Above/);
        assert.equal(await page.locator('main [name=o2]').inputValue(), oxygen);
        assert.equal(await page.locator('main [name=depthM]').inputValue(), from);
        assert.equal(await page.locator('[data-answer]').innerText(), answer);
      }
      await page.goto(app + '#lab');
      await label('Profile graph').selectOption('tissues');
      const selected = label('Inspect tissue');
      await otherCurve(page, phone, selected);
      await selected.selectOption('15');
      assert.match(await page.locator('.ds-plot-coords').innerText(), /Z 16$/);
      await label('Profile time in seconds').press('ArrowLeft');
      assert.match(await page.locator('.ds-plot-coords').innerText(), /Z 16$/);
      await label('Profile graph').selectOption('ceiling');
      assert.equal(await selected.isVisible(), false);
      await page.goto(app + '#lab/road');
      const person = label('Inspect diver');
      await person.waitFor();
      await otherCurve(page, phone, person);
      assert.ok(
        (await page.locator('.ds-plot-coords').innerText()).endsWith(
          'Z ' + (1 + Number(await person.inputValue())),
        ),
      );
    },
  );
}
for (const phone of [true, false]) {
  test(
    (phone ? 'touch' : 'mouse') +
      ' distinguishes the dashed model GF from the peak tissue GF at the same profile time',
    async (t) => {
      const { page } = await fixture(t, phone ? 390 : 1440, phone ? 844 : 930);
      await observeDots(page);
      await page.goto(app + '#lab');
      await page.getByLabel('Profile graph').selectOption('gradient');
      const seconds = page.getByLabel('Profile time in seconds');
      const time = await seconds.inputValue();
      const choice = page.getByLabel('Inspect gradient factor', { exact: true });
      const marker = page.locator('.ds-plot-coords');
      await otherCurve(page, phone, choice);
      assert.equal(await choice.inputValue(), '1');
      assert.equal(await seconds.inputValue(), time);
      assert.match(await marker.innerText(), /Model GF/);
      // Turning for a direct ascent follows the level segment at the same instant.
      const phase = await seconds.getAttribute('aria-valuetext');
      await seconds.press('ArrowLeft');
      assert.equal(await seconds.inputValue(), time);
      assert.notEqual(await seconds.getAttribute('aria-valuetext'), phase);
      await seconds.press('PageDown');
      assert.notEqual(await seconds.inputValue(), time);
      assert.match(await marker.innerText(), /Model GF/);
      await otherCurve(page, phone, choice);
      assert.equal(await choice.inputValue(), '0');
      assert.match(await marker.innerText(), /Peak tissue GF/);
    },
  );
}
