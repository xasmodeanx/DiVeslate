// DS-REQ-004/012/022. One set of map controls. The model owns the view and its limits.
globalThis.createMapControls = function createMapControls(options) {
  'use strict';
  const { canvas, act, ruler, layout, camera, subject } = options;
  const byId = (id) => document.getElementById(id);
  const viewer = byId('viewer');
  const stage = byId('stage');
  const tools = stage.querySelector('.top-right');
  const lifetime = new AbortController();
  const listen = (node, type, handler, capture = false) =>
    node.addEventListener(type, handler, { signal: lifetime.signal, capture });
  const box = document.createElement('div');
  box.id = 'map-actions';
  const pad = document.createElement('div');
  pad.id = 'camera-pad';
  pad.hidden = true;
  pad.setAttribute('role', 'group');
  pad.setAttribute('aria-label', 'Move the view');
  const button = (name, show, onClick) => {
    const node = document.createElement('button');
    node.type = 'button';
    node.title = name;
    node.setAttribute('aria-label', name);
    if (typeof show === 'string') node.textContent = show;
    else node.append(show);
    listen(node, 'click', onClick);
    return node;
  };
  function glyph(d, degrees = 0) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    path.setAttribute('transform', 'rotate(' + degrees + ',12,12)');
    svg.append(path);
    return svg;
  }
  const arrows = glyph('M4 11a8 8 0 0 1 14-4l2 3m0-5v5h-5M20 13a8 8 0 0 1-14 4l-2-3m0 5v-5h5M12 11v2');
  const cross = glyph('M6 6L18 18M18 6L6 18');
  const label = document.createElement('span');
  label.textContent = 'Move';
  const trigger = button('Move view', arrows, () => (pad.hidden ? open() : close(true)));
  trigger.append(label);
  trigger.title = 'Move view · turn, pan and zoom';
  trigger.id = 'move-view';
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', pad.id);
  const notice = document.createElement('span');
  notice.id = 'view-notice';
  notice.setAttribute('role', 'status');
  stage.append(notice);
  const pivot = document.createElement('div');
  pivot.id = 'turn-center';
  pivot.setAttribute('aria-hidden', 'true');
  pivot.hidden = true;
  stage.append(pivot);
  // A reader may have scrolled the full site note out of view. Repeat its
  // essential restriction or illustration cue beside the turning controls.
  const cue = document.createElement('span');
  cue.id = 'move-cue';
  stage.append(cue);
  if (options.cue) pad.setAttribute('aria-describedby', cue.id);
  box.append(trigger, pad);
  tools.insertBefore(box, byId('options'));

  let suspended = false;
  let pan = false;
  const cancelPick = () => options.cancelPick?.();
  const active = () =>
    !suspended &&
    !document.hidden &&
    canvas.parentNode === byId('map') &&
    document.body.matches('.ready.unlocked[data-mode="explore"]') &&
    !document.querySelector('dialog[open]');
  const take = (name) => {
    if (!active()) return;
    cancelPick();
    act(name);
    notice.textContent = '';
    if (name === 'restore') notice.textContent = 'View restored · ' + subject();
    else if (name === 'left' || name === 'right') {
      const bearing = globalThis.DiveCamera.direction(options.heading());
      notice.textContent = bearing ? 'Camera faces ' + bearing : '';
    }
  };
  const turnMode = button('Turn', 'Turn', () => choose(false));
  const panMode = button('Pan', 'Pan', () => choose(true));
  const zoom = (name, sign, command) =>
    button(name, glyph('M17 10a7 7 0 1 1-14 0a7 7 0 1 1 14 0M15.5 15.5L21 21M7 10h6' + sign), () =>
      take(command),
    );
  const directions = {
    Up: ['Tilt up', 0],
    Left: ['Move camera left around center', -90],
    Down: ['Tilt down', 180],
    Right: ['Move camera right around center', 90],
  };
  const keys = {};
  for (const dir of Object.keys(directions)) {
    keys[dir] = button('', glyph('M12 4v16M5 11l7-7 7 7', directions[dir][1]), () =>
      take(pan ? 'pan' + dir : dir.toLowerCase()),
    );
  }
  const restore = button('Restore view', 'Restore view', () => {
    take('restore');
    // The confirmation above this button can push its last line off a
    // short screen. Keep the whole action in view after the text changes.
    if (active() && !pad.hidden) reveal(restore);
  });
  const caption = document.createElement('small');
  restore.append(caption);
  pad.append(
    turnMode,
    panMode,
    zoom('Zoom out', '', 'farther'),
    keys.Up,
    zoom('Zoom in', 'M10 7v6', 'nearer'),
    keys.Left,
    keys.Down,
    keys.Right,
    restore,
  );

  function choose(next) {
    const changed = pan !== next;
    pan = next;
    pivot.hidden = pad.hidden || pan;
    turnMode.setAttribute('aria-pressed', String(!pan));
    panMode.setAttribute('aria-pressed', String(pan));
    for (const [dir, node] of Object.entries(keys)) {
      node.title = pan ? 'Pan ' + dir.toLowerCase() : directions[dir][0];
      node.setAttribute('aria-label', node.title);
    }
    if (changed && viewer.classList.contains('map-flow')) layout();
  }

  // The controls share a small map with live labels, measurement results and water warnings.
  // Recalculate using their rendered boxes, including wrapping and translated units.
  const above = [...stage.querySelectorAll('.top-left > *, #scene-notes span, #pool-badge')];
  const below = [...viewer.querySelectorAll('#ocean, #gauge')];
  // Measure the actual dock. Its depth strip can gain a row when a phone turns
  // or the diver changes units. Never leave a live compass under the controls.
  const compass = byId('north').parentNode;
  function clearCompass() {
    compass.style.removeProperty('bottom');
    compass.style.removeProperty('visibility');
    const r = compass.getBoundingClientRect();
    if (!r.width || !r.height || getComputedStyle(compass).visibility === 'hidden') return;
    const stageRect = stage.getBoundingClientRect();
    const bounds = (nodes) =>
      nodes
        .map((n) => n.getBoundingClientRect())
        .filter((b) => b.width && b.height && b.left < r.right + 5 && b.right > r.left - 5);
    const bottom = Math.min(stageRect.bottom - 5, ...bounds([...below, box]).map((b) => b.top - 6));
    const top = Math.max(stageRect.top + 5, ...bounds(above).map((b) => b.bottom + 6));
    if (bottom - top < r.height) compass.style.visibility = 'hidden';
    else if (r.bottom > bottom || r.top < top)
      compass.style.setProperty('bottom', Math.round(stageRect.bottom - bottom) + 'px', 'important');
  }
  // At large text sizes the floating readout and buttons compete for the
  // same space as the subject. Put them beside the canvas in reading order.
  // Keep the original elements, handlers, camera coordinates and tab stops.
  const context = [stage.querySelector('.top-left'), byId('scene-notes'), byId('pool-badge')].filter(
    Boolean,
  );
  const anchors = context.map((node) => {
    const marker = document.createComment('map context');
    node.before(marker);
    return marker;
  });
  const scale = document.createElement('span');
  scale.id = 'map-scale';
  scale.setAttribute('aria-hidden', 'true');
  viewer.append(scale);
  function reflow(flow) {
    if (viewer.classList.contains('map-flow') === flow) return;
    cancelPick();
    const focused = document.activeElement;
    viewer.classList.toggle('map-flow', flow);
    if (flow) {
      stage.before(...context);
      stage.after(box);
      if (!pad.hidden) restore.before(notice);
    } else {
      for (const [i, node] of context.entries()) anchors[i].after(node);
      tools.insertBefore(box, byId('options'));
      stage.append(notice);
    }
    if (viewer.contains(focused) && focused !== document.activeElement)
      focused.focus({ preventScroll: true });
    if (!suspended && viewer.contains(focused) && !document.querySelector('dialog[open]')) {
      if (flow && box.contains(focused)) reveal(focused);
      else focused.scrollIntoView({ block: 'nearest' });
    }
  }
  // A visible strip beside the canvas accepts a vertical swipe to scroll.
  // On a short screen bring the focus and the pivot into view together.
  function reveal(node) {
    if (!viewer.classList.contains('map-flow')) return;
    if (pad.hidden || node === restore) {
      node.scrollIntoView({ block: 'nearest' });
      return;
    }
    const last = keys.Down.getBoundingClientRect().bottom;
    const reading = Math.ceil(parseFloat(getComputedStyle(notice).lineHeight)) + 5;
    const center = pivot.offsetHeight
      ? pivot.getBoundingClientRect().top + pivot.offsetHeight / 2
      : stage.getBoundingClientRect().top + stage.clientHeight / 2;
    const offset = Math.max(last + reading + 8 - innerHeight, Math.min(center - 28, 0));
    if (Math.abs(offset) > 1) window.scrollBy(0, offset);
  }
  function place() {
    if (pad.hidden) return;
    const target = subject();
    const warning = options.cue?.() || '';
    if (cue.textContent !== warning) cue.textContent = warning;
    if (caption.textContent !== target) caption.textContent = target;
    restore.title = 'Restore view of ' + target;
    restore.setAttribute('aria-label', 'Restore view · ' + target);
    // This is the optical axis of the current projection. It may be offset for the guide.
    const matrix = camera.projectionMatrix.elements;
    pivot.style.left = (1 - matrix[8]) * 50 + '%';
    pivot.style.top = (1 + matrix[9]) * 50 + '%';
    if (viewer.classList.contains('map-flow')) return;
    const bounds = stage.getBoundingClientRect();
    const area = tools.getBoundingClientRect();
    if (bounds.width < 540) {
      box.style.setProperty(
        '--offset',
        Math.floor(bounds.bottom - area.top - box.offsetHeight - 9) + 'px',
      );
      box.style.setProperty(
        '--inset',
        Math.round(area.right - bounds.right + (bounds.width - box.offsetWidth) / 2) + 'px',
      );
      return;
    }
    const left = area.right - box.offsetWidth;
    const intersects = (n) => n.width && n.height && n.right > left - 5;
    let top = area.top;
    let bottom = bounds.bottom - 7;
    for (const n of above) {
      const r = n.getBoundingClientRect();
      if (intersects(r)) top = Math.max(top, r.bottom + 6);
    }
    for (const n of below) {
      const r = n.getBoundingClientRect();
      if (intersects(r)) bottom = Math.min(bottom, r.top - 6);
    }
    // Scroll only the actions if enlarged text fills the available height.
    box.style.setProperty('--offset', Math.ceil(top - area.top) + 'px');
    box.style.setProperty('--space', Math.max(93, Math.floor(bottom - top)) + 'px');
  }
  // Even a small increase adds a third line to long Restore captions.
  // A swim can consume the observer notification without changing the map
  // rectangle. Recheck the current text setting when the canvas comes back.
  function textFlow() {
    if (suspended || !scale.offsetWidth) return null;
    return scale.getBoundingClientRect().width > 16;
  }
  function fitText() {
    const flow = textFlow();
    if (flow !== null) reflow(flow);
  }
  let pendingResize = null;
  let stageChanged = false;
  function cancelResize() {
    if (pendingResize !== null) cancelAnimationFrame(pendingResize);
    pendingResize = null;
    stageChanged = false;
  }
  function positionControls() {
    const moved = stageChanged;
    stageChanged = false;
    if (!active()) return;
    place();
    clearCompass();
    layout();
    if (moved && box.contains(document.activeElement)) reveal(document.activeElement);
  }
  const resize = new ResizeObserver((entries) => {
    if (suspended) return;
    stageChanged ||= entries.some((e) => e.target === stage);
    if (pendingResize !== null) return;
    const flow = textFlow();
    if (flow === null || viewer.classList.contains('map-flow') === flow) {
      positionControls();
      return;
    }
    // Reparenting the controls changes the very dimensions being delivered.
    // Wait for the next frame and use the latest scale and focus, even if
    // the diver changed text size twice or opened another panel meanwhile.
    pendingResize = requestAnimationFrame(() => {
      pendingResize = null;
      fitText();
      positionControls();
    });
  });
  for (const n of [stage, scale, ...above, ...below]) resize.observe(n);
  function open() {
    if (!active()) return;
    cancelPick();
    if (!byId('options').hidden) byId('close-options').click();
    if (document.body.classList.contains('reading')) byId('fold').click();
    viewer.classList.add('camera-open');
    trigger.replaceChildren(cross);
    trigger.setAttribute('aria-expanded', 'true');
    trigger.title = 'Close move controls';
    trigger.setAttribute('aria-label', trigger.title);
    pad.hidden = false;
    if (viewer.classList.contains('map-flow')) restore.before(notice);
    choose(false);
    pad.scrollTop = 0;
    place();
    clearCompass();
    layout();
    turnMode.focus({ preventScroll: true });
    reveal(turnMode);
  }
  function close(focus = false) {
    notice.textContent = '';
    if (pad.hidden) return;
    // Keyboard turns still announce the heading when the pad is closed.
    if (notice.parentNode === pad) stage.append(notice);
    pad.hidden = true;
    pivot.hidden = true;
    viewer.classList.remove('camera-open');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.title = 'Move view · turn, pan and zoom';
    trigger.setAttribute('aria-label', 'Move view');
    trigger.replaceChildren(arrows, label);
    if (focus) {
      trigger.focus({ preventScroll: true });
      reveal(trigger);
    }
    if (active()) {
      clearCompass();
      layout();
    }
  }

  // The previous lake app installed its own zoom handlers. If a cache
  // supplies that app, consume just these two clicks before those handlers
  // call a removed method. Current apps still get ordinary bubbling clicks.
  for (const [id, command] of [
    ['closer', 'nearer'],
    ['farther', 'farther'],
  ]) {
    listen(
      byId(id),
      'click',
      (event) => {
        if (options.legacyZoom) event.stopImmediatePropagation();
        take(command);
      },
      options.legacyZoom,
    );
  }
  listen(canvas, 'keydown', (event) => {
    if (!active() || event.defaultPrevented || event.isComposing || ruler?.(event)) return;
    globalThis.DiveCamera.keydown(event, take);
  });
  listen(
    document,
    'keydown',
    (event) => {
      if (
        event.key !== 'Escape' ||
        pad.hidden ||
        !active() ||
        event.defaultPrevented ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        event.isComposing
      )
        return;
      event.preventDefault();
      close(true);
    },
    true,
  );
  // Let the target receive the complete gesture before refitting labels and the dock.
  // The depth control stays beside Move while the diver scrubs or compares levels.
  const leave = (event) => {
    // Opening replaces the trigger icon before this bubbling click reaches us.
    if (event.composedPath().includes(box)) return;
    if (event.target.closest?.('#focus-tools')) {
      notice.textContent = '';
      place();
      return;
    }
    close();
  };
  // An action using a second input can move the terrain under a held pointer.
  // Cancel that pick before the new action, even if its click is from a key.
  const interrupt = (event) => {
    if (event.target !== canvas) cancelPick();
  };
  listen(document, 'pointerdown', interrupt, true);
  listen(document, 'click', interrupt, true);
  listen(canvas, 'wheel', cancelPick, true);
  listen(window, 'blur', cancelPick);
  listen(document, 'visibilitychange', cancelPick);
  // Some canvas gestures suppress click. Wait for a pick to finish, and ignore
  // the release of a hold that was already in progress when Move opened.
  let canvasPointer = null;
  listen(
    canvas,
    'pointerdown',
    (e) => {
      if (e.isPrimary) canvasPointer = pad.hidden ? null : e.pointerId;
    },
    true,
  );
  listen(canvas, 'pointercancel', () => {
    canvasPointer = null;
  });
  listen(canvas, 'pointerup', (e) => {
    if (canvasPointer === e.pointerId) leave(e);
    canvasPointer = null;
  });
  listen(canvas, 'wheel', leave, true);
  listen(
    document,
    'focusin',
    (event) => {
      if (
        !viewer.contains(event.target) ||
        (event.target.matches?.(':focus-visible') && !event.target.matches?.('input, select, textarea'))
      )
        leave(event);
    },
    true,
  );
  listen(document, 'click', leave);
  // A long press starts a measurement at the original pointer position.
  // Only an explicit press on Measure may move the page before a pick.
  listen(document, 'click', (event) => {
    if (!event.isTrusted || !active() || !viewer.classList.contains('map-flow')) return;
    const control = event.target.closest?.('button');
    if (control === byId('layers') && !byId('options').hidden) stage.scrollIntoView({ block: 'nearest' });
    if (
      (control === byId('measure') || control === byId('restart-measure')) &&
      stage.classList.contains('measuring')
    ) {
      canvas.focus({ preventScroll: true });
      stage.scrollIntoView({ block: 'nearest' });
    }
  });
  const depth = byId('focus');
  if (depth) {
    listen(depth, 'input', cancelPick, true);
    listen(depth, 'input', leave);
  }
  canvas.tabIndex = 0;

  return {
    suspend(value) {
      cancelPick();
      suspended = value;
      if (suspended) {
        cancelResize();
        close();
      }
      box.hidden = suspended;
      canvas.tabIndex = suspended ? -1 : 0;
      if (!suspended) fitText();
    },
    release() {
      cancelPick();
      suspended = true;
      cancelResize();
      close();
      lifetime.abort();
      resize.disconnect();
      reflow(false);
      for (const marker of anchors) marker.remove();
      scale.remove();
      compass.style.removeProperty('bottom');
      compass.style.removeProperty('visibility');
      canvas.removeAttribute('tabindex');
      notice.remove();
      pivot.remove();
      cue.remove();
      box.remove();
    },
  };
};

