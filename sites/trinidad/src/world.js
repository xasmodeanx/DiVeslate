// DS-REQ-012/022. Shared Explore ruler for the two lake maps.
// Scale, terrain and compass are injected by the active scene. No GPS.
globalThis.DiveWorld = (() => {
  // JB-116. Points in local feet. Clockwise correction in degrees added
  // after conversion from grid to true north. Cycles use the sloping span.
  function leg(a, b, north, correction, stride) {
    const dx = b.x - a.x,
      dz = b.z - a.z;
    const feet = Math.hypot(dx, dz, b.y - a.y);
    if (
      ![feet, north, correction, stride].every(Number.isFinite) ||
      Math.abs(correction) > 180 ||
      stride <= 0
    )
      throw RangeError('Invalid measurement');
    const wrap = (n) => ((Math.round(n) % 360) + 360) % 360;
    const out =
      Math.hypot(dx, dz) < 0.01
        ? null
        : wrap(((Math.atan2(dx, -dz) - north) * 180) / Math.PI + correction);
    return { feet, cycles: Math.round(feet / stride), out, back: out === null ? null : wrap(out + 180) };
  }

  // Check the actual depth before formatting either display. This boundary
  // is specific to copying a point from Measure into a lake proposal.
  function transferIssue(feet) {
    if (!Number.isFinite(feet)) return 'Choose a point with a model depth.';
    if (feet > 60) return 'Before rounding, this model depth exceeds the plan limit of 60 ft (18.288 m).';
    if (feet <= 0)
      return 'This point is at or above the waterline. Choose a submerged point at least 1 ft (0.3048 m) deep.';
    if (feet < 1)
      return 'Map transfers start at 1 ft (0.3048 m). This point is shallower before rounding.';
    return '';
  }
  function draftPoint(data, feet, level) {
    const issue = transferIssue(feet);
    if (issue) return { pick: null, issue };
    const leg = data.saved.find((item) => item.b === data.p);
    return {
      pick: {
        feet,
        level,
        reading: data.point(data.p),
        source: leg ? 'Leg ' + leg.number + ' end' : 'Map point',
      },
      issue,
    };
  }

  // Keep the original ruler reading and the draft's input separate. Converting
  // a rounded label back into a quantity can move it across a plan limit.
  function reviewLimit(pick, system, level, attached, illustrated) {
    if (transferIssue(pick.feet)) return null;
    if (system !== 'SI' && system !== 'US') return null;
    const metric = system === 'SI';
    const value = metric
      ? [String(+(pick.feet * 0.3048).toFixed(6)), 'm']
      : [String(+pick.feet.toFixed(1)), 'ft'];
    const point = pick.source === 'Map point' ? pick.source : 'Map · ' + pick.source;
    const estimate = 'About ' + pick.reading;
    const extra = metric && value[0].split('.')[1]?.length > 1;
    const review =
      (illustrated ? 'This depth is illustrative. ' : '') +
      'At a lake elevation of ' +
      level +
      ', this point is about ' +
      pick.reading +
      ' in the model.\n\n' +
      'Set the draft depth limit to ' +
      value.join(' ') +
      '?' +
      (extra ? ' The extra digits preserve the calculation. The depth is still an estimate.' : '') +
      (attached
        ? '\n\nThe timed swim pairs each depth with a time. Setting this limit removes the swim from your draft. Total duration stays the same.'
        : '') +
      '\nInvitations already shared stay unchanged.';
    return { value, review, action: point + ' · ' + estimate + ' · Review draft limit in ' + value[1] };
  }

  function mount({
    camera,
    grid,
    canvas,
    north,
    $,
    flags,
    surface,
    projection,
    showBed,
    obscured,
    forgetPoint,
    invalidatePick,
    model,
  }) {
    // A prior app cannot retire draft picks. An older scene cannot supply its bed. Leave the
    // guide and map usable without trying another lake's bed or dimensions.
    if (
      typeof invalidatePick !== 'function' ||
      !model ||
      !['bed', 'limit', 'allowed', 'note'].every((k) => typeof model[k] === 'function')
    ) {
      $('measure').hidden = true;
      $('gauge').textContent = 'Ruler unavailable. Reopen the site to load the current map.';
      return null;
    }
    const { THREE, DiveCamera } = globalThis;
    const defaultStride = 4.5;
    let missed = false,
      uncovered = false,
      offset = 0,
      stride = defaultStride,
      serial = 0;
    const saved = [];
    const metricOn = () => $('display-units').value === 'SI';
    const format = (feet) => (feet * (metricOn() ? 0.3048 : 1)).toFixed(1) + (metricOn() ? ' m' : ' ft');
    const point = (p) => {
      const depth = surface() - p.y;
      return depth > 0 ? format(depth) + ' deep' : format(-depth) + ' above water';
    };
    function course(a, b) {
      const { out, back, cycles } = leg(a, b, north, offset, stride);
      const bearing =
        out === null
          ? 'No course'
          : out + '° out / ' + back + '° back' + (offset ? ' adjusted' : ' true');
      const wet = a.y < surface() && b.y < surface();
      return wet ? bearing + ' · ≈' + cycles + ' kick cycles' : bearing;
    }
    const output = $('gauge');
    const button = $('measure');
    const ray = new THREE.Raycaster();
    const forward = new THREE.Vector3();
    let measuring = false,
      start,
      end,
      pressed;
    const stage = $('stage');
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    line.id = 'tape';
    line.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(line.namespaceURI, 'path');
    const marks = [0, 1].map((index) => {
      const dot = document.createElementNS(line.namespaceURI, 'circle');
      dot.setAttribute('r', '6');
      if (index) dot.style.fill = '#ffe972';
      return dot;
    });
    line.append(path, ...marks);
    const cursor = document.createElement('span');
    cursor.id = 'measure-cursor';
    cursor.hidden = true;
    cursor.setAttribute('aria-hidden', 'true');
    stage.append(cursor);
    let u = 0.5,
      v = 0.5;
    stage.append(line);
    // Completed spans survive closing the ruler. A different bed invalidates them.
    function clear() {
      for (const item of saved) item.trace.remove();
      saved.length = 0;
      forgetPoint?.();
      reset(false);
    }
    // A new visit retires the whole ruler. Closing it only leaves the mode.
    function fresh() {
      offset = serial = 0;
      stride = defaultStride;
      handled = false;
      clear();
      path.removeAttribute('d');
      for (const dot of marks) {
        dot.removeAttribute('cx');
        dot.removeAttribute('cy');
      }
    }
    function reset(active = false) {
      cancel();
      $('spans').hidden = !active;
      measuring = active;
      showBed?.(active);
      missed = false;
      uncovered = false;
      // A single point has no saved leg. Retire its close-up with the point.
      if (start && !end && !saved.some(({ a, b }) => a.equals(start) || b.equals(start))) {
        forgetPoint?.({ a: start, b: start });
      }
      start = end = pressed = null;
      for (const node of [path, ...marks]) node.style.display = 'none';
      output.setAttribute('aria-live', active ? 'polite' : 'off');
      cursor.hidden = true;
      $('restart-measure').hidden = !active;
      u = v = 0.5;
      button.setAttribute('aria-pressed', active);
      button.textContent = active ? 'Done' : 'Measure';
      stage.classList.toggle('measuring', active);
      line.style.display = 'none';
      paint();
    }
    button.onclick = () => reset(model.allowed() && !measuring);
    const ready = () =>
      canvas.isConnected &&
      !document.querySelector('dialog[open]') &&
      !button.hidden &&
      model.allowed() &&
      document.body.dataset.mode === 'explore' &&
      document.body.classList.contains('unlocked');
    function locate(x, y) {
      if (!ready()) return;
      // JB-116/117. A hold can open the ruler on its very first pick.
      // Reveal the bed and wait for a fresh choice if a shelf hid it.
      if (!measuring) {
        const bed = pick(x, y);
        const covered = obscured?.(ray, bed ? camera.position.distanceTo(bed) : Infinity);
        button.click();
        if (covered) {
          invalidatePick();
          uncovered = true;
          return paint();
        }
      }
      mark(x, y);
      $('spans').click();
    }
    let timer,
      handled = false;
    canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (!handled && !timer && !measuring) locate(e.clientX, e.clientY);
    });
    function cancel() {
      clearTimeout(timer);
      timer = null;
      pressed = null;
    }
    canvas.addEventListener('pointercancel', cancel);
    canvas.addEventListener('pointermove', (e) => {
      if (pressed && Math.hypot(e.clientX - pressed.clientX, e.clientY - pressed.clientY) > 6) cancel();
    });
    $('spans').onclick = () => {
      const metric = metricOn();
      const data = {
        saved,
        point,
        course,
        format,
        offset,
        stride: stride * (metric ? 0.3048 : 1),
        metric,
        missed,
        p: missed ? null : end || start,
        zoom(p) {
          canvas.dispatchEvent(new CustomEvent('inspect-bed', { detail: p }));
        },
        update(degrees, step) {
          offset = degrees;
          if (step !== null) stride = step / (metric ? 0.3048 : 1);
          paint();
        },
        remove(item) {
          forgetPoint?.(item);
          item.trace.remove();
          saved.splice(saved.indexOf(item), 1);
          if (item.b === end) reset(true);
        },
        erase() {
          clear();
          reset(true);
        },
      };
      canvas.dispatchEvent(new CustomEvent('ruler', { bubbles: true, detail: data }));
    };
    $('restart-measure').onclick = () => {
      invalidatePick();
      reset(true);
      button.focus({ preventScroll: true });
    };
    // JB-059. A keyboard and a tap use the same CSS-pixel ray and bed.
    function key(event) {
      if (
        !measuring ||
        !ready() ||
        event.defaultPrevented ||
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      )
        return false;
      if (event.key === 'Enter' && !cursor.hidden) {
        event.preventDefault();
        cancelPick();
        const rect = canvas.getBoundingClientRect();
        mark(rect.left + u * rect.width, rect.top + v * rect.height);
        return true;
      }
      const step = DiveCamera.rulerStep(event);
      if (!step) return false;
      event.preventDefault();
      cancelPick();
      const clamp = (n) => Math.max(0.04, Math.min(0.96, n));
      u = clamp(u + step.x / canvas.clientWidth);
      v = clamp(v + step.y / canvas.clientHeight);
      cursor.hidden = false;
      cursor.style.left = 100 * u + '%';
      cursor.style.top = 100 * v + '%';
      return true;
    }
    button.addEventListener('keydown', key);
    // Find the first bed intersection inside the active grid. Refine the first
    // sign change. Ignore the water plane and decorative geometry.
    function pick(x, y) {
      const box = canvas.getBoundingClientRect();
      ray.setFromCamera(
        { x: (2 * (x - box.left)) / box.width - 1, y: 1 - (2 * (y - box.top)) / box.height },
        camera,
      );
      const v = new THREE.Vector3();
      function above(d) {
        ray.ray.at(d, v);
        if (v.x < grid.x0 || v.x > grid.x1 || v.z < grid.z0 || v.z > grid.z1) return null;
        return v.y - model.bed(v.x, v.z);
      }
      let before;
      const limit = model.limit(camera.far);
      for (let d = 0; d < limit; d++) {
        const h = above(d);
        if (before > 0 && h !== null && h <= 0) {
          let low = d - 1,
            high = d;
          for (let i = 0; i < 12; i++) {
            const mid = (low + high) / 2;
            if (above(mid) > 0) low = mid;
            else high = mid;
          }
          return v.clone();
        }
        before = h;
      }
      return null;
    }
    canvas.addEventListener('pointerdown', (e) => {
      cancel();
      handled = false;
      if (!e.isPrimary || e.button !== 0 || !ready()) return;
      pressed = e;
      if (e.pointerType === 'touch')
        timer = setTimeout(() => {
          handled = true;
          cancel();
          locate(e.clientX, e.clientY);
        }, 550);
    });
    canvas.addEventListener('pointerup', (e) => {
      clearTimeout(timer);
      timer = null;
      if (!measuring && pressed && ready() && e.isPrimary) {
        cancel();
        const bed = pick(e.clientX, e.clientY);
        canvas.dispatchEvent(
          new CustomEvent('inspect-site', {
            detail: { ray, distance: bed ? camera.position.distanceTo(bed) : Infinity },
          }),
        );
        return;
      }
      if (
        !measuring ||
        !pressed ||
        !e.isPrimary ||
        Math.hypot(e.clientX - pressed.clientX, e.clientY - pressed.clientY) > 6
      )
        return;
      pressed = null;
      cursor.hidden = true;
      mark(e.clientX, e.clientY);
    });
    function mark(x, y) {
      invalidatePick();
      uncovered = false;
      const p = pick(x, y);
      missed = !p;
      if (missed) return paint();
      if (!start || end) {
        start = p;
        end = null;
      } else {
        if (p.distanceTo(start) < 0.01) return paint();
        end = p;
        const trace = path.cloneNode();
        trace.setAttribute('class', 'saved-leg');
        line.append(trace);
        saved.push({ a: start, b: end, trace, number: ++serial });
        if (saved.length > 24) {
          const oldest = saved.shift();
          forgetPoint?.(oldest);
          oldest.trace.remove();
        }
      }
      paint();
    }
    function paint() {
      const metric = $('display-units').value === 'SI';
      const length = (ft) => Math.round(ft * (metric ? 0.3048 : 1)) + (metric ? ' m' : ' ft');
      const set = (text) => {
        if (output.textContent !== text) output.textContent = text;
      };
      if (measuring) {
        line.style.display = saved.length || start ? '' : 'none';
        for (const { a, b, trace } of saved) {
          const pair = [a, b].map((p) => p.clone().project(camera));
          trace.style.display = b === end || pair.some((p) => Math.abs(p.z) > 1) ? 'none' : '';
          trace.setAttribute(
            'd',
            'M' +
              pair
                .map((p) =>
                  [((1 + p.x) * canvas.clientWidth) / 2, ((1 - p.y) * canvas.clientHeight) / 2].join(','),
                )
                .join(' L'),
          );
        }
        if (uncovered) return set(model.uncovered);
        if (!start) return set(missed ? model.start : model.prompt);
        const points = [start, end || start].map((p) => p.clone().project(camera));
        for (const node of [path, ...marks])
          node.style.display = points.some((p) => Math.abs(p.z) > 1) ? 'none' : '';
        marks.forEach((dot, i) => {
          dot.setAttribute('cx', ((1 + points[i].x) * canvas.clientWidth) / 2);
          dot.setAttribute('cy', ((1 - points[i].y) * canvas.clientHeight) / 2);
        });
        path.setAttribute(
          'd',
          'M' +
            points
              .map((p) =>
                [((1 + p.x) * canvas.clientWidth) / 2, ((1 - p.y) * canvas.clientHeight) / 2].join(' '),
              )
              .join(' L'),
        );
        if (missed) return set(end ? model.restart : model.kept);
        return set(
          end
            ? model.span +
                length(start.distanceTo(end)) +
                ' · Δ height ' +
                length(Math.abs(start.y - end.y)) +
                ' · ' +
                course(start, end)
            : model.point + point(start) + ' · Pick a second point',
        );
      }
      const { CoveCompass } = globalThis;
      if (!CoveCompass) return set(model.explore + model.note());
      const p = projection();
      const depth = surface() - p.y;
      const month = CoveWater.month(true);
      const label = DiveCamera.lakeView(
        CoveCompass.reading(camera.getWorldDirection(forward), north, depth, month),
      );
      if (!model.allowed()) return set(label + model.note());
      const [distance, temp] = CoveCompass.labels(depth, metric, month);
      set(
        ($('season').value ? CoveWater.sample(depth, month).name + ' · ' : '') +
          label +
          (flags.buddies
            ? ' · Simulated water ' + temp + '\nBubbles & Wink are ≈ ' + distance + ' deep'
            : '') +
          model.note(),
      );
    }
    function cancelPick() {
      if (pressed || timer) handled = true;
      cancel();
    }
    // The tape and reticle are siblings of the 3D map. Removing the canvas
    // alone would leave a measurement superimposed on the fallback picture.
    function release() {
      fresh();
      invalidatePick();
      button.removeEventListener('keydown', key);
      for (const control of [button, $('spans'), $('restart-measure')]) {
        control.hidden = true;
        control.onclick = null;
      }
      line.remove();
      cursor.remove();
      if ($('leg-details')) {
        $('modal').close();
        $('content').replaceChildren();
        $('modal-status').textContent = '';
      }
    }
    return { paint, reset, clear, fresh, key, cancelPick, release };
  }
  return { mount, leg, reviewLimit, draftPoint, mapControls: 1 };
})();
