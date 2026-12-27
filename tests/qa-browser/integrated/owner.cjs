// DS-T002/003/032/033/034/040/041/080/081. Run via tests/owner_browser.py only.
// All content comes from that disposable synthetic workspace, never from personal files.
'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { basename, dirname, resolve, join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { fixture, fits, renderFrames } = require('./fixture.cjs');

const root = resolve(process.env.DIVESLATE_SYNTHETIC || '');
assert.ok(/^diveslate-browser-[\w-]+$/.test(basename(dirname(root))) && basename(root) === 'projection');
const uri = pathToFileURL(join(root, 'DiveSlate.html')).href;
const key = join(root, 'DiveSlate.key');
const button = (p, name) => p.getByRole('button', { name, exact: true });
const label = (p, name) => p.getByLabel(name, { exact: true });
const alive = (p) => p.locator('body:not(.locked) main').waitFor();
async function open(p, page) {
  await p.goto(uri + '#' + page);
  await p.locator('#unlock-file').setInputFiles(key);
  await alive(p);
}
async function sealed(p) {
  await p.locator('body.locked .lock-box').waitFor();
  assert.ok(await p.evaluate(() => DS.vault === null));
  assert.ok(
    await p.evaluate(
      () =>
        !/ROSTER_PRIVATE_TEST|HISTORY_PRIVATE_TEST|PRIVATE_PROMPT_MARKER|Studio workshop/.test(
          document.documentElement.outerHTML,
        ),
    ),
  );
}
async function setupDeck(owner) {
  await open(owner, 'teach');
  await label(owner, 'Choose a lesson').selectOption({ label: 'My deck · Studio workshop' });
  await label(owner, 'Select slide').selectOption('2');
  await label(owner, 'Experiment for this slide').selectOption('regulator');
}
function upload(data) {
  return {
    name: 'classes.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data)),
  };
}

test('the phone edition accepts the full Unicode length, then forgets the passphrase', async (t) => {
  const { page } = await fixture(t, 390, 844, { offline: true });
  await page.goto(pathToFileURL(join(root, 'DiveSlate-Phone.html')).href + '#replay');
  await sealed(page);
  const entry = label(page, 'Passphrase');
  const phrase = String.fromCodePoint(0x1f30a).repeat(1024);
  for (const bad of [phrase.slice(2), phrase + '!', phrase + phrase.slice(0, 2)]) {
    await entry.fill(bad);
    await button(page, 'Unlock').click();
    await page.locator('.lock-status').filter({ hasText: 'Couldn’t unlock' }).waitFor();
    await sealed(page);
    assert.equal(await entry.inputValue(), '');
  }
  await entry.fill(phrase);
  assert.equal((await entry.inputValue()).length, phrase.length);
  await button(page, 'Unlock').click();
  await alive(page);
  assert.equal(await page.evaluate(() => DS.vault.history.dives.length), 2);
  await fits(page);
  await button(page, 'More').click();
  await button(page, 'Lock workspace').click();
  await sealed(page);
  assert.equal(await entry.inputValue(), '');
});

test('owner can reject a wrong key, inspect a roster and search while offline, then lock all open copies', async (t) => {
  const { page, context } = await fixture(t, 1280, 870, { offline: true });
  await page.goto(uri + '#schedule');
  await sealed(page);
  await page.locator('#unlock-file').setInputFiles({
    name: 'wrong.key',
    mimeType: 'application/octet-stream',
    buffer: Buffer.alloc(32, 42),
  });
  await page.locator('.lock-status').filter({ hasText: 'matching' }).waitFor();
  await sealed(page);
  await page.locator('#unlock-file').setInputFiles(key);
  const sources = page.locator('.evidence summary').first();
  await sources.waitFor();
  await sources.click();
  const names = page.locator('.booking-labels').first();
  const show = button(page, 'Show booking labels');
  await show.waitFor();
  assert.equal(await names.textContent(), '');
  await show.click();
  assert.equal(await names.innerText(), 'ROSTER_PRIVATE_TEST');
  await button(page, 'Hide booking labels').click();
  assert.equal(await names.textContent(), '');
  await show.click();
  await sources.click();
  await names.waitFor({ state: 'detached' });
  assert.ok(!(await page.locator('body').textContent()).includes('ROSTER_PRIVATE_TEST'));
  const record = await page.evaluate(() => DS.vault.schedule);
  const file = page.locator('#new-snapshot');
  await file.setInputFiles(upload({ ...record, checkedAt: '2001-01-01T00:00:00Z' }));
  await page.getByText(/earlier view is unchanged/).waitFor();
  assert.deepEqual(await page.evaluate(() => DS.vault.schedule), record);
  const newer = {
    ...record,
    checkedAt: new Date(Date.parse(record.checkedAt) + 1000).toISOString().slice(0, 19) + 'Z',
  };
  await file.setInputFiles(upload(newer));
  await page.getByText(/Active in this tab/).waitFor();
  assert.deepEqual(await page.evaluate(() => DS.vault.schedule), newer);
  const other = await context.newPage();
  await open(other, 'reference');
  const query = label(other, 'Find passages');
  await query.fill('PRIVATE_PROMPT_MARKER');
  await button(other, 'Find sources').click();
  const prompt = other.locator('.reference-hit').filter({ hasText: 'PRIVATE_PROMPT_MARKER_9138' });
  await prompt.waitFor();
  assert.match(await prompt.innerText(), /Owner prompts/);
  assert.ok(!other.url().includes('PRIVATE_PROMPT_MARKER'));
  await query.fill('another question');
  assert.equal(await other.locator('.reference-hit').count(), 0);
  await sources.click();
  await show.click();
  await page.evaluate(() => {
    history.replaceState = () => {
      throw new DOMException('Denied', 'SecurityError');
    };
  });
  await button(page, 'Lock workspace').click();
  await Promise.all([sealed(page), sealed(other)]);
  await page.locator('#unlock-file').setInputFiles(key);
  await sources.waitFor();
  assert.deepEqual(await page.evaluate(() => DS.vault.schedule), record);
});

