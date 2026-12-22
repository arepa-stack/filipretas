import { el } from '../dom.ts';
import { shotState } from '../state.ts';
import { finishShotOutcome, getActiveShot } from '../systems/shooting.ts';

const shotCanvas = el<HTMLCanvasElement>('shot-canvas');
const shotCtx = shotCanvas.getContext('2d')!;

export function resizeShotPitch() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2), r = el('shot-pitch-container').getBoundingClientRect();
  if (r.width > 0) { shotCanvas.width = Math.floor(r.width * dpr); shotCanvas.height = Math.floor(r.height * dpr); }
}

export function drawShotPitch(now: number) {
  const w = shotCanvas.width, h = shotCanvas.height;
  if (w === 0 || h === 0) return;
  const ctx = shotCtx;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const a = shotState.anim;

  ctx.save();
  // Efecto sutil de zoom/vibración en Power Shot
  if (a.active && a.isPower) {
    const t = Math.min(1, (now - a.startTime) / a.duration);
    const zoom = 1 + Math.sin(t * Math.PI) * 0.045;
    ctx.translate(w / 2, h / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-w / 2, -h / 2);
  }

  // 1. Césped
  const stripeH = h / 8;
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#123524' : '#16402b';
    ctx.fillRect(0, i * stripeH, w, stripeH + 1);
  }

  const goalW = w * 0.48;
  const goalH = h * 0.22;
  const goalX = (w - goalW) / 2;
  const goalY = h * 0.08;

  // 2. Líneas del área grande y área chica
  ctx.strokeStyle = 'rgba(255,255,255,0.24)';
  ctx.lineWidth = 2 * dpr;
  ctx.strokeRect(w * 0.12, goalY + goalH, w * 0.76, h * 0.62);
  ctx.strokeRect(w * 0.28, goalY + goalH, w * 0.44, h * 0.24);
  // Punto de penalti
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath(); ctx.arc(w / 2, h * 0.62, 3 * dpr, 0, Math.PI * 2); ctx.fill();

  // 3. Portería y red animada
  if (a.netRipple > 0) a.netRipple = Math.max(0, a.netRipple - 0.025);
  const ripple = Math.sin(now * 0.04) * a.netRipple * 6 * dpr;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.fillRect(goalX, goalY, goalW, goalH);

  // Malla de la red
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1 * dpr;
  for (let x = goalX + 12 * dpr; x < goalX + goalW; x += 14 * dpr) {
    ctx.beginPath(); ctx.moveTo(x, goalY); ctx.quadraticCurveTo(x + ripple, goalY + goalH / 2, x, goalY + goalH); ctx.stroke();
  }
  for (let y = goalY + 10 * dpr; y < goalY + goalH; y += 12 * dpr) {
    ctx.beginPath(); ctx.moveTo(goalX, y); ctx.quadraticCurveTo(w / 2, y + ripple, goalX + goalW, y); ctx.stroke();
  }

  // Postes blancos
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 4 * dpr;
  ctx.beginPath();
  ctx.moveTo(goalX, goalY + goalH);
  ctx.lineTo(goalX, goalY);
  ctx.lineTo(goalX + goalW, goalY);
  ctx.lineTo(goalX + goalW, goalY + goalH);
  ctx.stroke();

  // 4. Diana / Zona Objetivo según disparo seleccionado
  const shot = getActiveShot();
  const targetPxX = w / 2 + shot.targetX * (goalW * 0.44);
  const targetPxY = goalY + shot.targetY * goalH;
  const pulse = 0.6 + 0.4 * Math.sin(now * 0.006);
  ctx.strokeStyle = `rgba(245, 158, 11, ${0.5 + pulse * 0.4})`;
  ctx.lineWidth = 2 * dpr;
  ctx.beginPath(); ctx.arc(targetPxX, targetPxY, 13 * dpr, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(245, 158, 11, 0.35)';
  ctx.beginPath(); ctx.arc(targetPxX, targetPxY, 5 * dpr, 0, Math.PI * 2); ctx.fill();

  // 5. Portero animado
  let gkX = w / 2 + Math.sin(now * 0.0025) * (goalW * 0.14);
  let gkY = goalY + goalH + 10 * dpr;
  if (shot.id === 'chip' && !a.active) {
    gkY = goalY + goalH + 38 * dpr; // Sale a achicar en Vaselina
  }
  if (a.active) {
    const t = Math.min(1, (now - a.startTime) / a.duration);
    const ease = 1 - Math.pow(1 - t, 2);
    gkX = w / 2 + (a.gkTargetX * (goalW * 0.45)) * ease;
    if (a.gkRush) gkY = goalY + goalH + (38 + ease * 24) * dpr;
  }

  ctx.fillStyle = '#f59e0b';
  ctx.beginPath(); ctx.ellipse(gkX, gkY, 14 * dpr, 8 * dpr, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath(); ctx.arc(gkX, gkY, 5.5 * dpr, 0, Math.PI * 2); ctx.fill();

  // 6. Jugador pateador + Flecha de puntería
  const playerX = w / 2;
  const playerY = h * 0.82;

  // Flecha de puntería
  const aimTargetX = w / 2 + shotState.aim * (goalW * 0.46);
  const aimAngle = Math.atan2(goalY + goalH - playerY, aimTargetX - playerX);
  ctx.save();
  ctx.translate(playerX, playerY - 12 * dpr);
  ctx.rotate(aimAngle);
  ctx.strokeStyle = 'rgba(6, 182, 212, 0.75)';
  ctx.fillStyle = 'rgba(6, 182, 212, 0.75)';
  ctx.lineWidth = 2.5 * dpr;
  ctx.setLineDash([5 * dpr, 4 * dpr]);
  ctx.beginPath(); ctx.moveTo(16 * dpr, 0); ctx.lineTo(54 * dpr, 0); ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath(); ctx.moveTo(62 * dpr, 0); ctx.lineTo(50 * dpr, -6 * dpr); ctx.lineTo(50 * dpr, 6 * dpr); ctx.closePath(); ctx.fill();
  ctx.restore();

  // Jugador
  ctx.fillStyle = '#10b981';
  ctx.beginPath(); ctx.ellipse(playerX, playerY + 6 * dpr, 15 * dpr, 10 * dpr, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath(); ctx.arc(playerX, playerY + 4 * dpr, 6.5 * dpr, 0, Math.PI * 2); ctx.fill();

  // 7. Balón con sombra dinámica, curva y estela
  let bx = playerX, by = playerY - 14 * dpr, height = 0;

  if (a.active) {
    const t = Math.min(1, (now - a.startTime) / a.duration);
    const startX = playerX, startY = playerY - 14 * dpr;
    const endX = w / 2 + a.endAimX * (goalW * 0.45);
    const endY = a.outcome === 'miss_high' ? goalY - 26 * dpr : (a.outcome === 'save' ? gkY : goalY + goalH * 0.45);

    // Curva cuadrática Bezier
    const ctrlX = (startX + endX) / 2 + a.curve * goalW;
    const ctrlY = (startY + endY) / 2;
    const inv = 1 - t;
    bx = inv * inv * startX + 2 * inv * t * ctrlX + t * t * endX;
    by = inv * inv * startY + 2 * inv * t * ctrlY + t * t * endY;
    height = Math.sin(t * Math.PI) * a.maxHeight * dpr;

    a.trail.push({ x: bx, y: by - height * 0.65, t: now });
    if (a.trail.length > 22) a.trail.shift();

    if (t >= 1) {
      if (!a.outcomeTriggered) finishShotOutcome();
      if (now - a.startTime > a.duration + 480) a.active = false;
    }
  }

  // Estela de energía
  if (a.active && a.trail.length > 1) {
    ctx.save(); ctx.lineCap = 'round';
    for (let i = 1; i < a.trail.length; i++) {
      const p0 = a.trail[i - 1], p1 = a.trail[i];
      const ratio = i / a.trail.length;
      ctx.strokeStyle = a.isGreenTimed ? '#10b981' : (a.isPower ? '#f59e0b' : '#06b6d4');
      ctx.globalAlpha = ratio * 0.7;
      ctx.lineWidth = (2 + ratio * (a.isPower || a.isGreenTimed ? 8 : 4)) * dpr;
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
    }
    ctx.restore();
  }

  // Sombra en el césped
  const shadowScale = Math.max(0.45, 1 - height / (120 * dpr));
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(bx, by + 4 * dpr, 8.5 * dpr * shadowScale, 5.5 * dpr * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Balón elevado según altura
  const ballR = (7.5 + (height / (14 * dpr))) * dpr;
  const drawBy = by - height * 0.65;
  ctx.fillStyle = a.isGreenTimed ? '#a7f3d0' : '#ffffff';
  ctx.beginPath(); ctx.arc(bx, drawBy, ballR, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = a.isGreenTimed ? '#10b981' : '#1e293b';
  ctx.lineWidth = 1.5 * dpr; ctx.stroke();
  ctx.fillStyle = '#1e293b';
  ctx.beginPath(); ctx.arc(bx, drawBy, ballR * 0.36, 0, Math.PI * 2); ctx.fill();

  ctx.restore();
}
