// pnpm test — every move must stay inside leg reach, start/land on the ground, and really touch the ball.
import assert from 'node:assert';
import { MOVES, type MoveId } from '../src/data/moves.ts';
import { movePose, Animator, ANKLE, bootOverlap } from '../src/systems/animator.ts';
const LEG = .898, D = Math.PI / 180; let bad = 0;
for (const id of Object.keys(MOVES) as MoveId[]) {
  const m = MOVES[id]; let over = 0, at = '', sink = 0;
  for (let t = 0; t <= m.dur; t += 1 / 120) {
    const p = movePose(id, t), [f, r, h, yaw] = p.hips;
    for (const [k, s] of [['L', -1], ['R', 1]] as const) {
      const hf = f - s * .095 * Math.sin(yaw * D), hr = r + s * .095 * Math.cos(yaw * D);
      const d = Math.hypot(p[k][0] - hf, p[k][1] - hr, p[k][2] - h) - LEG;
      if (d > over) { over = d; at = t.toFixed(2) + k; } sink = Math.max(sink, ANKLE - p[k][2]);
    }
  }
  for (const c of m.touch) { const p = movePose(id, (c.t[0] + c.t[1]) / 2), q = p[c.foot], d = Math.hypot(q[0] - p.ball[0], q[1] - p.ball[1], q[2] - p.ball[2]); assert(d > .1 && d < .26, `${id} ${c.foot} misses the ball: ${d}`); }
  console.log(id.padEnd(13), 'overreach', (over * 100).toFixed(1) + 'cm', at, 'sink', sink.toFixed(3)); if (over > .06 || sink > .01) bad++;
}
for (const id of Object.keys(MOVES) as MoveId[]) for (const s of [1, -1] as const) { // no pops through a full idle->skill->run->idle cycle
  const a = new Animator(); a.play(id, s); let prev = a.step(1 / 120), worst = 0, spin = 0, deep = 0;
  for (let i = 0; i < 480; i++) { const o = a.step(1 / 120); deep = Math.max(deep, bootOverlap(o, 7)[0], bootOverlap(o, 12)[0]); for (let k = 0; k < 20; k++) if ([4, 5, 11, 16].includes(k)) spin = Math.max(spin, Math.abs(o[k] - prev[k])); else if (![3, 10, 15].includes(k)) worst = Math.max(worst, Math.abs(o[k] - prev[k])); prev = o; }
  assert(deep < .015, `${id} boot inside the ball: ${deep}`);
  assert(spin < .16, `${id} spins: ${spin} rad in one frame`);
  assert(worst < .1, `${id} pops: ${worst} m in one frame`); assert(a.state === 'idle');
}
{ // captured idle and dribble: the retargeted feet stay in reach
  const a = new Animator(); let worst = 0;
  for (const s of ['idle', 'run'] as const) for (let i = 0; i < 1300; i++) { a.v = 3; if (s === 'run') { a.state = 'run'; a.t = 0; } const o = a.step(1 / 120); for (const k of [7, 12]) worst = Math.max(worst, Math.hypot(o[k] - o[0], o[k + 1] - o[1], o[k + 2] - o[2]) - LEG - .11); }
  console.log('mocap overreach', (worst * 100).toFixed(1) + 'cm'); assert(worst < .06);
}
assert.equal(bad, 0, 'overreach'); console.log('ok');
