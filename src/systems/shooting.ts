import { ensureAudio, playSound } from '../audio/soundEngine.ts';
import { SHOTS, type ModKey, type Mods, type ShotId } from '../data/shots.ts';
import { el } from '../dom.ts';
import { app, shotState, type Outcome, type Timing } from '../state.ts';
import { setMsg, showBanner, updateShotStatsUI } from '../ui/hud.ts';
import { pickRandomShotChallenge } from './challenge.ts';

export function getActiveShot() {
  return SHOTS.find(s => s.id === shotState.selectedId) || SHOTS[0];
}

export function getActiveMods(): Mods {
  return {
    l1: shotState.modsToggle.l1 || shotState.modsHeld.l1,
    l2: shotState.modsToggle.l2 || shotState.modsHeld.l2,
    r1: shotState.modsToggle.r1 || shotState.modsHeld.r1
  };
}

export function updateShotModButtonsUI() {
  const m = getActiveMods();
  (['l1', 'l2', 'r1'] as ModKey[]).forEach(k => {
    const btn = el('mod-' + k);
    if (m[k]) {
      btn.className = 'touch-lock py-2 rounded-xl border-2 border-[#f59e0b] bg-[#f59e0b]/25 text-[#f59e0b] glow-gold font-black text-xs flex flex-col items-center leading-tight transition active:scale-95';
    } else {
      btn.className = 'touch-lock py-2 rounded-xl border-2 border-slate-700 bg-[#182235] text-slate-300 font-black text-xs flex flex-col items-center leading-tight transition active:scale-95';
    }
  });
}

export function beginShotPress() {
  ensureAudio();
  if (shotState.anim.active || shotState.demoActive) return;
  if (app.mode === 'challenge' && !app.challengeActive) return;

  const shot = getActiveShot();

  // Si estamos en la ventana de Timed Finishing, esta 2da pulsación define el timing
  if (shot.isTimed && shotState.timedPhase === 'window') {
    resolveTimedFinishing();
    return;
  }

  shotState.charging = true;
  shotState.power = 0;
  el('btn-shoot').classList.add('pressing');
}

export function releaseShotPress() {
  el('btn-shoot').classList.remove('pressing');
  if (!shotState.charging) return;
  shotState.charging = false;

  const shot = getActiveShot();
  if (shot.isTimed) {
    // Abrir ventana de Timed Finishing
    shotState.savedPower = shotState.power;
    shotState.timedPhase = 'window';
    shotState.timedPos = 0;
    el('timed-status-label').textContent = '¡PULSA AHORA EN VERDE!';
    el('btn-shoot').classList.add('timed-ready');
  } else {
    executeShot(shotState.power, null);
  }
}

export function resolveTimedFinishing() {
  const pos = shotState.timedPos;
  shotState.timedPhase = 'idle';
  el('btn-shoot').classList.remove('timed-ready');

  let timingResult: Timing = 'red';
  if (pos >= 46 && pos <= 58) timingResult = 'green';
  else if (pos >= 32 && pos <= 72) timingResult = 'yellow';

  executeShot(shotState.savedPower, timingResult);
}

