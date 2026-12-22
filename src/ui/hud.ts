import type { MoveId } from '../data/moves.ts';
import { DIR_KEYS, DIRECTIONS, SKILLS, type DirKey } from '../data/skills.ts';
import { SHOTS, type ShotId } from '../data/shots.ts';
import { el } from '../dom.ts';
import { app, shotState, skillState, view } from '../state.ts';
import { getActiveSkill, isModActive, resetGestureTracker } from '../systems/gestures.ts';
import { getActiveShot } from '../systems/shooting.ts';

const bannerTimers: Record<string, number> = {};

export function showBanner(id: string, text: string, type: 'success' | 'fail') {
  const node = el(id);
  node.textContent = text;
  node.className =
    'pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-extrabold tracking-wide shadow-lg whitespace-nowrap z-10 animate-pop ' +
    (type === 'success' ? 'bg-[#10b981] text-[#0b101b]' : 'bg-rose-500 text-white');
  node.style.opacity = '1';
  clearTimeout(bannerTimers[id]);
  bannerTimers[id] = window.setTimeout(() => { node.style.opacity = '0'; }, 1150);
}

export function setMsg(id: string, text: string, type: 'success' | 'fail' | 'neutral' = 'neutral') {
  const node = el(id);
  node.textContent = text;
  node.className = 'text-[11px] font-semibold rounded-xl px-2.5 py-1.5 border ';
  if (type === 'success') node.className += 'text-[#10b981] bg-[#10b981]/10 border-[#10b981]/30';
  else if (type === 'fail') node.className += 'text-rose-300 bg-rose-500/10 border-rose-500/30';
  else node.className += 'text-slate-300 bg-[#0b101b] border-slate-800';
}

/** Skills that pass the star filter; the challenge draws from these too. */
export const shownSkills = () => SKILLS.filter(s => !skillState.starFilter || s.stars === skillState.starFilter);

export function renderSkillCatalog() {
  const list = el('skill-list');
  const sel = el<HTMLSelectElement>('mobile-skill-select');
  const at = list.scrollTop;
  list.innerHTML = ''; sel.innerHTML = '';
  document.querySelectorAll<HTMLElement>('#star-filter button').forEach(b => {
    const on = Number(b.dataset.stars) === skillState.starFilter; b.setAttribute('aria-pressed', String(on));
    b.className = 'px-2 py-1 rounded-lg text-[11px] font-bold border transition ' + (on ? 'bg-[#f59e0b]/20 border-[#f59e0b] text-[#f59e0b]' : 'bg-[#0b101b] border-slate-700 text-slate-300');
  });
  el('skill-count').textContent = `${shownSkills().length} regates`;
  shownSkills().forEach(s => {
    const stars = '★'.repeat(s.stars);
    const active = s.id === skillState.selectedId;
    const opt = document.createElement('option');
    opt.value = s.id; opt.textContent = `${s.name} (${stars})`; opt.selected = active;
    sel.appendChild(opt);

    const btn = document.createElement('button');
    btn.className = 'w-full text-left p-2.5 rounded-xl border transition-all flex items-center justify-between gap-2 ' +
      (active ? 'bg-[#182235] border-[#10b981] glow-green' : 'bg-[#0b101b] border-slate-800 hover:border-slate-600');
    btn.innerHTML = `
      <div class="min-w-0">
        <div class="flex items-center gap-1.5">
          <span class="font-bold text-sm ${active ? 'text-[#10b981]' : 'text-white'} truncate">${s.name}</span>
          <span class="text-[11px] font-bold text-[#f59e0b] shrink-0">${stars}</span>
        </div>
        <p class="text-[11px] text-slate-400 truncate mt-0.5">${s.combo}</p>
      </div>
      <span class="text-xs font-bold ${active ? 'text-[#10b981]' : 'text-slate-600'}">›</span>
    `;
    btn.onclick = () => { if (!(app.mode === 'challenge' && app.challengeActive)) selectSkill(s.id); };
    list.appendChild(btn);
  });
  list.scrollTop = at;
}

export function updateSkillModsUI() {
  document.querySelectorAll<HTMLElement>('#skill-buttons [data-mod]').forEach(b => {
    const on = isModActive(b.dataset.mod as 'l1'); b.setAttribute('aria-pressed', String(on));
    for (const c of ['border-[#f59e0b]', 'text-[#f59e0b]', 'glow-gold']) b.classList.toggle(c, on);
    for (const c of ['border-slate-700', 'text-slate-300']) b.classList.toggle(c, !on);
  });
}

