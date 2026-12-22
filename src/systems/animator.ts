import { MOVES, START, type Key, type MoveId } from '../data/moves.ts';

export interface Pose { hips: number[]; L: number[]; R: number[]; ball: number[]; arms: number }
const D = Math.PI / 180, clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x)), smooth = (x: number) => (x = clamp(x, 0, 1), x * x * (3 - 2 * x));

// Monotone cubic (PCHIP): smooth, never overshoots, so equal keys keep a planted foot planted.
export function track(keys: Key[], t: number): number[] {
  const n = keys.length, out: number[] = [];
  if (t <= keys[0][0]) return keys[0].slice(1);
  if (t >= keys[n - 1][0]) return keys[n - 1].slice(1);
  let i = 0; while (t > keys[i + 1][0]) i++;
  const dt = (k: number) => keys[k + 1][0] - keys[k][0], h = dt(i), u = (t - keys[i][0]) / h;
  for (let c = 1; c < keys[0].length; c++) {
    const slope = (k: number) => (keys[k + 1][c] - keys[k][c]) / dt(k);
    const tan = (k: number) => {
      if (k === 0) return slope(0);
      if (k === n - 1) return slope(n - 2);
      const a = slope(k - 1), b = slope(k); return a * b <= 0 ? 0 : 2 * a * b / (a + b);
    };
    const u2 = u * u, u3 = u2 * u;
    out.push((2 * u3 - 3 * u2 + 1) * keys[i][c] + (u3 - 2 * u2 + u) * h * tan(i) + (3 * u2 - 2 * u3) * keys[i + 1][c] + (u3 - u2) * h * tan(i + 1));
  }
  return out;
}

function footTrack(keys: Key[], t: number) {
  const p = track(keys, t);
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], dist = Math.hypot(b[1] - a[1], b[2] - a[2]);
  if (dist > .05 && a[3] === 0 && b[3] === 0) {
    const s = Math.sin(Math.PI * clamp((t - a[0]) / (b[0] - a[0]), 0, 1));
    p[2] += s * Math.min(.16, dist * .22); p[4] += s * 18;
  }
  return p;
}

function offsetAt(o: number[][], u: number) {
  if (o.length === 1) return o[0];
  const x = clamp(u, 0, 1) * (o.length - 1), i = Math.min(o.length - 2, x | 0), k = x - i;
  return o[i].map((v, c) => v + (o[i + 1][c] - v) * k);
}

export const ANKLE = .126, BALL_R = .11;
const ankleH = (h: number, pitch: number) => ANKLE + h + .13 * Math.max(0, Math.sin(pitch * D));

/** Pose of a move at time t in the skill frame: {hips, L, R, ball, arms}; feet are ankle positions. */
export function movePose(id: MoveId, t: number): Pose {
  const m = MOVES[id], b = track(m.ball, t), ball = [b[0], b[1], BALL_R];
  const pose: Pose = { hips: track(m.hips, t), ball, arms: .55 + .45 * Math.sin(Math.PI * clamp(t / m.dur, 0, 1)), L: [], R: [] };
  for (const k of ['L', 'R'] as const) { const p = footTrack(m[k], t); p[2] = ankleH(p[2], p[4]); pose[k] = p; }
  for (const c of m.touch) {
    const [t0, t1] = c.t, ramp = .1, w = smooth(Math.min((t - t0 + ramp) / ramp, (t1 + ramp - t) / ramp));
    if (w <= 0) continue;
    const o = offsetAt(c.o, (t - t0) / (t1 - t0 || 1)), f = pose[c.foot];
    for (let i = 0; i < 3; i++) f[i] += (ball[i] + o[i] - f[i]) * w;
    f[2] = Math.max(f[2], ANKLE);
  }
  return pose;
}

function idlePose(t: number): Pose {
  const s = Math.sin(t * 2.3), c = Math.sin(t * 4.6), h = START.hips;
  return {
    hips: [h[0], h[1] + s * .018, h[2] + c * .007 - .004, s * 2, h[4] + c * .8, s * 1.5], arms: .42,
    L: [START.L[0], START.L[1], ankleH(0, 0), START.L[3], 0], R: [START.R[0], START.R[1], ankleH(0, 6 + s * 5), START.R[3], 6 + s * 5],
    ball: [...START.ball, BALL_R],
  };
}

