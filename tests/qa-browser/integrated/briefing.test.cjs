// DS-T015. Only the distributed site entry points and invented outings.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { guide, fixture, fits, renderFrames } = require('./fixture.cjs');
const { prepare, tank, fromOriginal } = require('./plan.cjs');

const names = { trinidad: 'Trinidad Lake', juniper: 'Juniper Breaks', 'blue-hole': 'Blue Hole' };
const sites = Object.keys(names);
const briefing = '[data-tab=brief]';
const body = '#cards article';
const speaker = '#cue-lines .script-say';
const steps = async (p) => p.textContent('#cue-step');
const heading = async (p) => p.innerText('#cue-heading');
async function example(p, site) {
  await p.goto(guide(site));
  await p.click('#start-plan');
  await p.click(briefing);
  await p.click('#pre-dive');
}
async function read(p) {
  for (let pages = 0; pages < 30; pages++) {
    if (await p.isVisible('#cue-next')) return;
    assert.equal(await p.isVisible('#cue-more'), true);
    const before = await p.locator(body).evaluate((n) => n.scrollTop);
    await p.click('#cue-more');
    assert.ok((await p.locator(body).evaluate((n) => n.scrollTop)) > before);
  }
  assert.fail('The rest of this card was unreachable');
}

async function advance(p) {
  await read(p);
  assert.equal(await p.innerText('#cue-next'), 'Next');
  await p.click('#cue-next');
}

async function present(p) {
  const result = [];
  for (let i = 1; i < 24; i++) {
    assert.match(await steps(p), new RegExp(' · ' + i + ' of '));
    const title = await heading(p);
    assert.ok(title);
    await fits(p, body);
    assert.equal(
      await p.locator('#cue-heading').getAttribute('aria-describedby'),
      'cue-source cue-step cue-role',
    );
    const spoken = await p
      .locator(speaker)
      .evaluateAll((lines) => lines.map((e) => e.lastChild.textContent).join(' '));
    const full = await p.innerText('#cue-lines');
    result.push({ title, spoken, full });
    await read(p);
    const finish = (await p.innerText('#cue-next')) === 'Finish';
    await p.click('#cue-next');
    if (finish) {
      assert.equal(await p.locator('#cards').isVisible(), false);
      assert.equal(await p.locator('#cue-lines').textContent(), '');
      return result;
    }
    assert.equal(await p.evaluate(() => document.activeElement.id), 'cue-heading');
  }
  assert.fail('Missing Finish');
}

