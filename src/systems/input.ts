import { audioState, ensureAudio } from '../audio/soundEngine.ts';
import type { MoveId } from '../data/moves.ts';
import type { DirKey } from '../data/skills.ts';
import type { ModKey, ShotId } from '../data/shots.ts';
import { el } from '../dom.ts';
import { app, shotState, skillState, view } from '../state.ts';
import { selectShot, selectSkill, setMsg, setOrientationMode } from '../ui/hud.ts';
import { startChallenge, switchMode, switchTab } from './challenge.ts';
import { getActiveSkill, isSkillL1Active } from './gestures.ts';
import { beginShotPress, executeShot, getActiveShot, releaseShotPress, updateShotModButtonsUI } from './shooting.ts';

document.querySelectorAll<HTMLElement>('#speed-buttons button').forEach(b => b.onclick = () => {
  view.speed = parseFloat(b.dataset.speed!);
  view.pitch?.setSpeed(view.speed);
  document.querySelectorAll<HTMLElement>('#speed-buttons button').forEach(o => {
    o.className = 'px-2 py-1 rounded text-[11px] font-bold ' + (o === b ? 'bg-[#06b6d4] text-[#0b101b]' : 'text-slate-300');
  });
});

document.querySelectorAll<HTMLElement>('#pace-buttons button').forEach(b => b.onclick = () => {
  view.running = b.dataset.run === '1';
  view.pitch?.setRunning(view.running);
  document.querySelectorAll<HTMLElement>('#pace-buttons button').forEach(o => {
    o.setAttribute('aria-pressed', String(o === b));
    o.className = 'px-2 py-1 rounded text-[11px] font-bold ' + (o === b ? 'bg-[#06b6d4] text-[#0b101b]' : 'text-slate-300');
  });
});

// Stick RS Táctil/Mouse
export const stickContainer = el('stick-container');
let stickPointerId: number | null = null;

export function updateStickFromPointer(e: PointerEvent) {
  const rect = stickContainer.getBoundingClientRect();
  const maxR = rect.width * 0.42;
  let dx = (e.clientX - (rect.left + rect.width / 2)) / maxR;
  let dy = (e.clientY - (rect.top + rect.height / 2)) / maxR;
  const mag = Math.hypot(dx, dy);
  if (mag > 1) { dx /= mag; dy /= mag; }
  skillState.stick.x = dx; skillState.stick.y = dy;
  skillState.stick.active = true; skillState.stick.source = 'touch';
}

stickContainer.addEventListener('pointerdown', (e) => {
  e.preventDefault(); ensureAudio();
  stickPointerId = e.pointerId;
  stickContainer.setPointerCapture(e.pointerId);
  updateStickFromPointer(e);
});
stickContainer.addEventListener('pointermove', (e) => {
  if (stickPointerId !== e.pointerId) return;
  e.preventDefault(); updateStickFromPointer(e);
});
export function releaseStick(e: PointerEvent) {
  if (stickPointerId !== e.pointerId) return;
  stickPointerId = null;
  skillState.stick.x = 0; skillState.stick.y = 0; skillState.stick.active = false;
}
stickContainer.addEventListener('pointerup', releaseStick);
stickContainer.addEventListener('pointercancel', releaseStick);

// Botón L1 en Skills (Toggle)
export const btnSkillL1 = el('btn-skill-l1');
export function updateSkillL1UI() {
  const on = isSkillL1Active();
  btnSkillL1.className = 'touch-lock w-14 h-16 sm:w-16 sm:h-20 rounded-2xl border-2 font-black text-sm flex flex-col items-center justify-center gap-0.5 transition active:scale-95 ' +
    (on ? 'border-[#f59e0b] bg-[#f59e0b]/25 text-[#f59e0b] glow-gold' : 'border-slate-700 bg-[#182235] text-slate-300');
}
btnSkillL1.addEventListener('click', () => {
  skillState.l1Toggled = !skillState.l1Toggled;
  updateSkillL1UI();
});

// Modificadores L1/L2/R1 en Shoots (Toggle táctil)
(['l1', 'l2', 'r1'] as ModKey[]).forEach(k => {
  el('mod-' + k).addEventListener('click', () => {
    shotState.modsToggle[k] = !shotState.modsToggle[k];
    updateShotModButtonsUI();
  });
});

// Puntería en Shoots
export function setAim(val: number) {
  shotState.aim = val;
  document.querySelectorAll<HTMLElement>('.aim-btn').forEach(b => {
    const act = parseFloat(b.dataset.aim!) === val;
    b.className = 'aim-btn py-1.5 rounded-lg text-xs font-bold border transition ' +
      (act ? 'bg-[#06b6d4]/20 border-[#06b6d4] text-[#06b6d4]' : 'bg-[#182235] border-slate-700 text-slate-300 hover:text-white');
  });
}
document.querySelectorAll<HTMLElement>('.aim-btn').forEach(b => {
  b.addEventListener('click', () => setAim(parseFloat(b.dataset.aim!)));
});

// Botón DISPARAR
export const btnShoot = el('btn-shoot');
btnShoot.addEventListener('pointerdown', (e) => { e.preventDefault(); beginShotPress(); });
window.addEventListener('pointerup', () => { if (shotState.charging) releaseShotPress(); });

