// Leg geometry shared by the renderer and the checks: where hips, knees and boots really end up for a flat pose.
export type Vec = [number, number, number];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a: Vec): Vec => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** Measured on player.glb: hip joint from the hips bone, thigh and shin length. */
const HIP: Vec = [.1118, -.0445, -.0172], THIGH = .4444, SHIN = .4536;
export interface Leg { hip: Vec; knee: Vec; ankle: Vec; pole: Vec }

/** Two-bone solution for a leg of a flat pose (see Animator.world). */
export function leg(o: number[], left: boolean): Leg {
  const i = left ? 7 : 12, side = left ? 1 : -1, th = o[3], sr = Math.sin(o[5] * .7), cr = Math.cos(o[5] * .7), sp = Math.sin(o[4] * .45), cp = Math.cos(o[4] * .45), sy = Math.sin(th), cy = Math.cos(th);
  const x = side * HIP[0] * cr - HIP[1] * sr, y0 = side * HIP[0] * sr + HIP[1] * cr, y = y0 * cp - HIP[2] * sp, z = y0 * sp + HIP[2] * cp;
  const hip: Vec = [o[0] + x * cy + z * sy, o[1] + y, o[2] - x * sy + z * cy], to = sub([o[i], o[i + 1], o[i + 2]], hip), d = unit(to), len = Math.min(Math.hypot(...to), (THIGH + SHIN) * .998);
  // The knee looks halfway between hips and foot. A foot pointing at the ground has no heading, so it stops counting.
  const twist = clamp(Math.atan2(Math.sin(o[i + 3] - th), Math.cos(o[i + 3] - th)) * Math.min(1, 1.3 * Math.max(0, Math.cos(o[i + 4]))), -1.2, 1.2), mid = th + twist * .5;
  const aim: Vec = [Math.sin(mid) + side * .12 * cy, .35, Math.cos(mid) - side * .12 * sy], pole = unit(add(aim, d, -dot(aim, d)));
  const c = (THIGH * THIGH + len * len - SHIN * SHIN) / (2 * THIGH * len), knee = add(add(hip, d, THIGH * c), pole, THIGH * Math.sqrt(Math.max(0, 1 - c * c)));
  return { hip, knee, ankle: add(hip, d, len), pole };
}

function gap(a: Vec, b: Vec, c: Vec, d: Vec) { // distance between two segments
  const u = sub(b, a), v = sub(d, c), w = sub(a, c), A = dot(u, u), B = dot(u, v), C = dot(v, v), D = dot(u, w), E = dot(v, w), q = A * C - B * B;
  let s = q > 1e-9 ? clamp((B * E - C * D) / q, 0, 1) : 0, t = (B * s + E) / C;
  if (t < 0 || t > 1) { t = clamp(t, 0, 1); s = clamp((B * t - D) / A, 0, 1); }
  return Math.hypot(...sub(add(a, u, s), add(c, v, t)));
}
/** How deep one leg is inside the other, in metres (lower thigh, shin and boot as capsules). */
export function legOverlap(o: number[]) {
  const parts = [true, false].map(left => {
    const l = leg(o, left), i = left ? 7 : 12, sy = Math.sin(o[i + 3]), cy = Math.cos(o[i + 3]), sp = Math.sin(o[i + 4]), cp = Math.cos(o[i + 4]);
    const sole: Vec = [o[i], o[i + 1] - .075 * cp, o[i + 2]], ahead: Vec = [sy * cp, -sp, cy * cp];
    return [[add(l.hip, sub(l.knee, l.hip), .45), l.knee, .068], [l.knee, l.ankle, .05], [add(sole, ahead, -.06), add(sole, ahead, .19), .042]] as [Vec, Vec, number][];
  });
  let deep = 0; for (const p of parts[0]) for (const q of parts[1]) deep = Math.max(deep, p[2] + q[2] - gap(p[0], p[1], q[0], q[1]));
  return deep;
}