test('a lock cancels an in-flight key read and late completion cannot reopen the workspace', async (t) => {
  const { page } = await fixture(t, 390, 780, { offline: true });
  await page.goto(uri + '#replay');
  await page.evaluate(() => {
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = async function () {
      const bytes = await read.call(this);
      await new Promise((done) => {
        window.finishTestRead = done;
      });
      return bytes;
    };
  });
  await page.locator('#unlock-file').setInputFiles(key);
  await page.waitForFunction(() => typeof window.finishTestRead === 'function');
  await page.evaluate(() => {
    DS.lock();
    window.finishTestRead();
  });
  await sealed(page);
  await page.waitForTimeout(450);
  await sealed(page);
  await page.reload();
  await sealed(page);
  await page.locator('#unlock-file').setInputFiles(key);
  await alive(page);
  assert.equal(
    await page.evaluate(() => DS.vault.history.dives[0].meta.site_name),
    'HISTORY_PRIVATE_TEST',
  );
  await fits(page);
});

test('an obsolete activity link cannot open a private deck by default', async (t) => {
  const { page } = await fixture(t, 390, 844, { offline: true });
  await open(page, 'teach/missing');
  for (const target of ['teach/missing', 'teach/regulator/extra', 'teach/']) {
    await page.goto(uri + '#' + target);
    await page.locator('main[data-path="#' + target + '"]').waitFor();
    assert.equal(await page.locator('.lesson-preview').count(), 0);
    assert.doesNotMatch(await page.locator('main').innerHTML(), /Studio workshop|Spare workshop/);
    assert.ok(await page.getByRole('heading', { name: 'Experiment unavailable' }).isVisible());
  }
  await page.getByRole('link', { name: 'Choose a lesson', exact: true }).tap();
  await page.locator('.lesson-preview .project-page').waitFor();
  await page.goto(uri + '#teach/regulator');
  await page.locator('.lesson-preview .original-slide').waitFor();
  assert.equal(await label(page, 'Experiment for this slide').inputValue(), 'regulator');
  await page.goto(uri + '#classroom/regulator');
  await page.locator('main .experiment').waitFor();
  assert.equal(await page.locator('main a[href^="http"]').count(), 0);
});

async function deckInClass(t) {
  const { page, context } = await fixture(t, 390, 844, { offline: true });
  await setupDeck(page);
  const popup = context.waitForEvent('page');
  await button(page, 'Open classroom tab').tap();
  const room = await popup;
  const lesson = room.locator('dialog.lecture');
  await lesson.locator('img[alt="Slide 3 of 4"]').waitFor();
  assert.equal(await room.locator('a[href^="http"]').count(), 0);
  await sealed(page);
  return { room, lesson };
}

test('a missing offline renderer never inserts a script and retry uses only the restored copy', async (t) => {
  const { room, lesson } = await deckInClass(t);
  await room.evaluate(() => {
    window.testOrbit = window.THREE.OrbitControls;
    window.THREE.OrbitControls = undefined;
    window.scriptAttempts = 0;
    const append = document.head.append.bind(document.head);
    document.head.append = (...nodes) => {
      if (nodes.some((n) => n instanceof HTMLScriptElement && n.src)) {
        window.scriptAttempts++;
        throw Error('No external script in a classroom tab');
      }
      return append(...nodes);
    };
  });
  await button(lesson, 'Experiment').tap();
  await lesson.getByText('3D view unavailable', { exact: true }).waitFor();
  assert.equal(await room.evaluate(() => window.scriptAttempts), 0);
  assert.match(await lesson.innerText(), /complete offline copy/);
  await room.evaluate(() => {
    window.THREE.OrbitControls = window.testOrbit;
  });
  await button(lesson, 'Try the 3D view again').tap();
  await lesson.locator('.model-stage canvas').waitFor();
  assert.equal(await room.evaluate(() => window.scriptAttempts), 0);
  await room.keyboard.press('Escape');
  assert.ok(await lesson.locator('img[alt="Slide 3 of 4"]').isVisible());
  await button(lesson, 'End lesson').tap();
});

for (const expire of [false, true]) {
  test(
    'a failed cleanup cannot interrupt ' + (expire ? 'automatic withdrawal' : 'slide recovery'),
    async (t) => {
      const { room, lesson } = await deckInClass(t);
      await room.evaluate(() => {
        const mount = DS.experiments.mount;
        window.teardowns = 0;
        DS.experiments.mount = (...args) => {
          const close = mount(...args);
          const stop = () => {
            close();
            window.teardowns++;
            throw Error('Synthetic teardown fault');
          };
          stop.suspend = close.suspend;
          return stop;
        };
      });
      await button(lesson, 'Experiment').tap();
      await lesson.locator('.model-stage canvas').waitFor();
      if (expire) {
        await button(lesson, 'Pause class').tap();
        const future = await room.evaluate(() => Date.now() + 9 * 86400000);
        await room.clock.setFixedTime(new Date(future));
        await room.evaluate(() => window.dispatchEvent(new Event('focus')));
        assert.equal(await lesson.count(), 0);
        assert.equal(
          await room.locator('.project-page, .project-extra, video, #class-material').count(),
          0,
        );
        assert.equal(await room.locator('.class-ended h1').innerText(), 'Lesson unavailable');
      } else {
        await room.keyboard.press('Escape');
        assert.ok(await lesson.locator('img[alt="Slide 3 of 4"]').isVisible());
        assert.ok(await button(lesson, 'Experiment').evaluate((e) => e === document.activeElement));
        await button(lesson, 'Next slide').tap();
        assert.equal(await lesson.locator('.slide-counter').innerText(), 'Slide 4 of 4');
        await button(lesson, 'End lesson').tap();
      }
      assert.equal(await room.evaluate(() => window.teardowns), 1);
    },
  );
}