for (const site of sites) {
  test(site + ' · speaking an untimed example keeps limits proposed and the turn open', async (t) => {
    const { page: p } = await fixture(t, 375, 720);
    await example(p, site);
    assert.equal(await p.textContent('#cue-source'), names[site] + ' · Example dive');
    const before = await present(p);
    const spoken = before.map((c) => c.spoken).join(' ');
    const all = before.map((c) => c.full).join(' ');
    assert.match(spoken, /practice with an example/);
    assert.match(spoken, /agree on a time/);
    assert.match(spoken, /first diver reaches turn pressure/);
    assert.match(spoken, /call the dive earlier/);
    assert.match(spoken, /3000 psi.*1500 psi.*500 psi/);
    assert.doesNotMatch(
      all,
      /undefined|NaN|3 points|score|evaluation|turn (by|at) \d+(?:[:.]\d+)? (?:min|seconds?|elapsed)|10 min|scheduled stop/i,
    );
    if (site === 'blue-hole') {
      assert.match(spoken, /cave is closed/i);
      assert.match(spoken, /10 ft/);
    } else {
      assert.match(spoken, /flag/);
      assert.match(spoken, /how much light/i);
      assert.match(spoken, site === 'juniper' ? /east wall/i : /tree.*illustration/i);
    }
    await p.click('#post-dive');
    const after = await present(p);
    assert.match(after[0].full, /missing/);
    assert.match(after.map((c) => c.full).join(' '), /actual depth/);
    assert.doesNotMatch(after.map((c) => c.spoken).join(' '), /psi|maximum depth|saw the/);
    await p.click('#pre-dive');
    assert.match(await steps(p), /^Pre-Dive · 1 of/);
  });

  test(
    site + ' · a timed organizer proposal names the elapsed turn and clears saved places when edited',
    async (t) => {
      const { page: p } = await fixture(t, 1250, 875);
      await prepare(p, site);
      await tank(p);
      await p.locator('#divers input[placeholder="Me"]').first().fill('EXCLUDEDTEAM');
      await p.click('#build-swim');
      const minutes = async (i) => Number(await p.inputValue('#leg-' + i));
      const first = await minutes(1);
      await p.fill('#leg-1', (first + 0.2).toFixed(1));
      const atSeconds = Math.round((first + 0.2 + (await minutes(0)) + (await minutes(2))) * 60);
      const mm = Math.floor(atSeconds / 60),
        ss = atSeconds % 60;
      const expected = mm + ':' + String(ss).padStart(2, '0');
      await p.click('#apply-swim');
      await p.locator('#draft-swim').waitFor();
      await p.click('#step-next');
      await p.click(briefing);
      assert.ok(
        (await p.textContent('#brief-source')).startsWith(
          names[site] + ' · Organizer proposal · Sep 14, 2027',
        ),
      );
      await p.click('#pre-dive');
      assert.match(await p.innerText('#cue-source'), /Organizer proposal/);
      const cards = await present(p);
      const route = cards.find((c) => c.title === 'Follow the clock');
      assert.ok(route, 'No timed route');
      assert.match(
        route.spoken,
        new RegExp(mm + ' minutes and ' + ss + ' seconds after we start descending'),
      );
      assert.ok(route.full.includes('return starts at ' + expected));
      assert.ok(route.full.includes(expected + ' · '));
      assert.ok(cards.at(-1).full.includes('Turn at ' + expected + ' elapsed'));
      assert.doesNotMatch(cards.map((c) => c.full).join(' '), /EXCLUDEDTEAM|undefined|NaN/);
      for (const phase of ['pre', 'post']) {
        await p.click('#' + phase + '-dive');
        await advance(p);
        await p.click('#end-cards');
      }
      await p.click('[data-tab=plan]');
      await p.click('#step-back');
      await p.fill('#reserve', '550');
      await p.click('#step-next');
      await p.click(briefing);
      for (const phase of ['pre', 'post']) {
        await p.click('#' + phase + '-dive');
        assert.match(await steps(p), / · 1 of/);
        await p.click('#end-cards');
      }
    },
  );
}

/** Identify a text position in the visible card, then find that position again after reflow. */
async function word(p, saved) {
  return p.locator(body).evaluate((article, prior) => {
    const top = article.getBoundingClientRect().top,
      bottom = article.getBoundingClientRect().bottom;
    const walk = document.createTreeWalker(document.getElementById('cue-lines'), NodeFilter.SHOW_TEXT);
    let item = 0;
    for (let n = walk.nextNode(); n; n = walk.nextNode(), item++) {
      if (prior && prior.item !== item) continue;
      for (const match of n.data.matchAll(/\S+/g)) {
        if (prior && prior.pos !== match.index) continue;
        const char = document.createRange();
        char.setStart(n, match.index);
        char.setEnd(n, match.index + 1);
        const box = char.getBoundingClientRect();
        if (box.top >= top - 1 && box.bottom <= bottom + 1)
          return { item, pos: match.index, token: match[0] };
      }
    }
    return null;
  }, saved);
}

