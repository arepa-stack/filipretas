import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import '@fontsource/inter/900.css';
import './style.css';
import { playSound } from './audio/soundEngine.ts';
import { el } from './dom.ts';
import { initPitch3D } from './render/pitch3d.ts';
import { drawShotPitch } from './render/shotView.ts';
import { drawStick } from './render/stickView.ts';
import { app, shotState, skillState, view } from './state.ts';
import { resizeCanvases } from './systems/challenge.ts';
import { processStickSample } from './systems/gestures.ts';
import { pollGamepad, setAim } from './systems/input.ts';
import { executeShot, releaseShotPress } from './systems/shooting.ts';
import { selectShot, selectSkill, setOrientationMode } from './ui/hud.ts';
import './ui/phone.ts';

initPitch3D(el('pitch-container')).then(p => {
  p.setOnTouch(() => playSound('kick'));
  p.select(skillState.selectedId);
  p.face(skillState.facingAngle);
  p.setSpeed(view.speed);
  p.setRunning(view.running);
  view.pitch = p;
  el('pitch-status').remove();
}).catch(err => {
  console.error(err);
  el('pitch-status').textContent = 'No se pudo cargar la vista 3D. Revisa que tu navegador tenga WebGL activo.';
});

function mainLoop(now: number) {
  pollGamepad();

  if (app.activeTab === 'skills') {
    processStickSample(skillState.stick.x, skillState.stick.y, now);
    view.pitch?.render(now);
    drawStick(now);
  } else {
    // Actualizar carga de potencia
    if (shotState.charging) {
      shotState.power = Math.min(100, shotState.power + 1.65);
      el('power-fill').style.width = shotState.power + '%';
      if (shotState.power >= 100) releaseShotPress();
    }
    // Actualizar cursor de Timed Finishing
    if (shotState.timedPhase === 'window') {
      shotState.timedPos += 2.3;
      el('timed-cursor').style.left = Math.min(98, shotState.timedPos) + '%';
      if (shotState.timedPos >= 100) {
        shotState.timedPhase = 'idle';
        el('btn-shoot').classList.remove('timed-ready');
        executeShot(shotState.savedPower, 'red');
      }
    }
    drawShotPitch(now);
  }

  requestAnimationFrame(mainLoop);
}

window.addEventListener('resize', resizeCanvases);
selectSkill('ball_roll');
selectShot('finesse');
setOrientationMode('right');
setAim(0);
resizeCanvases();
requestAnimationFrame(mainLoop);
