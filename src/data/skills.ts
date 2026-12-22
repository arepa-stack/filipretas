import type { MoveId } from './moves.ts';

export type SkillType = 'hold_side' | 'quarter_front' | 'flick_fb' | 'spin_270' | 'flick_f_side' | 'semi_back' | 'seq';
export type SkillMod = 'l1' | 'l2' | 'r1' | 'r2';
export type DirKey = 'right' | 'up' | 'left' | 'down';
/**
 * Steps of a 'seq' skill, relative to where the player looks.
 * Right stick: F forward, B back, S either side, O the opposite side; hS/hB held; aFS arc front to side, aSF side to front.
 * Left stick: lF, lB, lS, l* (any direction). Buttons: K fake shot or pass (○/□ then ✕), P press the right stick.
 */
export type Token = 'F' | 'B' | 'S' | 'O' | 'hS' | 'hB' | 'aFS' | 'aSF' | 'lF' | 'lB' | 'lS' | 'l*' | 'K' | 'P';
export interface Skill {
  id: MoveId; name: string; stars: number; combo: string; shortDesc: string; instruction: string;
  type: SkillType; mods: SkillMod[]; seq: Token[]; demoDuration: number;
}

const SHORT: Record<Token, string> = { F: 'RS ↑', B: 'RS ↓', S: 'RS ←/→', O: 'RS lado contrario', hS: 'RS ←/→ (mantener)', hB: 'RS ↓ (mantener)', aFS: 'RS arco ↑ a ←/→', aSF: 'RS arco ←/→ a ↑', lF: 'LS ↑', lB: 'LS ↓', lS: 'LS ←/→', 'l*': 'LS cualquier dirección', K: 'Amague (○/□ + ✕)', P: 'R3' };
const LONG: Record<Token, string> = {
  F: 'toca el RS hacia adelante', B: 'toca el RS hacia atrás', S: 'toca el RS hacia un lado', O: 'toca el RS hacia el lado contrario',
  hS: 'mantén el RS hacia un lado', hB: 'mantén el RS hacia atrás', aFS: 'gira el RS de adelante hacia un lado', aSF: 'gira el RS de un lado hacia adelante',
  lF: 'mueve el LS hacia adelante', lB: 'mueve el LS hacia atrás', lS: 'mueve el LS hacia un lado', 'l*': 'mueve el LS hacia donde quieras salir', K: 'amaga: ○ o □ y enseguida ✕', P: 'pulsa el RS (R3)'
};
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
function seq(id: MoveId, name: string, stars: number, shortDesc: string, steps: string, ...mods: SkillMod[]): Skill {
  const s = steps.split(' ') as Token[], held = mods.map(m => m.toUpperCase()).join(' + ');
  return { id, name, stars, shortDesc, type: 'seq', mods, seq: s, demoDuration: 350 + 330 * s.length,
    combo: (held ? held + ' + ' : '') + s.map(t => SHORT[t]).join(', '), instruction: cap((held ? `mantén ${held}, ` : '') + s.map(t => LONG[t]).join(', luego ') + '.') };
}
const arc = (id: MoveId, name: string, stars: number, shortDesc: string, type: SkillType, combo: string, instruction: string, ...mods: SkillMod[]): Skill =>
  ({ id, name, stars, combo, shortDesc, instruction, type, mods, seq: [], demoDuration: 1100 });