test('rotation, large text, Escape and closing the other phase preserve the visible word', async (t) => {
  const { page: p } = await fixture(t, 320, 520);
  await example(p, 'trinidad');
  await advance(p);
  await advance(p);
  assert.equal(await heading(p), 'Boats and the shoreline');
  await p.click('#size-cards');
  await p.click('#cue-more');
  assert.ok(await p.locator(body).evaluate((n) => n.scrollTop > 0));
  await renderFrames(p);
  const place = await word(p);
  assert.ok(place);
  const before = await steps(p);
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'pre-dive');
  await p.click('#post-dive');
  await advance(p);
  const post = await steps(p);
  await p.click('#end-cards');
  await p.setViewportSize({ width: 704, height: 320 });
  await p.click('#pre-dive');
  await renderFrames(p);
  assert.equal(await steps(p), before);
  assert.deepEqual(await word(p, place), place);
  assert.ok(await p.locator(body).evaluate((node) => node === document.activeElement));
  await p.click('#size-cards');
  await renderFrames(p);
  assert.deepEqual(await word(p, place), place);
  await fits(p, '#cards');
  await p.click('#end-cards');
  await p.click('#post-dive');
  assert.equal(await steps(p), post);
  await read(p);
  await p.click('#cue-next');
  await read(p);
  await p.click('#cue-next');
  await p.click('#post-dive');
  assert.match(await steps(p), /Post-Dive · 1 of/);
  await p.click('#end-cards');
  await p.click('#pre-dive');
  assert.equal(await steps(p), before);
  await p.click('#cue-back');
  assert.match(await steps(p), /Pre-Dive · 2 of/);
});

for (const site of sites) {
  test(
    site + ' · guests stay out of the cards and received proposals respect organizer review',
    async (t) => {
      const { page: p } = await fixture(t);
      await p.goto(guide(site) + fromOriginal(site));
      await p.click('#visit');
      assert.equal(await p.isVisible(briefing), false);
      assert.equal(await p.textContent('#cue-lines'), '');
      await p.click('#settings summary');
      await p.click('#pro');
      await p.click(briefing);
      if (site !== 'blue-hole') {
        assert.equal(await p.isVisible('#pre-dive'), false);
        assert.equal(await p.isVisible('#cards'), false);
        assert.ok(await p.isVisible('#plan'));
        return;
      }
      await p.click('#pre-dive');
      assert.match(await p.innerText('#cue-source'), /Blue Hole · Received proposal/);
      const cards = await present(p);
      const clock = cards.find((c) => c.title === 'Follow the clock');
      assert.match(clock.spoken, /8 minutes and 30 seconds after we start descending/);
      assert.doesNotMatch(clock.spoken, /10 minutes/);
      assert.match(clock.spoken, /at 15 ft for 3 min/);
      const limits = cards.find((c) => c.title === 'Depth, time and mix');
      assert.match(limits.spoken, /maximum depth is 30 ft/);
      assert.match(limits.full, /Written depth · 9.144 m \(≈ 30 ft\)/);
      assert.match(cards.at(-1).full, /8:30 elapsed/);
      await p.click('#pre-dive');
      await advance(p);
      await p.click('#end-cards');
      await p.goto(guide(site) + require('../../original-invitations.json')[site][0]);
      await p.locator('#arrival:visible').waitFor();
      assert.equal(await p.textContent('#cue-lines'), '');
      assert.equal(await p.textContent('#cue-source'), '');
      assert.equal(await p.textContent('#brief-source'), '');
    },
  );
}

for (const [site, path] of [
  ['juniper', 'src/briefing.js'],
  ['juniper', 'src/presenter.js'],
  ['trinidad', 'src/briefing-lake.js'],
  ['trinidad', 'src/presenter.js'],
  ['blue-hole', 'src/briefing.js'],
  ['blue-hole', 'explore/presenter.js'],
]) {
  test(site + ' · absent ' + path + ' leaves an editable plan', async (t) => {
    const { page: p } = await fixture(t, 390, 844, {
      allowed: (message) => /^Failed to load resource: net::ERR_FAILED/.test(message),
    });
    await p.route('**/' + path + '*', (route) => route.abort('failed'));
    await p.goto(guide(site));
    await p.click('#start-plan');
    await p.click(briefing);
    assert.equal(await p.isVisible('#cards'), false);
    assert.match(await p.textContent('#editor-error'), /Briefing cards could not load/);
    await p.click('#step-next');
    await p.fill('#date', '2027-09-14');
    await p.fill('#meet', 'Different dock');
    assert.equal(await p.inputValue('#meet'), 'Different dock');
  });
}

