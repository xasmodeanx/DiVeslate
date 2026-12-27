// DS-REQ-004/030/034. The prediction, controls and result work without a renderer.
// Moving the camera never feeds a value back into a demonstration.
(() => {
  'use strict';
  const { btn, el, box, icon } = DS;
  const { pad, foot, reset, readings } = DS.teaching;
  const { register, range } = DS.experiments;

  /** Keep one set of inputs per live question. The diagram and the written
   * answer receive the same model, including during a renderer retry. */
  function activity(spec) {
    const { id, title, tag, shape, description } = spec;
    register({ id, title, tag, shape, description, prepare });
    function prepare(controls, detail) {
      const data = Object.fromEntries(spec.inputs.map((x) => [x.key, x.value]));
      const initial = { ...data };
      let visible = false;
      let suspended = false;
      let stop = false;
      let current;
      let message;
      let diagram;
      let read;
      let pending;
      // A preset changes the apparatus exactly as a drag would. In a
      // release experiment, hold it level again before making a prediction.
      function change(pairs, action = 'preset') {
        if (stop || suspended) return;
        Object.assign(data, pairs);
        if (spec.holdToMove) visible = false;
        refresh(action);
      }
      const inputs = spec.inputs.map((x) => {
        const item = range(
          x.name,
          x.min,
          x.max,
          x.step,
          x.value,
          x.format,
          (number) => change({ [x.key]: number }, 'input'),
          x.units,
        );
        // The native control speaks its value. One polite announcement
        // summarizes the answer after continuous movement has stopped.
        item.host.querySelector('output').setAttribute('aria-live', 'off');
        return item;
      });
      const more = spec.presets?.map(([label, values, glyph]) =>
        btn(
          label,
          () => change(typeof values === 'function' ? values(data) : values),
          glyph,
          'button compact',
        ),
      );
      const reveal = btn(
        spec.action,
        () => {
          if (stop || suspended) return;
          visible = !visible;
          refresh('reveal');
        },
        'eye',
        'button primary',
      );
      const again = reset(() => {
        if (stop || suspended) return;
        Object.assign(data, initial);
        visible = false;
        refresh('reset');
      });
      const label = el('h2');
      const explanation = el('p');
      const announce = el('div', { class: 'visually-hidden', role: 'status', 'aria-atomic': 'true' });
      const summary = box('demo-pad observation', label, explanation, announce);
      const options = box('actions', reveal, again);
      controls.append(
        pad(
          spec.question,
          ...inputs.map((item) => item.host),
          more?.length ? box('actions', more) : null,
          options,
        ),
      );
      const limit = foot('');
      detail.append(summary, limit);

      function narrate(action) {
        clearTimeout(pending);
        if (action === 'init' || suspended || stop) return;
        const words = message.speak || message.heading + '. ' + message.text;
        pending = setTimeout(
          () => {
            if (!suspended && !stop && announce.isConnected) announce.textContent = words;
          },
          action === 'input' ? 260 : 0,
        );
      }
      function render(action) {
        if (!diagram) return;
        read(...message.rows);
        diagram.update(current, visible, action);
      }
      function refresh(action) {
        if (stop) return;
        inputs.forEach((x, i) => x.set(data[spec.inputs[i].key]));
        current = spec.calculate(data);
        message = spec.explain(current, visible);
        const name = visible ? spec.hide : spec.action;
        if (reveal.textContent !== name)
          reveal.replaceChildren(icon(visible ? 'rotate-ccw' : 'eye', 17), name);
        summary.dataset.revealed = String(visible);
        label.textContent = message.heading;
        explanation.textContent = message.text;
        limit.textContent = typeof spec.limit === 'function' ? spec.limit(current) : spec.limit;
        narrate(action);
        render(action);
      }
      const units = () => refresh('units');
      refresh('init');
      document.addEventListener('diveunits', units);
      return {
        attach(stage) {
          read = readings(stage, message.rows.length);
          diagram = spec.diagram(stage);
          render('attach');
          return () => {
            const old = diagram;
            diagram = read = null;
            old?.dispose?.();
          };
        },
        suspend(paused) {
          suspended = paused;
          if (paused) clearTimeout(pending);
        },
        dispose() {
          if (stop) return;
          stop = true;
          clearTimeout(pending);
          document.removeEventListener('diveunits', units);
        },
      };
    }
  }

  /** A fixed pool of cylinders fits a moving path without allocating geometry
   * during a drag. The cone points from the source toward the observer. */
  function ray(s, parent, material, { dashed = false, width = 0.027, head = true } = {}) {
    const shaft = s.group(parent);
    const count = dashed ? 15 : 1;
    for (let i = 0; i < count; i++) {
      s.cyl(shaft, material, width, (dashed ? 0.48 : 1) / count, [0, (i + 0.5) / count, 0], 'y', 10);
    }
    const arrow = head && s.cyl(parent, material, 0.002, 0.235, [0, 0, 0], 'y', 18, 0.105);
    const start = new s.T.Vector3();
    const delta = new s.T.Vector3();
    const up = new s.T.Vector3(0, 1, 0);
    return (from, to, show = true) => {
      start.set(...from);
      delta.set(...to).sub(start);
      const distance = delta.length();
      shaft.visible = show && distance > 0.001;
      if (arrow) arrow.visible = shaft.visible;
      if (!shaft.visible) return;
      shaft.position.copy(start);
      shaft.scale.y = distance;
      shaft.quaternion.setFromUnitVectors(up, delta.normalize());
      if (arrow) {
        arrow.position.copy(start).addScaledVector(delta, 0.55 * distance);
        arrow.quaternion.copy(shaft.quaternion);
        arrow.scale.setScalar(Math.min(1, distance * 1.1));
      }
    };
  }

  /** A schematic observer. The pupil faces local +Y. Keep its color and
   * silhouette distinct from the cylindrical lamp even when viewed from the side. */
  function viewer(s, p, parent) {
    const unit = s.group(parent);
    const white = s.ball(unit, s.material(0xe4f4ff, 0.04, 0.26), 0.284, [0, -0.255, 0]);
    white.scale.y = 0.82;
    const iris = s.ball(unit, p.blue, 0.222, [0, -0.091, 0]);
    iris.scale.y = 0.4;
    s.ring(unit, p.dark, 0.205, 0.014, [0, -0.053, 0], 'y');
    for (let i = 0; i < 18; i++) {
      const a = (i * Math.PI) / 9;
      const x = Math.cos(a),
        z = Math.sin(a);
      const fiber = s.cyl(unit, p.ice, 0.006, 0.074, [x * 0.149, -0.021, z * 0.149], 'y', 6);
      fiber.quaternion.setFromUnitVectors(
        new s.T.Vector3(0, 1, 0),
        new s.T.Vector3(x, -0.4, z).normalize(),
      );
    }
    const pupil = s.ball(unit, p.black, 0.113, [0, -0.012, 0]);
    pupil.scale.y = 0.19;
    s.ball(unit, p.pale, 0.033, [-0.048, 0.002, 0.063]);
    s.ball(unit, p.pale, 0.013, [0.035, 0.002, 0.084]);
    return unit;
  }
  DS.activities = { activity, ray, viewer };
})();
