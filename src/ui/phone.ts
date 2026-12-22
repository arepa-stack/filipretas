// Phone layout: sliding panels, settings gathered in one place, start screen and full screen.
import { ensureAudio } from '../audio/soundEngine.ts';
import { el } from '../dom.ts';
import { app, PHONE } from '../state.ts';
import { resizeCanvases } from '../systems/challenge.ts';
import { closeSheet, openSheet } from './hud.ts';

document.querySelectorAll<HTMLElement>('[data-open]').forEach(b => b.addEventListener('click', () => { if (PHONE.matches && !app.challengeActive || b.dataset.open === 'menu') openSheet(b.dataset.open!); }));
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeSheet));
window.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
for (const id of ['tab-skills', 'tab-shoots', 'btn-mode-practice', 'btn-mode-challenge']) el(id).addEventListener('click', closeSheet);

// The same controls live in the page on a computer and inside the settings panel on a phone.
const slots = [...document.querySelectorAll<HTMLElement>('[data-slot]')].map(slot => { const node = el(slot.dataset.slot!), home = document.createComment(''); node.before(home); return { slot, node, home }; });
function place() {
  for (const { slot, node, home } of slots) if (PHONE.matches) slot.append(node); else home.after(node);
  closeSheet(); resizeCanvases();
}
PHONE.addEventListener('change', place);
document.body.dataset.tab = app.activeTab;
place();

// ponytail: iPhone Safari may lack element full screen; there the home-screen icon opens without browser bars.
const root = document.documentElement, can = !!root.requestFullscreen, standalone = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
const enter = () => root.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
el('btn-fullscreen').onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else enter(); };
el('btn-fullscreen').classList.toggle('hidden', !can);
document.addEventListener('fullscreenchange', () => root.classList.toggle('is-full', !!document.fullscreenElement));

const begin = (full: boolean) => { ensureAudio(); if (full && can) enter(); el('start').remove(); resizeCanvases(); };
if (standalone) el('start').remove();
else {
  el('btn-play-full').onclick = () => begin(true); el('btn-play').onclick = () => begin(false);
  el('btn-play').classList.toggle('hidden', !can); el('ios-tip').classList.toggle('hidden', can);
}
