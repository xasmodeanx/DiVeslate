// DS-T030/031/033/034. Public projection checks, with synthetic classroom examples.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { app, fixture, renderFrames, fits } = require('./fixture.cjs');
const button = (page, name) => page.getByRole('button', { name, exact: true });

test('a stale public teaching link explains the gap and returns to the chooser', async (t) => {
  const { page } = await fixture(t, 320, 740);
  await page.goto(app + '#teach/missing');
  await page.getByRole('heading', { name: 'Experiment unavailable' }).waitFor();
  assert.equal(await page.locator('.lesson-preview').count(), 0);
  await fits(page);
  await page.getByRole('link', { name: 'Choose a lesson', exact: true }).tap();
  await page.locator('.lesson-preview .original-slide').waitFor();
  const launch = button(page, 'Start lesson');
  await launch.tap();
  const dialog = page.locator('dialog.lecture');
  await button(dialog, 'End lesson').tap();
  assert.equal(await dialog.count(), 0);
  assert.ok(await launch.evaluate((e) => document.activeElement === e));
  await page.goto(app + '#classroom/regulator');
  const source = page.locator('main a[href^="https://dan.org/"]');
  await source.waitFor();
  assert.equal(await source.getAttribute('rel'), 'noopener noreferrer');
  assert.equal(await source.getAttribute('target'), '_blank');
});

test('pausing class freezes each phase of a running demonstration', async (t) => {
  const { page } = await fixture(t, 390, 790);
  await page.goto(app + '#teach/regulator');
  await button(page, 'Start lesson').click();
  const lesson = page.locator('dialog.lecture');
  await button(lesson, 'Experiment').click();
  const cue = lesson.locator('.breath-cue');
  await button(lesson, 'Play one breath').click();
  await cue.locator('..').scrollIntoViewIfNeeded();
  for (const phase of ['inhale', 'exhale']) {
    await lesson.locator('.breath-cue[data-phase="' + phase + '"]').waitFor();
    await button(lesson, 'Pause class').click();
    await button(lesson, 'Resume lesson').waitFor();
    await renderFrames(page);
    const position = () => lesson.locator('.model-stage canvas').evaluate((node) => node.toDataURL());
    const before = await position();
    assert.equal(await cue.getAttribute('data-phase'), phase);
    // Leave enough real time to pass the phase boundary without a working pause.
    await page.waitForTimeout(4050);
    assert.equal(await cue.getAttribute('data-phase'), phase);
    assert.ok(before === (await position()), 'The mechanism moved behind the curtain');
    await page.keyboard.press('Escape');
    await button(lesson, 'Resume lesson').waitFor({ state: 'hidden' });
    assert.equal(await cue.getAttribute('data-phase'), phase);
  }
  await button(lesson, 'Play one breath').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await button(lesson, 'Experiment').evaluate((n) => n === document.activeElement), true);
  await page.keyboard.press('Escape');
  assert.equal(await lesson.count(), 0);
});

const experiments = [
  'regulator',
  'boyle',
  'buoyancy',
  'henry',
  'dalton',
  'temperature',
  'ears',
  'frames',
  'lane',
  'basin',
  'depth-band',
];
for (const width of [390, 1440]) {
  test(
    'all eleven experiments respond to the keyboard and link to the corresponding lesson at ' + width,
    async (t) => {
      const { page } = await fixture(t, width, 840);
      for (const mode of experiments) {
        await page.goto(app + '#classroom/' + mode);
        await page.locator('.demo-pad').first().waitFor();
        await page.locator('.model-stage canvas').waitFor();
        await fits(page);
        for (const range of await page.locator('.demo-range input').all()) {
          await range.press('End');
          const [end, accessible] = await range.evaluate((e) => [
            e.value,
            e.getAttribute('aria-valuetext'),
          ]);
          await range.press('Home');
          const start = await range.inputValue();
          await range.press('ArrowRight');
          const next = await range.inputValue();
          assert.ok(Number(end) > Number(start), mode);
          assert.notEqual(start, next, mode);
          assert.ok(
            Math.abs(Number(end) - parseFloat(accessible.replaceAll(',', ''))) < 0.002,
            mode + ' ' + accessible,
          );
        }
        await page.locator('main a[href="#teach/' + mode + '"]').click();
        await page.locator('.lesson-prefs').waitFor();
        assert.equal(
          await page.getByLabel('Experiment for this slide', { exact: true }).inputValue(),
          mode,
        );
        await fits(page);
      }
    },
  );
}