test('a narrow received schedule retains both the passage and the guide’s role after rotation', async (t) => {
  const { page: p } = await fixture(t, 320, 568);
  await p.goto(guide('blue-hole') + fromOriginal('blue-hole'));
  for (const target of ['#visit', '#settings summary', '#pro', briefing, '#pre-dive', '#size-cards'])
    await p.click(target);
  for (let i = 1; i < 5; i++) await advance(p);
  assert.equal(await heading(p), 'Follow the clock');
  for (let i = 0; i < 3; i++) await p.click('#cue-more');
  const anchor = await word(p);
  assert.ok(anchor);
  await p.keyboard.press('Escape');
  await p.setViewportSize({ width: 640, height: 320 });
  await p.click('#pre-dive');
  await renderFrames(p);
  assert.deepEqual(await word(p, anchor), anchor);
  assert.equal(await p.textContent('#cue-role'), 'For you');
  assert.equal(await steps(p), 'Pre-Dive · 5 of 9');
  for (const id of ['cue-role', 'cue-step', 'cue-source']) {
    assert.ok(
      await p.locator('#' + id).evaluate((n) => {
        const rect = n.getBoundingClientRect();
        return (
          n.clientHeight > 0 &&
          n.scrollHeight <= n.clientHeight + 1 &&
          rect.top >= 0 &&
          rect.bottom <= innerHeight &&
          rect.width > 0
        );
      }),
      id,
    );
  }
  await p.click('#cue-next');
  assert.equal(await p.textContent('#cue-role'), '');
  assert.equal(await heading(p), 'When do we turn?');
});

test('the written swim stays decimal and the guide says elapsed minutes and seconds', async (t) => {
  const { page: p } = await fixture(t, 1250, 860);
  await prepare(p, 'blue-hole');
  await tank(p);
  await p.click('#build-swim');
  await p.fill('#leg-1', '4.4');
  await p.fill('#leg-5', '3.5');
  await p.click('#apply-swim');
  await p.locator('#draft-swim').waitFor();
  await p.click('#step-next');
  await p.click(briefing);
  await p.click('#pre-dive');
  const cards = await present(p);
  const spoken = cards.map((c) => c.spoken).join(' ');
  assert.match(spoken, /Total time is 20 minutes and 54 seconds/);
  assert.match(spoken, /start back 8 minutes and 54 seconds/);
  assert.match(spoken, /at 15 ft for 3 minutes and 30 seconds/);
  const clock = cards.find((c) => c.title === 'Follow the clock');
  assert.match(clock.full, /15 ft for 3.5 min/);
  assert.match(clock.full, /20:54 · Surface/);
  assert.match(cards.at(-1).full, /20.9 min/);
});

for (const site of ['juniper', 'trinidad']) {
  test(site + ' · loss of the timing module leaves untimed example briefings available', async (t) => {
    const { page: p } = await fixture(t, 390, 844, {
      allowed: (m) => /^Failed to load resource: net::ERR_FAILED/.test(m),
    });
    await p.route('**/src/itinerary.js*', (route) => route.abort('failed'));
    await example(p, site);
    assert.equal(await heading(p), 'Find your buddy');
    await p.click('#end-cards');
    await p.goto(guide(site) + fromOriginal(site));
    await p.locator('#link-error:visible').waitFor();
    assert.equal(await p.isVisible('#arrival'), false);
    assert.equal(await p.textContent('#cue-lines'), '');
  });
}

test('an older presenter cannot open an unlabeled deck and the current editor still works', async (t) => {
  const { page: p } = await fixture(t);
  await p.route('**/src/presenter.js*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/javascript',
      body: "function createPresenter(){return {open(){throw Error('Unexpected legacy presentation')},reset(){}}}",
    }),
  );
  await p.goto(guide('juniper'));
  await p.click('#start-plan');
  await p.click(briefing);
  assert.match(await p.innerText('#editor-error'), /Briefing cards could not load/);
  await p.click('#step-next');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'date');
});
