// DS-REQ-021/030/034. Geometrical optics, angles from the normal in degrees.
// Flat air and water interface, n = 1 and 4/3. No surface waves or mask glass.
const DiveOptics = (() => {
  'use strict';
  const waterIndex = 4 / 3;
  const radians = Math.PI / 180;
  const criticalDeg = Math.asin(1 / waterIndex) / radians;

  function length(value, zero = false) {
    if (!Number.isFinite(value) || value < 0 || (!zero && value === 0) || value > 25)
      throw RangeError('Outside the demonstration tank.');
    return value;
  }

  /** Reversible Snell path. A grazing air ray is the limit of the view. */
  function surface(waterDeg) {
    if (!Number.isFinite(waterDeg) || waterDeg < 0 || waterDeg >= 90)
      throw RangeError('Enter a direction measured from vertical.');
    if (waterDeg > criticalDeg) return { kind: 'reflection', skyDeg: null };
    if (waterDeg === criticalDeg) return { kind: 'horizon', skyDeg: 90 };
    return { kind: 'sky', skyDeg: Math.asin(waterIndex * Math.sin(waterDeg * radians)) / radians };
  }

  /** From an underwater eye, locate a surface point and the circle at the horizon.
   * x runs away from the observer's vertical axis. Some reflection is also
   * possible inside the window. This function does not give reflected power. */
  function windowAt(depthM, waterDeg) {
    length(depthM);
    const path = surface(waterDeg);
    return {
      ...path,
      widthDeg: 2 * criticalDeg,
      radiusM: depthM * Math.tan(criticalDeg * radians),
      surfaceXM: depthM * Math.tan(waterDeg * radians),
      mirrorDeg: waterDeg,
    };
  }

  /** From a fixed shell under water to an eye in air. Apparent depth at
   * normal incidence is a small-angle limit. At oblique angles report only
   * where the backward line crosses the vertical axis through this shell. */
  function shellAt(depthM, waterDeg) {
    length(depthM);
    const path = surface(waterDeg);
    if (path.kind !== 'sky') throw RangeError('The ray cannot reach an eye above water.');
    const normalM = depthM / waterIndex;
    const airDeg = path.skyDeg;
    const surfaceXM = depthM * Math.tan(waterDeg * radians);
    // tan(water)/tan(air) = cos(air) / (n_water * cos(water)).
    // This form remains defined for a vertical ray.
    const axisM = (normalM * Math.cos(airDeg * radians)) / Math.cos(waterDeg * radians);
    return { depthM, normalM, surfaceXM, airDeg, axisM };
  }

  // Pure water absorption, m⁻¹ at 650, 550 and 450 nm. NASA corrected
  // Table 1.1 (Err. 1), cited in docs/MODEL.md. Unit panel response at
  // each sampling wavelength. No scattering, spreading or human color model.
  const absorption = Object.freeze([0.34, 0.0565, 0.00922]);
  function lightPath(toTargetM, toEyeM) {
    const totalM = length(toTargetM, true) + length(toEyeM, true);
    return { totalM, fraction: absorption.map((coefficient) => Math.exp(-coefficient * totalM)) };
  }

  return Object.freeze({ criticalDeg, windowAt, shellAt, lightPath });
})();
if (typeof module !== 'undefined') module.exports = DiveOptics;