test('exploding and reassembling both stages keeps parts and breathing controls in sync', async (t) => {
  const { page } = await fixture(t, 1280, 875);
  await page.goto(app + '#classroom/regulator');
  const canvas = page.locator('.model-stage canvas');
  await canvas.waitFor();
  const choose = page.getByLabel('Inspect a regulator part');
  const pressed = (name) => button(page, name).getAttribute('aria-pressed');
  for (const [stage, part, named, inspect] of [
    ['First', 'piston', 'seat', 'High-pressure seat'],
    ['Second', 'diaphragm', 'exhaust', 'Exhaust valve'],
  ]) {
    await button(page, stage + ' stage').click();
    assert.equal(await choose.inputValue(), part);
    assert.equal(await pressed('Cutaway'), 'true');
    await button(page, 'Explode view').click();
    assert.equal(await page.getByRole('slider', { name: /Separate the parts/ }).inputValue(), '100');
    for (const action of ['Play one breath', 'Inhale', 'Exterior'])
      assert.equal(await button(page, action).isDisabled(), true);
    await choose.selectOption(named);
    assert.equal(await page.locator('.component-info h3').innerText(), inspect);
    await button(page, 'Reassemble').click();
    const gap = page.getByRole('slider', { name: /Separate the parts/ });
    assert.equal(await gap.inputValue(), '0');
    for (const percent of [1, 2, 5, 6, 100]) {
      await gap.fill(String(percent));
      await button(page, 'Reassemble').click();
      assert.equal(await gap.inputValue(), '0');
      assert.equal(await button(page, 'Play one breath').isEnabled(), true);
    }
    await button(page, 'Inhale').click();
    assert.equal(await page.locator('.breath-cue').getAttribute('data-phase'), 'inhale');
    await button(page, 'Exhale').click();
    assert.equal(await page.locator('.breath-cue').getAttribute('data-phase'), 'exhale');
  }
  await button(page, 'Reset').click();
  assert.equal(await pressed('Both stages'), 'true');
  assert.equal(await pressed('Rest'), 'true');
  assert.equal(await pressed('Exterior'), 'true');
  assert.equal(await choose.inputValue(), 'hose');
  await canvas.scrollIntoViewIfNeeded();
  await renderFrames(page);
  const shot = () => canvas.evaluate((c) => c.toDataURL());
  const before = await shot();
  await canvas.press('ArrowRight');
  await renderFrames(page);
  assert.ok(before !== (await shot()), 'The camera did not turn');
  await button(page, 'Zoom in').click();
  await button(page, 'Reset camera').click();
  await renderFrames(page);
  assert.ok(before === (await shot()), 'Camera did not return to its original framing');
});

test('spoken and visible depth and oxygen readings keep the same side of the comparison line', async (t) => {
  const { page } = await fixture(t, 390, 844);
  await page.goto(app + '#classroom/dalton');
  const slider = page.getByRole('slider', { name: /^Depth/ });
  const mix = page.getByRole('slider', { name: /Oxygen in the mix/ });
  const units = async (unit) =>
    page
      .locator('[data-unit=' + unit + ']')
      .first()
      .click();
  for (const [metres, feet, oxygen, threshold, expected] of [
    [21.25, 69.72, 45, '1.4 ATA', '1.399 ATA'],
    [21.75, 71.36, 38, '1.2 ATA', '1.1999 ATA'],
  ]) {
    await units('SI');
    await mix.fill(String(oxygen));
    await button(page, threshold).click();
    await slider.fill(String(metres - 0.25));
    await slider.press('ArrowRight');
    for (const [unit, number, symbol] of [
      ['SI', metres, 'm'],
      ['US', feet, 'ft'],
    ]) {
      await units(unit);
      const value = number + ' ' + symbol;
      assert.equal(await slider.inputValue(), String(number));
      assert.equal(await slider.getAttribute('aria-valuetext'), value);
      assert.equal(await slider.locator('..').locator('output').innerText(), value);
      assert.equal(await page.locator('.reading strong').first().innerText(), expected);
      assert.equal(await page.locator('.detail-grid .stat strong').first().innerText(), expected);
      assert.ok((await page.locator('.math-rule').innerText()).endsWith(expected));
      assert.ok(
        (await page.locator('.result-copy').first().innerText()).startsWith('Below the ' + threshold),
      );
      await fits(page);
    }
    await slider.press('ArrowRight');
    assert.match(await page.locator('.result-copy').first().innerText(), /^Above/);
  }
});

test('the initial washout reading starts at zero', async (t) => {
  const { page } = await fixture(t, 390, 844);
  await page.goto(app + '#classroom/henry');
  await button(page, 'Washout').click();
  await button(page, 'Start').click();
  assert.equal(await page.locator('.reading strong').last().innerText(), '0%');
});

