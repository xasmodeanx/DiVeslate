// DS-REQ-021/030/034. An ideal fully submerged rig. Static balance and illustrative motion.
// Inputs in metres. Positive travel is toward the triangle at the right.
// Positive rotation lifts the triangle end. Gravity and buoyancy stay vertical.
const DiveTrim = (gravity) => {
  'use strict';
  if (!Number.isFinite(gravity) || gravity <= 0) throw RangeError('Expected a positive acceleration.');
  const massKg = 10;
  const sliderKg = 2;
  const gapM = 0.08;
  const weightN = massKg * gravity;
  /** Initial torque about the centre of buoyancy, and orientation at which
   * the combined centre of gravity sits directly below it. */
  function carrier(travelM) {
    if (!Number.isFinite(travelM) || Math.abs(travelM) > 0.3)
      throw RangeError('Keep the movable mass on its rail.');
    const offsetM = (travelM * sliderKg) / massKg;
    const torqueNm = -weightN * offsetM;
    const pitchDeg = (-Math.atan2(offsetM, gapM) * 180) / Math.PI;
    return { offsetM, gapM, liftN: weightN, weightN, torqueNm, pitchDeg };
  }
  /** An illustrative overdamped rigid body, always rotating about its fixed
   * mass centre. Integrate the two vertical forces and viscous drag. These
   * constants describe a demonstration, not equipment or a settling time. */
  function motion(state, angle = 0, rate = 0, seconds = 0) {
    if (![angle, rate, seconds].every(Number.isFinite) || seconds < 0 || seconds > 1)
      throw RangeError('Invalid animation interval.');
    const inertia = 0.68; // kg m²
    const drag = 5.4; // N m s/rad
    const steps = Math.ceil(seconds * 120);
    const dt = steps ? seconds / steps : 0;
    for (let i = 0; i < steps; i++) {
      const lever = state.offsetM * Math.cos(angle) + state.gapM * Math.sin(angle);
      rate += ((-state.liftN * lever - drag * rate) * dt) / inertia;
      angle += rate * dt;
    }
    return { angle, rate };
  }
  return Object.freeze({ massKg, sliderKg, carrier, motion });
};
if (typeof module !== 'undefined') module.exports = DiveTrim;
