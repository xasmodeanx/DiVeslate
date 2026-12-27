// DS-REQ-012/014. The grid is north-up with a horizontal pitch in metres.
// Missing cells make holes. Neighboring cells share points, with no smoothing of heights.
function makeDepthGrid(guide) {
  'use strict';
  const { depthsM: depths, spacingM } = guide;
  const rows = depths.length,
    cols = depths[0].length;
  const dx = (cols - 1) * spacingM,
    dz = (rows - 1) * spacingM;
  const cells = [],
    indices = [],
    edges = [];
  const positions = new Map();
  const key = (r, c) => r * cols + c;
  let deepest = 0;
  function index(r, c) {
    const k = key(r, c);
    if (!positions.has(k)) {
      positions.set(k, cells.length);
      cells.push([c * spacingM - dx / 2, -depths[r][c], r * spacingM - dz / 2]);
      deepest = Math.max(deepest, depths[r][c]);
    }
    return positions.get(k);
  }
  for (let row = 0; row < rows - 1; row++) {
    for (let col = 0; col < cols - 1; col++) {
      const points = [
        [row, col],
        [row + 1, col],
        [row + 1, col + 1],
        [row, col + 1],
      ];
      if (points.some(([r, c]) => !Number.isFinite(depths[r][c]))) continue;
      const [a, b, c, d] = points.map((p) => index(...p));
      indices.push(a, b, c, a, c, d);
      edges.push(a, b, b, c, c, d, d, a);
    }
  }
  if (!indices.length) throw Error('No complete depth cells');
  const size = 6 / Math.hypot(dx, dz, deepest);
  const vertices = cells.map(([x, y, z]) => [x * size, (y + deepest / 2) * size, z * size]);
  return {
    indices,
    edges,
    vertices,
    depths: cells.map((p) => -p[1]),
    deepest,
    size,
    at: (cell) => vertices[positions.get(key(...cell))],
  };
}

/** Follow a sequence of points without drawing a route across unobserved ground. */
function buildFieldMap(host, site, select) {
  'use strict';
  const guide = site.guide;
  const grid = makeDepthGrid(guide);
  let display,
    active = 0;
  const dispose = DS.scene.start(
    host,
    site.name + ' · illustrated lakebed. Choose a landmark below for its depth and notes.',
    (scene) => {
      const { T, root, part, group, ball, ring, material, mesh, frame, paint, pin } = scene;
      const ground = new T.BufferGeometry();
      ground.setAttribute('position', new T.Float32BufferAttribute(grid.vertices.flat(), 3));
      ground.setIndex(grid.indices);
      ground.computeVertexNormals();
      const shallow = new T.Color(0x51bca7).convertSRGBToLinear();
      const deep = new T.Color(0x164f73).convertSRGBToLinear();
      const tint = grid.depths.flatMap((d) =>
        shallow
          .clone()
          .lerp(deep, d / Math.max(grid.deepest, 0.001))
          .toArray(),
      );
      ground.setAttribute('color', new T.Float32BufferAttribute(tint, 3));
      mesh(
        root,
        ground,
        material(0xffffff, 0.02, 0.8, {
          vertexColors: true,
          side: T.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
        }),
      );
      const lines = new T.BufferGeometry();
      lines.setAttribute('position', ground.getAttribute('position'));
      lines.setIndex(grid.edges);
      root.add(
        new T.LineSegments(
          lines,
          new T.LineBasicMaterial({ color: 0x92f4ee, transparent: true, opacity: 0.21 }),
        ),
      );
      const normal = material(0x9df7ee),
        focus = material(0xffc366);
      const marks = guide.stops.map((stop, i) => {
        const target = part(group(root, grid.at(stop.cell)), String(i));
        const dot = ball(target, normal, 0.063, [0, 0.06, 0]);
        const halo = ring(target, focus, 0.13, 0.018, [0, 0.08, 0]);
        halo.rotation.x = Math.PI / 2;
        const tag = pin(target, [0, 0.14, 0], stop.name, i % 2 ? 'left' : 'right');
        return { dot, halo, tag };
      });
      scene.select((key) => select(Number(key)));
      frame(7.1, 6.6, [0.32, 0.94]);
      display = (i) => {
        marks.forEach(({ dot, halo, tag }, j) => {
          dot.material = i === j ? focus : normal;
          halo.visible = i === j;
          tag.classList.toggle('selected', i === j);
          tag.style.display = i === j ? '' : 'none';
        });
        paint();
      };
      display(active);
      return () => {
        display = null;
      };
    },
  );
  return {
    dispose,
    focus(i) {
      active = i;
      display?.(i);
    },
  };
}

if (typeof module !== 'undefined') module.exports = makeDepthGrid;

// The local example uses the site's own route. No equipment details or
// inferred gas consumption are supplied on behalf of the group.
function gridExample(site, outing, route) {
  const { minutes, maxM } = route.describe(route.sample);
  return {
    goal: outing.goals[1],
    system: 'US',
    profile: {
      altitude: [String(site.altitudeFt), 'ft'],
      depth: [String(maxM), 'm'],
      duration: [String(minutes), 'min'],
      oxygen: ['21', '%'],
      start: ['3000', 'psi'],
      turn: ['1500', 'psi'],
      reserve: ['500', 'psi'],
    },
  };
}
if (typeof module !== 'undefined') module.exports.example = gridExample;
