// DS-REQ-031. Distinguish the two reductions, a demand breath and the exhaust route.
(() => {
  'use strict';
  const { el, box, text, icon, btn, fmt, select } = DS;
  const { register, choices, range, note } = DS.experiments;
  const components = {
    inlet: [
      'First',
      'Cylinder fitting',
      'The high-pressure connection carries gas into the first stage. A seal keeps cylinder gas inside the connection.',
    ],
    seat: [
      'First',
      'High-pressure seat',
      'When the piston rests against this seat, it shuts the cylinder supply. A drop in intermediate pressure allows the piston to lift away.',
    ],
    spring: [
      'First',
      'Ambient spring',
      'The spring and surrounding water pressure oppose the gas pressure on the piston. When the diver draws gas, the spring moves the piston away from its seat.',
    ],
    piston: [
      'First',
      'Piston',
      'The piston opens the passage when intermediate pressure falls. As the chamber refills, pressure moves it back against the seat.',
    ],
    chamber: [
      'First',
      'Intermediate chamber',
      'This chamber feeds the low-pressure hose. Its pressure tracks the surrounding water plus a regulator-specific difference.',
    ],
    hose: [
      'Bridge',
      'Low-pressure hose',
      'The hose carries gas at intermediate pressure to the second stage. Exhaled gas leaves through a separate exhaust valve.',
    ],
    housing: [
      'Second',
      'Second-stage case',
      'The case holds the demand mechanism. Water on one side of the flexible diaphragm provides the local pressure reference.',
    ],
    diaphragm: [
      'Second',
      'Diaphragm',
      'Inhalation lowers pressure inside the case. Water pushes this flexible disk inward, pressing the demand lever.',
    ],
    lever: [
      'Second',
      'Demand lever',
      'Movement of the diaphragm tilts this lever and opens the inlet valve. As the pressure difference disappears, the valve closes.',
    ],
    valve: [
      'Second',
      'Inlet valve',
      'The inlet meters gas from the hose. During inhalation the demand lever opens the valve against its return spring.',
    ],
    cover: [
      'Second',
      'Front cover & purge',
      'The openings let water reach the diaphragm. The center pad can press the diaphragm mechanically.',
    ],
    mouth: [
      'Second',
      'Mouthpiece',
      'The diver inhales gas delivered near the surrounding water pressure. Exhaled gas returns here and leaves through the exhaust.',
    ],
    exhaust: [
      'Second',
      'Exhaust valve',
      'Exhalation creates a slight outward pressure difference. The one-way valve opens, and the tee routes bubbles away from the face.',
    ],
  };
  const explanations = {
    rest: [
      'Between breaths',
      'The demand valve and exhaust are closed. A charged first stage rests against its seat.',
    ],
    inhale: [
      'Inhale',
      'The diaphragm moves inward and presses the lever. The inlet opens. Gas moving down the hose lowers intermediate pressure, so the first stage opens to refill it.',
    ],
    exhale: [
      'Exhale',
      'The inlet closes. Exhaled gas opens the one-way exhaust, then leaves through the tee. Gas does not return to the hose.',
    ],
  };
  const captions = {
    rest: 'At rest · Valves closed',
    inhale: 'Inhale · Inlet opens',
    exhale: 'Exhale · Exhaust opens',
  };
  function view(stage, controls, detail) {
    const mechanics = DS.regulator(stage);
    let scope = 'whole',
      gap = 0,
      phase = 'rest',
      cut = false,
      selected = 'hose',
      depthM = 12,
      auto = false,
      held = 0;
    const info = box('component-info');
    const phaseInfo = box('flow-info');
    const cue = box('breath-cue');
    stage.stage.append(cue);
    const readings = box('pressure-steps');
    const picker = select([], selected, (part) => choose(part), {
      'aria-label': 'Inspect a regulator part',
    });
    const sections = choices(
      'Regulator view',
      [
        ['whole', 'Both stages'],
        ['first', 'First stage'],
        ['second', 'Second stage'],
      ],
      'whole',
      (v) => focus(v, true),
    );
    const type = choices(
      'Housing view',
      [
        ['cover', 'Exterior'],
        ['open', 'Cutaway'],
      ],
      'cover',
      (v) => {
        cut = v === 'open';
        if (cut && !gap && selected === 'cover') {
          selected = 'diaphragm';
          explain();
        }
        mechanics.layout(scope, gap, cut);
      },
    );
    const breaths = choices(
      'Breathing phase',
      [
        ['rest', 'Rest'],
        ['inhale', 'Inhale'],
        ['exhale', 'Exhale'],
      ],
      'rest',
      (v) => {
        stop();
        setPhase(v);
      },
    );
    const play = btn('Play one breath', toggle, 'play', 'button primary');
    stage.transport(play);
    const expansion = range(
      'Separate the parts',
      0,
      100,
      1,
      0,
      (v) => v + '%',
      (v) => separate(v / 100),
      'percent',
    );
    const depth = range(
      'Depth in fresh water',
      0,
      30,
      0.5,
      depthM,
      (v) => DS.depth(v, 2),
      (v) => {
        depthM = v;
        measures();
      },
      'depth',
    );
    const isolate = btn(
      'Explode view',
      () => {
        if (scope === 'whole') focus('first', false);
        separate(gap ? 0 : 1);
      },
      'boxes',
    );
    function setPhase(next) {
      phase = next;
      mechanics.pose(phase);
      breaths.set(next);
      cue.hidden = !!gap || (!auto && next === 'rest');
      cue.textContent = captions[next];
      cue.dataset.phase = next;
      const [title, body] = explanations[next];
      phaseInfo.replaceChildren(
        el('strong', {}, gap ? 'Parts separated' : title),
        el(
          'p',
          {},
          gap
            ? 'Reassemble to run a breath. The spacing helps you inspect the parts. See the manufacturer for service guidance.'
            : body,
        ),
      );
    }
    function stop() {
      stage.pause();
      auto = false;
      held = 0;
      play.replaceChildren(icon('play'), text('Play one breath'));
    }
    function toggle() {
      if (auto) {
        held = stage.pause();
        auto = false;
        play.replaceChildren(icon('play'), text('Resume breath'));
        return;
      }
      if (gap) separate(0);
      auto = true;
      play.replaceChildren(icon('pause'), text('Pause breath'));
      stage.play((t) => {
        const current = t < 3 ? 'inhale' : t < 3.6 ? 'rest' : t < 6.6 ? 'exhale' : 'rest';
        if (phase !== current) setPhase(current);
        mechanics.particles(t);
        if (t >= 6.8) {
          stop();
          setPhase('rest');
        }
      }, held);
    }
    function focus(next, resetGap) {
      stop();
      scope = next;
      if (resetGap || scope === 'whole') gap = 0;
      cut = scope !== 'whole';
      type.set(cut ? 'open' : 'cover');
      sections.set(scope);
      const candidates = Object.entries(components).filter(
        ([, row]) => scope === 'whole' || row[0].toLowerCase() === scope,
      );
      picker.replaceChildren(...candidates.map(([key, row]) => el('option', { value: key }, row[1])));
      selected = scope === 'first' ? 'piston' : scope === 'second' ? 'diaphragm' : 'hose';
      expansion.set(gap * 100);
      mechanics.layout(scope, gap, cut, true);
      setPhase('rest');
      updateGapControls();
      explain();
    }
    function updateGapControls() {
      for (const name of ['rest', 'inhale', 'exhale']) breaths.disable(name, !!gap);
      isolate.replaceChildren(icon(gap ? 'component' : 'boxes'), gap ? 'Reassemble' : 'Explode view');
      play.disabled = !!gap;
      if (gap) {
        cut = true;
        type.set('open');
      }
      type.disable('cover', !!gap);
    }
    function separate(value) {
      if (scope === 'whole' && value > 0) focus('first', false);
      stop();
      gap = value;
      if (!gap && selected === 'cover') {
        cut = false;
        type.set('cover');
      }
      expansion.set(Math.round(gap * 100));
      updateGapControls();
      setPhase('rest');
      mechanics.layout(scope, gap, cut);
    }
    function explain() {
      picker.value = selected;
      const [part, name, body] = components[selected];
      mechanics.highlight(scope === 'whole' ? null : selected, name);
      info.replaceChildren(
        text(part === 'Bridge' ? 'Between stages' : part + ' stage', 'eyebrow'),
        el('h3', {}, name),
        el('p', {}, body),
      );
    }
    function choose(key) {
      if (!Object.hasOwn(components, key)) return;
      const stageName = components[key][0].toLowerCase();
      if (stageName !== 'bridge' && scope !== stageName) focus(stageName, true);
      if (stageName === 'bridge' && scope !== 'whole') focus('whole', true);
      if (key === 'cover' && !gap) cut = false;
      if (['valve', 'seat', 'lever', 'piston', 'spring'].includes(key) && !gap) cut = true;
      type.set(cut ? 'open' : 'cover');
      mechanics.layout(scope, gap, cut);
      selected = key;
      explain();
    }
    function measures() {
      const ambient = DiveTools.pressure({ depthM, stationBar: DiveTools.atm, density: 1000 }).ambientBar;
      const p = (v) => fmt(v, 2) + ' bar';
      readings.replaceChildren(
        DS.fields.stat('Cylinder', p(200 + DiveTools.atm), 'Held constant for comparison'),
        DS.fields.stat('At the hose', p(ambient + 9.5), 'Example · +9.5 bar'),
        DS.fields.stat('At the diver', '≈ ' + p(ambient), 'Near ambient'),
      );
    }
    stage.select(choose);
    const units = () => {
      depth.update();
      measures();
    };
    document.addEventListener('diveunits', units);
    controls.append(
      box(
        'demo-pad',
        el('h2', {}, 'Explore the mechanism'),
        sections.host,
        type.host,
        expansion.host,
        box(
          'actions',
          isolate,
          btn(
            'Reset',
            () => {
              depthM = 12;
              depth.set(12);
              focus('whole', true);
              measures();
            },
            'rotate-ccw',
            'plain-button',
          ),
        ),
        DS.field('Inspect a part', picker),
        info,
      ),
      box('demo-pad', el('h2', {}, 'Follow a breath'), breaths.host, phaseInfo),
    );
    detail.append(
      box(
        'demo-pad',
        depth.host,
        readings,
        el(
          'p',
          { class: 'footnote' },
          'Absolute pressures at steady state. The 9.5 bar difference is illustrative. Actual regulator designs vary.',
        ),
      ),
      note(
        'Where does the pressure drop?',
        'Amber enters from the cylinder. Teal travels through the hose. Blue goes to the diver. Gold shows the separate exhaust path. Tap the model to inspect a part.',
      ),
      el(
        'p',
        { class: 'footnote' },
        'Simplified piston regulator. Omitted details and exaggerated movements make the mechanism easier to see. Use the manufacturer’s guidance for your own equipment.',
      ),
    );
    focus('whole', true);
    measures();
    return () => {
      stop();
      document.removeEventListener('diveunits', units);
    };
  }
  register({
    id: 'regulator',
    title: 'Inside a regulator',
    tag: 'Equipment',
    shape: 'boxes',
    description: 'Take the stages apart, then trace a breath from cylinder to mouthpiece.',
    view,
  });
})();
