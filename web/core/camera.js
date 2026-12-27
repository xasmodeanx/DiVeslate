// DS-REQ-004/012/022. Every camera takes one discrete step in screen space.
// The host owns the current subject, physical limits and interruption policy.
((root) => {
  'use strict';

  const steps = {
    left: { turn: -0.26 },
    right: { turn: 0.26 },
    up: { tilt: -0.22 },
    down: { tilt: 0.22 },
    panLeft: { x: -1 },
    panRight: { x: 1 },
    panUp: { y: 1 },
    panDown: { y: -1 },
    nearer: { scale: 0.8 },
    farther: { scale: 1.25 },
  };
  Object.values(steps).forEach(Object.freeze);
  Object.freeze(steps);

  /** Return the matching command, or null to leave this key with its owner. */
  function command(event, allowPan = true) {
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey)
      return null;
    const { key, shiftKey } = event;
    if (/^Arrow(?:Up|Down|Left|Right)$/.test(key)) {
      const direction = key.slice(5);
      if (shiftKey) return allowPan ? 'pan' + direction : null;
      return direction.toLowerCase();
    }
    if (key === '+' || (key === '=' && !shiftKey)) return 'nearer';
    if (key === '-' && !shiftKey) return 'farther';
    if (key === 'Home' && !shiftKey) return 'restore';
    return null;
  }

  /** The ruler moves by ten CSS pixels or one fine step, independent of pixel density. */
  function rulerStep(event) {
    const name = command(event);
    if (!name || (!name.startsWith('pan') && !['left', 'right', 'up', 'down'].includes(name)))
      return null;
    const pan = steps[name.startsWith('pan') ? name : 'pan' + event.key.slice(5)];
    const pixels = event.shiftKey ? 1 : 10;
    return { x: (pan.x || 0) * pixels, y: -(pan.y || 0) * pixels };
  }

  /** Bind only on the active canvas, after any ruler or lesson has had first use. */
  function keydown(event, act, allowPan) {
    const name = command(event, allowPan);
    if (!name) return;
    event.preventDefault();
    event.stopPropagation();
    act(name);
  }

  /** Apply a movement to a Three.js camera and OrbitControls with the same up axis. */
  function orbit(T, camera, controls, name) {
    if (!Object.hasOwn(steps, name)) throw Error('Unknown camera movement');
    const { x = 0, y = 0, scale = 1, turn = 0, tilt = 0 } = steps[name];
    const { position } = camera;
    const { target } = controls;
    if (x || y) {
      const delta = new T.Vector3(x, y, 0).applyQuaternion(camera.quaternion);
      delta.multiplyScalar(position.distanceTo(target) * 0.065);
      position.add(delta);
      target.add(delta);
    } else if (scale !== 1) {
      position.sub(target).multiplyScalar(scale).add(target);
    } else {
      const pose = new T.Spherical().setFromVector3(position.clone().sub(target));
      pose.theta += turn;
      pose.phi = T.MathUtils.clamp(pose.phi + tilt, controls.minPolarAngle, controls.maxPolarAngle);
      position.setFromSpherical(pose).add(target);
    }
    return controls.update();
  }

  /** Approximate camera direction. The lake compass counts fractional sixteenths of a turn. */
  function direction(degrees) {
    if (!Number.isFinite(degrees)) return '';
    return '≈' + (((Math.round(degrees) % 360) + 360) % 360) + '°';
  }
  function lakeView({ label, heading }) {
    return ['Camera faces', label, Number.isFinite(heading) && direction(heading * 22.5)]
      .filter(Boolean)
      .join(' ');
  }
  const api = Object.freeze({ command, rulerStep, keydown, orbit, direction, lakeView });
  if (typeof module !== 'undefined') module.exports = api;
  else root.DiveCamera = api;
})(globalThis);