export const SKILLS: Skill[] = ([
  seq('body_feint', 'Amague de cuerpo (Body Feint)', 1, 'Carga el peso a un lado y sigue por el otro.', 'S'),
  seq('fake_shot', 'Amague de tiro (Fake Shot)', 1, 'Arma el disparo y sale con el exterior.', 'K l*'),
  seq('scoop_flick', 'Cucharita (Scoop Flick)', 1, 'Levanta el balón por delante.', 'P'),
  seq('nutmeg', 'Caño dirigido (Directional Nutmeg)', 1, 'Balón por un lado, jugador por el otro.', 'S', 'l1', 'r1'),
  arc('ball_roll', 'Ball Roll', 2, 'Pisar y rodar el balón lateralmente.', 'hold_side', 'RS 90° (Mantener)', 'Mantén el RS a 90° (izquierda o derecha relativa) por un instante.'),
  arc('stepover', 'Bicicleta (Stepover)', 2, 'Amague rápido pasando el pie sobre el balón.', 'quarter_front', 'RS Arco Frontal 90°', 'Haz un cuarto de círculo frontal (desde adelante hacia un costado).'),
  seq('rev_stepover', 'Bicicleta inversa (Reverse Step Over)', 2, 'El pie rodea el balón de fuera hacia dentro.', 'aSF'),
  seq('stepover_feint', 'Amague de bicicleta (Step Over Feint)', 2, 'Pasa el pie por encima y corta al otro lado.', 'S', 'l2'),
  seq('body_feint_exit', 'Amague y salida (Body Feint Exit)', 2, 'Amague de cuerpo con salida abierta.', 'S l*'),
  seq('scissors_feint', 'Tijera y salida (Scissors Feint)', 2, 'Bicicleta con salida abierta al otro lado.', 'aFS l*'),
  seq('stepover_exit', 'Bicicleta inversa y salida', 2, 'Bicicleta inversa con salida abierta.', 'aSF l*'),
  seq('drag_back', 'Pisada atrás (Drag Back)', 2, 'Pisa el balón hacia atrás y se da la vuelta.', 'lB l*', 'l1', 'r1'),
  seq('quick_rolls', 'Pisadas rápidas (Quick Ball Rolls)', 2, 'Pisa el balón de un pie al otro.', 'hB'),
  seq('feint_fwd', 'Amague adelante y giro (Feint Forward & Turn)', 2, 'Amaga seguir y engancha hacia atrás.', 'B B'),
  seq('stop_go', 'Frena y sale (Stop & Go)', 2, 'Pisa para frenar y arranca de golpe.', 'B F', 'l2'),
  arc('heel_to_heel', 'Heel-to-Heel', 3, 'Toque de tacón explosivo hacia adelante.', 'flick_fb', 'RS ↑ luego ↓', 'Toque rápido hacia adelante y enseguida hacia atrás.'),
  arc('roulette', 'Ruleta (Roulette)', 3, 'Giro elegante de 360° protegiendo el balón.', 'spin_270', 'RS Giro 270°', 'Gira el RS 270° empezando desde atrás hacia adelante.'),
  seq('heel_flick', 'Taconazo (Heel Flick)', 3, 'Tacón atrás y el otro pie lo adelanta.', 'F B'),
  seq('h2h_var', 'Tacón con amague (Heel to Heel Variation)', 3, 'Arma el tiro y combina tacón e interior.', 'lF K', 'l2'),
  arc('feint_exit', 'Amague y recorte (Feint & Exit)', 3, 'Se lanza a un lado y recorta al otro.', 'semi_back', 'RS 180° por atrás', 'Haz un semicírculo de 180° por detrás, de un lado al otro.'),
  seq('lateral_h2h', 'Tacón lateral (Lateral Heel to Heel)', 3, 'Interior y tacón para salir de costado.', 'S O', 'l1'),
  seq('ron_chop', 'Ronaldo Chop', 3, 'Recorte por detrás de la pierna de apoyo.', 'K lS', 'l2'),
  seq('expl_stepover', 'Bicicleta explosiva (Explosive Stepover)', 3, 'Bicicleta corta y arranque adelante.', 'aSF', 'l1'),
  arc('croqueta', 'La Croqueta', 4, 'Cambio de pie lateral veloz con L1.', 'hold_side', 'L1 + RS 90°', 'Activa L1 (LB/Q) y mantén el RS a 90° (izquierda o derecha relativa).', 'l1'),
  arc('mcgeady', 'McGeady / Berba Spin', 4, 'Recorte seco en ángulo de 90° con giro.', 'flick_f_side', 'RS ↑ luego ←/→', 'Toque rápido hacia adelante y luego toque a 90° (izquierda o derecha).'),
  seq('ball_hop', 'Salto con balón (Ball Hop)', 4, 'Levanta el balón y salta la entrada.', 'P', 'l1'),
  seq('rainbow', 'Sombrero (Simple Rainbow)', 4, 'Sube el balón con el tacón sobre la cabeza.', 'B F'),
  seq('bridge', 'Autopase (Skilled Bridge)', 4, 'Pisa, pasa por detrás y sale al otro lado.', 'F B', 'l2'),
  seq('heel_ballroll', 'Tacón y pisada (Heel to Ball Roll)', 4, 'Tacón atrás y pisada lateral.', 'F B', 'l1'),
  seq('adv_heel_flick', 'Taconazo diagonal (Advanced Heel Flick)', 4, 'Taconazo con salida en diagonal.', 'F B l*'),
  arc('flair_roulette', 'Ruleta con estilo (Flair Roulette)', 4, 'Ruleta que termina levantando el balón.', 'spin_270', 'L1 + RS Giro 270°', 'Mantén L1 y gira el RS 270° empezando desde atrás.', 'l1'),
  arc('spin', 'Giro (Spin)', 4, 'Vuelta completa con exterior y planta.', 'spin_270', 'L2 + R1 + RS Giro 270°', 'Mantén L2 y R1 y gira el RS 270° empezando desde atrás.', 'l2', 'r1'),
  seq('one_foot', 'Giro con un pie (1 Foot Spin)', 4, 'Pisa y sale con el exterior del mismo pie.', 'F S', 'l2'),
  seq('three_touch', 'Ruleta de 3 toques (3 Touch Roulette)', 4, 'Pisa atrás y sale de lado en tres toques.', 'B S', 'l2'),
  seq('four_touch', 'Giro de 4 toques (4 Touch Spin)', 4, 'Media vuelta pisando con los dos pies.', 'B B', 'l2'),
  seq('in_out', 'Dentro y fuera (In & Out)', 4, 'Interior y exterior con el mismo pie.', 'hS', 'l2'),
  seq('drag_heel', 'Pisada y tacón (Drag to Heel)', 4, 'Pisa atrás y saca de tacón por detrás.', 'B S', 'l1'),
  seq('drag_turn', 'Pisada y giro (Drag Turn)', 4, 'Pisa atrás y gira 90° con el exterior.', 'B S'),
  seq('roll_drag', 'Pisada doble (Ball Roll Drag)', 4, 'Pisa atrás y rueda con el otro pie.', 'B S'),
  seq('sob', 'Bicicleta y pisada (Step Over Ball Roll)', 4, 'Bicicleta seguida de una pisada lateral.', 'F S', 'l1'),
  seq('stand_scoop', 'Amague y recorte parado (Standing Scoop Turn)', 4, 'Arma el tiro y arrastra el balón a 90°.', 'lS K'),
  seq('fake_pass', 'Amague de pase (Fake Pass)', 4, 'Amaga el pase y sale por fuera.', 'K', 'r2'),
  seq('v_drag', 'Recorte en V (V Drag)', 4, 'Pisa atrás y sale en diagonal.', 'K lS', 'r2'),
  arc('drag_chop', 'Pisada y recorte (Drag to Chop)', 4, 'Pisa atrás y recorta tras la pierna.', 'semi_back', 'L2 + RS 180° por atrás', 'Mantén L2 y haz un semicírculo de 180° por detrás.', 'l2'),
  seq('drag_drag', 'Doble arrastre (Drag to Drag)', 4, 'Arrastra a un lado y vuelve con el otro pie.', 'K', 'l2'),
  seq('scoop_fake', 'Enganche atrás (Scoop Turn Fake)', 4, 'Arma el tiro y engancha media vuelta.', 'K lB'),
  seq('heel_chop_turn', 'Recorte y media vuelta (Heel Chop Turn)', 4, 'Recorte tras la pierna y giro completo atrás.', 'K lS lB', 'l2'),
  seq('roll_chop', 'Pisada y recorte atrás (Ball Roll Chop)', 4, 'Pisa a un lado y recorta tras la pierna.', 'hS O'),
  seq('roll_cut', 'Pisada y corte (Ball Roll Cut)', 4, 'Pisa a un lado y corta en diagonal.', 'hS O'),
  seq('roll_cut_turn', 'Pisada, corte y giro (Ball Roll Cut Turn)', 4, 'Pisa a un lado y engancha hacia atrás.', 'B B', 'l1'),
  seq('drag_back_turn', 'Pisada atrás protegiendo (Drag Back Turn)', 4, 'Arrastre largo y giro cubriendo el balón.', 'hB', 'l2'),
  seq('double_touch', 'Giro de dos toques (Double Touch Spin)', 4, 'Toque lateral y giro hacia atrás.', 'S lB'),
  seq('fake_turn_spin', 'Falso giro (Fake Turn Spin)', 4, 'Engancha atrás y completa la vuelta.', 'K lB lF'),
  arc('elastico', 'Elastico', 5, 'Látigo veloz de lado a lado con el pie.', 'semi_back', 'RS 180° por atrás', 'Haz un semicírculo de 180° por detrás (de un lado al otro pasando por atrás).'),
  arc('rev_elastico', 'Elastico inverso (Reverse Elastico)', 5, 'Primero hacia dentro y látigo hacia fuera.', 'semi_back', 'RS 180° por atrás (sentido inverso)', 'Haz el semicírculo por detrás en el sentido contrario al Elastico.'),
  seq('run_scoop', 'Recorte en carrera (Running Scoop Turn)', 5, 'Levanta y arrastra el balón en carrera.', 'l* K'),
  seq('heel_flick_turn', 'Taconazo y giro (Heel Flick Turn)', 5, 'Tacón atrás y media vuelta.', 'F B', 'r1', 'l2'),
  seq('adv_rainbow', 'Sombrero avanzado (Advanced Rainbow)', 5, 'Pisa, sube el balón y lo lanza más alto.', 'B F F'),
] as Skill[]).sort((a, b) => a.stars - b.stars);

export const DIRECTIONS: Record<DirKey, { angle: number; label: string }> = {
  right: { angle: 0, label: 'Derecha →' },
  down:  { angle: Math.PI / 2, label: 'Abajo ↓' },
  left:  { angle: Math.PI, label: 'Izquierda ←' },
  up:    { angle: -Math.PI / 2, label: 'Arriba ↑' }
};
export const DIR_KEYS: DirKey[] = ['right', 'up', 'left', 'down'];