// Teclado PC
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === 'q') { skillState.l1Held = true; shotState.modsHeld.l1 = true; updateSkillL1UI(); updateShotModButtonsUI(); }
  if (k === 'z') { shotState.modsHeld.l2 = true; updateShotModButtonsUI(); }
  if (k === 'e') { shotState.modsHeld.r1 = true; updateShotModButtonsUI(); }
  if (app.activeTab === 'shoots') {
    if (k === 'a' || e.key === 'ArrowLeft') setAim(-0.75);
    if (k === 'd' || e.key === 'ArrowRight') setAim(0.75);
    if (k === 'w' || e.key === 'ArrowUp' || k === 's' || e.key === 'ArrowDown') setAim(0);
    if (e.code === 'Space') { e.preventDefault(); beginShotPress(); }
  }
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'q') { skillState.l1Held = false; shotState.modsHeld.l1 = false; updateSkillL1UI(); updateShotModButtonsUI(); }
  if (k === 'z') { shotState.modsHeld.l2 = false; updateShotModButtonsUI(); }
  if (k === 'e') { shotState.modsHeld.r1 = false; updateShotModButtonsUI(); }
  if (app.activeTab === 'shoots' && e.code === 'Space') { e.preventDefault(); releaseShotPress(); }
});

// Gamepad API (PS4/PS5/Xbox)
let prevGpShoot = false;
window.addEventListener('gamepadconnected', () => { app.gamepadConnected = true; updateGamepadUI(); });
window.addEventListener('gamepaddisconnected', () => { app.gamepadConnected = false; updateGamepadUI(); });

export function updateGamepadUI() {
  const b = el('gamepad-badge');
  b.classList.toggle('hidden', !app.gamepadConnected);
  b.classList.toggle('flex', app.gamepadConnected);
  el('skill-input-badge').textContent = app.gamepadConnected ? 'Mando RS' : 'Táctil / Mouse';
}

export function pollGamepad() {
  if (!navigator.getGamepads) return;
  const pads = navigator.getGamepads();
  let pad: Gamepad | null = null;
  for (const p of pads) { if (p && p.connected) { pad = p; break; } }
  if (!pad) return;
  if (!app.gamepadConnected) { app.gamepadConnected = true; updateGamepadUI(); }

  const l1 = pad.buttons[4]?.pressed || false;
  const r1 = pad.buttons[5]?.pressed || false;
  const l2 = pad.buttons[6]?.pressed || false;
  const shootBtn = pad.buttons[1]?.pressed || false; // ○ / B

  skillState.l1Held = l1; updateSkillL1UI();
  shotState.modsHeld.l1 = l1; shotState.modsHeld.r1 = r1; shotState.modsHeld.l2 = l2;
  updateShotModButtonsUI();

  if (app.activeTab === 'skills' && stickPointerId === null) {
    const rx = pad.axes[2] || 0, ry = pad.axes[3] || 0;
    if (Math.hypot(rx, ry) > 0.12) {
      skillState.stick.x = Math.max(-1, Math.min(1, rx));
      skillState.stick.y = Math.max(-1, Math.min(1, ry));
      skillState.stick.active = true; skillState.stick.source = 'gamepad';
    } else if (skillState.stick.source === 'gamepad') {
      skillState.stick.x = 0; skillState.stick.y = 0; skillState.stick.active = false;
    }
  } else if (app.activeTab === 'shoots') {
    const lx = pad.axes[0] || 0;
    if (Math.abs(lx) > 0.25) setAim(lx > 0 ? 0.75 : -0.75);
    if (shootBtn && !prevGpShoot) beginShotPress();
    if (!shootBtn && prevGpShoot) releaseShotPress();
  }
  prevGpShoot = shootBtn;
}

// Listeners generales de botones
el('tab-skills').onclick = () => switchTab('skills');
el('tab-shoots').onclick = () => switchTab('shoots');
el('btn-mode-practice').onclick = () => switchMode('practice');
el('btn-mode-challenge').onclick = () => switchMode('challenge');
el('btn-start-skill-challenge').onclick = startChallenge;
el('btn-start-shot-challenge').onclick = startChallenge;

el<HTMLSelectElement>('mobile-skill-select').onchange = (e) => selectSkill((e.target as HTMLSelectElement).value as MoveId);
el<HTMLSelectElement>('mobile-shot-select').onchange = (e) => selectShot((e.target as HTMLSelectElement).value as ShotId);
document.querySelectorAll<HTMLElement>('.dir-btn').forEach(b => b.onclick = () => setOrientationMode(b.dataset.dir as DirKey | 'random'));

el('btn-skill-demo').onclick = () => {
  ensureAudio();
  skillState.demoActive = true;
  skillState.demoStartTime = performance.now();
  view.pitch?.play(skillState.selectedId, 1);
  setMsg('skill-telemetry-msg', `Mostrando demo de ${getActiveSkill().name}...`, 'neutral');
};

el('btn-shot-demo').onclick = () => {
  ensureAudio();
  const s = getActiveShot();
  shotState.demoActive = true;
  shotState.aim = s.targetX >= 0 ? 0.75 : -0.75;
  if (s.id === 'chip') shotState.aim = 0;
  setAim(shotState.aim);
  const savedMods = { ...shotState.modsToggle };
  shotState.modsToggle = { ...s.reqMods };
  updateShotModButtonsUI();
  executeShot((s.minPow + s.maxPow) / 2, s.isTimed ? 'green' : null);
  setTimeout(() => {
    shotState.demoActive = false;
    shotState.modsToggle = savedMods;
    updateShotModButtonsUI();
  }, 950);
};

el('btn-mute').onclick = () => {
  audioState.muted = !audioState.muted;
  el('icon-sound-on').classList.toggle('hidden', audioState.muted);
  el('icon-sound-off').classList.toggle('hidden', !audioState.muted);
};
