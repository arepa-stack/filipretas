import type { Skill, Token } from '../data/skills.ts';
import { el } from '../dom.ts';

// Where a step of a combination points, relative to the player: [from, to] in radians, or null for a button
const AIM: Record<Token, [number, number] | null> = { F: [0, 0], B: [Math.PI, Math.PI], S: [Math.PI / 2, Math.PI / 2], O: [-Math.PI / 2, -Math.PI / 2], hS: [Math.PI / 2, Math.PI / 2], hB: [Math.PI, Math.PI], aFS: [0, Math.PI / 2], aSF: [Math.PI / 2, 0], lF: [0, 0], lB: [Math.PI, Math.PI], lS: [Math.PI / 2, Math.PI / 2], 'l*': [-Math.PI / 4, -Math.PI / 4], K: null, P: null };
import { gesture, skillState, view } from '../state.ts';
import { getActiveSkill } from '../systems/gestures.ts';

const stickCanvas = el<HTMLCanvasElement>('stick-canvas');
const stickCtx = stickCanvas.getContext('2d')!;

export function resizeStick() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2), r = el('stick-container').getBoundingClientRect();
  if (r.width > 0) { stickCanvas.width = Math.floor(r.width * dpr); stickCanvas.height = Math.floor(r.height * dpr); }
}

export function drawStick(now: number) {
  const w = stickCanvas.width, h = stickCanvas.height;
  if (w === 0 || h === 0) return;
  const ctx = stickCtx;
  const cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.42;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  ctx.clearRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 1.5 * dpr;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.5, 0, Math.PI * 2); ctx.stroke();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(skillState.facingAngle);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.beginPath(); ctx.moveTo(-R, 0); ctx.lineTo(R, 0); ctx.moveTo(0, -R); ctx.lineTo(0, R); ctx.stroke();

  // Flechita verde frente
  ctx.fillStyle = '#10b981';
  ctx.beginPath(); ctx.moveTo(R + 8 * dpr, 0); ctx.lineTo(R + 1 * dpr, -5 * dpr); ctx.lineTo(R + 1 * dpr, 5 * dpr); ctx.closePath(); ctx.fill();

  drawGhostGuide(ctx, R, dpr, now);
  ctx.restore();

  // Rastro usuario
  if (gesture.trail.length > 1) {
    ctx.save(); ctx.lineCap = 'round';
    for (let i = 1; i < gesture.trail.length; i++) {
      const p0 = gesture.trail[i - 1], p1 = gesture.trail[i];
      const alpha = Math.max(0, 1 - (now - p1.t) / 650);
      ctx.strokeStyle = gesture.trailColor; ctx.globalAlpha = alpha * 0.85;
      ctx.lineWidth = (2 + alpha * 4) * dpr;
      ctx.beginPath(); ctx.moveTo(cx + p0.x * R, cy + p0.y * R); ctx.lineTo(cx + p1.x * R, cy + p1.y * R); ctx.stroke();
    }
    ctx.restore();
  }

  let sx = skillState.stick.x, sy = skillState.stick.y;
  if (skillState.demoActive) {
    const dp = getDemoStickVector(getActiveSkill(), now);
    sx = dp.x; sy = dp.y;
  }

  const knobX = cx + sx * R * 0.82, knobY = cy + sy * R * 0.82;
  ctx.strokeStyle = 'rgba(6, 182, 212, 0.35)'; ctx.lineWidth = 6 * dpr; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(knobX, knobY); ctx.stroke();

  const knobR = 23 * dpr;
  const grad = ctx.createRadialGradient(knobX - 5 * dpr, knobY - 5 * dpr, 3 * dpr, knobX, knobY, knobR);
  grad.addColorStop(0, '#334155'); grad.addColorStop(1, '#0f172a');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(knobX, knobY, knobR, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = skillState.stick.active || skillState.demoActive ? '#10b981' : '#06b6d4';
  ctx.lineWidth = 2.5 * dpr; ctx.stroke();

  ctx.fillStyle = '#f8fafc'; ctx.font = `800 ${11 * dpr}px Inter, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const token = getActiveSkill().seq[gesture.step], left = token?.[0] === 'l';
  ctx.fillText(left ? 'LS' : 'RS', knobX, knobY + 0.5 * dpr);
  const name = left ? 'Stick Izquierdo (LS)' : 'Stick Derecho (RS)'; if (el('stick-name').textContent !== name) el('stick-name').textContent = name;
  document.querySelectorAll<HTMLElement>('#skill-buttons [data-press]').forEach(b => b.classList.toggle('glow-green', b.dataset.press === token));
}

export function drawGhostGuide(ctx: CanvasRenderingContext2D, R: number, dpr: number, now: number) {
  const skill = getActiveSkill();
  const pulse = 0.55 + 0.45 * Math.sin(now * 0.006);
  const rG = R * 0.78;
  ctx.save();
  ctx.strokeStyle = `rgba(6, 182, 212, ${0.45 + pulse * 0.35})`;
  ctx.fillStyle = `rgba(6, 182, 212, ${0.7 + pulse * 0.3})`;
  ctx.lineWidth = 3 * dpr; ctx.setLineDash([6 * dpr, 5 * dpr]); ctx.lineCap = 'round';

  if (skill.type === 'seq') {
    skill.seq.forEach((token, i) => {
      const aim = AIM[token]; if (!aim) return;
      const [a, b] = aim, done = i < gesture.step, current = i === gesture.step, r = rG * (1 - .16 * skill.seq.slice(0, i).filter(t => AIM[t] && AIM[t]![1] === b).length);
      ctx.globalAlpha = current ? 1 : .55; ctx.strokeStyle = ctx.fillStyle = done ? '#10b981' : token[0] === 'l' ? '#f59e0b' : '#06b6d4';
      ctx.setLineDash([6 * dpr, 5 * dpr]); ctx.beginPath(); if (a === b) { ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } else ctx.arc(0, 0, r, a, b, b < a); ctx.stroke();
      ctx.setLineDash([]); ctx.beginPath(); ctx.arc(Math.cos(b) * r, Math.sin(b) * r, 9 * dpr, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.translate(Math.cos(b) * r, Math.sin(b) * r); ctx.rotate(-skillState.facingAngle); ctx.fillStyle = '#0b101b'; ctx.font = `800 ${11 * dpr}px Inter, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(i + 1), 0, 0); ctx.restore();
    });
  } else if (skill.type === 'hold_side') {
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, rG); ctx.moveTo(0, 0); ctx.lineTo(0, -rG); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(0, rG, 4.5 * dpr, 0, Math.PI * 2); ctx.arc(0, -rG, 4.5 * dpr, 0, Math.PI * 2); ctx.fill();
  } else if (skill.type === 'quarter_front') {
    ctx.beginPath(); ctx.arc(0, 0, rG, 0, Math.PI / 2, false); ctx.stroke();
  } else if (skill.type === 'flick_fb') {
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(rG, 0); ctx.stroke();
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.8)';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-rG, 0); ctx.stroke();
  } else if (skill.type === 'spin_270') {
    ctx.beginPath(); ctx.arc(0, 0, rG, Math.PI, Math.PI * 2.5, false); ctx.stroke();
  } else if (skill.type === 'flick_f_side') {
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(rG, 0); ctx.stroke();
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.8)';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, rG); ctx.stroke();
  } else if (skill.type === 'semi_back') {
    ctx.beginPath(); ctx.arc(0, 0, rG, Math.PI / 2, Math.PI * 1.5, false); ctx.stroke();
  }
  ctx.restore();
}

