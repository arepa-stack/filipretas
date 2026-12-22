import { ensureAudio, playSound } from '../audio/soundEngine.ts';
import { SHOTS } from '../data/shots.ts';
import { el } from '../dom.ts';
import { resizeShotPitch } from '../render/shotView.ts';
import { resizeStick } from '../render/stickView.ts';
import { app, PHONE, shotState, skillState, view, type Mode, type Tab } from '../state.ts';
import { applyRandomOrientation, closeSheet, selectShot, selectSkill, shownSkills, updateShotStatsUI, updateSkillStatsUI } from '../ui/hud.ts';

export function resizeCanvases() {
  if (app.activeTab !== 'skills') { resizeShotPitch(); return; }
  resizeStick();
  // on a phone the controls float over the pitch: keep the player in the part that stays clear
  const bar = el('active-skill-name').closest('.hud-bar')!.getBoundingClientRect(), stick = el('stick-container').getBoundingClientRect(), upright = innerHeight > innerWidth;
  view.inset = PHONE.matches ? [bar.bottom, upright ? innerHeight - stick.top + 60 : 0] : [0, 0];
}

export function switchTab(tab: Tab) {
  app.activeTab = tab; document.body.dataset.tab = tab;
  stopChallenge();
  const isSkills = tab === 'skills';
  el('view-skills').classList.toggle('hidden', !isSkills);
  el('view-skills').classList.toggle('grid', isSkills);
  el('view-shoots').classList.toggle('hidden', isSkills);
  el('view-shoots').classList.toggle('grid', !isSkills);

  el('tab-skills').className = isSkills
    ? 'py-2 sm:py-2.5 px-3 rounded-xl font-extrabold text-xs sm:text-sm tracking-wide flex items-center justify-center gap-2 transition-all bg-gradient-to-r from-[#10b981] to-[#06b6d4] text-[#0b101b] shadow-md'
    : 'py-2 sm:py-2.5 px-3 rounded-xl font-extrabold text-xs sm:text-sm tracking-wide flex items-center justify-center gap-2 transition-all text-slate-400 hover:text-white hover:bg-[#182235]';

  el('tab-shoots').className = !isSkills
    ? 'py-2 sm:py-2.5 px-3 rounded-xl font-extrabold text-xs sm:text-sm tracking-wide flex items-center justify-center gap-2 transition-all bg-gradient-to-r from-[#10b981] to-[#f59e0b] text-[#0b101b] shadow-md'
    : 'py-2 sm:py-2.5 px-3 rounded-xl font-extrabold text-xs sm:text-sm tracking-wide flex items-center justify-center gap-2 transition-all text-slate-400 hover:text-white hover:bg-[#182235]';

  switchMode(app.mode);
  requestAnimationFrame(resizeCanvases);
}

export function switchMode(mode: Mode) {
  app.mode = mode;
  stopChallenge();
  const isP = mode === 'practice';

  el('btn-mode-practice').className = isP
    ? 'px-2.5 py-1 rounded-md text-xs font-bold transition-all bg-[#10b981] text-[#0b101b]'
    : 'px-2.5 py-1 rounded-md text-xs font-bold transition-all text-slate-400 hover:text-white';
  el('btn-mode-challenge').className = !isP
    ? 'px-2.5 py-1 rounded-md text-xs font-bold transition-all bg-[#06b6d4] text-[#0b101b]'
    : 'px-2.5 py-1 rounded-md text-xs font-bold transition-all text-slate-400 hover:text-white';

  ['skills', 'shoots'].forEach(t => {
    el(t + '-stats-practice').classList.toggle('hidden', !isP);
    el(t + '-stats-practice').classList.toggle('flex', isP);
    el(t + '-stats-challenge').classList.toggle('hidden', isP);
    el(t + '-stats-challenge').classList.toggle('flex', !isP);
  });

  const ovSkill = el('skill-challenge-overlay');
  const ovShot = el('shot-challenge-overlay');
  ovSkill.classList.toggle('hidden', isP); ovSkill.classList.toggle('flex', !isP);
  ovShot.classList.toggle('hidden', isP); ovShot.classList.toggle('flex', !isP);
}

export function startChallenge() {
  ensureAudio(); closeSheet();
  app.challengeActive = true;
  app.challengeTimeLeft = 60;
  skillState.challengeScore = 0;
  shotState.challengeScore = 0;

  el('skill-challenge-overlay').classList.add('hidden');
  el('shot-challenge-overlay').classList.add('hidden');

  if (app.activeTab === 'skills') pickRandomSkillChallenge();
  else pickRandomShotChallenge();

  updateSkillStatsUI(); updateShotStatsUI();

  clearInterval(app.challengeTimerId);
  app.challengeTimerId = window.setInterval(() => {
    app.challengeTimeLeft--;
    if (app.challengeTimeLeft <= 5 && app.challengeTimeLeft > 0) playSound('tick');
    updateSkillStatsUI(); updateShotStatsUI();
    if (app.challengeTimeLeft <= 0) finishChallenge();
  }, 1000);
}

export function pickRandomSkillChallenge() {
  const pool = shownSkills(); selectSkill(pool[Math.floor(Math.random() * pool.length)].id);
  applyRandomOrientation();
}

export function pickRandomShotChallenge() {
  selectShot(SHOTS[Math.floor(Math.random() * SHOTS.length)].id);
}

export function stopChallenge() {
  app.challengeActive = false;
  clearInterval(app.challengeTimerId);
}

export function finishChallenge() {
  stopChallenge();
  playSound('success');
  if (app.activeTab === 'skills') {
    el('skill-overlay-title').textContent = `¡Tiempo! ${skillState.challengeScore} pts`;
    el('skill-challenge-overlay').classList.remove('hidden');
    el('skill-challenge-overlay').classList.add('flex');
  } else {
    el('shot-overlay-title').textContent = `¡Tiempo! ${shotState.challengeScore} goles`;
    el('shot-challenge-overlay').classList.remove('hidden');
    el('shot-challenge-overlay').classList.add('flex');
  }
}