const VMAX = 3.9;
function runPose(phase: number, k: number): Pose {
  const foot = (p: number, side: number) => {
    p = ((p % 1) + 1) % 1; const A = .74 * k; let f: number, h = 0, pitch: number;
    if (p < .36) { const u = p / .36; f = A * (.5 - u); pitch = u < .2 ? -10 * (1 - u / .2) : 34 * smooth((u - .45) / .55); }
    else { const u = (p - .36) / .64; f = -A / 2 + A * smooth(u); h = .30 * k * Math.sin(Math.PI * Math.pow(u, .75)); pitch = 34 + 26 * Math.sin(Math.PI * u) - 44 * smooth(u); }
    pitch *= k; return [f + .02, side * .1, ankleH(h, pitch), side * 4, pitch];
  };
  const b = Math.cos(phase * Math.PI * 4);
  return {
    hips: [0, 0, .925 - b * .022 * k, Math.sin(phase * Math.PI * 2) * 7 * k, 10 + 8 * k, 0], arms: .3,
    L: foot(phase, -1), R: foot(phase + .5, 1), ball: [.5 + .28 * k + .1 * k * Math.sin(phase * Math.PI * 2), .07, BALL_R],
  };
}

/** Drives idle -> skill -> run-out -> idle and returns one flat world-space pose per step. */
export class Animator {
  x = 0;
  z = 0;
  th = Math.PI / 2;
  face = Math.PI / 2;
  m: 1 | -1 = 1;
  state: 'idle' | 'skill' | 'run' = 'idle';
  id: MoveId = 'ball_roll';
  t = 0;
  clock = 0;
  v = 0;
  phase = 0;
  off: number[] | null = null;
  offT = 0;
  offD = 1;
  out: number[] = this.world(idlePose(0));

  // flat: 0-2 hips, 3 yaw, 4 pitch, 5 roll, 6 arms, 7-11 L foot, 12-16 R foot, 17-19 ball
  world(p: Pose): number[] {
    const s = Math.sin(this.th), c = Math.cos(this.th), m = this.m;
    const pt = (f: number, r: number, h: number) => [this.x + f * s - m * r * c, h, this.z + f * c + m * r * s];
    const yaw = (d: number) => this.th - m * d * D, foot = (q: number[]) => [...pt(q[0], q[1], q[2]), yaw(q[3]), q[4] * D];
    const [L, R] = m > 0 ? [p.L, p.R] : [p.R, p.L], h = p.hips;
    return [...pt(h[0], h[1], h[2]), yaw(h[3]), h[4] * D, m * h[5] * D, p.arms, ...foot(L), ...foot(R), ...pt(p.ball[0], p.ball[1], p.ball[2])];
  }
  local() { return this.state === 'skill' ? movePose(this.id, this.t) : this.state === 'run' ? runPose(this.phase, clamp(this.v / VMAX, .3, 1)) : idlePose(this.clock); }
  // Inertialised transition: keep the old pose as an offset that decays, so no change of state ever pops.
  enter(state: 'idle' | 'skill' | 'run', time: number) {
    this.state = state; this.t = 0; const n = this.world(this.local());
    this.off = this.out.map((v, i) => { let d = v - n[i]; if (i === 3 || i === 10 || i === 15) d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; return d; });
    this.offT = 0; this.offD = time;
  }
  play(id: MoveId, sign: 1 | -1) {
    const o = this.out; this.x = o[0]; this.z = o[2]; this.th = this.face; this.id = id; this.m = sign; this.enter('skill', .2);
  }
  turn(th: number) { this.face = th; if (this.state === 'idle' && Math.abs(Math.sin((th - this.th) / 2)) > .01) { this.th = th; this.enter('idle', .45); } }
  recenter() { const dx = this.x, dz = this.z; for (const i of [0, 7, 12, 17]) { this.out[i] -= dx; this.out[i + 2] -= dz; } this.x = this.z = 0; return [dx, dz]; }
  step(dt: number) {
    this.t += dt; this.clock += dt;
    if (this.state === 'skill' && this.t >= MOVES[this.id].dur) {
      const mv = MOVES[this.id], e = this.world(movePose(this.id, mv.dur));
      this.x = e[0]; this.z = e[2]; this.th -= this.m * mv.exit * D; this.v = VMAX * .8;
      this.phase = e[8] > e[13] ? .5 : 0; // the airborne foot swings next
      this.m = 1; this.enter('run', .26);
    } else if (this.state === 'run') {
      this.v = this.t < .55 ? Math.min(VMAX, this.v + 3 * dt) : this.v - 6.5 * dt;
      if (this.v <= .7) { this.th = this.face; this.enter('idle', .5); }
      else { this.x += Math.sin(this.th) * this.v * dt; this.z += Math.cos(this.th) * this.v * dt; this.phase += this.v * dt / (2.05 * clamp(this.v / VMAX, .3, 1)); }
    }
    const o = this.world(this.local());
    if (this.off) {
      this.offT += dt; const u = this.offT / this.offD;
      if (u >= 1) this.off = null;
      else {
        const w = 1 - smooth(u); for (let i = 0; i < o.length; i++) o[i] += this.off[i] * w;
        if (this.state === 'idle') for (const i of [7, 12]) o[i + 1] += Math.sin(Math.PI * u) * Math.min(.12, Math.hypot(this.off[i], this.off[i + 2]) * .3);
      }
    }
    return this.out = o;
  }
}