export function executeShot(power: number, timingResult: Timing) {
  const shot = getActiveShot();
  const mods = getActiveMods();
  const now = performance.now();

  playSound('kick');

  // 1. Verificar modificadores requeridos
  let modError: string | null = null;
  if (shot.reqMods.l1 && !mods.l1) modError = 'Te faltó activar L1 (LB / Q).';
  else if (shot.reqMods.r1 && !mods.r1) modError = 'Te faltó activar R1 (RB / E).';
  else if (shot.reqMods.l2 && !mods.l2) modError = 'Te faltó activar L2 (LT / Z).';
  else if (!shot.reqMods.l1 && !shot.reqMods.l2 && !shot.reqMods.r1 && (mods.l1 || mods.l2 || mods.r1)) {
    modError = 'Para este disparo no debes activar modificadores (L1/L2/R1).';
  }

  // 2. Evaluar resultado del disparo
  let outcome: Outcome = 'goal';
  let msg = '';
  let isGreenTimed = timingResult === 'green';

  if (modError) {
    outcome = 'save';
    msg = modError;
  } else if (shot.isTimed && timingResult === 'red') {
    outcome = 'miss_wide';
    msg = 'Timed Finishing ROJO: pulsaste fuera de tiempo y se fue desviado.';
  } else if (power > shot.maxPow + 8) {
    outcome = 'miss_high';
    msg = 'Mucha potencia, el balón se fue por encima del travesaño.';
  } else if (power < shot.minPow - 6) {
    outcome = 'save';
    msg = 'Muy poca potencia. El portero la atrapó sin problemas.';
  } else {
    // Potencia y modificadores correctos -> verificar puntería o timed
    const aimGood = shot.id === 'chip' ? true : Math.abs(shotState.aim) >= 0.4;
    if (shot.isTimed && timingResult === 'green') {
      outcome = 'goal';
      msg = '¡TIMED FINISHING VERDE! Disparo imparable a la escuadra.';
    } else if (shot.isTimed && timingResult === 'yellow') {
      outcome = aimGood ? 'goal' : 'save';
      msg = aimGood ? '¡GOL! Timed Amarillo decente.' : 'Timed Amarillo al centro: el portero la atajó.';
    } else if (!aimGood && shot.id !== 'chip') {
      outcome = 'save';
      msg = 'Disparo muy centrado. Apunta a la izquierda o derecha.';
    } else {
      outcome = 'goal';
      const names: Partial<Record<ShotId, string>> = {
        finesse: '¡GOLAZO! Tiro colocado con rosca a la escuadra.',
        power: '¡MISIL IMPARABLE! Power Shot directo a la red.',
        chip: '¡QUÉ CALIDAD! Vaselina perfecta por encima del portero.',
        low_driven: '¡GOL RASO! Pegado al césped junto al palo.',
        trivela: '¡OBRA DE ARTE! Trivela con el exterior del pie.'
      };
      msg = names[shot.id] || '¡GOLAZO!';
    }
  }

  // 3. Configurar animación física 2D
  const a = shotState.anim;
  a.active = true;
  a.startTime = now;
  a.duration = shot.id === 'power' ? 430 : (shot.id === 'chip' ? 880 : 620);
  a.outcome = outcome;
  a.outcomeTriggered = false;
  a.outcomeMsg = msg;
  a.isPower = shot.id === 'power' && !modError;
  a.isGreenTimed = isGreenTimed;
  a.trail = [];

  // Curva según tipo de disparo
  let curve = 0;
  if (shot.id === 'finesse') curve = shotState.aim >= 0 ? -0.45 : 0.45;
  if (shot.id === 'trivela') curve = shotState.aim >= 0 ? 0.45 : -0.45;
  a.curve = curve;

  // Altura máxima (clave para vaselina)
  a.maxHeight = shot.id === 'chip' ? 68 : (shot.id === 'low_driven' ? 4 : (outcome === 'miss_high' ? 85 : 22));

  // Destino normalizado en la portería (-1 a 1 en X)
  let endAimX = shotState.aim;
  if (outcome === 'miss_wide') endAimX = shotState.aim >= 0 ? 1.45 : -1.45;
  a.endAimX = endAimX;

  // Portero
  a.gkTargetX = outcome === 'save' ? endAimX * 0.85 : (endAimX >= 0 ? -0.45 : 0.45);
  a.gkRush = shot.id === 'chip';
}

export function finishShotOutcome() {
  const a = shotState.anim;
  a.outcomeTriggered = true;

  shotState.attempts++;
  if (a.outcome === 'goal') {
    shotState.goals++;
    shotState.streak++;
    if (app.mode === 'challenge' && app.challengeActive) {
      shotState.challengeScore++;
    }
    a.netRipple = 1;
    playSound('net');
    showBanner('shot-feedback-banner', a.isGreenTimed ? '⚡ ¡TIMED VERDE! GOL' : '⚽ ¡GOLAZO!', 'success');
    setMsg('shot-telemetry-msg', a.outcomeMsg, 'success');
  } else {
    shotState.streak = 0;
    playSound(a.outcome === 'post' ? 'post' : 'fail');
    const label = a.outcome === 'save' ? '🧤 Atajada del portero' : '❌ ¡Fuera!';
    showBanner('shot-feedback-banner', label, 'fail');
    setMsg('shot-telemetry-msg', a.outcomeMsg, 'fail');
  }

  updateShotStatsUI();

  // Resetear potencia y pasar al siguiente en desafío
  setTimeout(() => {
    shotState.power = 0;
    el('power-fill').style.width = '0%';
    el('timed-cursor').style.left = '0%';
    el('timed-status-label').textContent = 'Esperando carga...';
    if (app.activeTab === 'shoots' && app.mode === 'challenge' && app.challengeActive) {
      pickRandomShotChallenge();
    }
  }, 650);
}