export function selectSkill(id: MoveId) {
  skillState.selectedId = id;
  view.pitch?.select(id);
  resetGestureTracker();
  const s = getActiveSkill();
  el('active-skill-name').textContent = s.name;
  el('active-skill-stars').textContent = '★'.repeat(s.stars);
  el('active-skill-combo').textContent = s.combo;
  el('mobile-skill-combo').textContent = s.combo;
  el('active-skill-desc').textContent = s.shortDesc;
  el('skill-instruction').textContent = s.instruction;
  for (const m of ['l1', 'l2', 'r1', 'r2'] as const) skillState.modsToggle[m] = false;
  document.querySelectorAll<HTMLElement>('#skill-buttons [data-mod]').forEach(b => b.classList.toggle('hidden', !s.mods.includes(b.dataset.mod as 'l1')));
  document.querySelectorAll<HTMLElement>('#skill-buttons [data-press]').forEach(b => b.classList.toggle('hidden', !s.seq.includes(b.dataset.press as 'K')));
  updateSkillModsUI();
  renderSkillCatalog();
  el<HTMLSelectElement>('mobile-skill-select').value = id;
}

export function renderShotCatalog() {
  const list = el('shot-list');
  const sel = el<HTMLSelectElement>('mobile-shot-select');
  list.innerHTML = ''; sel.innerHTML = '';
  SHOTS.forEach(s => {
    const active = s.id === shotState.selectedId;
    const opt = document.createElement('option');
    opt.value = s.id; opt.textContent = s.name; opt.selected = active;
    sel.appendChild(opt);

    const btn = document.createElement('button');
    btn.className = 'w-full text-left p-2.5 rounded-xl border transition-all flex items-center justify-between gap-2 ' +
      (active ? 'bg-[#182235] border-[#f59e0b] glow-gold' : 'bg-[#0b101b] border-slate-800 hover:border-slate-600');
    btn.innerHTML = `
      <div class="min-w-0">
        <div class="font-bold text-sm ${active ? 'text-[#f59e0b]' : 'text-white'} truncate">${s.name}</div>
        <p class="text-[11px] text-slate-400 truncate mt-0.5">${s.combo} • Potencia ${s.minPow}%-${s.maxPow}%</p>
      </div>
      <span class="text-xs font-bold ${active ? 'text-[#f59e0b]' : 'text-slate-600'}">›</span>
    `;
    btn.onclick = () => { if (!(app.mode === 'challenge' && app.challengeActive)) selectShot(s.id); };
    list.appendChild(btn);
  });
}

export function selectShot(id: ShotId) {
  shotState.selectedId = id;
  shotState.timedPhase = 'idle';
  shotState.charging = false;
  shotState.power = 0;
  const s = getActiveShot();

  el('active-shot-name').textContent = s.name;
  el('active-shot-combo').textContent = s.combo;
  el('mobile-shot-combo').textContent = s.combo;
  el('active-shot-desc').textContent = s.shortDesc;
  el<HTMLSelectElement>('mobile-shot-select').value = id;

  el('power-ideal-label').textContent = `Ideal: ${s.minPow}% - ${s.maxPow}%`;
  const zone = el('power-ideal-zone');
  zone.style.left = s.minPow + '%';
  zone.style.width = (s.maxPow - s.minPow) + '%';

  el('timed-bar-wrapper').classList.toggle('hidden', !s.isTimed);
  renderShotCatalog();
}

export function setOrientationMode(mode: DirKey | 'random') {
  skillState.orientationMode = mode;
  document.querySelectorAll<HTMLElement>('.dir-btn').forEach(b => {
    const act = b.dataset.dir === mode;
    b.className = 'dir-btn py-1.5 rounded-lg text-sm font-bold border transition ' +
      (act ? 'bg-[#06b6d4]/20 border-[#06b6d4] text-[#06b6d4]' : 'bg-[#182235] border-slate-700 text-slate-300');
  });
  if (mode === 'random') applyRandomOrientation();
  else setFacingDirection(mode);
}

export function applyRandomOrientation() {
  const others = DIR_KEYS.filter(k => k !== skillState.currentDirKey);
  setFacingDirection(others[Math.floor(Math.random() * others.length)]);
}

export function setFacingDirection(dirKey: DirKey) {
  skillState.currentDirKey = dirKey;
  skillState.facingAngle = DIRECTIONS[dirKey].angle;
  view.pitch?.face(skillState.facingAngle);
  el('facing-label').textContent = DIRECTIONS[dirKey].label;
  resetGestureTracker();
}

export function updateSkillStatsUI() {
  el('skill-stat-streak').textContent = String(skillState.streak);
  el('skill-stat-hits').textContent = String(skillState.hits);
  const acc = skillState.attempts > 0 ? Math.round((skillState.hits / skillState.attempts) * 100) : 0;
  el('skill-stat-acc').textContent = acc + '%';
  el('skill-challenge-score').textContent = String(skillState.challengeScore);
  el('skill-challenge-timer').textContent = app.challengeTimeLeft + 's';
}

export function updateShotStatsUI() {
  el('shot-stat-streak').textContent = String(shotState.streak);
  el('shot-stat-goals').textContent = String(shotState.goals);
  const acc = shotState.attempts > 0 ? Math.round((shotState.goals / shotState.attempts) * 100) : 0;
  el('shot-stat-acc').textContent = acc + '%';
  el('shot-challenge-score').textContent = String(shotState.challengeScore);
  el('shot-challenge-timer').textContent = app.challengeTimeLeft + 's';
}