test('a late slide cannot replace another deck, its announcement or its failed preview', async (t) => {
  const { page } = await fixture(t, 390, 844, { offline: true });
  await setupDeck(page);
  const choose = label(page, 'Choose a lesson');
  const slide = label(page, 'Select slide');
  const preview = page.locator('.lesson-preview');
  const launch = button(page, 'Open classroom tab');
  await preview.locator('img[alt="Preview of slide 3"]').waitFor();
  // Defer real decoded images at the browser callback boundary. Fail independently of HTTP.
  await page.evaluate(() => {
    const spec = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    window.waitingSlides = [];
    Object.defineProperty(HTMLImageElement.prototype, 'src', {
      ...spec,
      set(value) {
        if (this.matches('.project-page') && window.deferSlide) {
          const finish = this.onload;
          const reject = this.onerror;
          this.onload = () => window.waitingSlides.push((ok) => (ok ? finish() : reject()));
        }
        spec.set.call(this, value);
      },
    });
    window.deferSlide = true;
  });
  await slide.selectOption('1');
  await page.waitForFunction(() => window.waitingSlides.length === 1);
  assert.ok(await launch.isDisabled());
  await choose.selectOption({ label: 'My deck · Spare workshop' });
  await page.waitForFunction(() => window.waitingSlides.length === 2);
  await page.evaluate(() => window.waitingSlides.pop()(false));
  await preview.getByText('No preview', { exact: true }).waitFor();
  await page.evaluate(() => window.waitingSlides.shift()(true));
  assert.ok(await launch.isDisabled());
  assert.equal(await preview.locator('img').count(), 0);
  assert.match(await preview.innerText(), /No preview/);
  assert.equal(await slide.locator('option:checked').innerText(), 'Slide 1 of 1');
  await choose.selectOption({ label: 'My deck · Studio workshop' });
  await page.waitForFunction(() => window.waitingSlides.length === 1);
  await page.evaluate(() => {
    window.deferSlide = false;
  });
  await choose.selectOption({ label: 'My deck · Spare workshop' });
  const img = preview.locator('img[alt="Preview of slide 1"]');
  await img.waitFor();
  const snapshot = () =>
    page.locator('.lesson-setup:has(.lesson-preview)').evaluate((el) => el.innerHTML);
  const ready = await snapshot();
  await page.evaluate(() => window.waitingSlides.shift()(false));
  await renderFrames(page);
  assert.equal(await snapshot(), ready);
  assert.ok(await launch.isEnabled());
  assert.equal(await slide.locator('option:checked').innerText(), 'Slide 1 of 1');
});

test('the private four-page deck stops at each end and returns to its exact image after illustration failure', async (t) => {
  const { page, context } = await fixture(t, 390, 844, { offline: true });
  await setupDeck(page);
  await label(page, 'Select slide').selectOption('0');
  const expected = await page.evaluate(
    () => DS.vault.decks.decks.find((deck) => deck.title === 'Studio workshop').pages,
  );
  const pop = context.waitForEvent('page');
  await button(page, 'Open classroom tab').tap();
  const classroom = await pop;
  const lesson = classroom.locator('dialog.lecture');
  await lesson.waitFor();
  await sealed(page);
  const prev = button(lesson, 'Previous slide');
  const next = button(lesson, 'Next slide');
  async function at(n) {
    const title = 'Slide ' + n + ' of 4';
    const image = lesson.locator('.project-material img');
    await classroom.getByRole('img', { name: title, exact: true }).waitFor();
    assert.equal(await image.getAttribute('src'), 'data:image/jpeg;base64,' + expected[n - 1]);
    assert.equal(await lesson.locator('.slide-counter').innerText(), title);
    assert.equal(await prev.isDisabled(), n === 1);
    assert.equal(await next.isDisabled(), n === 4);
  }
  await at(1);
  await classroom.keyboard.press('ArrowLeft');
  await at(1);
  await next.tap();
  await at(2);
  await classroom.keyboard.press('ArrowRight');
  await at(3);
  await prev.tap();
  await at(2);
  await classroom.keyboard.press('PageDown');
  await at(3);
  const art = button(lesson, 'Illustration');
  await art.tap();
  await lesson.locator('.slide-art img').waitFor();
  await lesson.locator('.slide-art img').dispatchEvent('error');
  await lesson.getByText('Illustration unavailable', { exact: true }).waitFor();
  await button(lesson, 'Back to slide 3').tap();
  await at(3);
  assert.ok(await art.evaluate((el) => el === document.activeElement));
  await next.tap();
  await at(4);
  await classroom.keyboard.press('ArrowRight');
  await at(4);
  await classroom.keyboard.press('Home');
  await at(1);
  await button(lesson, 'End lesson').tap();
  await sealed(page);
});

