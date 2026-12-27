// DS-T030/031/033/034. Public projection checks, with synthetic classroom examples.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { app, fixture, renderFrames, fits } = require('./fixture.cjs');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const dist = resolve(__dirname, '../../../dist');
const { files } = JSON.parse(readFileSync(resolve(dist, 'manifest.json')));
const versioned = (name) => name + '?ds=' + files[name].slice(0, 16);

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

const { topics, activities: experiments } = require('./activities.cjs');
for (const width of [390, 1440]) {
  test(
    'all fifteen experiments respond to the keyboard and link to the corresponding lesson at ' + width,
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

test('the Celsius puzzle gives both slider positions in the selected units', async (t) => {
  const { page } = await fixture(t, 320, 740);
  await page.goto(app + '#classroom/temperature');
  const slider = page.getByRole('slider', { name: /Temperature after/ });
  const prompt = () => page.locator('.demo-detail .teaching-note p').innerText();
  const baseline = () => page.locator('.demo-detail .footnote').innerText();
  const values = () => page.locator('.demo-readings strong').allTextContents();
  assert.equal(await slider.inputValue(), '140');
  assert.match(await prompt(), /20 °C \(68 °F\).*40 °C \(104 °F\)/);
  assert.match(await baseline(), /68 °F/);
  await button(page, 'Reset experiment').tap();
  for (const mode of ['US', 'SI', 'US']) {
    await page
      .locator('[data-unit=' + mode + ']')
      .first()
      .click();
    if (mode === 'US') {
      assert.match(await prompt(), /20 °C \(68 °F\).*40 °C \(104 °F\)/);
      assert.match(await baseline(), /68 °F/);
    } else {
      assert.match(await prompt(), /20 °C.*40 °C/);
      assert.doesNotMatch((await prompt()) + (await baseline()), /°F/);
    }
    const [start, finish] = mode === 'US' ? ['68', '104'] : ['20', '40'];
    assert.equal(await slider.inputValue(), start);
    await slider.fill(finish);
    assert.deepEqual(await values(), ['313.15 K', '2.136 L']);
    await button(page, 'Locked piston').tap();
    assert.deepEqual(await values(), ['313.15 K', '1.068 ATA']);
    await button(page, 'Reset experiment').tap();
    assert.deepEqual(await values(), ['293.15 K', '2 L']);
    await fits(page);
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
  await context.route((url) => url.href === app + versioned('assets/demo-buoyancy.webp'), block);
  await context.route((url) => url.href === app + versioned('vendor/three.min.js'), block, { times: 1 });
  await page.goto(app + '#teach/buoyancy');
  await button(page, 'Start lesson').click();
  const lesson = page.locator('dialog.lecture');
  await lesson.getByText('Illustration unavailable', { exact: true }).waitFor();
  assert.ok(await lesson.getByText('What happens to lift?', { exact: true }).isVisible());
  await button(lesson, 'Experiment').click();
  await lesson.getByText('3D view unavailable', { exact: true }).waitFor();
  await button(lesson, 'Try the 3D view again').click();
  await lesson.locator('.model-stage canvas').waitFor();
  for (const file of ['vendor/three.min.js', 'vendor/OrbitControls.js'])
    assert.equal(await page.locator('script[src^="' + file + '"]').getAttribute('src'), versioned(file));
  await fits(page, 'dialog.lecture');
  await button(lesson, 'Back to slide 3').click();
  await button(lesson, 'Next slide').click();
  assert.equal(await lesson.locator('.slide-counter').innerText(), 'Slide 4 of 4');
  assert.ok(blocked >= 2);
  await button(lesson, 'End lesson').click();
});

for (const width of [320, 1366]) {
  test('optics and trim give the same prediction, comparison and reset at ' + width + 'px', async (t) => {
    const { page } = await fixture(t, width, width < 900 ? 844 : 920);
    const click = async (name) => (width === 320 ? button(page, name).tap() : button(page, name).click());
    const result = page.locator('.observation');
    const report = () => result.locator('p').innerText();
    const rack = () => page.locator('.demo-readings .reading strong').allTextContents();
    await page.goto(app + '#classroom');
    await page.locator('[data-unit=SI]').first().click();
    for (const { id, action, word, result: meaning, pin } of topics) {
      await page.keyboard.press('/');
      const query = page.locator('#find input');
      await query.fill(word);
      const link = page.locator('#find a[href="#classroom/' + id + '"]');
      await link.first().click();
      await page.locator('main[data-path="#classroom/' + id + '"]').waitFor();
      const canvas = page.locator('.model-stage canvas');
      await canvas.waitFor();
      await renderFrames(page);
      await fits(page);
      assert.equal(await result.getAttribute('data-revealed'), 'false');
      const first = await report();
      await click(action);
      await result.locator('h2').filter({ hasText: meaning }).waitFor();
      const label = page.locator('.model-stage .part-pin span').filter({ hasText: pin }).first();
      await label.waitFor();
      assert.ok(
        await label.evaluate((text) => {
          const bounds = text.closest('.model-stage').getBoundingClientRect();
          const area = text.getBoundingClientRect();
          return (
            area.left >= bounds.left &&
            area.right <= bounds.right &&
            area.top >= bounds.top &&
            area.bottom <= bounds.bottom
          );
        }),
        id + ' keeps the anchor label in the model',
      );
      await fits(page);
      await canvas.scrollIntoViewIfNeeded();
      const before = await report();
      const values = await rack();
      await renderFrames(page);
      const shot = () => canvas.evaluate((c) => c.toDataURL());
      const view = await shot();
      await canvas.press('ArrowRight');
      await renderFrames(page);
      assert.ok(view !== (await shot()), id + ' rotates');
      assert.equal(await report(), before);
      assert.deepEqual(await rack(), values);
      const note = () => page.locator('.demo-detail .footnote').first().innerText();
      await page.locator('[data-unit=US]').first().click();
      if (id === 'trim') {
        assert.match(await note(), /0\.262 ft/);
        assert.doesNotMatch(await note(), /0\.08 m/);
      }
      await page.locator('[data-unit=SI]').first().click();
      if (id === 'trim') {
        assert.match(await note(), /0\.08 m/);
        assert.doesNotMatch(await note(), /0\.262 ft/);
      }
      assert.equal(await report(), before);
      assert.deepEqual(await rack(), values);
      if (id === 'sky-window') {
        assert.deepEqual(values, ['97.18°', '2.268 m']);
        await click('Horizon');
        assert.match(await report(), /48\.59°/);
        await click('Past the sky edge');
        assert.match(await report(), /reflects completely/);
        await page.getByRole('slider', { name: /Eye depth/ }).press('Home');
        assert.deepEqual(await rack(), ['97.18°', '1.134 m']);
        await click('Overhead');
        assert.match(await report(), /at 0°/);
      } else if (id === 'shell-view') {
        assert.deepEqual(values, ['2.582 m', '4 m']);
        assert.match(before, /41\.81°/);
        await click('Straight down');
        assert.deepEqual(await rack(), ['3 m', '4 m']);
        await click('From the side');
        assert.deepEqual(await rack(), values);
      } else if (id === 'color-path') {
        assert.deepEqual(values, ['3.34%', '56.84%', '91.19%']);
        await click('Near lamp');
        const near = await rack();
        assert.deepEqual(near, ['18.27%', '75.39%', '95.49%']);
        await click('Swap distances');
        assert.deepEqual(await rack(), near);
        await click('Far lamp');
        assert.ok(parseFloat((await rack())[0]) < parseFloat(near[0]));
      } else {
        assert.deepEqual(values, ['14.04°', '0 N']);
        assert.match(before, /1\.961 N·m/);
        await click('Center the weight');
        assert.equal(await result.getAttribute('data-revealed'), 'false');
        await click(action);
        assert.deepEqual(await rack(), ['0°', '0 N']);
        await click('Square end');
        assert.equal(await result.getAttribute('data-revealed'), 'false');
        await click(action);
        assert.deepEqual(await rack(), ['26.57°', '0 N']);
        assert.match(await result.locator('h2').innerText(), /square tips down/);
        await click('Triangle end');
        assert.equal(await result.getAttribute('data-revealed'), 'false');
        await click(action);
        assert.deepEqual(await rack(), ['26.57°', '0 N']);
        assert.match(await result.locator('h2').innerText(), /triangle tips down/);
      }
      await click('Reset experiment');
      assert.equal(await result.getAttribute('data-revealed'), 'false');
      assert.equal(await report(), first);
      await page.goto(app + '#classroom');
      await page.locator('.demo-card').first().waitFor();
    }
  });
}

// The pivot and direction must agree at the smallest available shift.
// Read the projected anchor locations, independent of where the labels fit.
function trimPitch() {
  const pins = [...document.querySelectorAll('dialog.lecture .model-stage .part-pin')];
  const at = (name) => pins.find((n) => n.firstChild.textContent === name);
  const delta = (prop) => parseFloat(at('Triangle').style[prop]) - parseFloat(at('Square').style[prop]);
  return (Math.atan2(delta('top'), delta('left')) * 180) / Math.PI;
}

async function openCarrier(page) {
  await page.goto(app + '#teach/trim');
  await page.locator('[data-unit=SI]').first().click();
  await button(page, 'Start lesson').click();
  const lesson = page.locator('dialog.lecture');
  await button(lesson, 'Experiment').click();
  await lesson.locator('.model-stage canvas').waitFor();
  await lesson.locator('.part-pin span').filter({ hasText: 'Triangle' }).first().waitFor();
  return lesson;
}

test('the smallest rail shift tips the expected end after a class break', async (t) => {
  const { page } = await fixture(t, 390, 844);
  const lesson = await openCarrier(page);
  const control = (name) => button(lesson, name);
  const rail = lesson.getByRole('slider', { name: /Position along/ });
  const angle = async (expected) => {
    await renderFrames(page);
    const pitch = await page.evaluate(trimPitch);
    assert.ok(
      Math.abs(pitch - expected) < 0.03,
      'Expected ' + expected + ' degrees on screen, measured ' + pitch,
    );
  };
  await control('Release the carrier').tap();
  await angle(14.04);
  for (const sign of [-1, 0, 1]) {
    await control('Center the weight').tap();
    if (sign) await rail.press(sign < 0 ? 'ArrowLeft' : 'ArrowRight');
    assert.equal(await rail.inputValue(), String(sign * 0.01));
    assert.equal(await lesson.locator('.reading strong').last().innerText(), sign ? '0.002 m' : '0 m');
    await angle(0);
    await control('Pause class').tap();
    await control('Resume lesson').tap();
    await angle(0);
    await control('Release the carrier').tap();
    await angle(1.43 * sign);
    assert.equal(await lesson.locator('.reading strong').first().innerText(), sign ? '1.43°' : '0°');
    assert.equal(await control('Pause motion').count(), 0);
    await control('Hold level again').tap();
    await angle(0);
  }
  await control('Back to slide 4').tap();
  assert.equal(await lesson.locator('.slide-counter').innerText(), 'Slide 4 of 4');
  await control('End lesson').tap();
});

test('class breaks freeze a moving carrier and preserve a deliberate pause', async (t) => {
  const { page } = await fixture(t, 1366, 920, { options: { reducedMotion: 'no-preference' } });
  const lesson = await openCarrier(page);
  const control = (name) => button(lesson, name);
  const position = () => page.evaluate(trimPitch);
  const takeBreak = async () => {
    await control('Pause class').click();
    await control('Resume lesson').waitFor();
    await renderFrames(page);
    const angle = await position();
    assert.ok(angle > 0 && angle < 26.565, 'Mid turn at ' + angle + ' degrees');
    await page.waitForTimeout(1350);
    assert.equal(await position(), angle);
    await control('Resume lesson').click();
    return angle;
  };
  await control('Triangle end').click();
  await control('Release the carrier').click();
  await control('Pause motion').waitFor();
  await renderFrames(page);
  const moving = await takeBreak();
  await renderFrames(page);
  await control('Pause motion').click();
  await control('Resume motion').waitFor();
  const held = await position();
  assert.ok(held > moving);
  assert.equal(await takeBreak(), held);
  await renderFrames(page);
  assert.equal(await position(), held);
  await control('Resume motion').click();
  await control('Pause motion').waitFor({ state: 'hidden' });
  assert.ok(Math.abs((await position()) - 26.57) < 0.03);
  await control('Back to slide 4').click();
  await control('End lesson').click();
});

test('a missing activity file leaves the discussion slide and older experiments usable', async (t) => {
  const { page, context } = await fixture(t, 320, 760, {
    allowed: (v) => /^Failed to load resource: net::ERR_FAILED/.test(v),
  });
  let failures = 0;
  for (const [pattern, target, slide] of [
    [/\/core\/optics\.js(?:\?|$)/, 'color-path', 3],
    [/\/core\/trim\.js(?:\?|$)/, 'trim', 4],
    [/\/ui\/activities\.js(?:\?|$)/, 'sky-window', 1],
  ]) {
    await context.route(
      pattern,
      (route) => {
        failures++;
        return route.abort('failed');
      },
      { times: 1 },
    );
    await page.goto(app + '?lesson=' + slide + '#classroom/' + target);
    await page.getByRole('heading', { name: 'Experiment unavailable' }).waitFor();
    await page.getByRole('link', { name: 'All experiments', exact: true }).tap();
    await page.locator('a.demo-card[href="#classroom/boyle"]').tap();
    await page.locator('.model-stage canvas').waitFor();
    await page.evaluate((topic) => (location.hash = 'teach/' + topic), target);
    await button(page, 'Start lesson').tap();
    const lesson = page.locator('dialog.lecture');
    await button(lesson, 'Experiment').tap();
    await lesson.getByText('Supplement unavailable', { exact: true }).waitFor();
    await button(lesson, 'Back to slide ' + slide).tap();
    assert.equal(await lesson.locator('.slide-counter').innerText(), 'Slide ' + slide + ' of 4');
    await button(lesson, 'Illustration').tap();
    await lesson.locator('.project-extra .original-slide img').waitFor();
    await button(lesson, 'Back to slide ' + slide).tap();
    await button(lesson, 'End lesson').tap();
  }
  assert.equal(failures, 3);
  await page.goto(app + '#classroom/sky-window');
  await button(page, 'Trace the light').tap();
  await page.locator('.observation h2').filter({ hasText: 'A ray from the sky' }).waitFor();
});

// An experiment starts from a question, in the preview and on the class
// screen. Only the requested illustration or the live reveal discloses it.
test('the slide and preview show a question before showing each answer', async (t) => {
  const { page } = await fixture(t, 320, 568);
  const source = async (locator) => {
    const item = locator.locator('img');
    await item.evaluate((image) => image.decode());
    return [await item.getAttribute('src'), await item.getAttribute('alt')];
  };
  const lesson = page.locator('dialog.lecture');
  for (const [id, description, detail, outcome] of [
    ['boyle', /same volume/, /half as much room/, /1 L at 2 ATA/],
    ['henry', /at the start/, /shorter half-times/, /shorter half-time/],
    ['ears', /balanced/, /middle ear/, /never force/i],
    ['frames', /from above/, /blue deck is below/, /Blue platform B is deeper/],
    ['sky-window', /from the eye/, /circle/, /49° from vertical/],
    ['shell-view', /above the water/, /dashed line/, /above the pearl/],
    ['color-path', /original brightness/, /red triangle/, /red triangle fades most/],
    ['trim', /held level/, /triangle is lower/, /triangle end tips down/],
  ]) {
    await page.goto(app + '#teach/' + id);
    await page.locator('main[data-path="#teach/' + id + '"] .lesson-preview img').waitFor();
    const prompt = await source(page.locator('.lesson-preview'));
    assert.equal(prompt[0], versioned('assets/demo-' + id + '-start.webp'));
    assert.match(prompt[1], description);
    if (id === 'color-path') {
      assert.match(
        await page.locator('.lesson-preview .slide-copy p').innerText(),
        /lamp to target and from target to eye/,
      );
      assert.match(prompt[1], /strips below/);
    }
    await button(page, 'Start lesson').tap();
    const view = lesson.locator('.project-material');
    assert.deepEqual(await source(view), prompt);
    await page.evaluate(() => document.fonts.ready);
    const frame = await lesson.locator('.project-screen').boundingBox();
    const art = await view.locator('img').boundingBox();
    assert.ok(
      art.y >= frame.y && art.y + art.height <= frame.y + frame.height + 1,
      id + ' starting picture is obscured',
    );
    await button(lesson, 'Illustration').tap();
    const answer = await source(lesson.locator('.project-extra'));
    assert.equal(answer[0], versioned('assets/demo-' + id + '.webp'));
    assert.match(answer[1], detail);
    assert.match(await lesson.locator('.project-extra .slide-copy').innerText(), outcome);
    assert.notEqual(answer[1], prompt[1]);
    await lesson.getByRole('button', { name: /^Back to slide/ }).tap();
    assert.deepEqual(await source(view), prompt);
    await button(lesson, 'End lesson').tap();
  }
});
test('an older lesson without picture choices keeps the question and never reveals the answer', async (t) => {
  const { page, context } = await fixture(t, 320, 568);
  const source = readFileSync(resolve(dist, 'core/lessons.js'), 'utf8');
  const earlier = source.replace('samples, cards, predictions,', 'samples, cards,');
  assert.notEqual(earlier, source);
  await context.route(/\/core\/lessons\.js(?:\?|$)/, (route) =>
    route.fulfill({ contentType: 'text/javascript', body: earlier }),
  );
  await page.goto(app + '#teach/boyle');
  const launch = button(page, 'Start lesson');
  await launch.tap();
  const lesson = page.locator('dialog.lecture');
  await lesson.getByText('Illustration unavailable', { exact: true }).waitFor();
  await lesson.getByRole('heading', { name: 'What changes first?' }).waitFor();
  assert.equal(await lesson.locator('img').count(), 0);
  await button(lesson, 'Next slide').tap();
  assert.equal(await lesson.locator('.slide-counter').innerText(), 'Slide 2 of 4');
  await button(lesson, 'End lesson').tap();
  assert.ok(await launch.evaluate((el) => document.activeElement === el));
});

test('a missing scene script leaves usable predictions and no detached unit listeners', async (t) => {
  const { page, context } = await fixture(t, 390, 844, {
    allowed: (v) => /^Failed to load resource: net::ERR_FAILED/.test(v),
  });
  await context.route(/\/ui\/scene\.js(?:\?|$)/, (route) => route.abort('failed'));
  await page.addInitScript(() => {
    const active = new Set();
    for (const method of ['addEventListener', 'removeEventListener']) {
      const event = document[method].bind(document);
      document[method] = (name, fn, ...args) => {
        if (name === 'diveunits') active[method === 'addEventListener' ? 'add' : 'delete'](fn);
        return event(name, fn, ...args);
      };
    }
    window.countUnitListeners = () => active.size;
  });
  await page.goto(app + '#classroom');
  const count = () => page.evaluate(() => window.countUnitListeners());
  const base = await count();
  for (const { id, action, result } of topics) {
    await page.goto(app + '#classroom/' + id);
    await page.getByText('3D view unavailable', { exact: true }).waitFor({ timeout: 3500 });
    await button(page, action).tap();
    await page.locator('.observation h2').filter({ hasText: result }).waitFor();
    assert.equal(await count(), base + 1);
    await page.getByRole('link', { name: 'All experiments', exact: true }).tap();
    await page.locator('main[data-path="#classroom"] .demo-card').first().waitFor();
    assert.equal(await count(), base);
  }
  await page.goto(app + '#teach/trim');
  await button(page, 'Start lesson').tap();
  const lesson = page.locator('dialog.lecture');
  const lessonBase = await count();
  for (let turn = 0; turn < 2; turn++) {
    await button(lesson, 'Experiment').tap();
    await button(lesson, 'Release the carrier').tap();
    await lesson.getByText('The triangle tips down', { exact: true }).waitFor();
    await button(lesson, 'Back to slide 4').tap();
    assert.equal(await count(), lessonBase);
  }
  await button(lesson, 'End lesson').tap();
});

test('a turn to landscape during a lesson keeps motion and camera controls in sight', async (t) => {
  const { page } = await fixture(t, 320, 568, { options: { reducedMotion: 'no-preference' } });
  const lesson = await openCarrier(page);
  await button(lesson, 'Release the carrier').tap();
  await page.setViewportSize({ width: 568, height: 320 });
  async function visible() {
    await renderFrames(page);
    const box = await lesson.locator('.project-screen').boundingBox();
    for (const selector of [
      '.model-stage canvas',
      '.demo-readings',
      '.scene-tools',
      '.stage-transport',
    ]) {
      const area = await lesson.locator(selector).boundingBox();
      assert.ok(
        area &&
          area.height > 30 &&
          area.x >= box.x - 1 &&
          area.y >= box.y - 1 &&
          area.x + area.width <= box.x + box.width + 1 &&
          area.y + area.height <= box.y + box.height + 1,
        selector + ' ' + JSON.stringify(area) + ' in ' + JSON.stringify(box),
      );
    }
  }
  await visible();
  await button(lesson, 'Pause motion').tap();
  await visible();
  await button(lesson, 'Zoom in').tap();
  await button(lesson, 'Reset camera').tap();
  await button(lesson, 'Pause class').tap();
  await button(lesson, 'Resume lesson').tap();
  await button(lesson, 'Resume motion').waitFor();
  await visible();
  await button(lesson, 'Back to slide 4').tap();
  assert.equal(await lesson.locator('.slide-counter').innerText(), 'Slide 4 of 4');
  assert.ok(await button(lesson, 'Experiment').evaluate((n) => n === document.activeElement));
  await button(lesson, 'End lesson').tap();
});
test('one keyboard step either side of the horizon reaches the nearest whole degree', async (t) => {
  const { page } = await fixture(t, 390, 844);
  await page.goto(app + '#classroom/sky-window');
  const sight = page.getByRole('slider', { name: /Look away from vertical/ });
  await button(page, 'Trace the light').tap();
  for (const [key, angle, reading] of [
    ['ArrowRight', '49', 'A reflection from below'],
    ['ArrowLeft', '48', 'A ray from the sky'],
  ]) {
    await button(page, 'Horizon').tap();
    assert.equal(await sight.getAttribute('aria-valuetext'), '48.59°');
    await sight.press(key);
    assert.equal(await sight.inputValue(), angle);
    assert.equal(await page.locator('.observation h2').innerText(), reading);
  }
});

test('a nearby view appears only in the straight-down comparison', async (t) => {
  const { page } = await fixture(t, 320, 740);
  await page.goto(app + '#classroom/shell-view');
  const tag = page.getByText('Nearby view', { exact: true });
  const eye = page.getByText('Eye in air', { exact: true });
  await button(page, 'Straight down').tap();
  assert.equal(await tag.isVisible(), false);
  await button(page, 'Show the crossing').tap();
  await tag.waitFor();
  assert.match(await page.locator('.observation p').innerText(), /different viewpoint/);
  for (const [w, h] of [
    [320, 740],
    [667, 375],
    [375, 667],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    await page.locator('.model-stage canvas').scrollIntoViewIfNeeded();
    await renderFrames(page);
    await fits(page);
    const a = await tag.boundingBox(),
      b = await eye.boundingBox();
    assert.ok(a && b);
    assert.ok(
      a.x >= b.x + b.width || b.x >= a.x + a.width || a.y >= b.y + b.height || b.y >= a.y + a.height,
      'Viewpoint labels overlap',
    );
  }
  await button(page, 'From the side').tap();
  await tag.waitFor({ state: 'hidden' });
  assert.doesNotMatch(await page.locator('.observation p').innerText(), /different viewpoint/);
});

test('the comparison survives a renderer fault and retry without leaving stale feedback', async (t) => {
  const { page } = await fixture(t, 390, 844, { allowed: (v) => /Error creating WebGL context/.test(v) });
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    window.offlineViewer = true;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return window.offlineViewer && type.includes('webgl') ? null : get.call(this, type, ...args);
    };
  });
  await page.goto(app + '#classroom/color-path');
  await page.getByText('3D view unavailable', { exact: true }).waitFor();
  assert.match(
    await page.locator('.observation p').innerText(),
    /red triangle, green square or blue circle/,
  );
  await button(page, 'Near lamp').tap();
  await button(page, 'Show the return').tap();
  const report = () => page.locator('.observation p').innerText();
  const prior = await report();
  assert.match(prior, /18\.27%/);
  await page.evaluate(() => {
    window.offlineViewer = false;
  });
  await button(page, 'Try the 3D view again').tap();
  await page.locator('.model-stage canvas').waitFor();
  assert.equal(await report(), prior);
  await page.locator('.model-stage canvas').evaluate((n) => {
    const gl = n.getContext('webgl2') || n.getContext('webgl');
    gl.getExtension('WEBGL_lose_context').loseContext();
  });
  await page.getByText('3D view unavailable', { exact: true }).waitFor();
  assert.equal(await report(), prior);
  await button(page, 'Try the 3D view again').tap();
  await page.locator('.model-stage canvas').waitFor();
  await button(page, 'Far lamp').tap();
  await page.goto(app + '#classroom/shell-view');
  await page.locator('.observation').waitFor();
  await page.waitForTimeout(360);
  assert.equal(await page.locator('.observation [role=status]').textContent(), '');
  assert.doesNotMatch(await page.locator('main').innerText(), /18\.27%|lamp to target/i);
});
// DS-T004/030. Keep the selected object in view while the teacher changes
// a measurement or reveals an answer on a phone held sideways.
for (const [width, height] of [
  [568, 320],
  [667, 375],
  [844, 390],
]) {
  test('in landscape the experiment stays in sight beside its controls at ' + width, async (t) => {
    const { page } = await fixture(t, width, height);
    const visible = async (id) => {
      await renderFrames(page);
      await fits(page);
      const metrics = await page.evaluate(() => {
        const paint = (selector) => document.querySelector(selector).getBoundingClientRect();
        const canvas = paint('.model-stage canvas');
        const panel = paint('.demo-controls');
        const dock = paint('#dock');
        const bottom = dock.height ? dock.top : innerHeight;
        const visibleHeight = Math.max(0, Math.min(bottom, canvas.bottom) - Math.max(0, canvas.top));
        const commands = [...document.querySelectorAll('.scene-tools button')]
          .map((b) => b.getBoundingClientRect())
          .filter((r) => r.width);
        return {
          visibleHeight,
          height: canvas.height,
          visibleCommands: commands.every((r) => r.bottom <= bottom + 1 && r.top >= -1),
          side: canvas.right <= panel.left,
        };
      });
      assert.ok(
        metrics.side && metrics.visibleHeight >= metrics.height - 1 && metrics.height >= 135,
        id + ' ' + JSON.stringify(metrics),
      );
      assert.ok(metrics.visibleCommands, id + ' ' + JSON.stringify(metrics));
    };
    for (const id of ['sky-window', 'shell-view', 'color-path', 'trim', 'dalton', 'regulator']) {
      await page.goto(app + '#classroom/' + id);
      const block = page.locator('main[data-path="#classroom/' + id + '"]');
      await block.locator('.model-stage canvas').waitFor();
      const slider = block.locator('.demo-controls input[type=range]').first();
      await slider.waitFor();
      await slider.evaluate((n) => n.scrollIntoView({ block: 'center' }));
      await slider.press('ArrowRight');
      await visible(id);
      const newTopic = topics.find((v) => v.id === id);
      if (newTopic) {
        await button(page, newTopic.action).tap();
        await page.locator('.observation[data-revealed=true]').waitFor();
        await visible(id);
      }
      await block.locator('.scene-tools button').last().tap();
    }
    await page.setViewportSize({ width: height, height: width });
    assert.equal(
      await page.locator('#top').evaluate((n) => getComputedStyle(n).transitionDuration),
      '0s',
    );
    await fits(page);
    await renderFrames(page);
    await fits(page);
    assert.equal(await page.locator('.experiment-picker select').inputValue(), 'regulator');
  });
}
