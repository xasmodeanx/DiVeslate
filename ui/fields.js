// DS-REQ-004/021/022/060–072. Numeric controls retain one canonical value through unit changes.
(() => {
  'use strict';
  const { el, box, text, field, select, fmt, icon } = DS;
  const { footM, psiBar, kgPerLb, cubicFoot } = DiveTools;
  // Display = canonical × factor + offset. Canonical weights here use the source table's pounds.
  const dimensions = {
    depth: [
      ['m', 1],
      ['ft', 1 / footM],
    ],
    altitude: [
      ['m', 1],
      ['ft', 1 / footM],
    ],
    speed: [
      ['m/min', 1],
      ['ft/min', 1 / footM],
    ],
    mass: [
      ['kg', kgPerLb],
      ['lb', 1],
    ],
    weight: [
      ['kg', 1],
      ['lb', 1 / kgPerLb],
    ],
    gauge: [
      ['bar', 1],
      ['psi', 1 / psiBar],
    ],
    temp: [
      ['°C', 1],
      ['°F', 1.8, 32],
    ],
    volume: [
      ['L', 1],
      ['ft³', 1 / cubicFoot],
    ],
    rmv: [
      ['L/min', 1],
      ['ft³/min', 1 / cubicFoot],
    ],
    sac: [
      ['bar/min', 1],
      ['psi/min', 1 / psiBar],
    ],
    ordinary: [
      ['', 1],
      ['', 1],
    ],
  };
  const conversion = (type, metric = DS.metric) => dimensions[type]?.[metric ? 0 : 1] || [type || '', 1];
  const label = (type) => conversion(type)[0];
  const display = (value, type, metric) => {
    const [, k, b = 0] = conversion(type, metric);
    return value * k + b;
  };
  const convert = (value, type, metric) => {
    const [, k, b = 0] = conversion(type, metric);
    // Multiplying before subtracting keeps an exact 28.4 °F at -2 °C.
    if (type === 'temp' && b === 32) return (value * 5 - 160) / 9;
    return (value - b) / k;
  };
  // Report a pair of values the user can enter, without a rounded endpoint
  // falling outside the calculator's own interval. Keep decimal input ungrouped.
  function shownLimit(n, type, low) {
    const converted = display(n, type);
    const step = 10000;
    let tick = Math.round(converted * step);
    const roundTrip = convert(tick / step, type);
    if (low ? roundTrip < n : roundTrip > n) tick += low ? 1 : -1;
    return String(tick / step);
  }
  const quantity = (value, type, digits = 2) =>
    Number.isFinite(value) ? fmt(display(value, type), digits) + ' ' + label(type) : 'Unavailable';
  /** Never round a pressure onto a boundary that the calculation actually crosses. */
  function pressureText(value, limit) {
    const side = DiveTools.comparePressure(value, limit);
    if (side === 0) return limit + ' ATA';
    for (let digits = 3; digits <= 6; digits++) {
      const rounded = Number(value.toFixed(digits));
      if (Math.sign(rounded - limit) === side) return fmt(rounded, digits) + ' ATA';
    }
    return (side > 0 ? '> ' : '< ') + limit + ' ATA';
  }
  const stat = (name, value, detail) =>
    box('stat', text(name), el('strong', {}, value), detail && el('small', {}, detail));
  const strip = (v, digits = 5) => String(Number(v.toFixed(digits)));
  // Fixed-unit entries (including ATA, bar absolute, % and minutes) must
  // remain reproducible even where a thousandth changes the comparison.
  const plain = (value) =>
    value.toLocaleString('en-US', { useGrouping: false, maximumSignificantDigits: 17 });
  function entryText(value, type) {
    const converted = display(value, type);
    if (conversion(type, true)[0] === conversion(type, false)[0]) return plain(converted);
    // Avoid adding conversion noise, e.g. 72.00000000000001 ft. Only remove
    // digits when converting back reproduces the value within round-off.
    const short = Number(converted.toPrecision(15));
    if (Math.abs(convert(short, type) - value) <= Number.EPSILON * 2 * Math.abs(value))
      return plain(short);
    return plain(converted);
  }
  /** Build an input group with private state, unit updates and no implicit blank-to-zero conversion. */
  function form(update, { auto = true } = {}) {
    const items = new Map();
    let active = true;
    const fire = (origin) => {
      if (active) update(origin === 'units' ? 'units' : 'input');
    };
    const add = (id, control) => {
      if (items.has(id)) throw Error('Duplicate input');
      items.set(id, control);
      return control.wrap;
    };
    function number(id, title, value, type = 'ordinary', note = '', options = {}) {
      const input = el('input', {
        type: 'text',
        inputmode: 'decimal',
        name: id,
        autocomplete: 'off',
        spellcheck: 'false',
        maxlength: 20,
        placeholder: options.placeholder || '',
        required: options.optional ? null : '',
        'data-number': id,
      });
      const suffix = text(label(type), 'field-unit');
      const preview = el('span', { class: 'entry-preview', 'aria-hidden': 'true' });
      const amount = box('amount', input, preview, suffix);
      const wrap = field(title, amount, note);
      const full = el('small', { class: 'full-number', 'aria-hidden': 'true' });
      wrap.append(full);
      function showFull() {
        const clipped = document.activeElement === input && input.scrollWidth > input.clientWidth + 1;
        full.textContent = clipped ? 'Full value · ' + input.value + ' ' + label(type) : '';
      }
      input.addEventListener('focus', showFull);
      input.addEventListener('blur', () => full.replaceChildren());
      let canonical = value;
      let invalid = false;
      let original = null;
      function clearPreview() {
        preview.textContent = '';
        delete amount.dataset.rounded;
        input.removeAttribute('aria-description');
        input.removeAttribute('title');
      }
      const refresh = () => {
        const unit = label(type);
        suffix.textContent = unit;
        clearPreview();
        if (invalid) return;
        if (!Number.isFinite(canonical)) {
          input.value = '';
          return;
        }
        if (original?.unit === unit) {
          input.value = original.raw;
          return;
        }
        const exact = entryText(canonical, type);
        const fixed = conversion(type, true)[0] === conversion(type, false)[0];
        // Never replace a selection when the input receives focus. The exact
        // value stays in the control even when the display uses a preview.
        input.value = exact;
        if (fixed || exact.length <= 9) return;
        // Long converted values fit on a phone as clearly marked previews.
        // Editing, selecting and copying use the unrounded value.
        const rounded = strip(display(canonical, type), ['rmv', 'volume', 'sac'].includes(type) ? 4 : 3);
        if (Number(rounded) === 0 || rounded === exact) return;
        const hint = 'Rounded display. Select to see ' + exact + ' ' + unit + '.';
        input.title = hint;
        input.setAttribute('aria-description', hint);
        amount.dataset.rounded = 'true';
        preview.textContent = '≈ ' + rounded;
      };
      const render = () => {
        refresh();
        showFull();
        // Reserve the whole row for long converted defaults before focus.
        // Do not reflow the form under the user's fingers while they type.
        wrap.classList.toggle('wide-amount', input.value.length > 8);
      };
      const parse = () => {
        clearPreview();
        const raw = input.value.trim();
        const n = /^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw) ? Number(raw) : NaN;
        invalid = !Number.isFinite(n);
        canonical = invalid ? null : convert(n, type);
        original = invalid ? null : { unit: label(type), raw };
        if (options.optional && !raw) invalid = false;
        input.setAttribute('aria-invalid', String(invalid));
      };
      const set = (next) => {
        original = null;
        canonical = next;
        invalid = false;
        input.removeAttribute('aria-invalid');
        render();
      };
      const get = () => {
        if (invalid || (canonical == null && !options.optional)) {
          input.setAttribute('aria-invalid', 'true');
          throw Object.assign(
            RangeError('Check “' + title + '”. Use a number with a decimal point and no commas.'),
            { fields: [id] },
          );
        }
        return canonical;
      };
      input.addEventListener('input', () => {
        parse();
        showFull();
        options.changed?.(canonical);
        fire();
      });
      render();
      return add(id, { input, wrap, render, get, set, showFull, title, type, malformed: () => invalid });
    }
    function pick(id, title, options, initial, changed, note) {
      const input = select(
        options,
        initial,
        (value) => {
          changed?.(value);
          fire();
        },
        { name: id },
      );
      const wrap = field(title, input, note);
      return add(id, {
        input,
        wrap,
        get: () => input.value,
        set: (value) => {
          input.value = String(value);
        },
      });
    }
    function tick(id, title, value = false, changed) {
      const input = el('input', {
        type: 'checkbox',
        name: id,
        checked: value,
        onchange: () => {
          changed?.(input.checked);
          fire();
        },
      });
      return add(id, {
        input,
        wrap: el('label', { class: 'tick' }, input, text(title)),
        get: () => input.checked,
        set: (v) => {
          input.checked = v;
        },
      });
    }
    const revise = () => {
      for (const control of items.values()) control.render?.();
      if (auto) fire('units');
    };
    document.addEventListener('diveunits', revise);
    const checkWidth = () => {
      for (const control of items.values())
        if (control.input === document.activeElement) control.showFull?.();
    };
    window.addEventListener('resize', checkWidth);
    function dispose() {
      active = false;
      document.removeEventListener('diveunits', revise);
      window.removeEventListener('resize', checkWidth);
      for (const c of items.values()) c.input.oninput = null;
      items.clear();
    }
    /** The same rule can reject multiple related values. Keep malformed input
     * marked even if another field now owns the first error message. */
    function feedback(statusId, error) {
      for (const [name, control] of items) {
        const { input, wrap } = control;
        const rejected = !wrap.hidden && error?.fields?.includes(name);
        if (rejected) {
          input.setAttribute('aria-invalid', 'true');
          input.setAttribute('aria-describedby', statusId);
        } else if (input.getAttribute('aria-describedby') === statusId) {
          input.removeAttribute('aria-describedby');
          if (!control.malformed?.()) input.removeAttribute('aria-invalid');
        }
      }
    }
    function describe(error) {
      const { fields, min, max } = error;
      if (fields?.length !== 1 || !Number.isFinite(min) || !Number.isFinite(max)) return error.message;
      const control = items.get(fields[0]);
      if (!control?.type || control.wrap.hidden || !label(control.type)) return error.message;
      const { type, title } = control;
      const from = shownLimit(min, type, true),
        to = shownLimit(max, type, false);
      if (Number(from) > Number(to)) return error.message;
      return 'Use ' + from + ' to ' + to + ' ' + label(type) + ' for “' + title + '”.';
    }
    return {
      number,
      pick,
      tick,
      dispose,
      revise,
      feedback,
      describe,
      get: (id) => items.get(id).get(),
      set: (id, value) => items.get(id).set(value),
      show: (id, visible) => {
        const item = items.get(id);
        item.wrap.hidden = !visible;
        item.input.disabled = !visible;
      },
      input: (id) => items.get(id).input,
      values: () =>
        Object.fromEntries([...items].filter(([, c]) => !c.wrap.hidden).map(([id, c]) => [id, c.get()])),
    };
  }

  /** Presets identify example station pressure, never weather. Editing a value marks the site as custom. */
  function environment(inputs, source = {}, extra = false) {
    const entries = [
      ['sea', 'Sea level · standard'],
      ...DiveCatalog.map((s) => [s.id, s.name + ' · example']),
      ['custom', 'Custom pressure'],
    ];
    extra = extra && typeof DivePlanning !== 'undefined';
    if (extra) entries.push(['reference', 'Reference case · 0.09985 bar/m']);
    const selection = source.site || 'sea';
    const update = (value) => {
      if (value === 'custom') return;
      const site = DiveCatalog.find((s) => s.id === value);
      inputs.set('stationBar', site?.stationBar || DiveTools.atm);
      inputs.set('density', value === 'reference' ? DivePlanning.comparisonDensity : 1000);
    };
    const manual = () => inputs.set('site', 'custom');
    const choice = inputs.pick('site', 'Site pressure', entries, selection, update);
    const bar = inputs.number(
      'stationBar',
      'Station pressure',
      source.stationBar ?? DiveTools.atm,
      'bar abs',
      'Use local pressure before correction to sea level.',
      { changed: manual },
    );
    const density = inputs.pick(
      'density',
      'Water',
      [
        ['1000', 'Fresh · 1,000 kg/m³'],
        ['1025', 'Salt · 1,025 kg/m³'],
        ...(extra ? [[String(DivePlanning.comparisonDensity), 'Reference · 0.09985 bar/m']] : []),
      ],
      String(source.density ?? 1000),
      () => {
        if (inputs.get('site') === 'reference') manual();
      },
    );
    return box(
      'form-section env-section',
      box('subheading', icon('waves', 18), 'Conditions'),
      choice,
      box('form-grid', density, bar),
    );
  }
  /** Rated tank or internal volume. The two capacity definitions cannot be submitted at the same time. */
  function cylinder(inputs, seed = {}) {
    const toggle = (value) => {
      inputs.show('waterL', value === 'water');
      for (const name of ['ratedFt3', 'ratedPsi']) inputs.show(name, value === 'rated');
    };
    const choice = inputs.pick(
      'capacity',
      'Cylinder capacity',
      [
        ['al80', 'AL80 · 77.4 ft³ at 3,000 psi'],
        ['rated', 'Rated gas volume'],
        ['water', 'Internal water volume'],
      ],
      seed.capacity || 'al80',
      toggle,
    );
    const water = inputs.number('waterL', 'Water capacity', seed.waterL ?? 12, 'L');
    const volume = inputs.number('ratedFt3', 'Rated capacity', seed.ratedFt3 ?? 77.4, 'ft³');
    const pressure = inputs.number('ratedPsi', 'Rated pressure', seed.ratedPsi ?? 3000, 'psi');
    toggle(seed.capacity || 'al80');
    return box(
      'form-section',
      box('subheading', icon('cylinder', 18), 'Cylinder'),
      choice,
      box('form-grid', water, volume, pressure),
    );
  }
  const tank = (q) =>
    q.capacity === 'water'
      ? { waterL: q.waterL }
      : q.capacity === 'rated'
        ? { ratedFt3: q.ratedFt3, ratedPsi: q.ratedPsi }
        : { ratedFt3: 77.4, ratedPsi: 3000 };
  /** Carry selected study inputs for one navigation only. Never serialize a draft into history or storage. */
  let next = null;
  function take(path) {
    if (next?.path !== path) return null;
    const value = next.value;
    next = null;
    return value;
  }
  function send(path, value) {
    next = { path, value };
    location.hash = path;
  }
  document.addEventListener('diveslate-lock', () => {
    next = null;
  });
  window.addEventListener('pagehide', () => {
    next = null;
  });
  window.addEventListener('hashchange', () => {
    if (next && location.hash !== '#' + next.path) next = null;
  });
  /** Reject a stale numerical result before creating any downstream action. */
  function study(method, input) {
    const value = DiveTools[method](input);
    if ((method === 'plan' ? value?.audit?.coverage?.version : value?.intervalVersion) !== 1)
      throw RangeError(
        'The interval check is unavailable. Reload this edition before studying a profile.',
      );
    return value;
  }
  DS.fields = {
    study,
    pressureText,
    label,
    display,
    convert,
    quantity,
    stat,
    form,
    environment,
    cylinder,
    tank,
    take,
    send,
    strip,
  };
})();