for (const [w, h] of [
  [390, 790],
  [1440, 960],
]) {
  test(
    'the presenter receives one deck, survives a block and returns to the exact page at ' + w + 'px',
    async (t) => {
      const { page: owner, context } = await fixture(t, w, h, { offline: true });
      await setupDeck(owner);
      await owner.evaluate(() => {
        window.testOpen = window.open;
        window.open = () => null;
      });
      const launch = button(owner, 'Open classroom tab');
      await launch.click();
      await owner.getByText(/Classroom tab blocked/).waitFor();
      assert.ok(await owner.evaluate(() => !!DS.vault));
      assert.equal(await label(owner, 'Select slide').inputValue(), '2');
      await owner.evaluate(() => {
        window.open = window.testOpen;
      });
      const pop = context.waitForEvent('page', { timeout: 10000 });
      await launch.click();
      const classroom = await pop;
      classroom.setDefaultTimeout(45000);
      const lesson = classroom.locator('dialog.lecture');
      await lesson.waitFor();
      await sealed(owner);
      assert.equal(await classroom.evaluate(() => window.opener === null), true);
      assert.ok(
        await classroom.evaluate(
          () =>
            !/PRIVATE_PROMPT_MARKER|ROSTER_PRIVATE_TEST|HISTORY_PRIVATE_TEST|Spare workshop|Studio workshop|diveslate-vault-1|class-material"\s*type=/.test(
              document.documentElement.outerHTML,
            ),
        ),
      );
      await fits(classroom, '.lecture');
      const slide = classroom.locator('.slide-counter');
      assert.equal(await slide.innerText(), 'Slide 3 of 4');
      await button(lesson, 'Next slide').click();
      assert.equal(await slide.innerText(), 'Slide 4 of 4');
      await button(lesson, 'Previous slide').click();
      const src = () => lesson.locator('.project-material img').evaluate((n) => n.src);
      const image = await src();
      assert.ok(image.startsWith('data:image/jpeg;base64,'));
      await button(lesson, 'Experiment').click();
      await button(lesson, 'Play one breath').click();
      for (const phase of ['inhale', 'exhale']) {
        const cue = lesson.locator('.breath-cue');
        await lesson.locator('.breath-cue[data-phase="' + phase + '"]').waitFor();
        await button(lesson, 'Pause class').click();
        await button(lesson, 'Resume lesson').waitFor();
        await renderFrames(classroom);
        const position = () => lesson.locator('.model-stage canvas').evaluate((node) => node.toDataURL());
        const before = await position();
        assert.equal(await cue.getAttribute('data-phase'), phase);
        await classroom.waitForTimeout(4050);
        assert.ok(before === (await position()), 'Motion behind the curtain');
        await button(lesson, 'Resume lesson').click();
        assert.equal(await cue.getAttribute('data-phase'), phase);
      }
      await classroom.keyboard.press('Escape');
      assert.equal(await src(), image);
      assert.equal(await slide.innerText(), 'Slide 3 of 4');
      assert.ok(await button(lesson, 'Experiment').evaluate((e) => e === document.activeElement));
      await button(lesson, 'End lesson').click();
      await sealed(owner);
    },
  );
}

test('failed clip startup revokes the received URL and shows only the end screen', async (t) => {
  const { page, context } = await fixture(t, 390, 844, { offline: true });
  await open(page, 'teach');
  await button(page, 'A video clip').click();
  const studio = page.locator('.studio-clips');
  await studio.locator('input[accept^="video"]').setInputFiles(join(root, 'practice-movie.webm'));
  await page.waitForFunction(() => document.querySelector('.clip-preview video')?.duration > 9);
  await studio.locator('input[name=cue-time]').fill('2');
  await studio.locator('textarea').fill('Do not retain this cue');
  await button(studio, 'Add question').click();
  await context.addInitScript(() => {
    if (location.protocol !== 'blob:') return;
    const create = URL.createObjectURL;
    const revoke = URL.revokeObjectURL;
    let received;
    window.classChecks = { received: 0, released: 0, opened: 0 };
    URL.createObjectURL = (blob) => {
      const url = create.call(URL, blob);
      if (blob.type.startsWith('video/')) {
        received = url;
        window.classChecks.received++;
      }
      return url;
    };
    URL.revokeObjectURL = (url) => {
      if (url === received) window.classChecks.released++;
      return revoke.call(URL, url);
    };
    HTMLDialogElement.prototype.showModal = () => {
      window.classChecks.opened++;
      throw new DOMException('Synthetic dialog failure', 'InvalidStateError');
    };
  });
  const ready = context.waitForEvent('page');
  await button(studio, 'Open classroom tab').tap();
  const room = await ready;
  await room.getByText('Lesson unavailable', { exact: true }).waitFor();
  await sealed(page);
  assert.equal(await room.locator('dialog, video, #class-material').count(), 0);
  assert.doesNotMatch(await room.locator('body').innerHTML(), /Do not retain this cue|practice-movie/);
  assert.deepEqual(await room.evaluate(() => window.classChecks), {
    received: 1,
    released: 1,
    opened: 1,
  });
});

for (const projection of [false, true]) {
  test(
    'a media reset fault still revokes the ' + (projection ? 'classroom clip' : 'owner preview'),
    async (t) => {
      const { page, context } = await fixture(t, 390, 844, { offline: true });
      await open(page, 'teach');
      await button(page, 'A video clip').click();
      const studio = page.locator('.studio-clips');
      await studio.locator('input[accept^="video"]').setInputFiles(join(root, 'practice-movie.webm'));
      await page.waitForFunction(() => document.querySelector('.clip-preview video')?.duration > 9);
      await studio.locator('input[name=cue-time]').fill('2');
      await studio.locator('textarea').fill('Synthetic video marker');
      await button(studio, 'Add question').click();
      let view = page;
      if (projection) {
        const ready = context.waitForEvent('page');
        await button(studio, 'Open classroom tab').click();
        view = await ready;
        await sealed(page);
        await view.waitForFunction(
          () => document.querySelector('.lecture-clip video')?.currentTime === 2,
        );
      }
      await view.evaluate(() => {
        const video = document.querySelector('video');
        const source = video.src;
        const revoke = URL.revokeObjectURL;
        window.releasedClip = 0;
        URL.revokeObjectURL = (url) => {
          if (url === source) window.releasedClip++;
          revoke.call(URL, url);
        };
        video.load = () => {
          throw new DOMException('Synthetic media reset fault', 'AbortError');
        };
      });
      await button(view, projection ? 'End lesson' : 'Remove clip').tap();
      assert.equal(await view.evaluate(() => window.releasedClip), 1);
      assert.equal(await view.locator('video[src]').count(), 0);
      assert.doesNotMatch(
        await view.locator('body').innerText(),
        /Synthetic video marker|practice-movie/,
      );
      if (projection) await view.getByText('Lesson ended', { exact: true }).waitFor();
      else {
        assert.equal(await studio.locator('input[accept^="video"]').inputValue(), '');
        assert.ok(await button(studio, 'Open classroom tab').isDisabled());
      }
    },
  );
}

