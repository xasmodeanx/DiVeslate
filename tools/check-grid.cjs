// DS-REQ-011/014/021. Exercise the assembled model and the actual invitation
// reader before publishing a data-only addition. No second copy of the math.
'use strict';
const path = require('node:path');
const { deepStrictEqual: equal, ok } = require('node:assert');
const source = (name) => require(path.join(path.resolve(process.argv[2]), 'src', name + '.js'));
const site = source('config');
const terrain = source('grid');
const route = source('itinerary');
const outing = source('outing');
const limits = source('clearance');
const data = site.guide;
equal(route.destination, outing.destination);
equal(data.destination, outing.destination);
equal(data.edition, route.terrainEdition);
const mesh = terrain(data);
for (const stop of data.stops) ok(mesh.at(stop.cell)?.every(Number.isFinite));
const plan = terrain.example(site, outing, route);
for (const swim of [undefined, route.sample]) {
  const guest = {
    ...plan,
    date: '2027-01-22',
    time: '10:15',
    host: '',
    message: '',
    meet: 'Test',
    ...(swim ? { swim } : {}),
  };
  equal(limits.proposal(guest.profile, swim), {});
  equal(outing.decode(outing.encode(guest)), guest);
}
