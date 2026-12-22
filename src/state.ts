import type { MoveId } from './data/moves.ts';
import type { DirKey, SkillMod } from './data/skills.ts';
import type { Mods, ShotId } from './data/shots.ts';
import type { Pitch3D } from './render/pitch3d.ts';

export type Sector = 'F' | 'B' | 'L' | 'R';
export type Tab = 'skills' | 'shoots';
export type Mode = 'practice' | 'challenge';
export type Outcome = 'goal' | 'save' | 'miss_high' | 'miss_wide' | 'post';
export type Timing = 'green' | 'yellow' | 'red' | null;
export interface StickPoint { x: number; y: number; r: number; rel: number; sector: Sector; t: number }

/** 3D view handle (null until loaded) and playback speed shared by the view and the stick demo. */
export const view: { pitch: Pitch3D | null; speed: number; running: boolean; /** px covered at the top and bottom of the pitch */ inset: [number, number] } = { pitch: null, speed: 1, running: true, inset: [0, 0] };
/** Phone layout: must match the media query in style.css. */
export const PHONE = matchMedia('(max-width: 1023px)');

export const app = {
  activeTab: 'skills' as Tab, // 'skills' | 'shoots'
  mode: 'practice' as Mode,    // 'practice' | 'challenge'
  gamepadConnected: false,
  challengeTimerId: undefined as number | undefined,
  challengeActive: false,
  challengeTimeLeft: 60
};

export const skillState = {
  selectedId: 'ball_roll' as MoveId,
  orientationMode: 'right' as DirKey | 'random',
  currentDirKey: 'right' as DirKey,
  facingAngle: 0,
  modsToggle: { l1: false, l2: false, r1: false, r2: false } as Record<SkillMod, boolean>,
  modsHeld: { l1: false, l2: false, r1: false, r2: false } as Record<SkillMod, boolean>,
  /** left stick (gamepad or WASD) and buttons pressed since the last frame */
  left: { x: 0, y: 0 },
  pressed: { K: false, P: false },
  starFilter: 0,
  streak: 0,
  attempts: 0,
  hits: 0,
  challengeScore: 0,
  stick: { x: 0, y: 0, active: false, source: 'touch' as 'touch' | 'gamepad' },
  demoActive: false,
  demoStartTime: 0
};

export const gesture = {
  recording: false,
  startTime: 0,
  points: [] as StickPoint[],
  trail: [] as { x: number; y: number; t: number }[],
  trailColor: '#10b981',
  cooldownUntil: 0,
  holdStart: 0,
  holdSector: null as Sector | null,
  flickStage: null as { firstSector: Sector; time: number } | null,
  /** progress through a 'seq' skill */
  step: 0, stepAt: 0, sign: 0 as -1 | 0 | 1, matched: false, release: false
};

export const shotState = {
  selectedId: 'finesse' as ShotId,
  aim: 0, // -1 (Izq) a +1 (Der)
  modsToggle: { l1: false, l2: false, r1: false } as Mods,
  modsHeld: { l1: false, l2: false, r1: false } as Mods,

  // Carga de disparo
  charging: false,
  power: 0,
  chargeDir: 1,

  // Timed Finishing
  timedPhase: 'idle' as 'idle' | 'window', // 'idle' | 'window'
  timedPos: 0,        // 0 a 100
  savedPower: 0,

  // Animación de vuelo del balón y portero
  anim: {
    active: false,
    startTime: 0,
    duration: 680,
    startX: 0, startY: 0,
    endX: 0, endY: 0,
    curve: 0,
    maxHeight: 0,
    isPower: false,
    isGreenTimed: false,
    outcome: 'goal' as Outcome, // 'goal' | 'save' | 'miss_high' | 'miss_wide' | 'post'
    outcomeTriggered: false,
    outcomeMsg: '',
    endAimX: 0,
    gkRush: false,
    netRipple: 0,
    gkX: 0, gkY: 0, gkTargetX: 0, gkTargetY: 0,
    trail: [] as { x: number; y: number; t: number }[]
  },

  // Estadísticas
  streak: 0,
  attempts: 0,
  goals: 0,
  challengeScore: 0,
  demoActive: false
};