test('a local clip, verified cue file and anonymous projection retain the selected cue through a live experiment', async (t) => {
  const fs = require('node:fs');
  const { page: owner, context } = await fixture(t, 390, 844, { offline: true });
  await open(owner, 'teach');
  await button(owner, 'A video clip').click();
  const studio = owner.locator('.studio-clips');
  await studio.locator('input[accept^="video"]').setInputFiles(join(root, 'practice-movie.webm'));
  await owner.waitForFunction(() => document.querySelector('.clip-preview video')?.duration > 9);
  async function add(t, prompt) {
    await studio.locator('input[name=cue-time]').fill(String(t));
    await studio.locator('textarea').fill(prompt);
    await button(studio, 'Add question').click();
  }
  await add(3, 'Original question');
  await button(studio, 'Edit question 1').click();
  await studio.locator('textarea').fill('Where was the marker?');
  for (const action of ['Open classroom tab', 'Save private cues', 'Load cues']) {
    assert.equal(await button(studio, action).isDisabled(), true);
  }
  await button(studio, 'Update question').click();
  assert.equal(await button(studio, 'Save private cues').isEnabled(), true);
  await button(studio, 'Edit question 1').click();
  await studio.locator('textarea').fill('Abandoned change');
  await button(studio, 'Stop editing').click();
  assert.match(await studio.locator('.clip-cue').first().innerText(), /Where was the marker/);
  await add(7.8, 'What changed? </script> <b>Visible text only.</b>');
  await add(7.8, 'Rejected duplicate');
  assert.match(await studio.locator('.invalid').innerText(), /already uses this moment/);
  assert.equal(await button(studio, 'Save private cues').isEnabled(), false);
  await button(studio, 'Discard draft').click();
  const got = owner.waitForEvent('download');
  await button(studio, 'Save private cues').click();
  const file = join(root, 'practice.diveslate-cues');
  await (await got).saveAs(file);
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(saved.cues[0].prompt, 'Where was the marker?');
  assert.equal(saved.cues.length, 2);
  assert.ok(!JSON.stringify(saved).includes('practice-movie'));
  const load = studio.locator('input[accept^=".diveslate"]');
  await button(studio, 'Remove question 2').click();
  await load.setInputFiles({
    name: 'wrong.diveslate-cues',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...saved, bytes: 4 })),
  });
  await studio.getByText(/belong to a different clip/).waitFor();
  assert.equal(await studio.locator('.clip-cue').count(), 1);
  const pick = studio.locator('input[accept^="video"]');
  const movie = studio.locator('.clip-preview video');
  await owner.evaluate(() => {
    const revoke = URL.revokeObjectURL;
    window.revoked = [];
    URL.revokeObjectURL = (url) => {
      window.revoked.push(url);
      revoke.call(URL, url);
    };
  });
  const localSource = await movie.getAttribute('src');
  assert.ok(localSource.startsWith('blob:'));
  await button(studio, 'Remove clip').tap();
  await studio.getByText('Clip and questions removed.', { exact: true }).waitFor();
  assert.ok(await owner.evaluate((url) => window.revoked.includes(url), localSource));
  assert.ok(await movie.isHidden());
  assert.equal(await movie.getAttribute('src'), null);
  assert.equal(await pick.inputValue(), '');
  assert.equal(await load.inputValue(), '');
  assert.equal(await studio.locator('.clip-cue').count(), 0);
  assert.doesNotMatch(await studio.innerHTML(), /practice-movie|Where was the marker/);
  for (const action of ['Open classroom tab', 'Save private cues', 'Load cues'])
    assert.ok(await button(studio, action).isDisabled());
  await pick.setInputFiles(join(root, 'practice-movie.webm'));
  await owner.waitForFunction(() => document.querySelector('.clip-preview video')?.duration > 9);
  assert.equal(await studio.locator('.clip-cue').count(), 0);
  await load.setInputFiles(file);
  await studio.getByText(/Loaded 2 verified questions/).waitFor();
  const ready = context.waitForEvent('page', { timeout: 12000 });
  await button(studio, 'Open classroom tab').click();
  const classroom = await ready;
  classroom.setDefaultTimeout(42000);
  const lesson = classroom.locator('dialog.lecture');
  await lesson.waitFor();
  await sealed(owner);
  await classroom.waitForFunction(() => document.querySelector('.lecture-clip video')?.currentTime === 3);
  assert.ok(
    await classroom.evaluate(
      () =>
        window.opener === null &&
        !/practice-movie|PRIVATE_PROMPT_MARKER|ROSTER_PRIVATE_TEST|HISTORY_PRIVATE_TEST|Spare workshop|diveslate-vault-1/.test(
          document.documentElement.outerHTML,
        ) &&
        !document.referrer &&
        !document.querySelector('#sealed'),
    ),
  );
  await button(lesson, 'Next cue').click();
  const onCue = () =>
    classroom.waitForFunction(() => {
      const v = document.querySelector('video');
      return v.paused && v.currentTime === 7.8;
    });
  await onCue();
  await lesson.getByText(/<b>Visible text only\.<\/b>/).waitFor();
  await button(lesson, 'Play lead-in').click();
  await classroom.waitForFunction(() => document.querySelector('video').currentTime < 7);
  await button(lesson, 'Experiment').click();
  await lesson.locator('.model-stage canvas').waitFor();
  assert.ok(await classroom.locator('video').evaluate((v) => v.paused));
  await classroom.keyboard.press('Escape');
  assert.equal(await lesson.locator('.slide-counter').innerText(), 'Cue 2 of 2');
  await button(lesson, 'Show cue').click();
  await onCue();
  await button(lesson, 'Play lead-in').click();
  await classroom.waitForFunction(() => document.querySelector('video').currentTime < 7);
  await onCue();
  await button(lesson, 'End lesson').click();
  await classroom.locator('.class-ended h1').waitFor();
  assert.ok(
    await classroom.evaluate(
      () =>
        !document.querySelector('video') &&
        !/Where was the marker|PRIVATE_PROMPT_MARKER|Visible text only/.test(
          document.documentElement.outerHTML,
        ),
    ),
  );
  await sealed(owner);
});

