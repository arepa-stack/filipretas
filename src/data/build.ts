// Turns a short description of a skill (what each foot does, where the ball goes) into full choreography data.
export type Key = number[];
export interface Touch { foot: 'L' | 'R'; t: [number, number]; o: number[][] }
export interface Move { dur: number; exit: number; hips: Key[]; L: Key[]; R: Key[]; ball: Key[]; touch: Touch[]; lift?: Key[]; open?: number }

export const START = { L: [0.02, -0.14, 0, -8, 0], R: [-0.06, 0.15, 0, 12, 0], hips: [0, 0, 0.93, 0, 10, 0], ball: [0.44, 0.07] };

type Part = 'in' | 'out' | 'sole' | 'heel' | 'toe';
/**
 * Foot events, in order:
 *   ['p', from, to, f, r, yaw?, yaw at the end?]   planted; the heel lifts at the end
 *   ['a', t, f, r, h, yaw?, pitch?]                in the air
 *   ['n', from, to, ahead, yaw?, yaw at the end?]  lands just past the spot where it last touched the ball
 *   [part of the boot, from, to, yaw, yaw at the end?]   on the ball: the position comes from the ball
 */
export type Step = ['p' | 'a' | 'n' | Part, ...number[]];
export interface Spec {
  dur: number; exit: number;
  /** where the hips finish, and the foot that lands the last step */
  end: [number, number]; last: 'L' | 'R';
  /** [t, yaw, lean forward, lean right, hip height] */
  body: Key[];
  L: Step[]; R: Step[];
  /** [t, f, r, height?]; the last key, in front of the player, is added */
  ball: Key[];
  lift?: Key[]; open?: number;
  /** seconds added before the first event */
  wait?: number;
}

const D = Math.PI / 180, LEG = .898, ANKLE = .09;
/** Ankle relative to the ball centre when that part of the boot touches it. */
function grip(part: Part, foot: 'L' | 'R', yaw: number): number[] {
  const s = foot === 'R' ? 1 : -1, c = Math.cos(yaw * D), n = Math.sin(yaw * D);
  const at = (ahead: number, right: number, h: number) => [ahead * c - right * n, ahead * n + right * c, h];
  return part === 'in' ? at(-.08, s * .16, .03) : part === 'out' ? at(-.08, -s * .16, .03) : part === 'sole' ? at(-.09, 0, .213) : part === 'heel' ? at(.17, 0, .03) : at(-.24, 0, .05);
}
const lerp = (keys: Key[], t: number): number[] => {
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], k = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])));
  return a.slice(1).map((v, j) => v + (b[j + 1] - v) * k);
};

