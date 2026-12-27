// DS-REQ-030/031/034. Reusable classroom controls and registered, self-cleaning demonstrations.
(() => {
  'use strict';
  const { el, box, text, icon, btn } = DS;
  const experiments = new Map();
  function register(spec) {
    if (experiments.has(spec.id)) throw Error('Duplicate classroom experiment');
    experiments.set(spec.id, Object.freeze(spec));
  }
  /** A named group of true toggle buttons, with one selected mode. */
  function choices(title, options, initial, onChange) {
    const items = new Map();
    const host = box('choice-strip');
    host.setAttribute('role', 'group');
    host.setAttribute('aria-label', title);
    function set(value) {
      for (const [key, button] of items) button.setAttribute('aria-pressed', String(value === key));
    }
    for (const [key, label, shape] of options) {
      const button = btn(
        label,
        () => {
          set(key);
          onChange(key);
        },
        shape,
        'choice',
      );
      host.append(button);
      items.set(key, button);
    }
    set(initial);
    return {
      host,
      set,
      disable: (key, off) => {
        items.get(key).disabled = !!off;
      },
    };
  }
  /** Slider labels and accessible values use identical units. */
  function range(name, low, high, step, initial, format, change, units = '', quantity = (v) => v) {
    const output = el('output');
    const slider = el('input', { type: 'range', step: 'any' });
    const moves = Math.round((high - low) / step);
    let value = initial;
    const scale = (v) =>
      Number(
        DS.fields.display(quantity(v), units).toFixed(units === 'depth' ? 2 : units === 'temp' ? 1 : 3),
      );
    function update() {
      const rendered = format(value);
      const unit = DS.fields.label(units);
      slider.min = scale(low);
      slider.max = scale(high);
      slider.value = scale(value);
      slider.setAttribute('aria-label', unit ? name + ' (' + unit + ')' : name);
      slider.setAttribute('aria-description', rendered);
      output.textContent = rendered;
      slider.setAttribute('aria-valuetext', rendered);
    }
    function set(next) {
      value = next;
      update();
    }
    function apply(i) {
      set(Number((low + Math.min(moves, Math.max(0, i)) * step).toFixed(9)));
      change(value);
    }
    DS.steps(slider, moves + 1, () => Math.round((value - low) / step), apply);
    slider.oninput = () =>
      apply(Math.round((moves * (+slider.value - slider.min)) / (slider.max - slider.min)));
    update();
    const host = el('label', { class: 'demo-range' }, box('lab-row', text(name), output), slider);
    return { host, set, update, slider };
  }
  function note(title, words, kind = '') {
    return box(
      'teaching-note ' + kind,
      box('subheading', icon(kind === 'caution' ? 'circle-alert' : 'lightbulb', 18), title),
      el('p', {}, words),
    );
  }
  /** Demonstrations own listeners, resources and animations until the caller explicitly ends the session. */
  function mount(parent, id) {
    const spec = experiments.get(id);
    if (!spec) throw RangeError('Unknown classroom demo.');
    const visual = box('demo-visual');
    const controls = box('demo-controls');
    const detail = box('demo-detail');
    const frame = box('experiment', visual, box('demo-main', controls, detail));
    parent.replaceChildren(frame);
    const dispose = DS.scene.start(visual, spec.description, (stage) => {
      controls.replaceChildren();
      detail.replaceChildren();
      const off = spec.view(stage, controls, detail);
      return () => {
        off?.();
        controls.replaceChildren();
        detail.replaceChildren();
      };
    });
    const close = () => {
      dispose();
      frame.remove();
    };
    close.suspend = dispose.suspend;
    return close;
  }
  DS.experiments = { experiments, register, choices, range, note, mount };
})();
