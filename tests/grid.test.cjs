// DS-T012/014. Gaps are holes, including in the desktop renderer's input.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const make = require('../planners/families/grid/src/grid.js');
const data = require('./fixtures/lake-4/guide.json');
test('one missing sounding leaves four adjacent cells unmeshed', () => {
  const surface = make(data);
  assert.equal(surface.indices.length, (6 * 7 - 4) * 6);
  assert.equal(surface.at([5, 2]), undefined);
  assert.equal(surface.deepest, 12);
  assert.equal(surface.at([0, 1])[1] - surface.at([3, 3])[1], 9 * surface.size);
  assert.ok(surface.at([0, 1])[2] < surface.at([3, 3])[2]);
  for (const corner of surface.indices) assert.ok(surface.vertices[corner].every(Number.isFinite));
  assert.ok(!surface.depths.includes(0));
});
test('measured zero stays on the surface and a missing corner leaves no triangle', () => {
  const square = {
    spacingM: 1,
    depthsM: [
      [0, 1],
      [1, 2],
    ],
  };
  const grid = make(square);
  assert.equal(grid.depths[0], 0);
  assert.equal(grid.indices.length, 6);
  assert.throws(() =>
    make({
      ...square,
      depthsM: [
        [null, 1],
        [1, 2],
      ],
    }),
  );
});