test('cancellation survives losing roster access and Next session skips that class', async (t) => {
  const { page } = await fixture(t, 1280, 870, { offline: true });
  await page.goto(uri + '#schedule');
  await page.locator('#unlock-file').setInputFiles(key);
  const sources = page.locator('.evidence summary').first();
  await sources.waitFor();
  const record = await page.evaluate(() => DS.vault.schedule);
  const first = record.courses[0];
  for (const field of ['space', 'booked', 'available']) delete first[field];
  Object.assign(first, { access: 'denied', status: 'Canceled', names: [], runStatus: 'confirmed' });
  record.checkedAt = new Date(Date.parse(record.checkedAt) + 1000).toISOString().slice(0, 19) + 'Z';
  await page.locator('#new-snapshot').setInputFiles(upload(record));
  await page.getByText(/Active in this tab/).waitFor();
  await page.getByText('Sources disagree', { exact: true }).first().waitFor();
  await sources.click();
  const card = page.locator('.agenda-card').first();
  await card.locator('.agenda-evidence').waitFor();
  assert.match(await card.innerText(), /Roster access denied/);
  assert.doesNotMatch(await card.innerText(), /Course confirmed|ROSTER_PRIVATE_TEST/);
  assert.equal(await button(page, 'Show booking labels').count(), 0);
  await button(page, 'Next session').click();
  assert.match(await page.locator('.agenda-card h3').first().innerText(), /Equipment lab/);
});

test('a missing member of a nested log array stays separate from zero on dive changes', async (t) => {
  const { page } = await fixture(t, 390, 844, { offline: true });
  await open(page, 'replay');
  const choose = page.locator('.dive-picker select');
  await choose.selectOption('1');
  assert.equal(await choose.inputValue(), '1');
  assert.match(await choose.locator('option:checked').innerText(), /Date unavailable/);
  assert.doesNotMatch(await page.locator('main').innerText(), /Practice dive/);
  await page.getByText('Logbook & device summary', { exact: true }).click({ timeout: 2500 });
  const nested = page.getByText('Tank pressure data', { exact: true }).locator('..');
  assert.deepEqual(await nested.locator('li').allTextContents(), ['123', 'Unavailable', '0']);
  await choose.selectOption('2');
  assert.equal(await page.getByText('Tank pressure data', { exact: true }).count(), 0);
  await choose.selectOption('1');
  await page.getByLabel('Sample time in seconds', { exact: true }).press('End');
  assert.equal(await page.locator('.timecode').innerText(), '31:00 / 31:00');
  assert.equal(await page.locator('.ds-plot-canvas').count(), 1);
});

test('Next session focuses the chosen card past earlier cancellations on a phone', async (t) => {
  const { page } = await fixture(t, 390, 844, { offline: true });
  await open(page, 'schedule');
  const record = await page.evaluate(() => DS.vault.schedule);
  const lab = record.events[1];
  const time = (s, h) => s.slice(0, 11) + String(h).padStart(2, '0') + s.slice(13);
  for (const hour of [8, 10, 12]) {
    record.events.push({
      ...lab,
      type: 'Earlier session ' + hour,
      start: time(lab.start, hour),
      end: time(lab.end, hour + 1),
      eventStatus: 'cancelled',
    });
  }
  record.checkedAt = new Date(Date.parse(record.checkedAt) + 1000).toISOString().slice(0, 19) + 'Z';
  await page.locator('#new-snapshot').setInputFiles(upload(record));
  await page.getByText(/Active in this tab/).waitFor();
  await label(page, 'Filter class roles').selectOption('participant');
  await button(page, 'Next session').tap();
  assert.equal(await page.locator('.agenda-card').count(), 4);
  const active = page.locator('.agenda-card h3:focus');
  assert.equal(await active.count(), 1);
  assert.match(await active.innerText(), /Equipment lab/);
  const bounds = await active.boundingBox();
  assert.ok(bounds.y > 56 && bounds.y + bounds.height < 760);
});

test('an open source clears at its review boundary, including an immediate page change', async (t) => {
  const { page } = await fixture(t, 1280, 870, { offline: true });
  const deadline = await page.evaluate(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    d.setHours(23, 59, 56, 0);
    return +d;
  });
  await page.clock.setFixedTime(new Date(deadline));
  await open(page, 'reference');
  const query = label(page, 'Find passages');
  await query.fill('PRIVATE_PROMPT_MARKER');
  await button(page, 'Find sources').click();
  await page.locator('.reference-hit summary').first().click();
  const next = button(page, 'Next');
  await next.waitFor({ timeout: 5000 });
  assert.equal(await next.isEnabled(), true);
  await page.clock.setFixedTime(new Date(deadline + 5000));
  await next.click();
  assert.equal(await page.locator('.reference-hit').count(), 0);
  assert.equal(await query.inputValue(), '');
  assert.equal(await query.isDisabled(), true);
  assert.equal(await page.locator('.ref-results').textContent(), '');
  await page
    .getByText(/new review/)
    .first()
    .waitFor({ timeout: 1200 });
});