test('the selected front cover stays visible through reassembly and gives way to the diaphragm in cutaway', async (t) => {
  const { page } = await fixture(t, 1280, 875);
  await page.goto(app + '#classroom/regulator');
  const choose = page.getByLabel('Inspect a regulator part');
  const gap = page.getByRole('slider', { name: /Separate the parts/ });
  const pin = (name) => page.locator('.model-stage .part-pin span').filter({ hasText: name });
  const name = 'Front cover & purge';
  await button(page, 'Second stage').click();
  await button(page, 'Explode view').click();
  await choose.selectOption('cover');
  for (const amount of [8, 2, 0]) {
    await gap.fill(String(amount));
    await renderFrames(page);
    assert.equal(await page.locator('.component-info h3').innerText(), name);
    await pin(name).waitFor({ state: 'visible', timeout: 3000 });
    assert.equal(
      await pin(name).evaluate((tag) => tag.parentElement.hidden),
      false,
      'lost cover at ' + amount + '%',
    );
  }
  assert.equal(await button(page, 'Exterior').getAttribute('aria-pressed'), 'true');
  await button(page, 'Explode view').click();
  await button(page, 'Reassemble').click();
  assert.equal(await button(page, 'Exterior').getAttribute('aria-pressed'), 'true');
  await button(page, 'Cutaway').click();
  await renderFrames(page);
  assert.equal(await choose.inputValue(), 'diaphragm');
  assert.equal(await page.locator('.component-info h3').innerText(), 'Diaphragm');
  await pin('Diaphragm').waitFor({ state: 'visible', timeout: 3000 });
  assert.ok(!(await pin(name).isVisible()));
});

test('a phone swipe, rotation and illustration interruption retain the correct slide', async (t) => {
  const { page, context } = await fixture(t, 390, 844);
  await page.goto(app + '#teach/boyle');
  await button(page, 'Start lesson').tap();
  const lesson = page.locator('dialog.lecture');
  const progress = lesson.locator('.slide-counter');
  assert.equal(await progress.innerText(), 'Slide 1 of 4');
  const material = await lesson.locator('.project-material').boundingBox();
  const cdp = await context.newCDPSession(page);
  const touch = (type, x) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x, y: material.y + 70 }] : [] });
  await touch('touchStart', 290);
  await touch('touchMove', 260);
  await touch('touchMove', 102);
  await touch('touchEnd');
  await cdp.detach();
  assert.equal(await progress.innerText(), 'Slide 2 of 4');
  await page.setViewportSize({ width: 844, height: 390 });
  await fits(page, 'dialog.lecture');
  await button(lesson, 'Next slide').tap();
  await lesson.getByLabel('Illustration or experiment').selectOption('regulator');
  await button(lesson, 'Illustration').tap();
  await lesson.locator('.project-extra img').waitFor();
  await button(lesson, 'Pause class').tap();
  await page.keyboard.press('ArrowRight');
  await button(lesson, 'Resume lesson').tap();
  await button(lesson, 'Back to slide 3').tap();
  assert.equal(await progress.innerText(), 'Slide 3 of 4');
  assert.equal(await lesson.getByLabel('Illustration or experiment').inputValue(), 'regulator');
  assert.equal(await button(lesson, 'Illustration').evaluate((e) => e === document.activeElement), true);
  await page.keyboard.press('End');
  assert.equal(await progress.innerText(), 'Slide 4 of 4');
  await page.keyboard.press('Home');
  assert.equal(await progress.innerText(), 'Slide 1 of 4');
  await page.keyboard.press('PageDown');
  assert.equal(await progress.innerText(), 'Slide 2 of 4');
  await button(lesson, 'End lesson').tap();
  assert.equal(await lesson.count(), 0);
  assert.equal(await button(page, 'Start lesson').evaluate((el) => el === document.activeElement), true);
});

test('missing illustration and renderer keep the slide usable and allow a retry', async (t) => {
  const { page, context } = await fixture(t, 320, 760, {
    allowed: (message) => /^Failed to load resource: net::ERR_FAILED/.test(message),
  });
  let blocked = 0;
  const block = (route) => {
    blocked++;
    return route.abort('failed');
  };
  await context.route('**/demo-buoyancy.webp', block);
  await context.route('**/vendor/three.min.js', block, { times: 1 });
  await page.goto(app + '#teach/buoyancy');
  await button(page, 'Start lesson').click();
  const lesson = page.locator('dialog.lecture');
  await lesson.getByText('Illustration unavailable', { exact: true }).waitFor();
  assert.ok(await lesson.getByText('What happens to lift?', { exact: true }).isVisible());
  await button(lesson, 'Experiment').click();
  await lesson.getByText('3D view unavailable', { exact: true }).waitFor();
  await button(lesson, 'Try the 3D view again').click();
  await lesson.locator('.model-stage canvas').waitFor();
  await fits(page, 'dialog.lecture');
  await button(lesson, 'Back to slide 3').click();
  await button(lesson, 'Next slide').click();
  assert.equal(await lesson.locator('.slide-counter').innerText(), 'Slide 4 of 4');
  assert.ok(blocked >= 2);
  await button(lesson, 'End lesson').click();
});
