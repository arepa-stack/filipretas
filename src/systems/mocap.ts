// Motion-capture clips retargeted by tools/avatar/4_mocap.py: 30 fps loops travelling along +Z.
import data from '../data/mocap.json' with { type: 'json' };

export type ClipName = keyof typeof data.clips;
export interface MocapState { idle: number; dribble: number; idleW: number; dribbleW: number; skillW: number }
const ints = (s: string) => new Int16Array(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer);
const load = (n: ClipName) => { const c = data.clips[n]; return { len: c.frames - 1, speed: c.speed, q: ints(c.q), hips: ints(c.hips), feet: ints(c.feet) }; };
export const CLIPS = { idle: load('idle'), dribble: load('dribble') };
export const BONE: Record<string, number> = Object.fromEntries(data.bones.map((b, i) => [b, i]));

const wrap = (f: number, n: number) => ((f % n) + n) % n;
function vec(a: Int16Array, n: number, len: number, f: number, at = 0) {
  f = wrap(f, len); const i = f | 0, k = f - i;
  return [0, 1, 2].map(c => (a[i * n + at + c] * (1 - k) + a[(i + 1) * n + at + c] * k) / 10000);
}
/** World rotation of a bone away from its rest pose, as [x, y, z, w]. */
export function boneDelta(clip: ClipName, bone: string, f: number): [number, number, number, number] {
  const c = CLIPS[clip], n = data.bones.length * 4, at = BONE[bone] * 4; f = wrap(f, c.len);
  const i = (f | 0) * n + at, j = i + n, k = f - (f | 0); let dot = 0; for (let x = 0; x < 4; x++) dot += c.q[i + x] * c.q[j + x];
  const s = dot < 0 ? -k : k, r = [0, 1, 2, 3].map(x => c.q[i + x] * (1 - k) + c.q[j + x] * s), l = Math.hypot(...r);
  return [r[0] / l, r[1] / l, r[2] / l, r[3] / l];
}
const DEG = 180 / Math.PI;
const angles = (q: number[]) => { const [x, y, z, w] = q; return [Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)) * DEG, Math.asin(Math.max(-1, Math.min(1, 2 * (w * x - y * z)))) * DEG, Math.atan2(2 * (x * y + w * z), 1 - 2 * (x * x + z * z)) * DEG]; };

/** Hips and feet of a clip in the choreography frame (forward, right, height, clockwise yaw, pitch...). */
export function clipPose(clip: ClipName, f: number, ankle: number) {
  const c = CLIPS[clip], h = vec(c.hips, 3, c.len, f), [hy, hp, hr] = angles(boneDelta(clip, 'Hips', f));
  const foot = (bone: string, at: number) => { const p = vec(c.feet, 6, c.len, f, at), [y, x] = angles(boneDelta(clip, bone, f)); return [p[2], -p[0], Math.max(ankle, p[1] + ankle), -y, x]; };
  return { hips: [h[2], -h[0], h[1] + ankle, -hy, hp, -hr], L: foot('LeftFoot', 0), R: foot('RightFoot', 3) };
}