// Both lakes lend one renderer to the tour. The camera and ruler belong to Explore.
globalThis.createLakeControls = function createLakeControls(options) {
  'use strict';
  const { canvas, camera, controls, prepare, restore, layout, ruler } = options;
  const map = globalThis.createMapControls({
    canvas,
    layout,
    legacyZoom: options.legacyZoom,
    cue: options.cue,
    ruler: ruler?.key,
    camera,
    subject: options.subject,
    heading: options.heading,
    cancelPick: ruler?.cancelPick,
    act(name) {
      if (!controls.enabled) return;
      prepare();
      if (name === 'restore') restore();
      else globalThis.DiveCamera.orbit(globalThis.THREE, camera, controls, name);
    },
  });
  if (!ruler) document.getElementById('measure').hidden = true;
  let measuring = false,
    released = false;
  function describe() {
    const name = DiveSiteConfig.name + ' in 3D. ';
    const keys = measuring
      ? 'Measure. Arrows move the cursor. Hold Shift for finer steps. Enter marks a point.'
      : 'Drag or use arrows to turn. Shift and arrows pan.';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', name + keys + ' Plus and minus zoom. Home restores the view.');
    canvas.setAttribute('aria-describedby', 'gauge');
  }
  describe();
  return {
    unavailable() {
      const gauge = document.getElementById('gauge');
      const message =
        'Ruler unavailable · Camera faces ' +
        globalThis.DiveCamera.direction(options.heading()) +
        options.note();
      if (message !== gauge.textContent) gauge.textContent = message;
    },
    measure(active) {
      measuring = active;
      describe();
    },
    suspend(value) {
      if (released) return;
      map.suspend(value);
      if (!value) return describe();
      for (const name of ['role', 'aria-label', 'aria-describedby']) canvas.removeAttribute(name);
    },
    release() {
      if (released) return;
      released = true;
      map.release();
      ruler?.release();
      document.getElementById('gauge').textContent = '';
    },
  };
};
