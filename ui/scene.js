// DS-REQ-004/006/030/031/034. A bounded Three.js scene with on-demand painting and one owner.
(() => {
  'use strict';
  const { el, box, text, tool, callout } = DS;
  const missingBundle = () =>
    !window.THREE?.OrbitControls && document.documentElement.dataset.mode !== 'public';
  let loading;
  /** Load the bundled renderer only on first live demonstration. Offline editions embed the same bytes. */
  function ready() {
    if (window.THREE?.OrbitControls) return Promise.resolve();
    if (missingBundle()) return Promise.reject(Error('Missing offline renderer'));
    if (loading) return loading;
    const script = (file) =>
      new Promise((resolve, reject) => {
        const src = DS.publicAsset?.('vendor/' + file);
        if (!src) return reject(Error('Renderer unavailable'));
        const tag = el('script', { src });
        tag.onload = resolve;
        tag.onerror = () => {
          tag.remove();
          reject(Error('Renderer unavailable'));
        };
        document.head.append(tag);
      });
    loading = (window.THREE ? Promise.resolve() : script('three.min.js'))
      .then(() => script('OrbitControls.js'))
      .catch((e) => {
        loading = null;
        throw e;
      });
    return loading;
  }
  /** Procedural six-face studio lighting. No downloaded textures, camera or network access. */
  function studio(T) {
    const faces = Array.from({ length: 6 }, (_, j) => {
      const face = document.createElement('canvas');
      face.width = face.height = 128;
      const ctx = face.getContext('2d');
      const grad = ctx.createLinearGradient(12, 0, 94, 125);
      const colors = [
        '#10232f',
        '#72b6bf',
        '#d3e9ed',
        '#305569',
        '#0b1724',
        '#496474',
        '#eefafa',
        '#628a96',
        '#132839',
      ];
      colors.forEach((c, i) => grad.addColorStop(i / (colors.length - 1), c));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = j === 3 ? '#081826' : '#c9f5ff';
      ctx.fillRect(j * 18, 0, 9, 128);
      ctx.fillStyle = 'rgba(3,13,21,.55)';
      ctx.fillRect(0, 49, 128, 19);
      return face;
    });
    const map = new T.CubeTexture(faces);
    map.encoding = T.sRGBEncoding;
    map.needsUpdate = true;
    return map;
  }
  /** Stage coordinates are local illustration units. Controls rotate the camera about an explicit point. */
  function create(container, description, lost) {
    const T = window.THREE;
    const scene = new T.Scene(),
      root = new T.Group();
    scene.add(root);
    const canvas = el('canvas', {
      tabindex: 0,
      role: 'img',
      'aria-label':
        description + '. Drag or use arrow keys to turn. Plus and minus zoom. Home restores the camera.',
    });
    const renderer = new T.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'low-power',
      stencil: false,
    });
    renderer.setClearColor(0, 0);
    renderer.outputEncoding = T.sRGBEncoding;
    const camera = new T.PerspectiveCamera(30, 1, 0.05, 160);
    const controls = new T.OrbitControls(camera, canvas);
    controls.enablePan = false;
    controls.enableDamping = false;
    controls.minPolarAngle = 0.075;
    controls.maxPolarAngle = Math.PI - 0.075;
    controls.rotateSpeed = 0.78;
    controls.zoomSpeed = 0.89;
    let dead = false,
      lostContext = false,
      raf = 0,
      running = false,
      suspended = false,
      visible = true,
      prev = 0,
      elapsed = 0,
      motion = () => {};
    const stage = box('model-stage', canvas);
    const host = box('scene-wrap', stage);
    container.replaceChildren(host);
    const ambient = new T.HemisphereLight(0xe9fbff, 0x49627d, 0.81);
    scene.add(ambient);
    for (const [c, p, i] of [
      [0xe4f7ff, [5, 9, 9], 0.96],
      [0x68ded9, [-7, 1, -3], 1.45],
      [0x83aaff, [2, 5, -6], 1.2],
      [0xffd694, [-5, -3, 5], 0.42],
    ]) {
      const light = new T.DirectionalLight(c, i);
      light.position.set(...p);
      scene.add(light);
    }
    const lightMap = studio(T);
    const resources = new Set([lightMap]);
    const vector = (p) => new T.Vector3(...p);
    const point = (parent, obj, at = [0, 0, 0]) => {
      obj.position.set(...at);
      parent.add(obj);
      return obj;
    };
    const group = (parent = root, at) => point(parent, new T.Group(), at);
    const material = (color, metalness = 0.05, roughness = 0.42, opts = {}) => {
      const m = new T.MeshStandardMaterial({
        color: new T.Color(color).convertSRGBToLinear(),
        metalness,
        roughness,
        ...(metalness > 0.35 ? { envMap: lightMap, envMapIntensity: 0.75 } : {}),
        ...opts,
      });
      resources.add(m);
      return m;
    };
    const glass = (color, opacity = 0.2) =>
      material(color, 0.1, 0.15, { transparent: true, opacity, depthWrite: false, side: T.DoubleSide });
    const flat = (color, opacity = 1) => {
      const m = new T.MeshBasicMaterial({
        color: new T.Color(color).convertSRGBToLinear(),
        opacity,
        transparent: opacity !== 1,
        depthWrite: opacity === 1,
        side: T.DoubleSide,
      });
      resources.add(m);
      return m;
    };
    const mesh = (parent, geom, m, at) => {
      resources.add(geom);
      return point(parent, new T.Mesh(geom, m), at);
    };
    const axis = (object, direction) => {
      if (direction === 'z') object.rotation.x = Math.PI / 2;
      if (direction === 'x') object.rotation.z = -Math.PI / 2;
      return object;
    };
    const cyl = (
      parent,
      m,
      r,
      h,
      at,
      direction = 'y',
      sides = 48,
      rBottom = r,
      arc = Math.PI * 2,
      angle = 0,
    ) =>
      axis(
        mesh(
          parent,
          new T.CylinderGeometry(r, rBottom, h, sides, 1, arc !== Math.PI * 2, angle, arc),
          m,
          at,
        ),
        direction,
      );
    const ring = (parent, m, r, thickness, at, direction = 'z', arc = Math.PI * 2) => {
      const obj = mesh(parent, new T.TorusGeometry(r, thickness, 10, 52, arc), m, at);
      if (direction === 'x') obj.rotation.y = Math.PI / 2;
      if (direction === 'y') obj.rotation.x = Math.PI / 2;
      return obj;
    };
    const ball = (parent, m, r, at, segments = 28) =>
      mesh(parent, new T.SphereGeometry(r, segments, Math.max(8, Math.round(segments * 0.65))), m, at);
    const block = (parent, m, dim, at) => mesh(parent, new T.BoxGeometry(...dim), m, at);
    const curve = (path) => new T.CatmullRomCurve3(path.map(vector));
    const tube = (parent, m, path, r, steps = 56, sides = 12) =>
      mesh(
        parent,
        new T.TubeGeometry(Array.isArray(path) ? curve(path) : path, steps, r, sides, false),
        m,
      );
    const parts = new Set();
    let pick = () => {};
    function part(parent, id) {
      parent.userData.pick = id;
      parts.add(parent);
      return parent;
    }
    /** Reuse geometry across dozens of beads, hose details or molecule markers. */
    function repeat(parent, shape, m, positions) {
      resources.add(shape);
      const mesh = new T.InstancedMesh(shape, m, positions.length);
      const dummy = new T.Object3D();
      positions.forEach((p, i) => {
        dummy.position.set(...p);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      return point(parent, mesh);
    }
    const annotations = [];
    const pinSizes = new WeakMap();
    const resizePins = new ResizeObserver((entries) => {
      for (const { target, borderBoxSize } of entries) {
        const size = borderBoxSize?.[0];
        pinSizes.set(target, [
          size?.inlineSize ?? target.offsetWidth,
          size?.blockSize ?? target.offsetHeight,
        ]);
      }
      paint();
    });
    function pin(object, offset, name, side = 'right') {
      const tag = box('part-pin ' + side, text(name));
      stage.append(tag);
      resizePins.observe(tag.firstChild);
      const position = vector(offset);
      annotations.push({ object, position, tag, side });
      return tag;
    }
    /** Keep the leader anchored in the model while a label moves clear of an edge or another label. */
    function labelPins() {
      const taken = [];
      const [width, height] = viewport;
      if (!width || !height) return;
      const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
      for (const { object, position, tag, side } of annotations) {
        if (tag.style.display === 'none') continue;
        const projected = position.clone().applyMatrix4(object.matrixWorld).project(camera);
        let active = true,
          obj = object;
        while (obj) {
          if (!obj.visible) active = false;
          obj = obj.parent;
        }
        tag.hidden =
          !active ||
          Math.abs(projected.x) > 0.99 ||
          Math.abs(projected.y) > 0.99 ||
          Math.abs(projected.z) > 1;
        if (tag.hidden) continue;
        const [w, h] = pinSizes.get(tag.firstChild) || [0, 0];
        if (!w || !h) {
          tag.style.visibility = 'hidden';
          continue;
        }
        const x = (0.5 + projected.x * 0.5) * width,
          y = (0.5 - projected.y * 0.5) * height;
        const space = clamp(width * 0.038, 12, 26);
        const up = [x - w / 2, y - h - space],
          down = [x - w / 2, y + space],
          right = [x + space, y - h / 2],
          left = [x - w - space, y - h / 2];
        const candidates = {
          top: [up, down, right, left],
          bottom: [down, right, left, up],
          right: [right, left, up, down],
          left: [left, up, down, right],
        };
        let cost = Infinity,
          best;
        for (const [i, [a, b]] of (candidates[side] || candidates.right).entries()) {
          const u = clamp(a, 6, width - w - 6),
            v = clamp(b, 6, height - h - 6);
          const overlap = taken.some(
            (r) => r.x < u + w + 4 && u < r.x + r.w + 4 && r.y < v + h + 4 && v < r.y + r.h + 4,
          );
          const dx = clamp(x, u, u + w) - x,
            dy = clamp(y, v, v + h) - y;
          const score =
            (overlap ? 10000 : 0) +
            (Math.hypot(dx, dy) < 6 ? 1000 : 0) +
            Math.hypot(u - a, v - b) +
            i * 14;
          if (score < cost) {
            best = { x: u, y: v, dx, dy, w, h };
            cost = score;
          }
        }
        taken.push(best);
        tag.style.visibility = '';
        tag.style.left = x + 'px';
        tag.style.top = y + 'px';
        tag.firstChild.style.transform = 'translate(' + (best.x - x) + 'px,' + (best.y - y) + 'px)';
        tag.style.setProperty('--leader-length', Math.hypot(best.dx, best.dy) + 'px');
        tag.style.setProperty('--leader-angle', Math.atan2(best.dy, best.dx) + 'rad');
      }
    }
    const pointer = new T.Vector2(),
      ray = new T.Raycaster();
    let start = null;
    function choose(e) {
      if (!start || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5) return;
      start = null;
      const r = canvas.getBoundingClientRect();
      pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, (-(e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(pointer, camera);
      for (const hit of ray.intersectObjects([...parts], true)) {
        let obj = hit.object,
          active = true,
          key;
        while (obj) {
          if (!obj.visible) active = false;
          key = key || obj.userData.pick;
          obj = obj.parent;
        }
        if (active && key) {
          pick(key);
          break;
        }
      }
    }
    function render(now) {
      raf = 0;
      if (dead || suspended || lostContext || !visible || document.hidden) return;
      if (running) {
        // Keep the pace of the explanation on slower graphics hardware.
        // A long stall must not skip the change of valve state between phases.
        elapsed += prev ? Math.max(0, Math.min(450, now - prev)) / 1000 : 0;
        prev = now;
        motion(elapsed);
      }
      renderer.render(scene, camera);
      labelPins();
      if (running) paint();
    }
    function paint() {
      if (!dead && !suspended && !lostContext && !raf && visible && !document.hidden)
        raf = requestAnimationFrame(render);
    }
    const play = (fn, initial = 0) => {
      elapsed = initial;
      prev = 0;
      motion = fn;
      running = true;
      paint();
    };
    const pause = () => {
      running = false;
      prev = 0;
      return elapsed;
    };
    // A presentation break owns the clock, independently of the learner's
    // play/pause control. The first visible frame never counts hidden time.
    function suspend(value) {
      suspended = !!value;
      prev = 0;
      if (suspended) {
        cancelAnimationFrame(raf);
        raf = 0;
      } else paint();
    }
    let view = { width: 12, height: 7, angles: [0.28, 0.16], target: [0, 0, 0] };
    let extent = 0,
      viewport = [];
    function fit() {
      return (
        Math.max(view.width / camera.aspect, view.height) / (2 * Math.tan((camera.fov * Math.PI) / 360))
      );
    }
    function reset() {
      const [az, alt] = view.angles;
      const d = fit();
      controls.target.set(...view.target);
      camera.position
        .set(Math.sin(az) * Math.cos(alt), Math.sin(alt), Math.cos(az) * Math.cos(alt))
        .multiplyScalar(d)
        .add(controls.target);
      controls.minDistance = d * 0.28;
      controls.maxDistance = d * 2.25;
      extent = d;
      controls.update();
      paint();
    }
    function frame(width, height, angles = [0.28, 0.16], target = [0, 0, 0]) {
      view = { width, height, angles, target };
      reset();
    }
    function rotate(dx, dy) {
      const v = camera.position.clone().sub(controls.target);
      const s = new T.Spherical().setFromVector3(v);
      s.theta += dx;
      s.phi = Math.min(Math.PI - 0.1, Math.max(0.1, s.phi + dy));
      camera.position.setFromSpherical(s).add(controls.target);
      controls.update();
      paint();
    }
    function zoom(f) {
      camera.position.sub(controls.target).multiplyScalar(f).add(controls.target);
      controls.update();
      paint();
    }
    function size() {
      const w = stage.clientWidth,
        h = stage.clientHeight;
      if (!w || !h || dead) return;
      viewport = [w, h];
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8, Math.sqrt(1650000 / (w * h))));
      renderer.setSize(w, h, false);
      if (!extent) reset();
      else {
        const d = fit();
        controls.minDistance = d * 0.28;
        controls.maxDistance = d * 2.25;
        zoom(d / extent);
        extent = d;
      }
      paint();
    }
    const buttons = box(
      'scene-tools',
      text('Drag to rotate · Pinch to zoom', 'muted small'),
      box(
        'actions',
        tool('Rotate left', 'rotate-ccw', () => rotate(-0.28, 0)),
        tool('Rotate right', 'rotate-cw', () => rotate(0.28, 0)),
        tool('Zoom out', 'zoom-out', () => zoom(1.24)),
        tool('Zoom in', 'zoom-in', () => zoom(0.81)),
        tool('Reset camera', 'focus', reset),
      ),
    );
    host.append(buttons);
    canvas.onpointerdown = (e) => {
      start = e.isPrimary ? [e.clientX, e.clientY] : null;
    };
    canvas.onpointerup = choose;
    canvas.onpointercancel = () => {
      start = null;
    };
    canvas.onkeydown = (e) => {
      const action = {
        ArrowLeft: () => rotate(-0.2, 0),
        ArrowRight: () => rotate(0.2, 0),
        ArrowDown: () => rotate(0, 0.18),
        ArrowUp: () => rotate(0, -0.18),
        '+': () => zoom(0.85),
        '-': () => zoom(1.18),
        Home: reset,
      }[e.key];
      if (typeof action === 'function') {
        e.preventDefault();
        e.stopPropagation();
        action();
      }
    };
    controls.addEventListener('change', paint);
    const resize = new ResizeObserver(size);
    resize.observe(stage);
    const visibility = () => {
      prev = 0;
      paint();
    };
    document.addEventListener('visibilitychange', visibility);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      visibility();
    });
    observer.observe(stage);
    function contextLoss(e) {
      e.preventDefault();
      lostContext = true;
      pause();
      if (!dead) lost();
    }
    canvas.addEventListener('webglcontextlost', contextLoss);
    function dispose() {
      if (dead) return;
      dead = true;
      cancelAnimationFrame(raf);
      canvas.removeEventListener('webglcontextlost', contextLoss);
      document.removeEventListener('visibilitychange', visibility);
      resize.disconnect();
      resizePins.disconnect();
      observer.disconnect();
      controls.dispose();
      scene.traverse((o) => {
        if (o.geometry) resources.add(o.geometry);
        if (o.material && !Array.isArray(o.material)) resources.add(o.material);
      });
      resources.forEach((r) => r.dispose?.());
      renderer.dispose();
      if (!lostContext) renderer.forceContextLoss();
      host.remove();
    }
    size();
    return {
      T,
      scene,
      camera,
      root,
      canvas,
      stage,
      container,
      renderer,
      group,
      material,
      flat,
      glass,
      block,
      cyl,
      ball,
      ring,
      tube,
      mesh,
      curve,
      repeat,
      point,
      part,
      pin,
      frame,
      paint,
      play,
      pause,
      suspend,
      dispose,
      select: (fn) => {
        pick = fn;
      },
      get playing() {
        return running;
      },
      transport(control) {
        buttons.classList.add('with-transport');
        buttons.prepend(control);
      },
    };
  }
  /** Isolate late assets and context loss. A disposed lesson can never populate the next lesson. */
  function start(host, description, make) {
    let generation = 0,
      active = true,
      stage = null,
      cleanup = null,
      suspended = false;
    function clear() {
      try {
        cleanup?.();
      } finally {
        stage?.dispose();
        stage = null;
        cleanup = null;
      }
    }
    function fail() {
      if (!active) return;
      generation++;
      clear();
      host.replaceChildren(
        callout(
          '3D view unavailable',
          missingBundle()
            ? 'The 3D viewer is missing. Continue without it or open a complete offline copy.'
            : 'This browser could not keep the 3D scene open. Try again with WebGL enabled.',
          'warn',
        ),
        DS.btn('Try the 3D view again', mount, 'rotate-cw'),
      );
    }
    async function mount() {
      const id = ++generation;
      host.replaceChildren(box('loading-scene', text('Opening the 3D model…')));
      try {
        await ready();
        if (!active || id !== generation || !host.isConnected) return;
        stage = create(host, description, fail);
        stage.suspend(suspended);
        cleanup = make(stage);
        stage.paint();
      } catch {
        if (id === generation) fail();
      }
    }
    mount();
    function dispose() {
      active = false;
      generation++;
      clear();
    }
    dispose.suspend = (value) => {
      suspended = !!value;
      stage?.suspend(suspended);
    };
    return dispose;
  }
  DS.scene = { start };
})();
