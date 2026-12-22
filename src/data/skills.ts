import type { MoveId } from './moves.ts';

export type SkillType = 'hold_side' | 'quarter_front' | 'flick_fb' | 'spin_270' | 'flick_f_side' | 'semi_back';
export type DirKey = 'right' | 'up' | 'left' | 'down';
export interface Skill {
  id: MoveId; name: string; stars: number; combo: string; shortDesc: string; instruction: string;
  type: SkillType; requireL1: boolean; demoDuration: number;
}

export const SKILLS: Skill[] = [
  { id: 'ball_roll', name: 'Ball Roll', stars: 2, combo: 'RS 90° (Mantener)', shortDesc: 'Pisar y rodar el balón lateralmente.', instruction: 'Mantén el RS a 90° (izquierda o derecha relativa) por un instante.', type: 'hold_side', requireL1: false, demoDuration: 900 },
  { id: 'stepover', name: 'Bicicleta (Stepover)', stars: 2, combo: 'RS Arco Frontal 90°', shortDesc: 'Amague rápido pasando el pie sobre el balón.', instruction: 'Haz un cuarto de círculo frontal (desde adelante hacia un costado).', type: 'quarter_front', requireL1: false, demoDuration: 950 },
  { id: 'heel_to_heel', name: 'Heel-to-Heel', stars: 3, combo: 'RS ↑ luego ↓', shortDesc: 'Toque de tacón explosivo hacia adelante.', instruction: 'Toque rápido hacia adelante y enseguida hacia atrás.', type: 'flick_fb', requireL1: false, demoDuration: 950 },
  { id: 'roulette', name: 'Ruleta (Roulette)', stars: 3, combo: 'RS Giro 270°', shortDesc: 'Giro elegante de 360° protegiendo el balón.', instruction: 'Gira el RS 270° empezando desde atrás hacia adelante.', type: 'spin_270', requireL1: false, demoDuration: 1200 },
  { id: 'croqueta', name: 'La Croqueta', stars: 4, combo: 'L1 + RS 90°', shortDesc: 'Cambio de pie lateral veloz con L1.', instruction: 'Activa L1 (LB/Q) y mantén el RS a 90° (izquierda o derecha relativa).', type: 'hold_side', requireL1: true, demoDuration: 950 },
  { id: 'mcgeady', name: 'McGeady / Berba Spin', stars: 4, combo: 'RS ↑ luego ←/→', shortDesc: 'Recorte seco en ángulo de 90° con giro.', instruction: 'Toque rápido hacia adelante y luego toque a 90° (izquierda o derecha).', type: 'flick_f_side', requireL1: false, demoDuration: 1000 },
  { id: 'elastico', name: 'Elastico', stars: 5, combo: 'RS 180° por atrás', shortDesc: 'Látigo veloz de lado a lado con el pie.', instruction: 'Haz un semicírculo de 180° por detrás (de un lado al otro pasando por atrás).', type: 'semi_back', requireL1: false, demoDuration: 1100 }
];

export const DIRECTIONS: Record<DirKey, { angle: number; label: string }> = {
  right: { angle: 0, label: 'Derecha →' },
  down:  { angle: Math.PI / 2, label: 'Abajo ↓' },
  left:  { angle: Math.PI, label: 'Izquierda ←' },
  up:    { angle: -Math.PI / 2, label: 'Arriba ↑' }
};
export const DIR_KEYS: DirKey[] = ['right', 'up', 'left', 'down'];