test('a private slide expires in preview without losing the original lessons', async (t) => {
  const { page, context } = await fixture(t, 390, 844, { offline: true });
  const end = await page.evaluate(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    d.setHours(23, 59, 49, 0);
    return +d;
  });
  await page.clock.setFixedTime(new Date(end));
  await open(page, 'teach');
  const lessons = label(page, 'Choose a lesson');
  await lessons.selectOption({ label: 'My deck · Studio workshop' });
  const preview = page.locator('.lesson-preview .project-page');
  await preview.waitFor();
  const launch = button(page, 'Open classroom tab');
  assert.equal(await launch.isEnabled(), true);
  await page.clock.setFixedTime(new Date(end + 14000));
  await button(page, 'Next preview').tap();
  assert.equal(await preview.count(), 0);
  assert.equal(await launch.isDisabled(), true);
  assert.equal(await label(page, 'Select slide').isDisabled(), true);
  assert.doesNotMatch(await lessons.innerText(), /My deck/);
  assert.ok(await page.getByText('Review due', { exact: true }).isVisible());
  assert.equal(context.pages().length, 1);
  await lessons.selectOption('0');
  assert.equal(await launch.isEnabled(), true);
  await page.locator('.lesson-preview .original-slide').waitFor();
});

test('Role unclear includes a participant and instructor conflict with no student labels', async (t) => {
  const { page } = await fixture(t, 390, 844, { offline: true });
  await open(page, 'schedule');
  const data = await page.evaluate(() => DS.vault.schedule);
  data.events[0].role = 'participant';
  Object.assign(data.courses[0], { role: 'instructor', names: [] });
  data.checkedAt = new Date(Date.parse(data.checkedAt) + 1000).toISOString().slice(0, 19) + 'Z';
  await page.locator('#new-snapshot').setInputFiles(upload(data));
  await page.waitForFunction((when) => DS.vault.schedule.checkedAt === when, data.checkedAt);
  await label(page, 'Filter class roles').selectOption('unconfirmed');
  const card = page.locator('.agenda-card').filter({ hasText: 'Workshop' }).first();
  assert.equal(await card.count(), 1);
  assert.match(await card.innerText(), /Roles differ/);
  await button(page, 'Next session').click();
  assert.ok(await card.locator('h3').evaluate((node) => document.activeElement === node));
  await card.locator('.evidence summary').click();
  await card.locator('.agenda-evidence').waitFor();
  const content = await card.innerText();
  assert.match(content, /Participant/);
  assert.match(content, /Instructor in provider listing/);
  assert.match(content, /Enrollment unavailable/);
  assert.doesNotMatch(content, /ROSTER_PRIVATE_TEST/);
  assert.equal(await button(card, 'Show booking labels').count(), 0);
  await fits(page);
});

test('a confirmed instructor assignment remains visible with an unknown calendar role', async (t) => {
  const { page } = await fixture(t, 390, 844, { offline: true });
  await open(page, 'schedule');
  const data = await page.evaluate(() => DS.vault.schedule);
  data.events[0].role = 'unconfirmed';
  Object.assign(data.courses[0], { role: 'instructor', names: [] });
  data.checkedAt = new Date(Date.parse(data.checkedAt) + 1000).toISOString().slice(0, 19) + 'Z';
  const uploadCourse = async () => {
    await page.locator('#new-snapshot').setInputFiles(upload(data));
    await page.waitForFunction((when) => DS.vault.schedule.checkedAt === when, data.checkedAt);
  };
  await uploadCourse();
  await label(page, 'Filter class roles').selectOption('teach');
  const card = page.locator('.agenda-card').filter({ hasText: 'Workshop' }).first();
  assert.equal(await card.count(), 1);
  assert.match(await card.locator('.agenda-name').innerText(), /Instructor/);
  const summary = card.locator('.evidence summary');
  await summary.focus();
  await page.keyboard.press('Enter');
  await card.locator('.agenda-evidence').waitFor();
  assert.match(await card.innerText(), /Role unconfirmed/);
  assert.ok(await summary.evaluate((n) => document.activeElement === n));
  await page.keyboard.press('Enter');
  await card.locator('.agenda-evidence').waitFor({ state: 'detached' });
  assert.ok(await summary.evaluate((n) => document.activeElement === n));
  data.courses[0].runStatus = 'canceled';
  data.checkedAt = new Date(Date.parse(data.checkedAt) + 1000).toISOString().slice(0, 19) + 'Z';
  await uploadCourse();
  await summary.click();
  await card.locator('.agenda-evidence').waitFor();
  assert.match(await card.innerText(), /Registration open/);
  assert.match(await card.innerText(), /Course decision canceled/);
  const day = page.locator('[data-day="' + data.courses[0].first + '"]');
  assert.match(await day.getAttribute('aria-label'), /cancellation/);
  await fits(page);
});

// DS-T032/034. Rehearse each new topic in the actual projected document.
async function interrupt(room, lesson, topic, touch) {
  const experiment = button(lesson, 'Experiment');
  assert.equal(await label(lesson, 'Illustration or experiment').inputValue(), topic.id);
  const pageBefore = await lesson.locator('.slide-counter').innerText();
  await experiment.tap();
  const canvas = lesson.locator('.model-stage canvas');
  await canvas.waitFor();
  await button(lesson, topic.action).tap();
  const title = lesson.locator('.observation h2');
  await title.filter({ hasText: topic.result }).waitFor();
  await canvas.scrollIntoViewIfNeeded();
  await renderFrames(room);
  const snapshot = () => canvas.evaluate((node) => node.toDataURL());
  const old = await snapshot();
  if (touch) {
    const rect = await canvas.boundingBox();
    const cdp = await room.context().newCDPSession(room);
    const step = (type, x) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: x ? [{ x: rect.x + rect.width * x, y: rect.y + rect.height * 0.46 }] : [],
      });
    await step('touchStart', 0.62);
    await step('touchMove', 0.53);
    await step('touchMove', 0.29);
    await step('touchEnd');
    await cdp.detach();
  } else await canvas.press('ArrowLeft');
  await renderFrames(room);
  assert.ok(old !== (await snapshot()), 'The projected camera did not turn for ' + topic.id);
  assert.match(await title.innerText(), topic.result);
  await button(lesson, 'Pause class').tap();
  await room.keyboard.press('ArrowRight');
  await button(lesson, 'Resume lesson').tap();
  assert.match(await title.innerText(), topic.result);
  assert.equal(await room.locator('a[href^="http"]').count(), 0);
  assert.ok(
    await room.evaluate(
      () =>
        !window.opener &&
        !/PRIVATE_PROMPT_MARKER|ROSTER_PRIVATE_TEST|HISTORY_PRIVATE_TEST|Spare workshop|Studio workshop|practice-movie/.test(
          document.documentElement.outerHTML,
        ),
    ),
  );
  if (touch) await lesson.getByRole('button', { name: /Back to (slide|cue)/ }).tap();
  else await room.keyboard.press('Escape');
  assert.equal(await lesson.locator('.slide-counter').innerText(), pageBefore);
  assert.ok(await experiment.evaluate((n) => document.activeElement === n));
  assert.equal(await lesson.locator('.observation, .model-stage canvas').count(), 0);
}