export function build(spec: Spec): Move {
  const w = spec.wait || 0, late = (k: Key) => [k[0] + w, ...k.slice(1)];
  const steps = (l: Step[]) => l.map(([k, ...v]) => [k, v[0] + w, k === 'a' ? v[1] : v[1] + w, ...v.slice(2)] as Step);
  const s = { ...spec, dur: spec.dur + w, body: spec.body.map(late), ball: spec.ball.map(late), lift: spec.lift && [[0, 0], ...spec.lift.slice(1).map(late)], L: steps(spec.L), R: steps(spec.R) };
  const c = Math.cos(s.exit * D), n = Math.sin(s.exit * D), at = (ahead: number, right: number) => [s.end[0] + ahead * c - right * n, s.end[1] + ahead * n + right * c];
  const ball: Key[] = [[0, ...START.ball, 0], ...s.ball.map(b => [b[0], b[1], b[2], b[3] || 0]), [s.dur, ...at(.58, 0), 0]];
  const touch: Touch[] = [];
  const feet = { L: [] as Key[], R: [] as Key[] }, down = { L: [] as [number, number][], R: [] as [number, number][] };
  for (const foot of ['L', 'R'] as const) {
    const keys: Key[] = [[0, ...START[foot]]], side = foot === 'R' ? .1 : -.1;
    let flying = false; // an explicit air key already shapes the path
    const reach = (k: Key) => { // lift the foot between two low keys, unless both are planted (those get an arc of their own)
      const p = keys[keys.length - 1], gap = k[0] - p[0];
      if (!flying && gap > .07 && (p[3] || k[3]) && Math.max(p[3], k[3]) < .2) keys.push([(p[0] + k[0]) / 2, (p[1] + k[1]) / 2, (p[2] + k[2]) / 2, .09, (p[4] + k[4]) / 2, 8]);
      keys.push(k); flying = false;
    };
    for (const [i, [kind, ...v]] of s[foot].entries()) {
      if (kind === 'a') { keys.push([v[0], v[1], v[2], v[3], v[4] || 0, v[5] || 0]); flying = true; }
      else if (kind === 'p' || kind === 'n') {
        const last = keys[keys.length - 1], [a, t1, ...q] = v, t0 = keys.length === 1 ? Math.max(.1, a) : a, d = t1 - t0;
        const y = q[kind === 'p' ? 2 : 1] || 0, y2 = q[kind === 'p' ? 3 : 2] ?? y;
        const [f, r] = kind === 'p' ? q : [last[1] + q[0] * Math.cos(y * D), last[2] + q[0] * Math.sin(y * D)];
        reach([t0, f, r, 0, y, 0]); const up = Math.min(42, d * 170, ((s[foot][i + 1]?.[1] ?? s.dur) - t1) * 420); // a quick step has no time to roll over the toes
        keys.push([t0 + d * .55, f, r, 0, y + (y2 - y) * .6, up / 4], [t1, f, r, 0, y2, up]); down[foot].push([t0, t1]);
      } else {
        const [t0, t1, y, y2 = y] = v, o = [0, .5, 1].map(k => grip(kind, foot, y + (y2 - y) * k));
        const key = (t: number, g: number[], yaw: number) => { const b = lerp(ball, t); return [t, b[0] + g[0], b[1] + g[1], Math.max(.001, b[2] + g[2] + .11 - ANKLE), yaw, kind === 'toe' ? -8 : kind === 'heel' ? 6 : 0]; };
        reach(key(t0, o[0], y)); keys.push(key(t1, o[2], y2)); touch.push({ foot, t: [t0, t1], o });
      }
    }
    if (s.last === foot) { const p = at(.2, side); reach([s.dur - .07, p[0], p[1], 0, s.exit, -5]); keys.push([s.dur, p[0], p[1], 0, s.exit, 0]); down[foot].push([s.dur - .07, s.dur]); }
    else { const p = at(-.16, side); keys.push([s.dur, p[0], p[1], .18, s.exit, 45]); }
    feet[foot] = keys;
  }
  touch.sort((a, b) => a.t[0] - b.t[0]);

  // Hips: over the planted feet, smoothed, ending where asked; low enough for both legs to reach.
  const N = Math.round(s.dur / .02), raw: number[][] = [], T = (i: number) => i / N * s.dur;
  const body: Key[] = [[0, 0, 10, 0, .93], ...s.body, [s.dur, s.exit, 17, 0, .93]];
  for (let i = 0; i <= N; i++) {
    let f = 0, r = 0, w = 0;
    for (const k of ['L', 'R'] as const) { const p = lerp(feet[k], T(i)), u = down[k].some(([a, b]) => T(i) >= a && T(i) <= b) ? 1 : .4; f += p[0] * u; r += p[1] * u; w += u; }
    raw.push([f / w, r / w]);
  }
  const mid = raw.map((_, i) => { let f = 0, r = 0, w = 0; for (let j = -9; j <= 9; j++) { const q = raw[Math.min(N, Math.max(0, i + j))], g = Math.exp(-j * j / 30); f += q[0] * g; r += q[1] * g; w += g; } return [f / w, r / w]; });
  const ease = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  const path = mid.map((p, i) => { const a = 1 - ease(T(i) / .22), b = 1 - ease((s.dur - T(i)) / .3); return [0, 1].map(k => p[k] - mid[0][k] * a + (s.end[k] - mid[N][k]) * b); });
  const tall = path.map((p, i) => {
    const b = lerp(body, T(i)); let h = b[3];
    for (const k of ['L', 'R'] as const) {
      const q = lerp(feet[k], T(i)), m = k === 'R' ? .095 : -.095, d = Math.hypot(q[0] - p[0] + m * Math.sin(b[0] * D), q[1] - p[1] - m * Math.cos(b[0] * D));
      h = Math.min(h, ANKLE + q[2] + .13 * Math.max(0, Math.sin(q[4] * D)) + Math.sqrt(Math.max(.2, LEG * LEG - d * d)));
    }
    return h;
  });
  const hips: Key[] = [];
  for (let i = 0; i <= N; i += i + 3 > N && i < N ? N - i : 3) {
    const b = lerp(body, T(i)); let h = 0, w = 0; for (let j = -4; j <= 4; j++) { const g = 5 - Math.abs(j); h += tall[Math.min(N, Math.max(0, i + j))] * g; w += g; }
    hips.push([T(i), path[i][0], path[i][1], i ? h / w : .93, b[0], b[1], b[2]]);
  }
  return { dur: s.dur, exit: s.exit, hips, L: feet.L, R: feet.R, ball, touch, lift: s.lift, open: s.open ?? 2 };
}
