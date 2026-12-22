import { playSound } from '../audio/soundEngine.ts';
import { SKILLS, type Skill } from '../data/skills.ts';
import { app, gesture, skillState, view, type Sector, type StickPoint } from '../state.ts';
import { applyRandomOrientation, setMsg, showBanner, updateSkillStatsUI } from '../ui/hud.ts';
import { pickRandomSkillChallenge } from './challenge.ts';

export function getActiveSkill() {
  return SKILLS.find(s => s.id === skillState.selectedId) || SKILLS[0];
}

export function isSkillL1Active() {
  return skillState.l1Toggled || skillState.l1Held;
}

// Utilidades angulares
export function normalizeAngle(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a <= -Math.PI) a += Math.PI * 2;
  return a;
}
export function deg(rad: number) { return (rad * 180) / Math.PI; }
export function getRelativeSector(relRad: number): Sector {
  const d = deg(relRad);
  if (Math.abs(d) <= 45) return 'F';
  if (Math.abs(d) >= 135) return 'B';
  return d > 45 ? 'R' : 'L';
}

// Detector de gestos RS
export function resetGestureTracker() {
  gesture.recording = false;
  gesture.points = [];
  gesture.holdStart = 0;
  gesture.holdSector = null;
  gesture.flickStage = null;
}

export function processStickSample(x: number, y: number, now: number) {
  const r = Math.hypot(x, y);
  const isEngaged = r > 0.45;
  const isNeutral = r < 0.28;

  if (r > 0.15) {
    gesture.trail.push({ x, y, t: now });
    if (gesture.trail.length > 48) gesture.trail.shift();
  }
  gesture.trail = gesture.trail.filter(p => now - p.t < 650);

  if (now < gesture.cooldownUntil || skillState.demoActive) return;
  if (app.mode === 'challenge' && !app.challengeActive) return;

  const skill = getActiveSkill();
  const worldAngle = Math.atan2(y, x);
  const rel = normalizeAngle(worldAngle - skillState.facingAngle);
  const sector = getRelativeSector(rel);

  // A) Hold Side (Ball Roll & La Croqueta)
  if (skill.type === 'hold_side') {
    if (isEngaged) {
      if (!gesture.recording) {
        gesture.recording = true;
        gesture.startTime = now;
        gesture.points = [];
        gesture.holdStart = now;
        gesture.holdSector = sector;
      }
      gesture.points.push({ x, y, r, rel, sector, t: now });

      if (sector === 'L' || sector === 'R') {
        if (gesture.holdSector !== sector) {
          gesture.holdSector = sector;
          gesture.holdStart = now;
        } else if (now - gesture.holdStart >= 165) {
          if (skill.requireL1 && !isSkillL1Active()) {
            triggerSkillFail('Te faltó activar L1 (LB / Q) para La Croqueta.', now);
            resetGestureTracker();
            return;
          }
          triggerSkillSuccess(skill, sector === 'L' ? -1 : 1, now);
          return;
        }
      }
    } else if (isNeutral && gesture.recording) {
      const first = gesture.points[0];
      if (first && (first.sector === 'L' || first.sector === 'R')) {
        triggerSkillFail('Mantén el stick un instante más hacia el costado.', now);
      } else {
        triggerSkillFail('Dirección incorrecta respecto a donde mira el jugador.', now);
      }
      resetGestureTracker();
    }
    return;
  }

  // B) Doble Toque (Heel-to-Heel & McGeady)
  if (skill.type === 'flick_fb' || skill.type === 'flick_f_side') {
    if (gesture.flickStage && now - gesture.flickStage.time > 750) {
      triggerSkillFail('Muy lento entre el primer y segundo toque.', now);
      resetGestureTracker();
      return;
    }
    if (isEngaged) {
      if (!gesture.recording) {
        gesture.recording = true;
        gesture.startTime = now;
        gesture.points = [];
      }
      gesture.points.push({ x, y, r, rel, sector, t: now });
      if (gesture.flickStage && gesture.flickStage.firstSector === 'F') {
        if (skill.type === 'flick_fb' && sector === 'B') {
          triggerSkillSuccess(skill, 1, now);
          return;
        }
        if (skill.type === 'flick_f_side' && (sector === 'L' || sector === 'R')) {
          triggerSkillSuccess(skill, sector === 'L' ? -1 : 1, now);
          return;
        }
      } else {
        if (sector === 'F' && !gesture.flickStage) {
          gesture.flickStage = { firstSector: 'F', time: now };
        } else if (gesture.points.length > 2 && !gesture.flickStage) {
          gesture.flickStage = { firstSector: sector, time: now };
        }
      }
    } else if (isNeutral && gesture.recording) {
      gesture.recording = false;
      if (gesture.flickStage && gesture.flickStage.firstSector !== 'F') {
        triggerSkillFail('Empieza con un toque hacia ADELANTE del jugador.', now);
        resetGestureTracker();
      }
    }
    return;
  }

  // C) Arcos y Giros (Stepover, Ruleta, Elastico)
  if (isEngaged) {
    if (!gesture.recording) {
      gesture.recording = true;
      gesture.startTime = now;
      gesture.points = [];
    }
    gesture.points.push({ x, y, r, rel, sector, t: now });
    const evalLive = evaluateArcSkill(skill, gesture.points, now, false);
    if (evalLive.success) {
      triggerSkillSuccess(skill, evalLive.dir ?? 1, now);
    }
  } else if (isNeutral && gesture.recording) {
    const evalEnd = evaluateArcSkill(skill, gesture.points, now, true);
    if (evalEnd.success) triggerSkillSuccess(skill, evalEnd.dir ?? 1, now);
    else if (evalEnd.reason) triggerSkillFail(evalEnd.reason, now);
    resetGestureTracker();
  }
}