test('four activities return to slide three after a camera drag, break and interruption', async (t) => {
  const { room, lesson } = await deckInClass(t);
  const { topics } = require('./activities.cjs');
  const image = () => lesson.locator('.project-material img').getAttribute('src');
  const third = await image();
  for (const [i, topic] of topics.entries()) {
    await label(lesson, 'Illustration or experiment').selectOption(topic.id);
    await button(lesson, 'Illustration').tap();
    await lesson.locator('.project-extra img').waitFor();
    await room.waitForFunction(() => document.querySelector('.project-extra img')?.naturalWidth > 0);
    await room.keyboard.press('Escape');
    assert.equal(await image(), third);
    await interrupt(room, lesson, topic, i % 2 === 0);
    assert.equal(await image(), third);
    await button(lesson, 'Next slide').tap();
    await lesson.locator('img[alt="Slide 4 of 4"]').waitFor();
    assert.equal(await lesson.locator('.slide-counter').innerText(), 'Slide 4 of 4');
    await button(lesson, 'Previous slide').tap();
    await lesson.locator('img[alt="Slide 3 of 4"]').waitFor();
  }
  await button(lesson, 'End lesson').tap();
  await room.getByText('Lesson ended', { exact: true }).waitFor();
});

test('four saved video questions retain their own activity and paused time after transfer', async (t) => {
  const { topics } = require('./activities.cjs');
  const { page, context } = await fixture(t, 390, 844, { offline: true });
  await open(page, 'teach');
  await button(page, 'A video clip').tap();
  const studio = page.locator('.studio-clips');
  await studio.locator('input[accept^="video"]').setInputFiles(join(root, 'practice-movie.webm'));
  await page.waitForFunction(() => document.querySelector('.clip-preview video')?.duration > 9);
  for (const [i, topic] of topics.entries()) {
    await studio.locator('input[name=cue-time]').fill(String(i * 2 + 1));
    await studio.locator('textarea').fill('What do you predict for example ' + (i + 1) + '?');
    await studio.locator('select').selectOption(topic.id);
    await button(studio, 'Add question').tap();
  }
  const done = page.waitForEvent('download');
  await button(studio, 'Save private cues').tap();
  const file = join(root, 'path-study.diveslate-cues');
  await (await done).saveAs(file);
  const saved = JSON.parse(require('node:fs').readFileSync(file, 'utf8'));
  assert.equal(saved.format, 'diveslate-cues-1');
  assert.deepEqual(
    saved.cues.map((c) => c.demo),
    topics.map((v) => v.id),
  );
  await button(studio, 'Remove question 4').tap();
  const load = studio.locator('input[accept^=".diveslate"]');
  saved.cues[0].demo = 'retired-topic';
  await load.setInputFiles({
    name: 'old.diveslate-cues',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(saved)),
  });
  await studio.getByText(/Couldn’t verify this clip/).waitFor();
  assert.equal(await studio.locator('.clip-cue').count(), 3);
  await load.setInputFiles(file);
  await studio.getByText(/Loaded 4 verified/).waitFor();
  const born = context.waitForEvent('page');
  await button(studio, 'Open classroom tab').tap();
  const room = await born;
  const lesson = room.locator('dialog.lecture');
  await lesson.waitFor();
  await sealed(page);
  for (const [i, topic] of topics.entries()) {
    if (i) await button(lesson, 'Next cue').tap();
    const time = 1 + 2 * i;
    await room.waitForFunction((t) => document.querySelector('video')?.currentTime === t, time);
    await interrupt(room, lesson, topic, i % 2 === 1);
    assert.ok(
      await room.evaluate((t) => {
        const v = document.querySelector('video');
        return v?.paused && v.currentTime === t;
      }, time),
    );
    assert.equal(await lesson.locator('.slide-counter').innerText(), 'Cue ' + (i + 1) + ' of 4');
  }
  await button(lesson, 'End lesson').tap();
  await room.locator('.class-ended h1').waitFor();
  assert.equal(await room.locator('video, .observation').count(), 0);
});
test('offline interval checks preserve earlier group history until lock and then clear it', async (t) => {
  const { rejectGroupEdit } = require('./interval-study.cjs');
  const { page } = await fixture(t, 1280, 870, { offline: true });
  await open(page, 'lab');
  await rejectGroupEdit(page);
  await fits(page);
  await button(page, 'Lock workspace').click();
  await sealed(page);
  await page.locator('#unlock-file').setInputFiles(key);
  await alive(page);
  await page.goto(uri + '#lab');
  await page.getByRole('link', { name: 'Road study · example' }).waitFor();
  assert.equal(await page.getByRole('link', { name: /in group/ }).count(), 0);
});
test('offline studies separate an earlier travel switch from ascent on the next dive', async (t) => {
  const { page } = await fixture(t, 1280, 870, { offline: true });
  await open(page, 'lab');
  await require('./interval-study.cjs').repeatSwitch(page);
  await fits(page);
  await button(page, 'Lock workspace').click();
  await sealed(page);
});
