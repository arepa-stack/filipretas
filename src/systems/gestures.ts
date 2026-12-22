import { playSound } from '../audio/soundEngine.ts';
import { SKILLS, type Skill, type SkillMod, type Token } from '../data/skills.ts';
import { app, gesture, skillState, view, type Sector, type StickPoint } from '../state.ts';
import { applyRandomOrientation, setMsg, showBanner, updateSkillStatsUI } from '../ui/hud.ts';
import { pickRandomSkillChallenge } from './challenge.ts';

export function getActiveSkill() {
  return SKILLS.find(s => s.id === skillState.selectedId) || SKILLS[0];
}

export function isModActive(m: SkillMod) {
  return skillState.modsToggle[m] || skillState.modsHeld[m];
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
  gesture.step = 0; gesture.sign = 0; gesture.matched = false;
}

// Combinaciones: flicks, arcos, stick izquierdo y botones, en orden
function processSequence(skill: Skill, x: number, y: number, now: number, pressed: { K: boolean; P: boolean }) {
  const r = Math.hypot(x, y), engaged = r > .45, touch = skillState.stick.source === 'touch';
  if (gesture.release) { if (r < .28) gesture.release = false; else return; }
  if (gesture.step && now - gesture.stepAt > 900) { triggerSkillFail('Muy lento entre un paso y el siguiente.', now); resetGestureTracker(); gesture.release = engaged; return; }

  const token = skill.seq[gesture.step], rel = normalizeAngle(Math.atan2(y, x) - skillState.facingAngle), sector = getRelativeSector(rel);
  const next = (sign: -1 | 0 | 1) => {
    if (!gesture.sign) gesture.sign = sign;
    const after: Token | undefined = skill.seq[gesture.step + 1];
    gesture.step++; gesture.stepAt = now; gesture.points = []; gesture.holdSector = null; gesture.matched = engaged;
    if (!after) { gesture.release = engaged; triggerSkillSuccess(skill, gesture.sign || 1, now); return; }
    // the same direction again, or the touch stick standing in for the left one, needs the stick back in the centre first
    gesture.release = engaged && (after === token || after[0] === 'l');
  };
  const side = (s: Sector) => (s === 'R' ? 1 : s === 'L' ? -1 : 0);

  if (token === 'K' || token === 'P') {
    if (pressed[token]) next(0);
    else if (r < .28 && gesture.matched) gesture.matched = false;
    return;
  }
  if (token[0] === 'l') { // the on-screen stick doubles as the left one
    let lx = skillState.left.x, ly = skillState.left.y; if (Math.hypot(lx, ly) < .45 && touch) { lx = x; ly = y; }
    if (Math.hypot(lx, ly) < .45) return;
    const a = normalizeAngle(Math.atan2(ly, lx) - skillState.facingAngle), s = getRelativeSector(a);
    if (token === 'l*' || (token === 'lS' && side(s)) || (token === 'lF' && s === 'F') || (token === 'lB' && s === 'B')) next(Math.abs(Math.sin(a)) > .2 ? (a > 0 ? 1 : -1) : 0);
    return;
  }
  if (!engaged) {
    if (r < .28) {
      if (gesture.points.length && !gesture.matched) { triggerSkillFail(gesture.step ? 'Ese paso no era: revisa la dirección del stick.' : 'Dirección incorrecta respecto a donde mira el jugador.', now); resetGestureTracker(); }
      gesture.points = []; gesture.matched = false; gesture.holdSector = null;
    }
    return;
  }
  gesture.points.push({ x, y, r, rel, sector, t: now });
  if (gesture.holdSector !== sector) { gesture.holdSector = sector; gesture.holdStart = now; }
  const held = now - gesture.holdStart, first = gesture.points[0].sector;
  if (token === 'F' || token === 'B') { if (sector === token) next(0); }
  else if (token === 'S') { if (side(sector)) next(side(sector) as 1 | -1); }
  else if (token === 'O') { if (side(sector) === -gesture.sign) next(0); }
  else if (token === 'hS') { if (side(sector) && held >= 165) next(side(sector) as 1 | -1); }
  else if (token === 'hB') { if (sector === 'B' && held >= 165) next(0); }
  else {
    let turned = 0; for (let i = 1; i < gesture.points.length; i++) turned += normalizeAngle(gesture.points[i].rel - gesture.points[i - 1].rel);
    if (Math.abs(deg(turned)) >= 55) {
      if (token === 'aFS' && first === 'F' && side(sector)) next(side(sector) as 1 | -1);
      if (token === 'aSF' && side(first) && sector === 'F') next(side(first) as 1 | -1);
    }
  }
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
  const pressed = { ...skillState.pressed }; skillState.pressed.K = skillState.pressed.P = false;

  if (now < gesture.cooldownUntil || skillState.demoActive) return;
  if (app.mode === 'challenge' && !app.challengeActive) return;

  const skill = getActiveSkill();
  if (skill.type === 'seq') { processSequence(skill, x, y, now, pressed); return; }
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
  const missing = skill.mods.filter(m => !isModActive(m));
  if (missing.length) {
    triggerSkillFail(`Te faltó mantener ${missing.map(m => m.toUpperCase()).join(' + ')}.`, now);
    resetGestureTracker();
    return;
  }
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