export function getDemoStickVector(skill: Skill, now: number) {
  const t = Math.min(1, (now - skillState.demoStartTime) * view.speed / skill.demoDuration);
  if (t >= 1) { skillState.demoActive = false; return { x: 0, y: 0 }; }
  let localA = 0, mag = 0.9;
  if (skill.type === 'seq') {
    const n = skill.seq.length, i = Math.min(n - 1, Math.floor(t * n)), u = t * n - i, aim = AIM[skill.seq[i]];
    if (!aim) mag = 0; else { localA = aim[0] + (aim[1] - aim[0]) * u; mag = aim[0] !== aim[1] || skill.seq[i][0] === 'h' ? .92 : Math.sin(u * Math.PI); }
  } else if (skill.type === 'hold_side') { localA = Math.PI / 2; mag = t < 0.85 ? 0.92 : 0; }
  else if (skill.type === 'quarter_front') { localA = t * (Math.PI / 2); }
  else if (skill.type === 'flick_fb') {
    if (t < 0.35) { localA = 0; mag = Math.sin((t / 0.35) * Math.PI); }
    else if (t < 0.5) mag = 0;
    else { localA = Math.PI; mag = Math.sin(((t - 0.5) / 0.5) * Math.PI); }
  } else if (skill.type === 'spin_270') { localA = Math.PI + t * (Math.PI * 1.5); }
  else if (skill.type === 'flick_f_side') {
    if (t < 0.35) { localA = 0; mag = Math.sin((t / 0.35) * Math.PI); }
    else if (t < 0.5) mag = 0;
    else { localA = Math.PI / 2; mag = Math.sin(((t - 0.5) / 0.5) * Math.PI); }
  } else if (skill.type === 'semi_back') { localA = Math.PI / 2 + t * Math.PI; }
  const worldA = localA + skillState.facingAngle;
  return { x: Math.cos(worldA) * mag, y: Math.sin(worldA) * mag };
}
