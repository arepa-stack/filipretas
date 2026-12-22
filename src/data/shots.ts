export type ModKey = 'l1' | 'l2' | 'r1';
export type Mods = Record<ModKey, boolean>;
export type ShotId = 'finesse' | 'power' | 'chip' | 'low_driven' | 'trivela' | 'timed';
export interface Shot {
  id: ShotId; name: string; combo: string; shortDesc: string; reqMods: Mods;
  minPow: number; maxPow: number; targetX: number; targetY: number; isTimed?: boolean;
}

export const SHOTS: Shot[] = [
  {
    id: 'finesse',
    name: 'Tiro Colocado (Finesse)',
    combo: 'R1 + ○ / RB + B',
    shortDesc: 'Curva pronunciada hacia la escuadra lejana.',
    reqMods: { l1: false, l2: false, r1: true },
    minPow: 45, maxPow: 75,
    targetX: 0.78, targetY: 0.22
  },
  {
    id: 'power',
    name: 'Tiro Potente (Power Shot)',
    combo: 'L1 + R1 + ○ / LB + RB + B',
    shortDesc: 'Disparo rayo directo con carga intensa.',
    reqMods: { l1: true, l2: false, r1: true },
    minPow: 65, maxPow: 95,
    targetX: -0.68, targetY: 0.25
  },
  {
    id: 'chip',
    name: 'Vaselina (Chip Shot)',
    combo: 'L1 + ○ / LB + B',
    shortDesc: 'Eleva el balón por encima del portero que achica.',
    reqMods: { l1: true, l2: false, r1: false },
    minPow: 35, maxPow: 65,
    targetX: 0, targetY: 0.28
  },
  {
    id: 'low_driven',
    name: 'Tiro Raso (Low Driven)',
    combo: 'Solo ○ / B (Toque corto)',
    shortDesc: 'Disparo veloz pegado al césped al palo bajo.',
    reqMods: { l1: false, l2: false, r1: false },
    minPow: 10, maxPow: 35,
    targetX: 0.76, targetY: 0.85
  },
  {
    id: 'trivela',
    name: 'Trivela (Exterior)',
    combo: 'L2 + ○ / LT + B',
    shortDesc: 'Efecto con el exterior del pie (curva inversa).',
    reqMods: { l1: false, l2: true, r1: false },
    minPow: 50, maxPow: 80,
    targetX: -0.78, targetY: 0.22
  },
  {
    id: 'timed',
    name: 'Timed Finishing (Verde)',
    combo: 'Mantener ○ → Pulsar ○ en VERDE',
    shortDesc: 'Doble pulsación para un remate imparable.',
    reqMods: { l1: false, l2: false, r1: false },
    minPow: 35, maxPow: 80,
    targetX: 0.75, targetY: 0.24,
    isTimed: true
  }
];