export function evaluateArcSkill(skill: Skill, pts: StickPoint[], now: number, isFinished: boolean): { success: boolean; dir?: 1 | -1; reason?: string | null } {
  if (pts.length < 4) return { success: false, reason: isFinished ? 'Movimiento demasiado corto.' : null };
  if (now - pts[0].t > 1350 && isFinished) return { success: false, reason: 'Giro muy lento. Hazlo más fluido.' };

  let totalDelta = 0, passedBack = false;
  for (let i = 1; i < pts.length; i++) {
    totalDelta += normalizeAngle(pts[i].rel - pts[i - 1].rel);
    if (pts[i].sector === 'B') passedBack = true;
  }
  const absDeg = Math.abs(deg(totalDelta));
  const startSector = pts[0].sector;
  const endSector = pts[pts.length - 1].sector;
  const dirSign = totalDelta >= 0 ? 1 : -1;

  if (skill.type === 'quarter_front') {
    if (startSector === 'F' && (endSector === 'L' || endSector === 'R') && absDeg >= 60 && absDeg <= 145) return { success: true, dir: dirSign };
    if (isFinished) {
      if (startSector !== 'F') return { success: false, reason: 'Empieza desde ADELANTE del jugador.' };
      return { success: false, reason: absDeg < 60 ? 'Faltó completar el arco frontal.' : 'Giro demasiado largo.' };
    }
  }
  if (skill.type === 'spin_270') {
    if (startSector === 'B' && absDeg >= 210) return { success: true, dir: dirSign };
    if (isFinished) {
      return { success: false, reason: startSector !== 'B' ? 'Empieza la Ruleta desde ATRÁS del jugador.' : 'Faltó completar el giro de 270°.' };
    }
  }
  if (skill.type === 'semi_back') {
    const opp = (startSector === 'L' && endSector === 'R') || (startSector === 'R' && endSector === 'L');
    if (opp && passedBack && absDeg >= 130) return { success: true, dir: dirSign };
    if (isFinished) {
      if (startSector !== 'L' && startSector !== 'R') return { success: false, reason: 'Empieza desde un costado del jugador.' };
      if (!passedBack) return { success: false, reason: 'El semicírculo debe pasar por ATRÁS del jugador.' };
      return { success: false, reason: 'Faltó completar el semicírculo de 180°.' };
    }
  }
  return { success: false, reason: null };
}

export function triggerSkillSuccess(skill: Skill, dirSign: 1 | -1, now: number) {
  resetGestureTracker();
  gesture.cooldownUntil = now + 520;
  gesture.trailColor = '#10b981';

  skillState.attempts++;
  skillState.hits++;
  skillState.streak++;
  if (app.mode === 'challenge' && app.challengeActive) {
    skillState.challengeScore += skill.stars * 100;
  }

  playSound('success');
  showBanner('skill-feedback-banner', '¡PERFECTO! ' + skill.name, 'success');
  setMsg('skill-telemetry-msg', `¡Excelente ejecución de ${skill.name}!`, 'success');
  view.pitch?.play(skill.id, dirSign);
  updateSkillStatsUI();

  setTimeout(() => {
    if (app.activeTab === 'skills' && app.mode === 'challenge' && app.challengeActive) {
      pickRandomSkillChallenge();
    } else if (skillState.orientationMode === 'random') {
      applyRandomOrientation();
    }
  }, 600);
}

export function triggerSkillFail(reason: string, now: number) {
  gesture.cooldownUntil = now + 260;
  gesture.trailColor = '#fb7185';
  skillState.attempts++;
  skillState.streak = 0;
  playSound('fail');
  showBanner('skill-feedback-banner', 'Casi... intenta de nuevo', 'fail');
  setMsg('skill-telemetry-msg', reason, 'fail');
  updateSkillStatsUI();
}
