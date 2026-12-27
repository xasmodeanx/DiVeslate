// DS-REQ-030/034. A teaching section of an ear. Deliberately no descent targets or pressure thresholds.
(() => {
  'use strict';
  const { el, box, field, select } = DS;
  const { register, choices, note } = DS.experiments;
  const { palette, reset, pad, foot, arrow } = DS.teaching;
  const parts = {
    water: [
      'Ear canal',
      'Water in an open ear canal transfers the pressure around the diver to the outside of the eardrum.',
    ],
    drum: [
      'Eardrum',
      'This thin membrane separates water in the canal from air in the middle ear. A pressure difference pushes the membrane toward the lower pressure.',
    ],
    air: [
      'Middle ear',
      'This gas space needs more air as outside pressure increases. Its pressure can change when the passage to the back of the nose opens.',
    ],
    tube: [
      'Eustachian tube',
      'This passage connects the middle ear to the back of the nose and throat. A brief, gentle opening allows gas to move.',
    ],
    inner: [
      'Inner ear',
      'The curled cochlea helps with hearing. The looped canals help with balance. Air for equalization enters through the Eustachian tube.',
    ],
  };
  const steps = {
    balanced: [
      'Pressures match',
      'The forces on the eardrum balance. Practice gentle equalization before you feel any pressure.',
    ],
    difference: [
      'Outside pressure is higher',
      'The eardrum moves inward. Stop descending. Never use pain as a signal to start equalizing.',
    ],
    opening: [
      'The passage opens',
      'When gas can enter the middle ear, the pressure difference falls. The diagram shows the moment the passage opens.',
    ],
    matched: [
      'Pressures match again',
      'The membrane returns toward its resting position. The passage can close again. Equalize early and often.',
    ],
  };
  /** The membrane is a deformable circular mesh. Its perimeter stays attached to the canal. */
  function membrane(s, parent, p) {
    const geometry = new s.T.CircleGeometry(0.784, 64);
    const disc = new s.T.RingGeometry(0.0001, 0.784, 64, 18);
    const sheet = s.mesh(parent, disc, s.material(0xffb68d, 0.12, 0.27, { side: s.T.DoubleSide }));
    sheet.rotation.y = Math.PI / 2;
    const center = s.mesh(parent, geometry, s.glass(0xffbb95, 0.28));
    center.rotation.y = Math.PI / 2;
    s.ring(parent, p.pale, 0.784, 0.04, [0, 0, 0], 'x');
    const dot = s.ball(parent, p.amber, 0.097);
    const pos = disc.attributes.position;
    return (bend) => {
      for (let i = 0; i < pos.count; i++) {
        const distance = Math.hypot(pos.getX(i), pos.getY(i)) / 0.784;
        pos.setZ(i, bend * (1 - distance * distance));
      }
      pos.needsUpdate = true;
      disc.computeVertexNormals();
      disc.computeBoundingSphere();
      dot.position.x = bend + 0.05;
      center.visible = bend > 0.02;
    };
  }
  function build(s, p) {
    const { root, group, part, ring, ball, cyl, tube } = s;
    const at = {
      water: part(group(root, [-2.42, 0.34, 0]), 'water'),
      drum: part(group(root, [-0.64, 0.34, 0]), 'drum'),
      air: part(group(root, [0.57, 0.35, 0]), 'air'),
      tube: part(group(root, [0.81, -0.51, 0]), 'tube'),
      inner: part(group(root, [2.65, 0.34, 0]), 'inner'),
    };
    const ear = s.material(0xf59678, 0.085, 0.46);
    const surround = s.material(0xd97067, 0.14, 0.38);
    // Canal and a section through the pinna, open toward the observer.
    cyl(at.water, p.water, 0.752, 3.45, [0, 0, 0], 'x');
    for (const end of [-1, 1]) ring(at.water, surround, 0.8, 0.07, [end * 1.695, 0, 0], 'x', Math.PI);
    for (const y of [0.814, -0.814])
      tube(
        at.water,
        ear,
        [
          [-1.89, y * 1.21, -0.16],
          [-1.66, y, 0],
          [-0.44, y * 0.97, 0],
          [1.7, y, 0],
        ],
        0.096,
      );
    const shell = group(at.water, [-1.94, 0, 0]);
    tube(
      shell,
      ear,
      [
        [0.43, 0.91, -0.16],
        [0.15, 1.63, -0.25],
        [-0.51, 2, -0.2],
        [-1.06, 1.71, 0.01],
        [-1.08, 0.89, 0.32],
        [-0.99, 0.15, 0.48],
        [-0.91, -0.45, 0.42],
        [-0.78, -1.3, 0.28],
        [-0.44, -1.67, 0.08],
        [-0.05, -1.44, -0.1],
        [0.24, -0.88, -0.25],
      ],
      0.225,
      82,
    );
    tube(
      shell,
      surround,
      [
        [0.11, 1.44, -0.1],
        [-0.5, 1.36, 0.03],
        [-0.55, 0.76, 0.15],
        [-0.29, 0.44, 0.05],
        [-0.24, -0.46, -0.1],
        [-0.37, -1.01, 0],
      ],
      0.135,
    );
    ball(shell, ear, 0.46, [-0.52, -1.44, 0.1]).scale.set(0.87, 1.04, 0.73);
    // Air space and the three small bones are schematic, without a serviceable hearing model.
    ball(at.air, s.glass(0xecbb7e, 0.125), 1.18).scale.set(1.16, 1.1, 0.89);
    tube(
      at.air,
      surround,
      [
        [-1.22, 0.82, 0],
        [-0.84, 1.14, -0.16],
        [0.31, 1.26, -0.2],
        [1.07, 1, -0.04],
        [1.29, 0.4, 0],
      ],
      0.112,
    );
    tube(
      at.air,
      surround,
      [
        [-1.22, -0.82, 0],
        [-0.78, -1, -0.09],
        [-0.36, -1.07, -0.09],
        [0.09, -1.01, 0],
      ],
      0.117,
    );
    const bones = group(at.air);
    tube(
      bones,
      p.light,
      [
        [-1.09, -0.09, 0],
        [-0.9, 0.62, 0],
        [-0.67, 0.77, 0],
        [-0.46, 0.79, 0],
      ],
      0.075,
    );
    ball(bones, p.light, 0.18, [-0.8, 0.73, 0]);
    ball(bones, p.light, 0.17, [-0.46, 0.73, 0]);
    tube(
      bones,
      p.light,
      [
        [-0.5, 0.74, 0],
        [-0.2, 0.76, 0],
        [0.17, 0.36, 0],
        [0.57, 0.34, 0],
      ],
      0.065,
    );
    tube(
      bones,
      p.light,
      [
        [0.57, 0.34, 0],
        [0.79, 0.52, 0],
        [0.89, 0.37, 0],
        [0.77, 0.19, 0],
        [0.57, 0.34, 0],
      ],
      0.043,
    );
    const flex = membrane(s, at.drum, p);
    // Inner-ear landmarks are deliberately separated to make the gas route unambiguous.
    for (const [i, a] of [-0.79, 0.2, 1.04].entries()) {
      const loop = ring(at.inner, p.violet, 0.51, 0.073, [-0.44 + i * 0.39, 0.92 - 0.14 * i, 0]);
      loop.scale.y = 1.31;
      loop.rotation.y = a;
      loop.rotation.z = -a * 0.57;
    }
    ball(at.inner, p.violet, 0.39, [-0.43, 0.24, 0]);
    const spiral = Array.from({ length: 76 }, (_, i) => {
      const a = 2.77 + i * 0.204,
        r = 0.78 * (1 - i / 91);
      return [0.52 + Math.cos(a) * r, -0.16 + Math.sin(a) * r, 0.01 + i * 0.0048];
    });
    tube(at.inner, p.violet, spiral, 0.105, 120);
    // Passage toward the nasopharynx and moving dots for short-lived air entry.
    const duct = [
      [0.01, 0.12, 0],
      [0.24, -0.31, 0],
      [0.76, -0.68, 0],
      [1.7, -1.09, 0],
      [2.76, -1.73, 0],
    ];
    const path = s.curve(duct);
    tube(at.tube, s.glass(0xf69781, 0.25), path, 0.305);
    const rails = [-1, 1].map((sign) => {
      const line = tube(at.tube, ear, duct, 0.066);
      return { line, sign };
    });
    const valve = ball(at.tube, surround, 0.26, [1.12, -0.865, 0.04]);
    const dots = Array.from({ length: 10 }, () => ball(at.tube, p.glow, 0.079, undefined, 14));
    const outer = [-0.36, 0, 0.36].map((y) =>
      arrow(s, at.water, p.ice, [-0.28, y, 0.35], -Math.PI / 2, 1.65),
    );
    const inner = [-0.36, 0, 0.36].map((y) =>
      arrow(s, at.air, p.gold, [0.7, y, 0.37], Math.PI / 2, 1.45),
    );
    const pinGroup = group();
    const marker = s.pin(pinGroup, [0, 0, 0], 'Eardrum', 'top');
    const abs = {
      water: [-2.56, 1.28, 0],
      drum: [-0.64, 1.2, 0],
      air: [0.56, 1.7, 0],
      tube: [2.64, -1.64, 0],
      inner: [2.75, 1.91, 0],
    };
    function label(id) {
      pinGroup.position.set(...abs[id]);
      marker.firstChild.textContent = parts[id][0];
      s.paint();
    }
    function pose(step) {
      const open = step === 'opening';
      const delta = step === 'difference' ? 1 : open ? 0.45 : 0;
      flex(0.44 * delta);
      bones.position.x = delta * 0.22;
      for (const a of outer) a.set(1.65 + 0.49 * delta);
      for (const a of inner) a.set(1.65 - 0.62 * delta);
      for (const { sign, line } of rails) line.position.y = (open ? 0.278 : 0.127) * sign;
      valve.visible = !open;
      dots.forEach((bead, i) => {
        bead.visible = open;
        bead.position.copy(path.getPointAt((i + 0.5) / dots.length));
      });
      s.paint();
    }
    s.frame(11.75, 7.12, [-0.42, 0.13], [-0.49, 0.06, 0]);
    return { pose, label };
  }
  function view(s, controls, detail) {
    const apparatus = build(s, palette(s));
    const stageText = box('flow-info'),
      partText = box('component-info');
    const sequence = choices(
      'Pressure comparison',
      [
        ['balanced', 'At rest'],
        ['difference', 'Outside higher'],
        ['opening', 'Tube opens'],
        ['matched', 'Balanced again'],
      ],
      'balanced',
      setStep,
    );
    const inspect = select(
      Object.entries(parts).map(([k, v]) => [k, v[0]]),
      'drum',
      identify,
      { 'aria-label': 'Choose an ear structure' },
    );
    function identify(id) {
      inspect.value = id;
      apparatus.label(id);
      partText.replaceChildren(el('strong', {}, parts[id][0]), el('p', {}, parts[id][1]));
    }
    function setStep(name) {
      sequence.set(name);
      apparatus.pose(name);
      identify(name === 'opening' ? 'tube' : 'drum');
      stageText.replaceChildren(el('strong', {}, steps[name][0]), el('p', {}, steps[name][1]));
    }
    s.select(identify);
    controls.append(
      pad(
        'Compare the two sides',
        sequence.host,
        stageText,
        reset(() => setStep('balanced')),
      ),
      note(
        'If your ears won’t clear',
        'Stop descending. Go up a little to relieve pressure. Never force equalization. If you still can’t equalize gently, end the dive.',
        'caution',
      ),
    );
    detail.append(
      pad(
        'Find a structure',
        field('Inspect a part', inspect),
        partText,
        foot(
          'Tap the cutaway to identify a part. Blue arrows show water pressure. Amber arrows show middle-ear pressure. Movement and spacing are exaggerated.',
        ),
      ),
      note(
        'Where does the air come from?',
        'Select “Tube opens” and follow the teal dots from the back of the throat. Water stays outside the eardrum. Ask your instructor to demonstrate equalization in person.',
      ),
    );
    setStep('balanced');
  }
  register({
    id: 'ears',
    title: 'Why ears need to clear',
    tag: 'In the water',
    shape: 'ear',
    description: 'Turn an ear cutaway and compare the two sides of the eardrum as pressure changes.',
    view,
  });
})();
