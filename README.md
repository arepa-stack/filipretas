# FC Skill Trainer

Entrenador 3D de regates y disparos estilo EA FC. Táctil, ratón, teclado y mando PS/Xbox.

Vite + TypeScript + Tailwind + Three.js (mismo stack que `striker-office`).

```bash
pnpm install
pnpm dev       # http://localhost:5175
pnpm test      # alcance de piernas, contacto pie-balón y transiciones sin saltos
pnpm build     # typecheck + dist/
```

## Estructura

- `src/data/moves.ts`: coreografía de los regates originales por fotograma clave (cadera, pies, balón y toques).
- `src/data/moreMoves.ts`: los demás, descritos por apoyos y contactos; `src/data/build.ts` calcula la cadera y los pies. Un regate nuevo empieza aquí y en `skills.ts` (nombre y control).
- Teclado en regates: Q/Z/E/C = L1/L2/R1/R2, WASD = stick izquierdo, Espacio = amague (○/□ + ✕), R = R3.
- `src/systems/animator.ts`: interpola la coreografía y enlaza espera, regate y carrera.
- `src/systems/gestures.ts`: reconoce los gestos del stick derecho.
- `src/render/player.ts`: jugador (uniforme generado + IK de piernas y brazos).
- `src/render/pitch3d.ts`: estadio, balón, cámara y luces.

## Avatar

`public/models/player.glb` se genera con Blender 4.5 y la extensión MPFB (MakeHuman), con esqueleto Mixamo. Scripts en `tools/avatar`, en orden:

```bash
blender -b -P 1_body.py -- A elvs_crude_t-shirt_male elvs_male_swim_shorts1 punkduck_running_shoes_01 short02 young_caucasian_male
blender -b A.blend -P 2_jersey_cloth.py       # camiseta con simulación de tela
blender -b drape.blend -P 3_finish_export.py  # pesos, materiales y footballer.glb
blender -b kit.blend -P 4_mocap.py -- <carpeta mixamo> ../../src/data/mocap.json  # espera y conducción
```

Requieren los packs de MakeHuman `makehuman_system_assets`, `shirts01`, `underwear04` (CC0), `pants03` y `shoes02` (CC-BY).
Créditos CC-BY: short de Elvaerwyn y zapatillas de punkduck, modificados.

La espera (`offensive idle`) y la conducción (`Dribble`) son capturas de Mixamo adaptadas al esqueleto. Los FBX originales no se incluyen: Adobe no permite redistribuirlos sueltos.
