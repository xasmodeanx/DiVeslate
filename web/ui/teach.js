// DS-REQ-003/030/032–034. Set up a lesson before sharing the audience view.
(() => {
  'use strict';
  const { box, el, text, btn, link, select, field, callout, heading, privateMode } = DS;
  const { cards, samples, inDate } = DiveLessons;
  function teach(root, path = []) {
    const [experiment] = path;
    // A link requests one public activity. Only a deliberate visit to the
    // lesson chooser may default to a private deck.
    const origin = samples.findIndex((row) => row.pages.some(([id]) => id === experiment));
    if (path.length && (path.length !== 1 || origin < 0)) {
      root.append(
        heading(
          'Classroom',
          'Experiment unavailable',
          'This link doesn’t match a lesson in this copy of DiveSlate.',
          link('Choose a lesson', '#teach', 'presentation'),
        ),
      );
      return;
    }
    const local = privateMode ? DS.vault?.decks : null;
    const available = local && inDate(local.reviewBy);
    const decks = available ? local.decks : [];
    const models = samples.map((row, id) => ({
      title: row.title,
      caption: row.caption,
      kind: 'sample',
      id,
      start: 0,
      links: row.pages.map((v) => v[0]),
    }));
    for (const record of decks) {
      models.push({
        title: record.title,
        caption: record.program + ' · ' + record.edition,
        kind: 'pages',
        until: local.reviewBy,
        pages: record.pages,
        start: 0,
        links: Array(record.pages.length).fill('boyle'),
      });
    }
    const match = models[origin];
    if (match) match.start = match.links.indexOf(experiment);
    let active = match ?? models[decks.length ? samples.length : 0],
      end = null,
      request = 0;
    const preview = box('lesson-preview');
    const title = el('h2', {});
    const caption = el('p', { class: 'muted' });
    let review, clip;
    const chooser = select(
      models.map((v, i) => [i, (v.kind === 'pages' ? 'My deck · ' : 'Original · ') + v.title]),
      models.indexOf(active),
      (v) => {
        review?.check();
        if (!v || !models[Number(v)]) return;
        active = models[Number(v)];
        setup();
      },
      { 'aria-label': 'Choose a lesson' },
    );
    const topic = select(
      Object.entries(cards).map(([id, [name]]) => [id, name]),
      '',
      (v) => {
        if (permitted()) active.links[active.start] = v;
      },
      { 'aria-label': 'Experiment for this slide' },
    );
    const pages = select([], 0, (v) => show(Number(v)), { 'aria-label': 'Select slide' });
    const previous = DS.tool('Previous preview', 'chevron-left', () => show(active.start - 1));
    const next = DS.tool('Next preview', 'chevron-right', () => show(active.start + 1));
    const error = el('p', { role: 'alert', class: 'invalid' });
    const launch = btn(
      privateMode ? 'Open classroom tab' : 'Start lesson',
      start,
      'projector',
      'button primary',
    );
    const edit = box(
      'demo-pad lesson-prefs',
      field('Lesson', chooser),
      box('field', text('Start on this slide'), box('preview-pager', previous, pages, next)),
      field(
        'Experiment for this slide',
        topic,
        'Choose a different illustration or experiment at any time during class.',
      ),
      launch,
      error,
      el(
        'p',
        { class: 'footnote' },
        privateMode
          ? 'Your workspace locks when you open the lesson. Share only the new Classroom tab. Check the selected deck and teaching permission before class.'
          : 'Use the arrows or swipe to change slides. Pause for an illustration or an experiment, then come back to the same slide.',
      ),
    );
    const stage = box(
      'lesson-setup',
      box('lesson-title', text('Preview', 'eyebrow'), title, caption),
      preview,
    );
    root.append(
      heading(
        'Classroom',
        'Teach a lesson',
        privateMode
          ? 'Set up the lesson here. Open the classroom tab before you share a screen.'
          : 'Start with an original lesson. Pause on a question and let the class test its prediction.',
        link('All experiments', '#classroom', 'boxes'),
      ),
    );
    const studio = box('teaching-studio');
    if (privateMode && DS.clipStudio) {
      const clips = box('studio-clips');
      clips.hidden = true;
      clip = DS.clipStudio(clips);
      const mode = DS.experiments.choices(
        'Teaching material',
        [
          ['slides', 'Slides', 'presentation'],
          ['clip', 'A video clip', 'video'],
        ],
        'slides',
        (v) => {
          studio.hidden = v === 'clip';
          clips.hidden = v !== 'clip';
          if (clips.hidden) clip.pause();
        },
      );
      root.append(box('lesson-modes', mode.host), clips);
      DS.onLeave(clip.dispose);
    }
    root.append(studio);
    studio.append(box('lesson-layout', stage, edit));
    if (privateMode) {
      if (local && !available)
        studio.append(
          callout(
            'Review due',
            'The source review period has ended. Refresh the selection and repack this workspace before using your decks.',
            'warn',
          ),
        );
      else if (!decks.length)
        studio.append(
          callout(
            'No teaching decks in this copy',
            'Original lessons are available. Add permitted PDF or PowerPoint exports to your private source list and refresh the decks.',
          ),
        );
      else
        studio.append(
          callout(
            'Check each page',
            'The class receives a static copy of the chosen deck and public experiments. Review the rendering here first. Video, animation and speaker notes do not carry over.',
          ),
        );
    } else
      studio.append(
        box(
          'group',
          callout('Have a PEG or a class recording?', [
            text('Use the '),
            el('a', { href: '#private', class: 'inline-action' }, 'private workspace'),
            text(' for materials you’re allowed to show. This public page uses original examples only.'),
          ]),
        ),
      );
    function expireDecks() {
      models.splice(samples.length);
      for (const option of [...chooser.options]) {
        if (Number(option.value) >= samples.length) option.remove();
      }
      studio.append(
        callout(
          'Review due',
          'Refresh the source review and rebuild this workspace before using your decks. Original lessons are still available.',
          'warn',
        ),
      );
      if (active?.kind !== 'pages') return;
      ++request;
      active = null;
      preview.replaceChildren();
      title.textContent = 'Choose an original lesson';
      caption.textContent = 'This deck needs a new review.';
      chooser.prepend(el('option', { value: '', disabled: true }, 'Choose a lesson'));
      chooser.value = '';
      pages.replaceChildren();
      pages.disabled = topic.disabled = launch.disabled = next.disabled = previous.disabled = true;
      error.textContent = 'Deck closed. Review due.';
    }
    function permitted() {
      return active && (active.kind === 'sample' || review?.check());
    }
    function show(index) {
      if (!permitted()) return;
      if (!Number.isInteger(index) || index < 0 || index >= active.links.length) return;
      const ticket = ++request;
      active.start = index;
      topic.value = active.links[index];
      pages.value = String(index);
      previous.disabled = index === 0;
      next.disabled = index === active.links.length - 1;
      launch.disabled = false;
      error.textContent = '';
      if (active.kind === 'sample') {
        const [id, t, p] = samples[active.id].pages[index];
        preview.replaceChildren(DS.present.slide(id, 'Think it through', t, p));
      } else {
        launch.disabled = true;
        const img = el('img', { class: 'project-page', alt: 'Preview of slide ' + (index + 1) });
        preview.replaceChildren(text('Opening preview…', 'muted'));
        img.onload = () => {
          if (ticket !== request || !preview.isConnected || !permitted()) return;
          preview.replaceChildren(img);
          launch.disabled = false;
        };
        img.onerror = () => {
          if (ticket !== request || !preview.isConnected || !permitted()) return;
          preview.replaceChildren(
            callout('No preview', 'Check your source and rebuild the deck before class.', 'warn'),
          );
        };
        img.src = 'data:image/jpeg;base64,' + active.pages[index];
      }
    }
    function setup() {
      if (!permitted()) return;
      pages.disabled = topic.disabled = false;
      title.textContent = active.title;
      caption.textContent = active.caption;
      pages.replaceChildren(
        ...active.links.map((_, i) =>
          el('option', { value: i }, 'Slide ' + (i + 1) + ' of ' + active.links.length),
        ),
      );
      show(active.start);
    }
    function start() {
      if (!permitted()) return;
      if (clip?.pending()) {
        error.textContent =
          'Finish or discard the video question before opening a lesson. The workspace will lock.';
        return;
      }
      error.textContent = '';
      try {
        const model = DiveLessons.selectLesson({ ...active, units: DS.units });
        if (privateMode) {
          if (!DS.project(model))
            error.textContent =
              'Classroom tab blocked. Your preview is still private. Allow a new tab and try again.';
        } else end = DS.present.play(model, launch);
      } catch {
        error.textContent = 'Couldn’t open this lesson. Check the selected material and try again.';
      }
    }
    if (decks.length) review = DS.watchReview((now) => inDate(local.reviewBy, now), expireDecks);
    DS.onLeave(() => {
      ++request;
      review?.stop();
      end?.();
    });
    setup();
  }
  DS.register(
    'teach',
    'Teach a lesson',
    'presentation',
    teach,
    'Step through slides, show a demonstration and resume the same page',
    ['PEG', 'lesson', 'presentation'],
  );
})();
