// DS-REQ-070/071/072. Study editor with explicit prior dives and a memory-only group.
(() => {
  'use strict';
  const { el, box, text, btn, tool, icon, link, heading, callout, select, fmt } = DS;
  const { quantity: q, form, environment, take } = DS.fields;
  const P = typeof DivePlanning === 'undefined' ? null : DivePlanning,
    M = DiveExposure;
  const group = { people: [], road: null, editing: null };
  const resetGroup = () => {
    group.people = [];
    group.road = null;
    group.editing = null;
  };
  document.addEventListener('diveslate-lock', resetGroup);
  window.addEventListener('pagehide', resetGroup);
  const policy = () =>
    el(
      'details',
      { class: 'math-note' },
      el('summary', {}, 'How this study works'),
      box(
        'stack',
        el(
          'p',
          {},
          'Open circuit · ZH-L16C. The model uses 16 compartments to represent gas uptake and release at different rates. In the first, nitrogen takes 4 minutes to close half the pressure gap and helium takes 1.51 minutes at constant pressure. GF means gradient factor.',
        ),
        el(
          'p',
          {},
          'The model checks a direct ascent on the last level gas first. For decompression, it uses a 3 m grid, one-minute stop increments and a gradient factor that increases from the first stop to the surface. Switches take no time. A check covers each ascent and stop, including the time between plotted samples. Failure to finish a check withholds the table.',
        ),
        el(
          'p',
          {},
          'This study omits oxygen dose, equipment failures and many individual risk factors. Numerical agreement with a reference implementation cannot establish fitness for a dive.',
        ),
        DS.privateMode
          ? text('Read docs/MODEL.md in your local checkout.', 'muted small')
          : el(
              'a',
              {
                class: 'more',
                href: 'https://github.com/xasmodeanx/DiVeslate/blob/main/docs/MODEL.md',
                rel: 'noopener noreferrer',
                target: '_blank',
              },
              'Model notes and comparison cases',
              icon('external-link', 15),
            ),
      ),
    );
  function presets(name) {
    const base = {
      site: 'sea',
      stationBar: 1.01325,
      density: 1000,
      depthM: 18,
      bottomMin: 25,
      mix: { o2: 21, he: 0 },
      gfLow: 30,
      gfHigh: 85,
      downMMin: 18,
      upMMin: 9,
      rmvLMin: 18,
      lastStopM: 3,
      switches: [],
      levels: [],
      initial: 'equilibrium',
    };
    if (name === 'reference')
      return {
        ...base,
        depthM: 35,
        bottomMin: 40,
        downMMin: 20,
        upMMin: 10,
        site: 'reference',
        density: P.comparisonDensity,
      };
    if (name === 'nitrox')
      return { ...base, depthM: 24, mix: { o2: 32, he: 0 }, bottomMin: 30, density: 1025 };
    if (name === 'trimix')
      return {
        ...base,
        depthM: 45,
        mix: { o2: 21, he: 35 },
        bottomMin: 30,
        downMMin: 20,
        upMMin: 10,
        density: 1025,
        switches: [
          { depthM: 21, o2: 50, he: 0 },
          { depthM: 6, o2: 100, he: 0 },
        ],
      };
    return base;
  }
  // The same model key can refer to more than one field. Preserve the editor
  // that supplied each value, including repeated gas rows and travel settings.
  function fromEditor(editor, read, prefix = '', names = {}) {
    try {
      return read();
    } catch (error) {
      if (error instanceof RangeError) {
        error.editor = editor;
        error.prefix = prefix;
        error.fields = error.fields?.map((field) => names[field] ?? field);
      }
      throw error;
    }
  }
  /** Row editors own their field listeners. Removing an incomplete row must clear its error and handlers. */
  function rows(kind, initial, update) {
    const isLevel = kind === 'level';
    const items = [];
    const host = box('dynamic-rows');
    const add = btn(
      isLevel ? 'Add shallower level' : 'Add ascent switch',
      () => append({}, true),
      'plus',
    );
    const refresh = () => {
      items.forEach((row, i) => {
        row.index.textContent = (isLevel ? 'Level ' : 'Switch ') + (i + 1);
      });
      add.disabled = items.length >= (isLevel ? 8 : 5);
    };
    function append(seed, notify) {
      const fields = form(update, { auto: false });
      const index = el('strong');
      const remove = tool(isLevel ? 'Remove level' : 'Remove switch', 'trash-2', () => {
        const where = items.indexOf(item);
        if (where < 0) return;
        fields.dispose();
        items.splice(where, 1);
        frame.remove();
        refresh();
        update();
        add.focus();
      });
      const frame = box('dynamic-row', box('lab-row', index, remove));
      if (isLevel)
        frame.append(
          box(
            'form-grid',
            fields.number('depthM', 'Level depth', seed.depthM, 'depth'),
            fields.number('holdMin', 'Hold', seed.holdMin, 'min'),
          ),
        );
      else
        frame.append(
          fields.pick(
            'depthM',
            'Switch depth',
            [
              ['', 'Choose a depth'],
              ...Array.from({ length: 39 }, (_, i) => {
                const m = (i + 1) * 3;
                return [String(m), m + ' m · ' + fmt(m / 0.3048, 1) + ' ft'];
              }),
            ],
            String(seed.depthM || ''),
          ),
          box(
            'form-grid',
            fields.number('o2', 'Oxygen', seed.o2, '%'),
            fields.number('he', 'Helium', seed.he ?? 0, '%'),
          ),
        );
      const item = { index, fields };
      items.push(item);
      refresh();
      host.append(frame);
      if (notify) {
        update();
        fields.input('depthM').focus();
      }
    }
    for (const item of initial) append(item, false);
    return {
      wrap: box('stack', host, add),
      get: () =>
        items.map(({ fields, index }) =>
          fromEditor(
            fields,
            () => {
              const v = fields.values();
              if (!v.depthM) throw RangeError('Complete each added level or switch, or remove the row.');
              if (!isLevel) M.fractions(v);
              return { ...v, depthM: Number(v.depthM) };
            },
            index.textContent + ' · ',
          ),
        ),
      clearFeedback: (status) => items.forEach(({ fields }) => fields.feedback(status)),
      dispose: () => items.forEach((item) => item.fields.dispose()),
    };
  }
  const sub = (title, shape, ...content) =>
    box('form-section', box('subheading', icon(shape, 18), title), content);
  const grid = (...list) => box('form-grid', list);

  // Only earlier completed dives can supply tissue state. A later dive keeps its
  // inputs until the diver has reviewed it against its new starting pressure.
  function editor(mount, start, history, replace, slot, following) {
    const seed = { ...presets('air'), ...start };
    const prior = history.at(-1);
    const F = form(schedule, { auto: false });
    const inputs = box('panel stack lab-controls');
    const result = el('section', {
      class: 'lab-results stack',
      'aria-label': 'Profile results',
      tabindex: -1,
    });
    const summary = el('span', { class: 'tool-preview', role: 'status', id: 'profile-status' });
    const jumpLabel = text('View profile');
    const jump = btn(
      jumpLabel,
      () => {
        const target = current
          ? result
          : Array.from(inputs.querySelectorAll('[aria-invalid="true"]:not([disabled])')).find(
              (node) => node.getClientRects().length,
            ) || title;
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: current ? 'start' : 'center' });
      },
      'arrow-down',
    );
    const mobile = box('calc-preview', summary, jump);
    let current = null,
      disposeChart = null,
      alive = true,
      timer = 0;
    const previous = box('study-history');
    const levels = rows('level', seed.levels || [], schedule);
    const switches = rows('switch', seed.switches || [], schedule);
    const sequence = history.length + 1;
    const more = following.length > 0;
    const next = btn(
      more ? 'Review dive ' + (sequence + 1) : 'Add a repeat dive',
      () => {
        if (!current) return;
        if (more) {
          replace(following[0], [...history, current], slot, following.slice(1));
          return;
        }
        const nextSeed = { ...current.input, levels: [], switches: [], travel: null, interval: 60 };
        replace(nextSeed, [...history, current], slot);
      },
      more ? 'arrow-right' : 'plus',
    );
    const back = btn(
      'Return to previous dive',
      () => {
        if (!prior || !current) return;
        replace(prior.input, history.slice(0, -1), slot, [current.input, ...following]);
      },
      'arrow-left',
      'plain-button',
    );
    const remove = btn(
      'Remove dive ' + sequence,
      () => {
        if (!prior || more) return;
        const close = () => document.getElementById('notice').close();
        DS.message(
          'Remove dive ' + sequence + '?',
          el(
            'p',
            {},
            'This removes the last dive and the surface interval before it from your draft. ' +
              (slot === null
                ? 'Earlier dives stay in the draft.'
                : 'The group keeps its existing history until you update this diver.'),
          ),
          box(
            'actions',
            btn('Keep dive', close, null, 'button'),
            btn(
              'Remove last dive',
              () => {
                close();
                replace(prior.input, history.slice(0, -1), slot);
              },
              'trash-2',
            ),
          ),
        );
      },
      'trash-2',
      'plain-button',
    );
    const add = btn(
      slot === null ? 'Add diver to road study' : 'Update diver in road study',
      () => {
        if (!current || more) return;
        const item = {
          dives: [...history, current],
          surface: current.plan.final,
          site: current.input.site,
          sinceMin: slot === null ? 0 : group.people[slot].sinceMin,
        };
        if (slot === null) group.people.push(item);
        else group.people[slot] = item;
        if (group.road) {
          group.road.historyComplete = false;
          if (slot === 0) group.road.routeComplete = false;
        }
        group.editing = null;
        location.hash = 'lab/road';
      },
      'mountain-snow',
      'button primary',
    );
    const actions = box(
      'stack study-actions',
      more &&
        el(
          'p',
          { class: 'footnote' },
          'Review the remaining dives in order before sending this history to the road study.',
        ),
      next,
      add,
    );
    const n = F.number;
    const measured = () => F.get('initial') === 'arrival';
    const arrival = () => {
      if (prior) return;
      for (const id of ['originBar', 'approachMin', 'restMin']) F.show(id, measured());
    };
    const travel = () => {
      for (const id of ['travelO2', 'travelHe', 'travelDepth']) F.show(id, F.get('hasTravel'));
    };
    const title = el(
      'h2',
      { tabindex: -1 },
      'Dive ' + sequence + (more ? ' of ' + (sequence + following.length) : ''),
    );
    inputs.append(
      box(
        'lab-row',
        title,
        text(slot === null ? 'Input study' : 'Diver ' + (slot + 1) + ' · draft', 'badge'),
      ),
    );
    if (slot !== null)
      inputs.append(
        el(
          'p',
          { class: 'footnote' },
          'The group keeps its original history until you update this diver. Leaving this draft discards your edits.',
        ),
      );
    if (more)
      inputs.append(
        callout(
          'Later dives kept',
          'Review each later dive again. Its starting tissue pressures depend on this dive and the time between them.',
        ),
      );
    if (prior) {
      for (const [i, row] of history.entries()) {
        previous.append(
          box(
            'study-anchor',
            text('Dive ' + (i + 1)),
            text(
              q(row.input.depthM, 'depth', 1) +
                ' · ' +
                DivePlanning.readableMix(row.input.mix) +
                ' · ' +
                fmt(row.plan.runtimeMin, 1) +
                ' min',
            ),
          ),
        );
      }
      inputs.append(
        previous,
        n(
          'interval',
          'Minutes at the surface',
          seed.interval ?? 60,
          'min',
          'Tissues carry over on air at the same site pressure.',
        ),
        box('actions', back, !more && remove),
      );
    }
    inputs.append(
      grid(
        n('depthM', 'Bottom depth', seed.depthM, 'depth'),
        n('bottomMin', 'Elapsed bottom time', seed.bottomMin, 'min', 'Includes descent.'),
      ),
      grid(n('o2', 'Oxygen', seed.mix.o2, '%'), n('he', 'Helium', seed.mix.he, '%')),
      grid(
        n('downMMin', 'Descent rate', seed.downMMin, 'speed'),
        n('upMMin', 'Ascent rate', seed.upMMin, 'speed'),
      ),
      grid(n('gfLow', 'GF low', seed.gfLow, '%'), n('gfHigh', 'GF high', seed.gfHigh, '%')),
      grid(
        n('rmvLMin', 'RMV', seed.rmvLMin, 'rmv'),
        F.pick(
          'lastStopM',
          'Last stop grid',
          [
            ['3', '3 m · 9.8 ft'],
            ['6', '6 m · 19.7 ft'],
          ],
          String(seed.lastStopM),
          null,
          'Choosing 6 m skips 3 m only if the stop sequence reaches 6 m.',
        ),
      ),
    );
    if (!prior) {
      inputs.append(
        environment(F, seed, true),
        sub(
          'Before this dive',
          'history',
          F.pick(
            'initial',
            'Starting tissues',
            [
              ['equilibrium', 'Equilibrium on air at this site'],
              ['arrival', 'Travel to the site first'],
            ],
            seed.initial || 'equilibrium',
            arrival,
          ),
          n(
            'originBar',
            'Earlier station pressure',
            seed.originBar ?? 1.01325,
            'bar abs',
            'Start at equilibrium here.',
          ),
          grid(
            n('approachMin', 'Travel time', seed.approachMin ?? 90, 'min'),
            n('restMin', 'At site before dive', seed.restMin ?? 60, 'min'),
          ),
          el(
            'p',
            { class: 'footnote' },
            'The arrival study models one linear pressure change and a surface interval on air. Enter prior dives as a sequence.',
          ),
        ),
      );
      arrival();
    } else inputs.append(comparisonSite(prior.input));
    inputs.append(
      sub(
        'Additional levels',
        'layers-3',
        el(
          'p',
          { class: 'footnote' },
          'Hold on the same gas at successively shallower depths before the final ascent.',
        ),
        levels.wrap,
      ),
      sub(
        'Travel and ascent gases',
        'cylinder',
        F.tick('hasTravel', 'Use a descent travel gas', !!seed.travel, travel),
        grid(
          n('travelO2', 'Travel O₂', seed.travel?.o2 ?? 21, '%'),
          n('travelHe', 'Travel He', seed.travel?.he ?? 0, '%'),
        ),
        n('travelDepth', 'Change to bottom gas at', seed.travel?.depthM ?? 9, 'depth'),
        el(
          'p',
          { class: 'footnote' },
          'Add ascent mixes deepest first. The model may ignore these if it projects a direct ascent.',
        ),
        switches.wrap,
      ),
      actions,
      policy(),
    );
    travel();
    function comparisonSite(source) {
      return box(
        'calculation-note',
        el('strong', {}, 'Same site for this sequence'),
        el('p', {}, fmt(source.stationBar, 5) + ' bar absolute · ' + fmt(source.density, 2) + ' kg/m³.'),
      );
    }
    function read() {
      const data = F.values();
      const site = prior?.input.site ?? data.site;
      const stationBar = prior?.input.stationBar ?? data.stationBar;
      const density = prior?.input.density ?? Number(data.density);
      let initial = 'equilibrium';
      if (prior) {
        M.bounded(data.interval, 0.01, 43200, 'Set the surface interval between dives.');
        initial = M.advance(prior.plan.final, stationBar, data.interval, M.rest);
      } else if (data.initial === 'arrival') {
        M.water({ stationBar, density });
        M.bounded(data.restMin, 0, 43200, 'Set the time spent at the site before the dive.', 'restMin');
        const stages = [{ minutes: data.approachMin, toBar: stationBar }];
        if (data.restMin > 0) stages.push({ minutes: data.restMin, toBar: stationBar });
        initial = fromEditor(F, () => DiveJourney.approach({ initialBar: data.originBar, stages }), '', {
          stationBar: 'originBar',
        });
      }
      const travelGas = data.hasTravel
        ? { o2: data.travelO2, he: data.travelHe, depthM: data.travelDepth }
        : null;
      if (travelGas)
        fromEditor(F, () => M.fractions(travelGas), 'Travel gas · ', { o2: 'travelO2', he: 'travelHe' });
      return {
        ...data,
        site,
        density,
        stationBar,
        history: initial,
        mix: { o2: data.o2, he: data.he },
        lastStopM: Number(data.lastStopM),
        levels: levels.get(),
        switches: switches.get(),
        travel: travelGas,
      };
    }
    function compute() {
      if (!alive) return;
      try {
        const input = read();
        const plan = DS.fields.study('plan', input);
        result.replaceChildren();
        disposeChart = DS.modelView.profile(result, plan);
        summary.textContent =
          'Study · ' + fmt(plan.runtimeMin, 1) + ' min total · ' + fmt(plan.stopMin, 0) + ' min stops';
        current = { input, plan };
        jumpLabel.textContent = 'View profile';
        jump.disabled = false;
        back.disabled = false;
        next.disabled = !more && history.length >= 11;
        add.disabled = more || (slot === null && group.people.length >= 12);
        const other = group.people.find((_, i) => i !== slot);
        if (
          other &&
          (other.site !== input.site || Math.abs(other.surface.ambientBar - plan.stationBar) > 1e-8)
        ) {
          add.disabled = true;
          result.prepend(
            callout(
              'Different starting stations',
              'Match the other divers’ site and station pressure or start a new group in the road study.',
              'warn',
            ),
          );
        }
      } catch (error) {
        current = null;
        back.disabled = next.disabled = add.disabled = true;
        const editor = error.editor ?? F;
        const message =
          error instanceof RangeError
            ? (error.prefix ?? '') + editor.describe(error)
            : 'Check the selected inputs. No result is available.';
        const extra = error.code?.startsWith?.('interval-')
          ? slot !== null
            ? ' The group keeps its earlier history.'
            : ' This draft stays out of the road study.'
          : '';
        summary.textContent = 'No study · ' + message + extra;
        mobile.classList.add('preview-caution');
        jumpLabel.textContent = 'Review inputs';
        jump.disabled = false;
        editor.feedback(summary.id, error);
        result.replaceChildren(callout('No profile available', message + extra, 'warn'));
      }
    }
    function schedule(immediate = false) {
      if (!alive) return;
      clearTimeout(timer);
      F.feedback(summary.id);
      levels.clearFeedback(summary.id);
      switches.clearFeedback(summary.id);
      current = null;
      disposeChart?.();
      disposeChart = null;
      back.disabled = next.disabled = add.disabled = true;
      result.replaceChildren(el('p', { class: 'muted' }, 'Checking this profile…'));
      mobile.classList.remove('preview-caution');
      jump.disabled = true;
      summary.textContent = 'Checking this profile…';
      if (immediate === true) compute();
      else timer = setTimeout(compute, 115);
    }
    const units = () => {
      if (prior)
        previous.querySelectorAll('.study-anchor').forEach((node, i) => {
          const row = history[i];
          node.lastChild.textContent =
            q(row.input.depthM, 'depth', 1) +
            ' · ' +
            P.readableMix(row.input.mix) +
            ' · ' +
            fmt(row.plan.runtimeMin, 1) +
            ' min';
        });
      schedule();
    };
    document.addEventListener('diveunits', units);
    mount.append(mobile, box('lab-layout', inputs, result));
    schedule(true);
    return () => {
      alive = false;
      clearTimeout(timer);
      disposeChart?.();
      F.dispose();
      levels.dispose();
      switches.dispose();
      document.removeEventListener('diveunits', units);
    };
  }

  function underwater(root) {
    const stage = box('lab-stage');
    let dispose;
    const picker = select(
      [
        ['', 'Choose an example…'],
        ['air', 'Shallow air'],
        ['nitrox', 'Nitrox · salt water'],
        ['trimix', 'Trimix · two switches'],
        ['reference', 'Numerical comparison'],
      ],
      '',
      (name) => {
        if (name) {
          switchTo(presets(name), [], null);
          picker.value = '';
        }
      },
      { 'aria-label': 'Load a profile example' },
    );
    const count = group.people.length;
    const intro = box(
      'lab-row lab-start',
      box(
        'actions',
        picker,
        btn('Start over', () => switchTo(presets('air'), [], null), 'rotate-ccw', 'plain-button'),
      ),
      link(
        count ? 'Road study · ' + count + ' in group' : 'Road study · example',
        '#lab/road',
        'mountain-snow',
      ),
    );
    root.append(
      heading(
        'ZH-L16C · Model study',
        'Profile lab',
        'Inspect a simulated dive, compare gas changes and carry its tissue state into a repeat dive.',
      ),
      callout(
        'Study only',
        'Never use these times, gases or stops to conduct a dive. This model has numerical comparison tests and no operational validation.',
        'warn',
      ),
      intro,
      stage,
    );
    function switchTo(input, history, slot, following = []) {
      const navigating = !!dispose;
      dispose?.();
      stage.replaceChildren();
      dispose = editor(stage, input, history, switchTo, slot, following);
      if (navigating) {
        const title = stage.querySelector('.lab-controls h2');
        title.focus({ preventScroll: true });
        title.scrollIntoView({ block: 'center' });
      }
    }
    const incoming = take('lab');
    const slot = group.editing;
    const person = slot !== null ? group.people[slot] : null;
    group.editing = null;
    if (person) switchTo(person.dives.at(-1).input, person.dives.slice(0, -1), slot);
    else switchTo(incoming || presets('air'), [], null);
    DS.onLeave(() => dispose?.());
  }
  function lab(root, [mode]) {
    if (mode === 'road') DS.drive(root, group, presets, resetGroup);
    else underwater(root);
  }
  DS.register(
    'lab',
    'Profile lab',
    'activity',
    lab,
    'Bühlmann ZH-L16C · decompression, gradient factors, gas switches and repeat dives',
    [
      'deco',
      'GF',
      'tech',
      'Bühlmann',
      'ZHL16C',
      'planning',
      'dive planning',
      'tech planning',
      'deco planning',
      'trimix',
      'repetitive dive',
      'surface interval',
    ],
  );
  DS.commands.push({
    href: '#lab/road',
    label: 'Road study',
    shape: 'mountain-snow',
    subtitle: 'Altitude and camp after diving · compare group exposures',
    tags: [
      'higher altitude',
      'camping',
      'post dive altitude',
      'drive to camp',
      'offgas',
      'offgassing after diving',
      'altitude travel',
      'ascent to altitude',
    ],
  });
})();
