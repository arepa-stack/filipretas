import { view } from '../state.ts';
import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MOVES, type MoveId } from '../data/moves.ts';
import { Animator, BALL_R } from '../systems/animator.ts';
import { createPlayer } from './player.ts';

const CENTER_SIDE: Partial<Record<MoveId, number>> = { heel_to_heel: .95 }; // moves that go straight on: put the dummy beside the lane
const PERIOD = 32, PITCH = [104, 60], LOOP = [416, 480]; // metres: stands repeat, pitch lines repeat, and a common multiple of everything
const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(7);

function tex(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, rep?: [number, number]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!, w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 16;
  if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...rep); } return t;
}

function buildWorld(scene: T.Scene) {
  const world = new T.Group(); scene.add(world); // shifted when the player is re-centred
  const grass = tex(512, 512, (g, w, h) => {
    g.fillStyle = '#23591f'; g.fillRect(0, 0, w, h); g.fillStyle = '#2f6e28'; g.fillRect(0, 0, w / 2, h);
    for (let i = 0; i < 26000; i++) { g.fillStyle = `rgba(${rnd() > .5 ? '200,240,140' : '5,40,10'},${rnd() * .13})`; g.fillRect(rnd() * w, rnd() * h, 1.4, 1 + rnd() * 5); }
  }, [22, 22]); // 8 m per tile: two 4 m mowing stripes
  const ground = new T.Mesh(new T.PlaneGeometry(176, 176), new T.MeshStandardMaterial({ map: grass, roughness: .95 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; world.add(ground);
  const lines = new T.Group(); world.add(lines);
  const line = new T.MeshStandardMaterial({ color: 0xf1f6ee, roughness: .9, transparent: true, opacity: .85, polygonOffset: true, polygonOffsetFactor: -2 });
  const flat = (g: T.BufferGeometry, x: number, z: number) => { const m = new T.Mesh(g, line); m.rotation.x = -Math.PI / 2; m.position.set(x, .004, z); m.receiveShadow = true; lines.add(m); };
  flat(new T.RingGeometry(9.03, 9.15, 96), 0, 0); flat(new T.PlaneGeometry(.12, 60), 0, 0); flat(new T.CircleGeometry(.14, 24), 0, 0);
  for (const s of [-1, 1]) { flat(new T.PlaneGeometry(208, .12), 0, s * 30); flat(new T.PlaneGeometry(.12, 180), s * 52, 0); }

  // Advertising boards
  const ad = tex(2048, 64, (g, w, h) => {
    g.fillStyle = '#07131f'; g.fillRect(0, 0, w, h); g.font = '900 40px Arial, sans-serif'; g.textBaseline = 'middle';
    ['SKILL TRAINER', 'REGATEA', '★★★★★', 'PRACTICA'].forEach((s, i) => { g.fillStyle = ['#10b981', '#06b6d4', '#f59e0b', '#f1f5f9'][i]; g.fillText(s, 60 + i * 512, h / 2 + 2); });
  }, [3, 1]);
  const boards = (n: number) => { const map = ad.clone(); map.repeat.set(n, 1); return new T.MeshBasicMaterial({ map, color: 0xd8d8d8 }); };

  // Stands and crowd; seats and boards repeat every PERIOD metres so the stadium can follow a running player unnoticed
  const con = new T.MeshStandardMaterial({ color: 0x1b2738, roughness: 1 }), fan = new T.CapsuleGeometry(.24, .42, 2, 6), fanMat = new T.MeshLambertMaterial(), SEATS = PERIOD / .8;
  const m4 = new T.Matrix4(), col = new T.Color(), pal = [0x10b981, 0x0c9a6c, 0xe8eef2, 0x25405e, 0x9b3b3b, 0xd8a24a, 0x3d4c60];
  const sides = ([[0, -1, 160, 0], [0, 1, 160, Math.PI], [-1, 0, 112, Math.PI / 2], [1, 0, 112, -Math.PI / 2]] as const).map(([ax, az, len, rot]) => {
    const g = new T.Group(), n = len / .8, crowd = new T.InstancedMesh(fan, fanMat, 18 * n); g.rotation.y = rot; world.add(g); let k = 0;
    const m = new T.Mesh(new T.PlaneGeometry(len, 1), boards(len / PERIOD)); m.position.set(0, .5, 4); g.add(m);
    for (let row = 0; row < 18; row++) {
      const b = new T.Mesh(new T.BoxGeometry(len, .62, 1), con); b.position.set(0, 1 + row * .62 + (row > 8 ? 2 : 0), -row - (row > 8 ? 1.5 : 0)); g.add(b);
      const seats = Array.from({ length: SEATS }, () => [rnd() < .84, rnd() * .2, rnd() * .12, pal[rnd() * pal.length | 0], .35 + rnd() * .5] as const);
      for (let i = 0; i < n; i++) { const [on, dx, dy, c, l] = seats[i % SEATS]; if (on) { crowd.setMatrixAt(k, m4.makeTranslation(-len / 2 + i * .8 + dx, b.position.y + .7 + dy, b.position.z)); crowd.setColorAt(k++, col.setHex(c).multiplyScalar(l)); } }
    }
    crowd.count = k; g.add(crowd); return { g, ax, az };
  });
  const lamps = new T.Group(); world.add(lamps);
  const lamp = new T.MeshBasicMaterial({ color: 0xffffff }), glowT = tex(128, 128, g => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(235,245,255,1)'); r.addColorStop(.2, 'rgba(190,220,255,.4)'); r.addColorStop(1, 'rgba(150,190,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  for (const [x, z] of [[-48, -60], [-16, -62], [16, -62], [48, -60], [-72, -20], [72, -20]]) { const m = new T.Mesh(new T.PlaneGeometry(7, 1.6), lamp); m.position.set(x, 21, z); m.lookAt(0, 0, 0); lamps.add(m); const s = new T.Sprite(new T.SpriteMaterial({ map: glowT, blending: T.AdditiveBlending, depthWrite: false, fog: false })); s.scale.set(26, 20, 1); s.position.copy(m.position); lamps.add(s); }

  // Near-field grass blades; the pattern repeats every metre so the patch can follow the player unnoticed.
  const blade = new T.BufferGeometry(); blade.setAttribute('position', new T.Float32BufferAttribute([-.005, 0, 0, .005, 0, 0, 0, .034, .008], 3)); blade.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); blade.setIndex([0, 1, 2, 0, 2, 1]);
  const R = 7, per = 260, cells: number[][] = []; for (let x = -R; x < R; x++) for (let z = -R; z < R; z++) if (Math.hypot(x + .5, z + .5) < R) cells.push([x, z]);
  const blades = new T.InstancedMesh(blade, new T.MeshLambertMaterial(), cells.length * per), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), pat: number[][] = [];
  for (let i = 0; i < per; i++) pat.push([rnd(), rnd(), rnd() * 6.28, .6 + rnd() * .7, rnd()]);
  let k = 0; for (const [cx, cz] of cells) for (const [x, z, r, s, c] of pat) { m4.compose(new T.Vector3(cx + x, 0, cz + z), q.setFromAxisAngle(up, r), new T.Vector3(1, s, 1)); blades.setMatrixAt(k, m4); blades.setColorAt(k++, col.setRGB(.035 + c * .05, .15 + c * .12, .02 + c * .02)); }
  blades.receiveShadow = true; blades.frustumCulled = false; scene.add(blades);
  /** Keep the stadium around the player: every piece moves by whole repeats along its length, or stays at a fixed distance ahead. */
  const follow = (x: number, z: number) => {
    const snap = (v: number, p: number) => Math.round(v / p) * p;
    ground.position.set(snap(x, 8), 0, snap(z, 8)); lines.position.set(snap(x, PITCH[0]), 0, snap(z, PITCH[1])); lamps.position.set(x, 0, z); blades.position.set(Math.round(x), 0, Math.round(z));
    for (const { g, ax, az } of sides) g.position.set(ax ? ax * 60 + x : snap(x, PERIOD), 0, az ? az * 38 + z : snap(z, PERIOD));
  };
  return { follow };
}

function buildBall() {
  const g = new T.IcosahedronGeometry(BALL_R, 40), p = g.attributes.position, f = (1 + Math.sqrt(5)) / 2, v = new T.Vector3(), c: number[] = [], pent: number[][] = [], hexa: number[][] = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) { pent.push([0, a, b * f], [a, b * f, 0], [b * f, 0, a]); hexa.push([0, a / f, b * f], [a / f, b * f, 0], [b * f, 0, a / f]); for (const d of [-1, 1]) hexa.push([a, b, d]); }
  const nv = (l: number[][]) => l.map(a => new T.Vector3(a[0], a[1], a[2]).normalize()), P5 = nv(pent), P6 = nv(hexa);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); const a = Math.max(...P5.map(x => x.dot(v))), h = P6.map(x => x.dot(v)).sort((x, y) => y - x);
    const s = a > .937 ? .03 : a > .925 || h[0] - h[1] < .012 ? .5 : .95; c.push(s, s, s * 1.02);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  const m = new T.Mesh(g, new T.MeshPhysicalMaterial({ vertexColors: true, roughness: .35, clearcoat: .4 })); m.castShadow = true; return m;
}

function buildDummy() { // free-kick training mannequin
  const g = new T.Group(), s = new T.Shape(); s.moveTo(-.2, .25); s.lineTo(-.25, 1.25); s.quadraticCurveTo(-.27, 1.5, -.1, 1.53); s.absarc(0, 1.68, .13, -2.3, -.84, true); s.quadraticCurveTo(.27, 1.5, .25, 1.25); s.lineTo(.2, .25); s.closePath();
  const body = new T.Mesh(new T.ExtrudeGeometry(s, { depth: .05, bevelSize: .015, bevelThickness: .015, bevelSegments: 3 }), new T.MeshStandardMaterial({ color: 0xf5b301, roughness: .45, transparent: true }));
  const band = new T.Mesh(new T.BoxGeometry(.5, .16, .085), new T.MeshStandardMaterial({ color: 0x14253b, transparent: true })); band.position.set(0, 1.1, .025);
  const post = new T.Mesh(new T.CylinderGeometry(.02, .02, .3), new T.MeshStandardMaterial({ color: 0x333b45, metalness: .8, roughness: .3, transparent: true })); post.position.y = .13;
  const base = new T.Mesh(new T.CylinderGeometry(.22, .24, .04, 32), post.material); base.position.y = .02;
  g.add(body, band, post, base); g.traverse(o => { if (o instanceof T.Mesh) o.castShadow = true; }); return g;
}

export async function initPitch3D(container: HTMLElement) {
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const cv = renderer.domElement; cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:pan-y;cursor:grab';
  const scene = new T.Scene(); scene.background = new T.Color(0x0a1626); scene.fog = new T.Fog(0x0d1c2e, 45, 130);
  scene.environment = new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .32;
  scene.add(new T.HemisphereLight(0xcfe4ff, 0x35502a, .75));
  const sun = new T.DirectionalLight(0xfff3df, 2.7), rim = new T.DirectionalLight(0x9fd0ff, 1.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -3.5, right: 3.5, top: 3.5, bottom: -3.5, near: 1, far: 24 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .02; sun.shadow.radius = 4;
  scene.add(sun, sun.target, rim, rim.target);
  const { follow } = buildWorld(scene), ball = buildBall(), dummy = buildDummy(), player = await createPlayer();
  scene.add(player.root, ball, dummy);

  const ring = new T.Group(), rm = new T.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: .75, depthWrite: false, side: T.DoubleSide });
  const arrow = new T.Shape(); arrow.moveTo(-.13, 0); arrow.lineTo(0, .2); arrow.lineTo(.13, 0); arrow.lineTo(0, .05); const am = new T.Mesh(new T.ShapeGeometry(arrow), rm); am.position.y = -.86; am.rotation.z = Math.PI;
  ring.add(new T.Mesh(new T.RingGeometry(.52, .545, 64), rm), am); ring.rotation.order = 'YXZ'; ring.rotation.x = -Math.PI / 2; scene.add(ring);

  const TN = 70, trail = new T.InstancedMesh(new T.CircleGeometry(.055, 16), new T.MeshBasicMaterial({ transparent: true, opacity: .8, depthWrite: false }), TN), dots: { x: number; z: number; a: number }[] = []; trail.frustumCulled = false; trail.renderOrder = 1; scene.add(trail);

  const an = new Animator(), cam = new T.PerspectiveCamera(30, 2, .1, 260), focus = new T.Vector3(.3, 0, 0), orbit = { az: 0, el: .2, dist: 6.2 }, HOME = { ...orbit };
  const dPos = new T.Vector3(), prevBall = new T.Vector3(an.out[17], BALL_R, an.out[19]), v = new T.Vector3(), m4 = new T.Matrix4(), q = new T.Quaternion(), flatQ = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -Math.PI / 2), col = new T.Color();
  let dA = 0, dSide = 0, last: number | null = null, speed = 1, kickCd = 0, prevSp = 0, onTouch: (() => void) | null = null;

  const ptr = new Map<number, [number, number]>(); let pinch = 0; // drag orbits, wheel or pinch zooms, double click resets
  const zoom = (f: number) => { orbit.dist = Math.min(11, Math.max(3, orbit.dist * f)); };
  cv.addEventListener('pointerdown', e => { ptr.set(e.pointerId, [e.clientX, e.clientY]); cv.setPointerCapture(e.pointerId); pinch = 0; });
  cv.addEventListener('pointermove', e => {
    const p = ptr.get(e.pointerId); if (!p) return;
    if (ptr.size === 1) { orbit.az -= (e.clientX - p[0]) * .008; orbit.el = Math.min(1.35, Math.max(.06, orbit.el + (e.clientY - p[1]) * .006)); }
    p[0] = e.clientX; p[1] = e.clientY;
    if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; }
  });
  for (const n of ['pointerup', 'pointercancel'] as const) cv.addEventListener(n, e => { ptr.delete(e.pointerId); pinch = 0; });
  cv.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.1 : .9); }, { passive: false });
  cv.addEventListener('dblclick', () => Object.assign(orbit, HOME));

  function placeDummy(ahead = 1.85) { const h = an.running ? an.th : an.face, s = Math.sin(h), c = Math.cos(h); dPos.set(an.x + ahead * s + dSide * c, 0, an.z + ahead * c - dSide * s); dummy.rotation.y = h + Math.PI; }
  function step(dt: number) {
    dt *= speed; const was = an.state, o = an.step(dt), sx = Math.trunc(an.x / LOOP[0]) * LOOP[0], sz = Math.trunc(an.z / LOOP[1]) * LOOP[1];
    if (sx || sz) { an.shift(sx, sz); for (const p of [focus, prevBall, dPos]) { p.x -= sx; p.z -= sz; } dots.forEach(d => { d.x -= sx; d.z -= sz; }); }
    if (was !== 'skill' && an.state === 'skill' && an.run) { placeDummy(1.75 + an.run.carry(MOVES[an.id].dur * .5)[0]); dA = Math.max(dA, .3); }
    if (was === 'run' && an.state === 'idle') {
      dA = 0;
    }
    if (an.state === 'idle' && an.t > .25 && dA === 0 && !an.running) placeDummy();
    dA = an.state === 'run' || (an.running && an.state === 'idle') ? Math.max(0, dA - dt * 1.6) : an.state === 'idle' && an.t <= .25 ? dA : Math.min(1, dA + dt * 3);
    dummy.position.copy(dPos); dummy.visible = dA > .01; dummy.traverse(m => { if (m instanceof T.Mesh) { m.material.opacity = dA; m.castShadow = dA > .5; } });
    player.pose(o, dt, an.mocap);

    ball.position.set(o[17], Math.max(BALL_R, o[18]), o[19]); v.subVectors(ball.position, prevBall); const d = v.length(), sp = dt > 0 ? d / dt : 0;
    if (d > 1e-5 && d < 1) { q.setFromAxisAngle(new T.Vector3(v.z, 0, -v.x).normalize(), d / BALL_R); ball.quaternion.premultiply(q); }
    prevBall.copy(ball.position);
    kickCd -= dt; if (an.state === 'skill' && onTouch && kickCd <= 0 && sp > prevSp + .5) { onTouch(); kickCd = .16; } prevSp = sp;

    if (an.state === 'skill' && (!dots.length || Math.hypot(dots[0].x - o[17], dots[0].z - o[19]) > .045)) { dots.unshift({ x: o[17], z: o[19], a: 1 }); dots.length = Math.min(TN, dots.length); }
    for (let i = dots.length - 1; i >= 0; i--) if ((dots[i].a -= dt * .5) <= 0) dots.splice(i, 1);
    trail.count = dots.length; dots.forEach((p, i) => { trail.setMatrixAt(i, m4.compose(v.set(p.x, .038 + i * 1e-5, p.z), flatQ, new T.Vector3().setScalar(.35 + .65 * p.a))); trail.setColorAt(i, col.setHSL(.47 - .07 * p.a, .95, .5)); });
    trail.instanceMatrix.needsUpdate = true; if (trail.instanceColor) trail.instanceColor.needsUpdate = true;

    ring.position.set(o[0], .04, o[2]); ring.rotation.y = an.face; rm.opacity += ((an.state === 'idle' ? .75 : .12) - rm.opacity) * Math.min(1, dt * 8);
    const k = 1 - Math.exp(-dt * 9); focus.x += (o[0] * .6 + o[17] * .4 - focus.x) * k; focus.z += (o[2] * .6 + o[19] * .4 - focus.z) * k;
    follow(o[0], o[2]);
    sun.target.position.set(o[0], .8, o[2]); sun.position.set(o[0] - 4, 9, o[2] + 6); rim.target.position.copy(sun.target.position); rim.position.set(o[0] + 5, 5, o[2] - 7);
  }
  let framed = '';
  function draw() {
    const w = container.clientWidth, h = container.clientHeight; if (!w || !h) return;
    const s = renderer.getSize(new T.Vector2()); if (s.x !== w || s.y !== h) renderer.setSize(w, h, false);
    const [top, bottom] = view.inset, key = [w, h, top, bottom].join();
    if (key !== framed) { framed = key; cam.aspect = w / h; cam.setViewOffset(w, h, 0, (bottom - top) / 2, w, h); }
    const { az, el, dist } = orbit, D = dist * Math.max(h / Math.max(h * .3, h - top - bottom), (w < h ? .92 : 1.25) / cam.aspect);
    cam.position.set(focus.x + Math.sin(az) * Math.cos(el) * D, .85 + Math.sin(el) * D, focus.z + Math.cos(az) * Math.cos(el) * D); cam.lookAt(focus.x, .85, focus.z);
    renderer.render(scene, cam);
  }
  placeDummy(); container.prepend(cv);
  await renderer.compileAsync(scene, cam); step(0); draw(); // compile shaders while the loading message is still up
  return {
    play(id: MoveId, sign: 1 | -1) { if (an.running && an.state === 'run') { an.play(id, sign); prevSp = 0; return; } if (an.state !== 'idle' || an.t > .3) placeDummy(); dA = Math.max(dA, .6); an.play(id, sign); prevSp = 0; if (dPos.distanceTo(v.set(an.x, 0, an.z)) > 2.6) placeDummy(); },
    face(a: number) { an.turn(Math.PI / 2 - a); if (an.state === 'idle') dA = 0; },
    select(id: MoveId) { dSide = CENTER_SIDE[id] || 0; if (an.state === 'idle') dA = 0; },
    setSpeed(s: number) { speed = s; }, setRunning(on: boolean) { an.running = on; an.pending = null; if (on) dA = 0; }, setOnTouch(f: () => void) { onTouch = f; }, orbit, an, step, draw,
    render(now: number) { const dt = last === null ? 0 : Math.min(.05, (now - last) / 1000); last = now; step(dt); draw(); },
  };
}
export type Pitch3D = Awaited<ReturnType<typeof initPitch3D>>;
