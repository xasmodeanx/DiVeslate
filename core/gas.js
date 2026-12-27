// JB-068. Fixed examples only. All calculations use absolute bar and metres.
// Cylinder gauge pressures are relative to the surface at both endpoints.
const GasExample = (() => {
  'use strict';
  const atm = 1.01325;
  // 0.85 is retained for the independent comparison fixtures and historical SAC sources.
  const local = (typeof module !== 'undefined' ? require('./config.js') : DiveSiteConfig).stationBar;
  const stations = Object.freeze([...new Set([local, atm, 0.85])]);
  const gravity = 9.80665;
  const fresh = (1000 * gravity) / 100000;
  // DS-REQ-021. Pressure gradient in bar/m from a density in kg/m³.
  const gradient = (density = 1000) => (density === 1000 ? fresh : (density * gravity) / 100000);
  const depthAt = (absoluteBar, stationBar, density = 1000) =>
    (absoluteBar - stationBar) / gradient(density);
  // DS-REQ-021. Multiplication precedes unit conversion for every oxygen reading.
  function oxygenAt(ambientBar, oxygenFraction) {
    const oxygenBar = ambientBar * oxygenFraction;
    return { oxygenBar, oxygenAta: oxygenBar / atm };
  }
  // Compare unrounded pressures in the same unit. Allow only the rounding error
  // of a few floating-point operations, never a measurement or a display increment.
  function comparePressure(value, limit) {
    if (!Number.isFinite(value) || !Number.isFinite(limit)) throw RangeError('Check both pressures.');
    const delta = value - limit;
    const rounding = 8 * Number.EPSILON * Math.max(Math.abs(value), Math.abs(limit));
    return Math.abs(delta) <= rounding ? 0 : Math.sign(delta);
  }
  // DS-REQ-021. Fresh water defaults to 1,000 kg/m³. Other densities are explicit.
  function pressure(metres, stationBar, oxygenFraction, density = 1000) {
    const ambientBar = stationBar + metres * gradient(density);
    return { metres, ambientBar, ...oxygenAt(ambientBar, oxygenFraction) };
  }

  // The marker is a comparison line only. Subtract before display rounding.
  function cylinder(waterL, start, marker, usedL, surfaceBar, ventilation) {
    const finish = start - (usedL * atm) / waterL;
    return { waterL, finish, difference: finish - marker, sac: (ventilation * surfaceBar) / waterL };
  }

  // JB-071. Linear depth leg, ambient litres/min, equivalent litres at 1 atm.
  // Callers validate the leg and absolute pressure before integration.
  function volume(fromM, toM, minutes, stationBar, ventilation, density = 1000) {
    return (ventilation * minutes * (stationBar + (gradient(density) * (fromM + toM)) / 2)) / atm;
  }

  // A volume breathed at ambient pressure is expanded to one standard
  // atmosphere at the same temperature. Pressure varies linearly on each leg.
  function example(options) {
    const { feet, stationBar, oxygen } = options;
    if (
      Object.keys(options).length !== 3 ||
      ![45, 60].includes(feet) ||
      !stations.includes(stationBar) ||
      ![21, 32].includes(oxygen)
    )
      throw RangeError('Unknown example');
    const depth = feet * 0.3048,
      stop = 15 * 0.3048;
    const start = 200,
      marker = 50,
      ventilation = 18;
    function leg(from, to, minutes) {
      return { minutes, litres: volume(from, to, minutes, stationBar, ventilation) };
    }
    const phases = [
      leg(0, depth, depth / 15),
      leg(depth, depth, 20),
      leg(depth, stop, (depth - stop) / 9),
      leg(stop, stop, 3),
      leg(stop, 0, stop / 9),
    ];
    const usedL = phases.reduce((v, p) => v + p.litres, 0);
    return {
      phases,
      usedL,
      minutes: phases.reduce((v, p) => v + p.minutes, 0),
      bottom: pressure(depth, stationBar, oxygen / 100),
      start,
      marker,
      ventilation,
      stop,
      cylinders: [12, 10].map((size) => cylinder(size, start, marker, usedL, stationBar, ventilation)),
    };
  }
  return {
    example,
    pressure,
    oxygenAt,
    comparePressure,
    cylinder,
    volume,
    atm,
    gravity,
    stations,
    local,
    fresh,
    gradient,
    depthAt,
  };
})();
if (typeof module !== 'undefined') module.exports = GasExample;
