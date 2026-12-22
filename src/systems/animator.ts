import { MOVES, START, type Key, type MoveId } from '../data/moves.ts';
import { legOverlap } from './legs.ts';
import { CLIPS, clipPose, type MocapState } from './mocap.ts';

export interface Pose { hips: number[]; L: number[]; R: number[]; ball: number[]; arms: number; lift?: number }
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

// ---- Skills on the run -------------------------------------------------
// The whole choreography is carried forward, bending towards the exit direction. Hips and ball follow the carry
// continuously; a planted foot gets one constant offset for its whole stance, so it never slides.
const JOG = 2.9;
interface Moving { L: Key[]; R: Key[]; carry(t: number): [number, number]; speed: number }
export function moving(id: MoveId, speed: number): Moving {
  const m = MOVES[id], path: [number, number][] = [[0, 0]], dt = 1 / 120, n = Math.ceil((m.dur + .1) / dt);
  for (let i = 1; i <= n; i++) {
    const t = (i - .5) * dt, v = speed + (JOG - .4 - speed) * Math.exp(-t / .12), a = m.exit * D * smooth((t / m.dur - .35) / .45), p = path[i - 1];
    path.push([p[0] + v * Math.cos(a) * dt, p[1] + v * Math.sin(a) * dt]);
  }
  const carry = (t: number): [number, number] => { const u = clamp(t / dt, 0, n - .001), i = u | 0, k = u - i, a = path[i], b = path[i + 1]; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
  const foot = (keys: Key[]) => {
    const out: Key[] = [], same = (a: Key, b: Key) => a[1] === b[1] && a[2] === b[2];
    for (let i = 0; i < keys.length;) {
      let j = i; while (j + 1 < keys.length && same(keys[i], keys[j + 1])) j++;
      const c = carry((keys[i][0] + keys[j][0]) / 2); for (; i <= j; i++) { const k = keys[i].slice(); k[1] += c[0]; k[2] += c[1]; out.push(k); }
    }
    return out;
  };
  return { L: foot(m.L), R: foot(m.R), carry, speed };
}
/** How far the feet are asked to go beyond the leg's length, in metres. */
export function overreach(id: MoveId, run?: Moving) {
  let over = 0;
  for (let t = 0; t <= MOVES[id].dur; t += 1 / 60) {
    const p = movePose(id, t, run), [f, r, h, yaw] = p.hips, s = Math.sin(yaw * D) * .095, c = Math.cos(yaw * D) * .095;
    over = Math.max(over, Math.hypot(p.L[0] - f - s, p.L[1] - r + c, p.L[2] - h) - .898, Math.hypot(p.R[0] - f + s, p.R[1] - r - c, p.R[2] - h) - .898);
  }
  return over;
}
const RUN: Partial<Record<MoveId, Moving>> = {};
/** The fastest running version of a skill that the legs can still reach. */
export function onTheRun(id: MoveId): Moving {
  if (!RUN[id]) { let v = Math.abs(MOVES[id].exit) > 70 ? 1.3 : 2.6; const limit = Math.max(.03, overreach(id) + .01); while (v > .2 && overreach(id, moving(id, v)) > limit) v -= .1; RUN[id] = moving(id, v); }
  return RUN[id]!;
}

/** Pose of a move at time t in the skill frame: {hips, L, R, ball, arms}; feet are ankle positions. */
export function movePose(id: MoveId, t: number, run?: Moving): Pose {
  const m = MOVES[id], b = track(m.ball, t), hips = track(m.hips, t);
  if (run) { const [f, r] = run.carry(t); b[0] += f; b[1] += r; hips[0] += f; hips[1] += r; }
  const ball = [b[0], b[1], BALL_R + (b[2] || 0)];
  const pose: Pose = { lift: m.lift && track(m.lift, t)[0], hips, ball, arms: (m.open || 1) * (.55 + .45 * Math.sin(Math.PI * clamp(t / m.dur, 0, 1))), L: [], R: [] };
  for (const k of ['L', 'R'] as const) { const p = footTrack((run || m)[k], t); p[2] = ankleH(p[2], p[4]); pose[k] = p; }
  for (const c of m.touch) {
    const [t0, t1] = c.t, ramp = .1, w = smooth(Math.min((t - t0 + ramp) / ramp, (t1 + ramp - t) / ramp));
    if (w <= 0) continue;
    const o = offsetAt(c.o, (t - t0) / (t1 - t0 || 1)), f = pose[c.foot];
    for (let i = 0; i < 3; i++) f[i] += (ball[i] + o[i] - f[i]) * w;
    f[2] = Math.max(f[2], ANKLE);
  }
  return pose;
}

// The actor rests a foot on a ball between frames 148 and 212; ours sits exactly there and rolls half as far as the sole.
function idlePose(frame: number): Pose {
  const p = clipPose('idle', frame, ANKLE), f = frame % CLIPS.idle.len, back = .06;
  const on = smooth((f - 148) / 6) * smooth((212 - f) / 6) * (1 - smooth((p.R[2] - ANKLE - .215) / .035));
  const ball = [START.ball[0] + .5 * (p.R[0] - .435) * on, START.ball[1], BALL_R];
  p.hips[0] -= back; p.L[0] -= back; p.R[0] -= back;
  return { ...p, arms: .42, ball };
}

const VMAX = 3.6, TOUCHES = [18, 44]; // frames where the right foot reaches the ball
function runPose(frame: number): Pose {
  const n = CLIPS.dribble.len, f = frame % n, i = f >= TOUCHES[0] && f < TOUCHES[1] ? 0 : 1, gap = i ? n - TOUCHES[1] + TOUCHES[0] : TOUCHES[1] - TOUCHES[0];
  const u = ((f - TOUCHES[i] + n) % n) / gap; // pushed ahead at u = 0, caught again at u = 1
  return { ...clipPose('dribble', frame, ANKLE), arms: .3, ball: [.54 + .28 * Math.sin(Math.PI * Math.pow(u, .8)), .05, BALL_R] };
}

/** Deepest overlap of a boot (4.5 cm thick segment, heel to toe) with the ball: [depth, push direction x, y, z]. */
export function bootOverlap(o: number[], i: number): [number, number, number, number] {
  const sy = Math.sin(o[i + 3]), cy = Math.cos(o[i + 3]), sp = Math.sin(o[i + 4]), cp = Math.cos(o[i + 4]);
  const x = o[i] - o[17], y = o[i + 1] - .075 * cp - o[18], z = o[i + 2] - o[19];
  const s = clamp(-(x * sy * cp - y * sp + z * cy * cp), -.06, .19), dx = x + s * sy * cp, dy = y - s * sp, dz = z + s * cy * cp, d = Math.hypot(dx, dy, dz) || 1;
  return [BALL_R + .045 - d, dx / d, dy / d, dz / d];
}
export function keepOut(o: number[], i: number) {
  for (let n = 0; n < 6; n++) {
    const [depth, x, y, z] = bootOverlap(o, i); if (depth <= 0) return;
    o[i] += x * depth; o[i + 1] = Math.max(ANKLE, o[i + 1] + y * depth); o[i + 2] += z * depth;
  }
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
  /** clip frames and how much each one drives the upper body */
  mocap: MocapState = { idle: 0, dribble: 0, idleW: 1, dribbleW: 0, skillW: 0 };
  stride: number[] = [];
  /** true: keeps jogging with the ball and does the skills at pace */
  running = false;
  run?: Moving;
  pending: { id: MoveId; sign: 1 | -1; wait: number } | null = null;
  v = 0;
  off: number[] | null = null;
  offT = 0;
  offD = 1;
  out: number[] = this.world(idlePose(0));

  // flat: 0-2 hips, 3 yaw, 4 pitch, 5 roll, 6 arms, 7-11 L foot, 12-16 R foot, 17-19 ball, 20 body heading, 21 raised arm (+ left, - right)
  world(p: Pose): number[] {
    const s = Math.sin(this.th), c = Math.cos(this.th), m = this.m;
    const pt = (f: number, r: number, h: number) => [this.x + f * s - m * r * c, h, this.z + f * c + m * r * s];
    const yaw = (d: number) => this.th - m * d * D, foot = (q: number[]) => [...pt(q[0], q[1], q[2]), yaw(q[3]), q[4] * D];
    const [L, R] = m > 0 ? [p.L, p.R] : [p.R, p.L], h = p.hips;
    return [...pt(h[0], h[1], h[2]), yaw(h[3]), h[4] * D, m * h[5] * D, p.arms, ...foot(L), ...foot(R), ...pt(p.ball[0], p.ball[1], p.ball[2]), this.state === 'skill' ? yaw(h[3]) : this.th, m * (p.lift || 0)];
  }
  local() { return this.state === 'skill' ? movePose(this.id, this.t, this.run) : this.state === 'run' ? runPose(this.mocap.dribble) : idlePose(this.mocap.idle); }
  // Inertialised transition: keep the old pose as an offset that decays, so no change of state ever pops.
  enter(state: 'idle' | 'skill' | 'run', time: number) {
    this.state = state; this.t = 0; const n = this.world(this.local());
    this.off = this.out.map((v, i) => { let d = v - n[i]; if (i === 3 || i === 10 || i === 15 || i === 20) d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; return d; });
    this.offT = 0; this.offD = time;
  }
  play(id: MoveId, sign: 1 | -1) {
    if (this.running && this.state === 'run' && this.v > 1.5) this.pending = { id, sign, wait: this.untilStride(id, sign) };
    else this.start(id, sign);
  }
  // Seconds (0.35 at most) until the playing foot is behind and the other one is planted under the body.
  untilStride(id: MoveId, sign: 1 | -1) {
    const left = (MOVES[id].touch[0].foot === 'L') === sign > 0, rate = 30 * this.v / CLIPS.dribble.speed; let best = 0, cost = Infinity;
    for (let w = 0; w <= .35; w += 1 / 60) {
      const p = runPose(this.mocap.dribble + w * rate), [play, stand] = left ? [p.L, p.R] : [p.R, p.L];
      const c = (play[0] - p.hips[0] + .25) ** 2 + (stand[0] - p.hips[0]) ** 2 + 4 * (stand[2] - ANKLE) ** 2 + .1 * w; if (c < cost) { cost = c; best = w; }
    }
    return best;
  }
  start(id: MoveId, sign: 1 | -1) {
    this.pending = null; const moving = this.running && this.state === 'run' && this.v > 1.5; this.run = moving ? onTheRun(id) : undefined;
    const o = this.out; this.x = o[0]; this.z = o[2]; if (!moving) this.th = this.face; this.id = id; this.m = sign; this.stride = this.matchStride(); this.enter('skill', .2);
  }
  turn(th: number) { this.face = th; if (this.state === 'idle' && Math.abs(Math.sin((th - this.th) / 2)) > .01) { this.th = th; this.enter('idle', .45); } }
  // Upper body for a skill: the captured dribble played forwards at a varying rate (0-2x) so its feet follow ours.
  // Viterbi over clip frames, one step per 1/30 s; ends near the stride the run will start on.
  matchStride() {
    const n = CLIPS.dribble.len, T = Math.ceil(MOVES[this.id].dur * 30) + 1, back: number[][] = [];
    const clip = Array.from({ length: n }, (_, f) => { const p = runPose(f); return [p.L[0] - p.R[0], p.L[2], p.R[2]]; });
    let cost = clip.map((_, f) => { const d = Math.abs(f - this.mocap.dribble % n); return this.mocap.dribbleW * .02 * Math.min(d, n - d) ** 2; });
    for (let i = 0; i < T; i++) {
      const p = movePose(this.id, i / 30, this.run), y = p.hips[3] * D, along = (q: number[]) => q[0] * Math.cos(y) + q[1] * Math.sin(y), [L, R] = this.m > 0 ? [p.L, p.R] : [p.R, p.L];
      const step = back[i] = [] as number[];
      cost = clip.map((c, f) => {
        let from = f, best = Infinity;
        for (const [a, pay] of [[0, .012], [1, 0], [2, .006]]) { const g = (f - a + n) % n; if (cost[g] + pay < best) { best = cost[g] + pay; from = g; } }
        step[f] = from; return best + (c[0] - (along(L) - along(R))) ** 2 + .5 * ((c[1] - L[2]) ** 2 + (c[2] - R[2]) ** 2);
      });
    }
    let f = cost.indexOf(Math.min(...cost)); const path = [f];
    for (let i = T - 1; i > 0; i--) path.unshift(f = back[i][f]);
    for (let i = 1; i < T; i++) while (path[i] < path[i - 1]) path[i] += n; // unwrap the loop
    return path.map((_, i) => { let s = 0, w = 0; for (let j = Math.max(0, i - 3); j <= Math.min(T - 1, i + 3); j++) { const k = 4 - Math.abs(i - j); s += path[j] * k; w += k; } return s / w; });
  }
  // Enter the run on the captured frame whose feet, and where they are heading, best match the end of the skill.
  bestStride(e: number[]) {
    let best = 0, cost = Infinity; const prev = this.out, n0 = CLIPS.dribble.len, at = this.mocap.dribble % n0;
    for (let f = 0; f < CLIPS.dribble.len; f++) {
      const n = this.world(runPose(f)), q = this.world(runPose(f + 1)), d = Math.abs(f - at); let c = .0004 * Math.min(d, n0 - d) ** 2; // stay near the stride the arms are on
      for (const i of [7, 8, 9, 12, 13, 14]) c += (n[i] - e[i]) ** 2 + .15 * ((q[i] - n[i]) - Math.sign(e[i] - prev[i]) * Math.min(.12, Math.abs(e[i] - prev[i]) * 4)) ** 2;
      if (c < cost) for (const [ahead, w] of [[2, .9], [4, .6], [6, .3]]) { // the legs must not cut through each other while the poses blend
        const g = this.world(runPose(f + ahead)); c += 60 * Math.max(0, legOverlap(g.map((v, i) => { let d = e[i] - n[i]; if (i === 3 || i === 10 || i === 15) d = Math.atan2(Math.sin(d), Math.cos(d)); return v + d * w; })) - .015) ** 2;
      }
      if (c < cost) { cost = c; best = f; }
    }
    return best;
  }
  shift(dx: number, dz: number) { this.x -= dx; this.z -= dz; for (const i of [0, 7, 12, 17]) { this.out[i] -= dx; this.out[i + 2] -= dz; } }
  step(dt: number) {
    this.t += dt; this.mocap.idle += dt * 30;
    if (this.pending && (this.pending.wait -= dt) <= 0) this.start(this.pending.id, this.pending.sign);
    if (this.running && this.state === 'idle' && this.t > .3) { this.v = 1.2; this.mocap.dribble = 4; this.enter('run', .45); }
    if (this.state === 'skill' && this.t >= MOVES[this.id].dur) {
      const mv = MOVES[this.id], e = this.world(movePose(this.id, mv.dur, this.run));
      this.x = e[0]; this.z = e[2]; this.th -= this.m * mv.exit * D; this.v = VMAX * .8;
      this.m = 1; this.state = 'run'; this.mocap.dribble = this.bestStride(e); this.enter('run', .3);
    } else if (this.state === 'run') {
      if (this.running) {
        this.v += clamp((this.t < .5 ? VMAX : JOG) - this.v, -2 * dt, 3 * dt);
        const turn = this.face - this.th; this.th += clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -.6, .6) * 3 * dt; // curve back to the chosen direction
      } else if (Math.cos(this.face - this.th) < .97) { // a turn: run round to the chosen side before stopping
        this.v += clamp(2.6 - this.v, -4 * dt, 3 * dt); const turn = this.face - this.th; this.th += clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -.8, .8) * 4 * dt;
      } else this.v = this.t < .55 ? Math.min(VMAX, this.v + 3 * dt) : this.v - 6.5 * dt;
      if (this.v <= 1.1) { this.th = this.face; this.enter('idle', .5); }
      else { this.x += Math.sin(this.th) * this.v * dt; this.z += Math.cos(this.th) * this.v * dt; this.mocap.dribble += dt * 30 * this.v / CLIPS.dribble.speed; }
    }
    const mo = this.mocap, k = 1 - Math.exp(-dt * 10);
    mo.idleW += (+(this.state === 'idle') - mo.idleW) * k; mo.dribbleW += ((this.state === 'run' ? 1 : this.state === 'skill' ? .85 : 0) - mo.dribbleW) * k; mo.skillW += (+(this.state === 'skill') - mo.skillW) * k;
    if (this.state === 'skill') { const u = Math.min(this.t * 30, this.stride.length - 1.001), i = u | 0; mo.dribble = this.stride[i] + (this.stride[i + 1] - this.stride[i]) * (u - i); }
    const o = this.world(this.local());
    if (this.off) {
      this.offT += dt; const u = this.offT / this.offD;
      if (u >= 1) this.off = null;
      else {
        const w = 1 - smooth(u); for (let i = 0; i < o.length; i++) o[i] += this.off[i] * w;
        if (this.state === 'idle') for (const i of [7, 12]) o[i + 1] += Math.sin(Math.PI * u) * Math.min(.12, Math.hypot(this.off[i], this.off[i + 2]) * .3);
      }
    }
    keepOut(o, 7); keepOut(o, 12);
    return this.out = o;
  }
}
