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

- `src/data/moves.ts`: coreografía de cada regate (cadera, pies, balón y toques por fotograma clave). Un regate nuevo empieza aquí y en `skills.ts`.
- `src/systems/animator.ts`: interpola la coreografía y enlaza espera, regate y carrera.
- `src/systems/gestures.ts`: reconoce los gestos del stick derecho.
- `src/render/player.ts`: jugador (uniforme generado + IK de piernas y brazos).
- `src/render/pitch3d.ts`: estadio, balón, cámara y luces.

`public/models/player.glb` es un avatar de Ready Player Me tomado de los ejemplos de three.js. Revisar su licencia antes de un uso comercial.
