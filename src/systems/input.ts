import { audioState, ensureAudio } from '../audio/soundEngine.ts';
import { DIR_KEYS, type DirKey, type SkillMod } from '../data/skills.ts';
import type { ModKey } from '../data/shots.ts';
import { el } from '../dom.ts';
import { app, shotState, skillState, view } from '../state.ts';
import { renderSkillCatalog, selectSkill, setMsg, setOrientationMode, shownSkills, updateSkillModsUI } from '../ui/hud.ts';
import { startChallenge, switchMode, switchTab } from './challenge.ts';
import { getActiveSkill } from './gestures.ts';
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

// Botones de los regates: L1/L2/R1/R2 (tocar los deja activos), amague y R3
// A short tap latches the button; holding it works like the real shoulder button and lets go with the finger.
function holdOrLatch(b: HTMLElement, get: () => boolean, set: (on: boolean) => void) {
  let was = false, at = 0, down = false;
  b.addEventListener('pointerdown', e => { e.preventDefault(); ensureAudio(); b.setPointerCapture(e.pointerId); was = get(); at = performance.now(); down = true; set(true); });
  const up = () => { if (!down) return; down = false; if (was || performance.now() - at > 300) set(false); };
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
  b.addEventListener('click', e => { if (e.detail === 0) set(!get()); }); // keyboard
}
document.querySelectorAll<HTMLElement>('#skill-buttons [data-mod]').forEach(b => { const m = b.dataset.mod as SkillMod; holdOrLatch(b, () => skillState.modsToggle[m], on => { skillState.modsToggle[m] = on; updateSkillModsUI(); }); });
document.querySelectorAll<HTMLElement>('#skill-buttons [data-press]').forEach(b => b.addEventListener('pointerdown', () => { ensureAudio(); skillState.pressed[b.dataset.press as 'K' | 'P'] = true; }));
document.querySelectorAll<HTMLElement>('#star-filter button').forEach(b => b.onclick = () => {
  skillState.starFilter = Number(b.dataset.stars); renderSkillCatalog(); el('skill-list').scrollTop = 0;
  if (!(app.mode === 'challenge' && app.challengeActive) && !shownSkills().some(s => s.id === skillState.selectedId)) selectSkill(shownSkills()[0].id);
});
const MOD_KEYS: Record<string, SkillMod> = { q: 'l1', z: 'l2', e: 'r1', c: 'r2' };
const arrows = new Set<string>();
function moveKey(k: string, down: boolean) { // WASD es el stick izquierdo
  if (!'wasd'.includes(k)) return;
  if (down) arrows.add(k); else arrows.delete(k);
  const x = +arrows.has('d') - +arrows.has('a'), y = +arrows.has('s') - +arrows.has('w'), n = Math.hypot(x, y) || 1;
  skillState.left.x = x / n; skillState.left.y = y / n;
}

// Modificadores L1/L2/R1 en Shoots (Toggle táctil)
(['l1', 'l2', 'r1'] as ModKey[]).forEach(k => {
  holdOrLatch(el('mod-' + k), () => shotState.modsToggle[k], on => { shotState.modsToggle[k] = on; updateShotModButtonsUI(); });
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
// captured, so lifting another finger does not take the shot
btnShoot.addEventListener('pointerdown', (e) => { e.preventDefault(); btnShoot.setPointerCapture(e.pointerId); beginShotPress(); });
for (const up of ['pointerup', 'pointercancel']) btnShoot.addEventListener(up, () => { if (shotState.charging) releaseShotPress(); });

// Teclado PC
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (MOD_KEYS[k]) { skillState.modsHeld[MOD_KEYS[k]] = true; updateSkillModsUI(); }
  if (app.activeTab === 'skills') {
    if (k.length === 1) moveKey(k, true);
    if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); skillState.pressed.K = true; }
    if (k === 'r') skillState.pressed.P = true;
  }
  if (k === 'q') { shotState.modsHeld.l1 = true; updateShotModButtonsUI(); }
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
  if (MOD_KEYS[k]) { skillState.modsHeld[MOD_KEYS[k]] = false; updateSkillModsUI(); }
  if (k.length === 1) moveKey(k, false);
  if (k === 'q') { shotState.modsHeld.l1 = false; updateShotModButtonsUI(); }
  if (k === 'z') { shotState.modsHeld.l2 = false; updateShotModButtonsUI(); }
  if (k === 'e') { shotState.modsHeld.r1 = false; updateShotModButtonsUI(); }
  if (app.activeTab === 'shoots' && e.code === 'Space') { e.preventDefault(); releaseShotPress(); }
});

// Gamepad API (PS4/PS5/Xbox)
let prevGpShoot = false, prevCross = false, prevR3 = false, shotAt = -1e9;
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

  const r2 = pad.buttons[7]?.pressed || false, cross = pad.buttons[0]?.pressed || false, r3 = pad.buttons[11]?.pressed || false, now = performance.now();
  skillState.modsHeld = { l1, l2, r1, r2 }; updateSkillModsUI();
  if (shootBtn || pad.buttons[2]?.pressed) shotAt = now; // ○ o □ y enseguida ✕: amague
  if (cross && !prevCross && now - shotAt < 450) { skillState.pressed.K = true; shotAt = -1e9; }
  if (r3 && !prevR3) skillState.pressed.P = true;
  prevCross = cross; prevR3 = r3;
  if (app.activeTab === 'skills') { skillState.left.x = pad.axes[0] || 0; skillState.left.y = pad.axes[1] || 0; if (Math.hypot(skillState.left.x, skillState.left.y) > .45 && stickPointerId === null) skillState.stick.source = 'gamepad'; }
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

el('btn-facing').onclick = () => setOrientationMode(DIR_KEYS[(DIR_KEYS.indexOf(skillState.currentDirKey) + 1) % 4]);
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
