// DS-REQ-006/012/022/051. Perspective projection of data, independent of the WebGL site model.
// World axes are x across, y increasing upward, z toward the viewer. Each axis declares its units.
const DivePlot = (() => {
  'use strict';
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const rad = Math.PI / 180;
  const palette = ['#63eed5', '#fdb775', '#84bdfd', '#c0a1ff', '#ed8493', '#e6ee9b'];
  const validPoint = (p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);
  const corners = [
    [0, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
    [0, 1, 1],
    [1, 0, 0],
    [1, 1, 0],
    [1, 0, 1],
    [1, 1, 1],
  ];
  /** Convert three numeric dimensions to unit cube coordinates. Clamp neither data nor readings. */
  function domains(axes, lines) {
    if (!Array.isArray(axes) || axes.length !== 3 || !Array.isArray(lines) || !lines.length)
      throw RangeError('This view needs three axes and a series.');
    const spans = axes.map((a) => ({ min: Infinity, max: -Infinity, ...a }));
    for (const line of lines) {
      if (!Array.isArray(line.points)) throw RangeError('This series needs coordinates.');
      for (const p of line.points) {
        if (p == null) continue;
        if (!validPoint(p)) throw RangeError('A sample needs three recorded values or an explicit gap.');
        for (let j = 0; j < 3; j++) {
          const a = spans[j];
          if (axes[j].min == null) a.min = Math.min(a.min, p[j]);
          if (axes[j].max == null) a.max = Math.max(a.max, p[j]);
        }
      }
    }
    for (const s of spans) {
      if (!Number.isFinite(s.min) || !Number.isFinite(s.max) || s.min > s.max)
        throw RangeError('No readings to plot.');
      if (s.min === s.max) {
        const d = Math.max(1, Math.abs(s.min) * 0.03);
        s.min -= d;
        s.max += d;
      }
    }
    return spans;
  }
  function normalize(p, spans) {
    if (p == null) return null;
    return spans.map(({ min, max, reverse }, j) => {
      const n = (p[j] - min) / (max - min);
      return reverse ? 1 - n : n;
    });
  }
  /** Frame a perspective camera around a fixed set of eight corners, returning viewport px and camera depth. */
  function camera(width, height, yaw, pitch, zoom) {
    const cy = Math.cos(yaw),
      sy = Math.sin(yaw),
      cp = Math.cos(pitch),
      sp = Math.sin(pitch);
    const aspect = clamp(width / height, 0.85, 2.8);
    const shape = [clamp(1.6 * aspect, 1.85, 4.6), 1.48, 1.55];
    const distance = 9;
    function transform([u, v, w]) {
      const x = (u - 0.5) * shape[0],
        y = (v - 0.5) * shape[1],
        z = (w - 0.5) * shape[2];
      const side = x * cy + z * sy,
        plane = z * cy - x * sy;
      const vertical = y * cp - plane * sp,
        depth = y * sp + plane * cp;
      const lens = distance / (distance - depth);
      return [side * lens, -vertical * lens, depth];
    }
    const points = corners.map(transform);
    const extent = (j) => {
      const v = points.map((p) => p[j]);
      return [Math.min(...v), Math.max(...v)];
    };
    const [left, right] = extent(0),
      [top, bottom] = extent(1);
    const padX = width < 400 ? 34 : 54,
      padY = height < 250 ? 30 : 40;
    const size =
      zoom * Math.min((width - 2 * padX) / (right - left), (height - 2 * padY) / (bottom - top));
    return (p) => {
      const [x, y, d] = transform(p);
      return [
        width * 0.5 + (x - (left + right) * 0.5) * size,
        height * 0.5 + (y - (top + bottom) * 0.5) * size,
        d,
      ];
    };
  }
  const labelNumber = (value) =>
    Number(value.toPrecision(4)).toLocaleString('en-US', { maximumFractionDigits: 3 });
  const node = (tag, cls, txt) => {
    const el = document.createElement(tag);
    el.className = cls;
    if (txt !== undefined) el.textContent = txt;
    return el;
  };
  const word = (axis, n) => (axis.format ? axis.format(n) : labelNumber(n));

  /**
   * Mount an interactive chart in a connected or detached host. Coordinates are [x,y,z] in the
   * declared units. A null entry breaks a line. Index is zero-based and shared across lanes.
   * Caller owns playback and selected data. Aligned series opt in with pickSeries and receive
   * onPick(sample, series). An annotation has neither a sample cursor nor hit targets.
   * Set externalReading when a dedicated output provides the selected reading in full.
   * dispose() cancels drawing and disconnects observers.
   */
  function create(host, initial) {
    const mount = node('figure', 'ds-plot');
    const bar = node('div', 'ds-plot-bar'),
      stage = node('div', 'ds-plot-stage'),
      canvas = node('canvas', 'ds-plot-canvas');
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw Error('Canvas is unavailable.');
    const legend = node('div', 'ds-plot-axes'),
      caption = node('figcaption', 'ds-plot-caption');
    const title = node('strong', 'ds-plot-title');
    const tools = node('div', 'ds-plot-buttons');
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'img');
    const hint = node('span', 'ds-plot-hint', 'Drag to rotate · Pinch to zoom');
    const coords = node('span', 'ds-plot-coords');
    caption.append(hint, coords);
    bar.append(title, tools);
    stage.append(canvas);
    mount.append(bar, stage, legend, caption);
    const pointers = new Map();
    let data,
      spans,
      lanes,
      reading = null,
      cursor = -1,
      lane = 0,
      frame = 0,
      shown = [],
      dead = false;
    let yaw = -25 * rad,
      pitch = 18 * rad,
      zoom = 1,
      travel = 0,
      pinch = 0;
    function turn(x, y) {
      yaw += x;
      pitch = clamp(pitch + y, -86 * rad, 86 * rad);
      redraw();
    }
    function scale(n) {
      zoom = clamp(n, 0.64, 3.2);
      redraw();
    }
    function reset(flat = false) {
      yaw = flat ? 0 : (data?.angle ?? -25) * rad;
      pitch = flat ? 0 : (data?.pitch ?? 18) * rad;
      zoom = 1;
      redraw();
    }
    function command(name, txt, fn) {
      const button = node('button', '', txt);
      button.type = 'button';
      button.title = name;
      button.setAttribute('aria-label', name);
      button.addEventListener('click', fn);
      tools.append(button);
      return button;
    }
    command('Turn left', '↶', () => turn(-20 * rad, 0));
    command('Turn right', '↷', () => turn(20 * rad, 0));
    command('Zoom out', '−', () => scale(zoom / 1.2));
    command('Zoom in', '+', () => scale(zoom * 1.2));
    command('View from front', 'Front', () => reset(true));
    command('Restore 3D view', '3D', () => reset(false));
    function update(next) {
      const bounds = domains(next.axes, next.lines);
      const nextLanes = next.lines.map((line, i) => ({
        ...line,
        lane: i,
        color: line.color || palette[i % palette.length],
        data: line.points.map((p) => normalize(p, bounds)),
      }));
      const focus = next.lane ?? 0;
      if (
        !Number.isInteger(focus) ||
        !nextLanes[focus] ||
        nextLanes[focus].annotation ||
        (next.pickSeries &&
          nextLanes.some((row) => !row.annotation && row.points.length !== nextLanes[0].points.length))
      )
        throw RangeError('Invalid chart series');
      data = next;
      spans = bounds;
      lanes = nextLanes;
      lane = focus;
      shown = [];
      cursor = next.cursor ?? -1;
      reading = null;
      title.textContent = data.title || 'Profile';
      hint.textContent = 'Drag to rotate · Pinch to zoom' + (data.onPick ? ' · Tap a reading' : '');
      legend.replaceChildren(
        ...spans.map((a, i) => {
          const cell = node('span', 'ds-axis'),
            key = node('b', '', 'XYZ'[i]);
          cell.append(key, node('span', '', a.label + ' · ' + word(a, a.min) + ' – ' + word(a, a.max)));
          return cell;
        }),
      );
      canvas.setAttribute(
        'aria-label',
        (data.title || 'Profile') +
          '. Rotatable three-dimensional chart. ' +
          spans
            .map((a, i) => 'XYZ'[i] + ', ' + a.label + ', ' + word(a, a.min) + ' to ' + word(a, a.max))
            .join('. ') +
          '. Arrow keys rotate. Plus and minus zoom. Home resets.',
      );
      readout();
      redraw();
    }
    function readout() {
      const point = reading || lanes[lane].points[cursor];
      const name = lanes[lane].label;
      coords.textContent =
        data.externalReading || (!reading && cursor < 0)
          ? ''
          : point
            ? (name ? name + ' · ' : '') +
              point.map((n, i) => 'XYZ'[i] + ' ' + word(spans[i], n)).join('  ·  ')
            : 'No complete reading here';
    }
    /** Set an existing sample index without changing the chart coordinates or view. */
    function select(index, series = lane) {
      if (
        !Number.isInteger(series) ||
        !lanes[series] ||
        lanes[series].annotation ||
        !Number.isInteger(index) ||
        index < -1 ||
        index >= lanes[series].points.length
      )
        throw RangeError('Invalid chart sample');
      lane = series;
      reading = null;
      cursor = index;
      readout();
      redraw();
    }
    /** Mark an exact continuously evaluated value on a single replay series between plotted samples. */
    function mark(point) {
      if (lanes.length !== 1 || !validPoint(point))
        throw RangeError('A replay marker needs an exact reading.');
      reading = point;
      cursor = -1;
      readout();
      redraw();
    }
    function redraw() {
      if (!dead && !frame) frame = requestAnimationFrame(paint);
    }
    function paint() {
      frame = 0;
      const width = stage.clientWidth,
        height = stage.clientHeight;
      if (dead || !data || width < 96 || height < 92) return;
      const ratio = clamp(window.devicePixelRatio || 1, 1, 2);
      const w = Math.round(width * ratio),
        h = Math.round(height * ratio);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const bg = ctx.createLinearGradient(0, 0, 0, height);
      bg.addColorStop(0, '#0a2133');
      bg.addColorStop(1, '#050e1a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);
      const project = camera(width, height, yaw, pitch, zoom);
      function edge(a, b, c, weight = 1) {
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.strokeStyle = c;
        ctx.lineWidth = weight;
        ctx.stroke();
      }
      // Pick the three rear faces by camera depth. The axes never change which sample they represent.
      const back = [0, 1, 2].map((k) => {
        const p = [0, 0, 0];
        p[k] = 1;
        return project(p)[2] > project([0, 0, 0])[2] ? 0 : 1;
      });
      const at = (...entries) => {
        const p = [...back];
        for (const [axis, value] of entries) p[axis] = value;
        return project(p);
      };
      for (const [i, j] of [
        [0, 1],
        [0, 2],
        [1, 2],
      ]) {
        const points = [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ].map(([a, b]) => at([i, a], [j, b]));
        ctx.fillStyle = i === 0 && j === 2 ? '#102f4080' : '#18364c42';
        ctx.beginPath();
        for (const p of points) ctx.lineTo(p[0], p[1]);
        ctx.closePath();
        ctx.fill();
        for (let tick = 0; tick <= 6; tick++) {
          const v = tick / 6;
          const tone = tick === 0 || tick === 6 ? '#3a5a70' : '#254457aa';
          edge(at([i, v], [j, 0]), at([i, v], [j, 1]), tone);
          edge(at([j, v], [i, 0]), at([j, v], [i, 1]), tone);
        }
      }
      const colors = ['#a7c5dd', '#6ce7d7', '#ffc680'];
      const labels = [];
      for (let k = 0; k < 3; k++) {
        const a = at([k, 0]),
          b = at([k, 1]);
        if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 25) continue;
        edge(a, b, colors[k] + 'aa', 1.4);
        const p = back[k] === 0 ? b : a,
          axis = spans[k];
        const value = back[k] === Number(!!axis.reverse) ? axis.max : axis.min;
        const str = 'XYZ'[k] + ' ' + word(axis, value);
        labels.push({ x: p[0], y: p[1] + (p[1] < height / 2 ? -13 : 14), str, color: colors[k] });
      }
      const samples = lanes.map((line) => {
        const points = line.data.map((p) => p && project(p));
        let n = 0,
          depth = 0;
        for (const point of points)
          if (point) {
            depth += point[2];
            n++;
          }
        return { ...line, points, mean: depth / (n || 1) };
      });
      // Sort translucent planes before stroking each path. Holes stay holes, including a missing first record.
      shown = samples.filter((row) => !row.annotation && (data.pickSeries || row.lane === lane));
      for (const line of samples.sort((a, b) => a.mean - b.mean)) {
        const { points, color } = line;
        if (line.fill !== undefined && line.fill !== false) {
          const base = typeof line.fill === 'number' ? line.fill : 0;
          const lower = line.data.map((p) => p && project([p[0], base, p[2]]));
          ctx.fillStyle = color + (lanes.length > 4 ? '17' : '35');
          for (let i = 1; i < points.length; i++) {
            if (!points[i] || !points[i - 1]) continue;
            ctx.beginPath();
            for (const p of [points[i - 1], points[i], lower[i], lower[i - 1]]) ctx.lineTo(p[0], p[1]);
            ctx.closePath();
            ctx.fill();
          }
        }
        ctx.beginPath();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        points.forEach((p, i) => {
          if (!p) return;
          if (i && points[i - 1]) ctx.lineTo(p[0], p[1]);
          else ctx.moveTo(p[0], p[1]);
        });
        if (line.face && points.length >= 3 && points.every(Boolean)) {
          ctx.closePath();
          ctx.fillStyle = color + '35';
          ctx.fill();
        }
        if (line.dashed) ctx.setLineDash([4, 6]);
        const emphasis = data.pickSeries && line.lane === lane;
        if (lanes.length <= 3) {
          ctx.strokeStyle = color + '24';
          ctx.lineWidth = (line.width || 2) + 5;
          ctx.stroke();
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = emphasis ? 3.25 : line.width || (lanes.length > 4 ? 1.5 : 2.35);
        ctx.stroke();
        ctx.setLineDash([]);
        for (let i = 0; i < points.length; i++)
          if (points[i] && (points.length < 16 || (!points[i - 1] && !points[i + 1]))) {
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(points[i][0], points[i][1], 2.6, 0, Math.PI * 2);
            ctx.fill();
          }
        if (line.annotation) continue;
        const datum = reading ? normalize(reading, spans) : line.data[cursor];
        if (!datum) continue;
        const p = reading ? project(datum) : points[cursor];
        const [x, y, z] = datum;
        if (lanes.length <= 4) {
          ctx.setLineDash([4, 4]);
          for (const end of [
            [x, back[1], z],
            [back[0], y, z],
            [x, y, back[2]],
          ])
            edge(p, project(end), color + 'aa', 1.3);
          ctx.setLineDash([]);
          ctx.fillStyle = color + '36';
          ctx.beginPath();
          ctx.arc(p[0], p[1], 12, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(p[0], p[1], emphasis ? 6 : lanes.length > 4 ? 3 : 5.5, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      }
      // A selected point must remain identifiable even when a second series passes in front of it.
      const active = data.pickSeries && shown.find((row) => row.lane === lane)?.points[cursor];
      if (active) {
        ctx.beginPath();
        ctx.arc(active[0], active[1], 9, 0, Math.PI * 2);
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#031523';
        ctx.stroke();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      }
      ctx.font = '500 11px Plex,monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const used = [];
      for (const { x, y, str, color } of labels) {
        const w = ctx.measureText(str).width + 10;
        const tx = clamp(x, w / 2 + 4, width - w / 2 - 4),
          ty = clamp(y, 12, height - 12);
        if (used.some((a) => Math.abs(a[0] - tx) < (w + a[2]) / 2 && Math.abs(a[1] - ty) < 19)) continue;
        used.push([tx, ty, w]);
        ctx.fillStyle = '#081725dc';
        ctx.fillRect(tx - w / 2, ty - 9, w, 18);
        ctx.fillStyle = color;
        ctx.fillText(str, tx, ty);
      }
      canvas.dataset.angle = [yaw, pitch, zoom].map((x) => x.toFixed(3)).join(',');
    }
    const distance = () => {
      const [a, b] = Array.from(pointers.values());
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    canvas.onpointerdown = (e) => {
      if (e.button !== 0 || pointers.size >= 2) return;
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) travel = 0;
      else {
        travel = 100;
        pinch = distance();
      }
    };
    canvas.onpointermove = (e) => {
      const pt = pointers.get(e.pointerId);
      if (!pt) return;
      const dx = e.clientX - pt.x,
        dy = e.clientY - pt.y;
      travel += Math.hypot(dx, dy);
      pt.x = e.clientX;
      pt.y = e.clientY;
      if (pointers.size === 2) {
        const next = distance();
        if (pinch > 2 && next > 2) scale((zoom * next) / pinch);
        pinch = next;
      } else turn(dx * 0.009, dy * 0.009);
    };
    canvas.onpointercancel = canvas.onlostpointercapture = (e) => {
      pointers.delete(e.pointerId);
    };
    canvas.onpointerup = (e) => {
      if (!pointers.delete(e.pointerId) || travel >= 6 || !data.onPick) return;
      const rect = canvas.getBoundingClientRect();
      let nearest = -1,
        best = 40,
        series = lane;
      // Reading dots can be much wider than a sample interval. Honour a tap
      // on one series' current dot before looking for a different time.
      if (data.pickSeries && cursor >= 0) {
        let dot = 6,
          hit = null;
        for (const row of shown) {
          const p = row.points[cursor];
          if (!p) continue;
          const distance = Math.hypot(e.clientX - rect.left - p[0], e.clientY - rect.top - p[1]);
          if (distance < dot) {
            hit = row.lane;
            dot = distance;
          }
        }
        if (hit !== null) {
          data.onPick(cursor, hit);
          return;
        }
      }
      for (const row of shown)
        row.points.forEach((p, i) => {
          if (!p) return;
          const d = Math.hypot(e.clientX - rect.left - p[0], e.clientY - rect.top - p[1]);
          if (d < best || (d === best && row.lane === lane)) {
            nearest = i;
            series = row.lane;
            best = d;
          }
        });
      if (nearest >= 0) data.onPick(nearest, series);
    };
    canvas.onkeydown = (e) => {
      const fn = {
        ArrowLeft: () => turn(-0.14, 0),
        ArrowRight: () => turn(0.14, 0),
        ArrowUp: () => turn(0, 0.14),
        ArrowDown: () => turn(0, -0.14),
        Home: () => reset(),
        '+': () => scale(zoom * 1.15),
        '-': () => scale(zoom / 1.15),
      };
      if (Object.hasOwn(fn, e.key)) {
        e.preventDefault();
        fn[e.key]();
      }
    };
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (e.ctrlKey || document.activeElement === canvas) {
          e.preventDefault();
          scale(zoom * Math.exp(-e.deltaY * 0.002));
        }
      },
      { passive: false },
    );
    const observer = new ResizeObserver(redraw);
    update(initial);
    reset();
    host.append(mount);
    observer.observe(stage);
    function dispose() {
      dead = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      pointers.clear();
      mount.remove();
    }
    return { mount, canvas, update, select, mark, reset, dispose };
  }
  return Object.freeze({ create, domains, normalize, camera });
})();
if (typeof module !== 'undefined') module.exports = DivePlot;
