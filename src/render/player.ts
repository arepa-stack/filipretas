import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;
interface Ring { c: T.Vector3; a: number; b: number; w: number[][]; pow?: number; fold?: number }
export interface Player { root: T.Group; pose(o: number[], dt: number): void }

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Y = V(0, 1, 0), Z = V(0, 0, 1);
const SKIN = 0xcf9c86;

function canvasTex(w: number, h: number, draw: Draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!, w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.wrapS = T.RepeatWrapping; return t;
}

// Lofted, skinned tube. rings: {c:center, a:half-width, b:half-depth, w:[[boneIndex,weight]...]}; u=0 at the back.
function loft(rings: Ring[], axis: T.Vector3, mat: T.Material, { seg = 40, pow = 2, fold = 0 } = {}) {
  const pos: number[] = [], uv: number[] = [], si: number[] = [], sw: number[] = [], idx: number[] = [], n = rings.length;
  const side = V(1, 0, 0).addScaledVector(axis, -axis.x).normalize(), front = V().crossVectors(side, axis).normalize();
  if (front.z < 0) front.negate();
  rings.forEach((r, i) => {
    for (let j = 0; j <= seg; j++) {
      const a = j / seg * Math.PI * 2 + Math.PI, s = Math.sin(a), c = Math.cos(a), e = 2 / (r.pow || pow);
      const wob = 1 + fold * (r.fold ?? 1) * (Math.sin(a * 5 + i * .55) * .6 + Math.sin(a * 9 - i * .8) * .4);
      const p = r.c.clone().addScaledVector(side, Math.sign(s) * Math.abs(s) ** e * r.a * wob).addScaledVector(front, Math.sign(c) * Math.abs(c) ** e * r.b * wob);
      pos.push(p.x, p.y, p.z); uv.push(j / seg, i / (n - 1));
      for (let k = 0; k < 4; k++) { const w = r.w[k] || [0, 0]; si.push(w[0]); sw.push(w[1]); }
      if (i && j) { const q = i * (seg + 1) + j; idx.push(q - 1, q, q - seg - 2, q, q - seg - 1, q - seg - 2); }
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(sw, 4));
  g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal; // weld the u seam
  for (let i = 0; i < n; i++) { const a = i * (seg + 1), b = a + seg, v = V(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); }
  return new T.SkinnedMesh(g, mat);
}

const sm = (x: number, a: number, b: number) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

export async function createPlayer(): Promise<Player> {
  const gltf = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/player.glb`);
  const root = gltf.scene; root.updateMatrixWorld(true);
  const by: Record<string, T.Object3D> = {}; root.traverse(o => { by[o.name] = o; });
  let found: T.SkinnedMesh | undefined; root.traverse(o => { if (o instanceof T.SkinnedMesh && o.material.name === 'Wolf3D_Skin') found = o; });
  const head = found!;
  const skel = head.skeleton, ix = Object.fromEntries(skel.bones.map((b, i) => [b.name, i]));
  const restP: Record<string, T.Vector3> = {}, restQ: Record<string, T.Quaternion> = {};
  skel.bones.forEach((b, i) => { const m = skel.boneInverses[i].clone().invert().premultiply(head.bindMatrix.clone().invert()).premultiply(head.matrixWorld); const p = V(), q = new T.Quaternion(); m.decompose(p, q, V()); restP[b.name] = p; restQ[b.name] = q; });
  const P = restP;

  root.traverse(o => {
    if (!(o instanceof T.Mesh)) return; const bind = o instanceof T.SkinnedMesh ? o.bindMatrix : new T.Matrix4(); o.castShadow = true; o.frustumCulled = false; const n = o.material.name;
    if (/Outfit_Top|Outfit_Bottom|Headwear|Beard/.test(n)) o.visible = false;
    if (/Footwear/.test(n)) { const p = o.geometry.attributes.position, w = V(), c: number[] = [], up = new T.Color(0xff3d1f), sole = new T.Color(0xf4f6f8);
      for (let i = 0; i < p.count; i++) { w.fromBufferAttribute(p, i).applyMatrix4(bind).applyMatrix4(o.matrixWorld); (w.y < .022 ? sole : up).toArray(c, i * 3); }
      o.geometry.setAttribute('color', new T.Float32BufferAttribute(c, 3)); o.material = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: .35, clearcoat: .6 });
    }
    if (/Body/.test(n)) { // keep the hands, drop the ankles hidden by the socks
      const g = o.geometry, p = g.attributes.position, id = g.index.array, keep = [], w = V(); for (let i = 0; i < id.length; i += 3) if (w.fromBufferAttribute(p, id[i]).applyMatrix4(bind).applyMatrix4(o.matrixWorld).y > .5) keep.push(id[i], id[i + 1], id[i + 2]); g.setIndex(keep);
    }
    if (/Skin|Body/.test(n)) { o.material.roughness = .62; o.material.metalness = 0; }
  });

  const cloth = (o: T.MeshStandardMaterialParameters) => new T.MeshStandardMaterial({ roughness: .82, metalness: 0, side: T.DoubleSide, ...o });
  const skin = new T.MeshStandardMaterial({ color: SKIN, roughness: .58 });
  const jersey = canvasTex(1024, 1024, (g, w, h) => { // canvas top = collar (v=1), u=.5 is the chest
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0fbf87'); gr.addColorStop(1, '#078a63'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(4,60,48,.38)'; for (let i = 0; i < 16; i++) g.fillRect(i * w / 16, 0, w / 32, h);
    g.fillStyle = '#f4fbf8'; g.fillRect(0, h * .965, w, h * .035);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
    const num = (x: number, y: number, s: number) => { g.save(); g.translate(x, y); g.scale(.62, 1); g.font = `900 ${s}px Arial Black, Arial, sans-serif`; g.lineWidth = s * .06; g.strokeStyle = '#06352a'; g.strokeText('10', 0, 0); g.fillText('10', 0, 0); g.restore(); };
    num(0, h * .47, 330); num(w, h * .47, 330); num(w * .5, h * .5, 130);
    g.fillStyle = '#f7c948'; g.beginPath(); const cx = w * .59, cy = h * .33; g.moveTo(cx - 22, cy - 26); g.lineTo(cx + 22, cy - 26); g.lineTo(cx + 22, cy + 6); g.lineTo(cx, cy + 32); g.lineTo(cx - 22, cy + 6); g.fill();
  });
  const sleeveTex = canvasTex(64, 128, (g, w, h) => { g.fillStyle = '#0aa676'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4fbf8'; g.fillRect(0, h * .9, w, h * .1); });
  const shortTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#f2f5f7'; g.fillRect(0, 0, w, h); g.fillStyle = '#0aa676'; g.fillRect(0, h * .94, w, h * .06); });
  const sockTex = canvasTex(64, 256, (g, w, h) => { g.fillStyle = '#0a9c70'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4fbf8'; g.fillRect(0, h * .04, w, h * .05); g.fillRect(0, h * .13, w, h * .05); });

  const add = (m: T.SkinnedMesh) => { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; root.add(m); m.bind(skel, new T.Matrix4()); m.normalizeSkinWeights();  };
  const spine = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck'], sy = spine.map(b => P[b].y + .03);
  const spineW = (y: number) => { let i = 0; while (i < 3 && y > sy[i + 1]) i++; const k = sm(y, sy[i], sy[i + 1]); return [[ix[spine[i]], 1 - k], [ix[spine[i + 1]], k]]; };
  const interp = (tab: number[][], x: number) => { let i = 0; while (i < tab.length - 2 && x > tab[i + 1][0]) i++; const a = tab[i], b = tab[i + 1], k = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0]))); return a.slice(1).map((v, c) => v + (b[c + 1] - v) * k); };

  // Shirt: [y, half width, half depth, z]
  const torso = [[.89, .196, .160, .002], [1.0, .186, .146, .006], [1.1, .168, .128, .01], [1.2, .166, .124, .01], [1.3, .180, .130, .004], [1.38, .188, .128, -.006], [1.44, .176, .116, -.014], [1.485, .140, .098, -.02], [1.515, .098, .082, -.022], [1.54, .072, .070, -.02]];
  const tr: Ring[] = []; for (let i = 0; i <= 44; i++) { const y = .89 + .65 * i / 44, [a, b, z] = interp(torso, y); tr.push({ c: V(0, y, z), a, b, pow: 2.35, fold: 1 - sm(y, 1.15, 1.4), w: spineW(y) }); }
  add(loft(tr, Y, cloth({ map: jersey }), { seg: 72, fold: .022 }));
  add(loft([0, 1, 2, 3].map(i => ({ c: V(0, 1.528 + i * .008, -.02), a: .076 - i * .002, b: .073 - i * .002, w: [[ix.Spine2, .5], [ix.Neck, .5]] })), Y, cloth({ color: 0xf4fbf8 })));

  // Shorts: pelvis plus two flared legs
  const pr: Ring[] = []; for (let i = 0; i <= 12; i++) { const y = .85 + .13 * i / 12, k = i / 12; pr.push({ c: V(0, y, .004), a: .172 - .012 * k, b: .124 - .012 * k, pow: 2.4, w: [[ix.Hips, 1]] }); }
  const shorts = cloth({ map: shortTex }); add(loft(pr, Y, cloth({ color: 0xf2f5f7 }), { fold: .01 }));
  for (const s of ['Left', 'Right']) {
    const sg = s === 'Left' ? 1 : -1, H = P[s + 'UpLeg'], K = P[s + 'Leg'], A = P[s + 'Foot'], hip = ix[s + 'UpLeg'], knee = ix[s + 'Leg'];
    const on = (a: T.Vector3, b: T.Vector3, k: number) => a.clone().lerp(b, k);
    const sr: Ring[] = []; for (let i = 0; i <= 18; i++) { const k = 1 - i / 18, y = H.y - .07 - .27 * k, c = on(H, K, (H.y - y) / (H.y - K.y)); c.x -= sg * .008 * (1 - k); c.z += .008; const w = sm(k, .02, .42); sr.push({ c, a: .086 + .022 * k, b: .102 + .018 * k, w: [[hip, .25 + .75 * w], [ix.Hips, .75 - .75 * w]] }); }
    add(loft(sr, Y, shorts, { fold: .028 }));
    // Thigh -> knee -> shin, one skin tube: [distance 0..2, half width, half depth, z offset]
    const legT = [[.35, .082, .088, .004], [.6, .072, .077, .006], [.85, .057, .061, .006], [1, .053, .058, .008], [1.12, .050, .054, .0], [1.4, .053, .060, -.012]];
    const lr: Ring[] = []; for (let i = 0; i <= 34; i++) { const d = 1.4 - 1.05 * i / 34, [a, b, z] = interp(legT, d), c = d < 1 ? on(H, K, d) : on(K, A, d - 1); c.z += z; const w = sm(d, .88, 1.12); lr.push({ c, a, b, w: [[hip, 1 - w], [knee, w]] }); }
    add(loft(lr, Y, skin));
    const sockT = [[.14, .053, .058, .0], [.32, .058, .066, -.012], [.5, .053, .060, -.012], [.75, .041, .047, -.004], [.95, .042, .050, .0], [1.08, .044, .058, .002]];
    const kr: Ring[] = []; for (let i = 0; i <= 26; i++) { const d = 1.08 - .94 * i / 26, [a, b, z] = interp(sockT, d), c = K.clone().addScaledVector(A.clone().sub(K), d); c.z += z; const w = sm(d, .86, 1.04); kr.push({ c, a: a + .003, b: b + .003, w: [[knee, 1 - w], [ix[s + 'Foot'], w]] }); }
    add(loft(kr, Y, cloth({ map: sockTex, roughness: .95 })));

    // Arms
    const S = P[s + 'Arm'], E = P[s + 'ForeArm'], W = P[s + 'Hand'], arm = ix[s + 'Arm'], fore = ix[s + 'ForeArm'], sh = ix[s + 'Shoulder'];
    const ax = S.clone().sub(W).normalize();
    const armT = [[.3, .046, .049], [.55, .045, .049], [.85, .038, .041], [1, .037, .040], [1.25, .040, .041], [1.6, .032, .033], [1.95, .026, .030], [2.12, .028, .033], [2.3, .024, .034]];
    const ar: Ring[] = []; for (let i = 0; i <= 36; i++) { const d = 2.3 - 2 * i / 36, [a, b] = interp(armT, d), c = d < 1 ? on(S, E, d) : E.clone().addScaledVector(W.clone().sub(E), d - 1), w = sm(d, .86, 1.14), hw = sm(d, 1.9, 2.02) * .6; ar.push({ c, a, b, w: [[arm, 1 - w], [fore, w * (1 - hw)], [ix[s + 'Hand'], hw]] }); }
    add(loft(ar, ax, skin));
    const slT = [[-.38, .045, .06], [-.18, .068, .08], [0, .078, .086], [.3, .070, .076], [.62, .072, .077]];
    const sl: Ring[] = []; for (let i = 0; i <= 20; i++) { const d = .62 - i / 20, [a, b] = interp(slT, d), c = S.clone().addScaledVector(E.clone().sub(S), d); if (d < 0) { c.x += sg * d * .1; c.y += d * .16; } const w = sm(d, -.25, .18); sl.push({ c, a, b, w: [[arm, w], [sh, (1 - w) * .5], [ix.Spine2, (1 - w) * .5]] }); }
    add(loft(sl, ax, cloth({ map: sleeveTex }), { fold: .022 }));
  }

  // Hair: the scalp part of the head mesh, pushed outward.
  const hg = head.geometry.clone(), hp = hg.attributes.position, hn = hg.attributes.normal, lift = new Float32Array(hp.count);
  const toW = head.bindMatrix.clone().premultiply(head.matrixWorld), v = V(), nn = V(), inv = toW.clone().invert(), sc = V().setFromMatrixScale(inv).x;
  const line = (z: number) => 1.665 + .115 * sm(z, -.015, .085);
  for (let i = 0; i < hp.count; i++) { v.fromBufferAttribute(hp, i).applyMatrix4(toW); nn.fromBufferAttribute(hn, i); lift[i] = v.y - line(v.z); const k = sm(lift[i], 0, .07); v.fromBufferAttribute(hp, i).addScaledVector(nn, (.002 + .017 * k) * sc); hp.setXYZ(i, v.x, v.y, v.z); }
  hg.setAttribute('lift', new T.BufferAttribute(lift, 1));
  const hm = new T.MeshStandardMaterial({ color: 0x1d120c, roughness: .72 });
  hm.onBeforeCompile = s => {
    s.vertexShader = 'attribute float lift; varying float vL; varying vec3 vR;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=lift; vR=position;');
    s.fragmentShader = 'varying float vL; varying vec3 vR;\nfloat hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}\n' + s.fragmentShader
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nfloat st=hh(floor(vec2(atan(vR.x,vR.z)*260.,vR.y*170.))); if(vL<st*.014) discard;`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=.65+.9*st;');
  };
  const hair = new T.SkinnedMesh(hg, hm); hair.frustumCulled = false; hair.castShadow = true; head.parent!.add(hair); hair.position.copy(head.position); hair.quaternion.copy(head.quaternion); hair.scale.copy(head.scale); hair.bind(skel, head.bindMatrix);

  // ---- Pose solver -------------------------------------------------------
  const wq: Record<string, T.Quaternion> = {}, Q = () => new T.Quaternion(), e = new T.Euler(), hipsParentInv = by.Hips.parent!.matrixWorld.clone().invert(), hipsParentQ = by.Hips.parent!.getWorldQuaternion(Q());
  const rot = (y: number, x: number, z: number) => Q().setFromEuler(e.set(x, y, z, 'YXZ'));
  const setW = (name: string, q: T.Quaternion) => { const b = by[name], pq = wq[b.parent!.name] || hipsParentQ; b.quaternion.copy(pq).invert().multiply(q); wq[name] = q; };
  const delta = (name: string, d: T.Quaternion) => setW(name, d.clone().multiply(restQ[name]));
  const m4 = new T.Matrix4(), basis = (d: T.Vector3, pole: T.Vector3) => { const x = V().crossVectors(pole, d).normalize(); return Q().setFromRotationMatrix(m4.makeBasis(x, d, V().crossVectors(x, d))); };
  const limb = (a: string, b: string) => { const d = P[b].clone().sub(P[a]).normalize(); return basis(d, Z).invert(); };
  const L0: Record<string, T.Quaternion> = {}; for (const s of ['Left', 'Right']) { L0[s + 'UpLeg'] = limb(s + 'UpLeg', s + 'Leg'); L0[s + 'Leg'] = limb(s + 'Leg', s + 'Foot'); L0[s + 'Arm'] = limb(s + 'Arm', s + 'ForeArm'); L0[s + 'ForeArm'] = limb(s + 'ForeArm', s + 'Hand'); }
  const aim = (name: string, d: T.Vector3, pole: T.Vector3) => delta(name, basis(d, pole).multiply(L0[name]));
  const l1 = P.LeftUpLeg.distanceTo(P.LeftLeg), l2 = P.LeftLeg.distanceTo(P.LeftFoot);
  const spring = { L: 0, R: 0, tw: 0, look: null as number | null };

  function pose(o: number[], dt: number) {
    const [hx, hy, hz, th, pit, rol, arms] = o, k = 1 - Math.exp(-dt * 13);
    by.Hips.position.set(hx, hy, hz).applyMatrix4(hipsParentInv);
    const f = (i: number) => (o[i] - hx) * Math.sin(th) + (o[i + 2] - hz) * Math.cos(th), fl = f(7), fr = f(12);
    spring.tw += ((fl - fr) * .55 - spring.tw) * k; spring.L += (fr - spring.L) * k; spring.R += (fl - spring.R) * k;
    const pelvis = rot(th, pit * .45, rol * .7); delta('Hips', pelvis);
    // shoulders counter-rotate against the legs and stay more upright than the hips lean
    const sp = (i: number) => rot(th + spring.tw * i / 3, pit * (.45 + .55 * i / 3), rol * (.7 - .55 * i / 3));
    delta('Spine', sp(1)); delta('Spine1', sp(2)); const chest = sp(3); delta('Spine2', chest);
    const bx = o[17] - hx, bz = o[19] - hz; let look = Math.atan2(bx, bz) - th; look = Math.atan2(Math.sin(look), Math.cos(look)); look = Math.max(-.6, Math.min(.6, look)) * .6;
    spring.look = spring.look === null ? look : spring.look + (look - spring.look) * k * .6;
    delta('Neck', rot(th + spring.look * .5, pit * .6 + .08, 0)); delta('Head', rot(th + spring.look, .2, 0));
    for (const [s, sg, i, sw] of [['Left', 1, 7, spring.L], ['Right', -1, 12, spring.R]] as [string, number, number, number][]) {
      const H = P[s + 'UpLeg'].clone().sub(P.Hips).applyQuaternion(pelvis).add(V(hx, hy, hz)), A = V(o[i], o[i + 1], o[i + 2]);
      const d = A.clone().sub(H), len = Math.min(d.length(), (l1 + l2) * .998); d.normalize();
      const yaw = o[i + 3], mid = th + Math.atan2(Math.sin(yaw - th), Math.cos(yaw - th)) * .5;
      const pole = V(Math.sin(mid) + sg * .12 * Math.cos(th), 0, Math.cos(mid) - sg * .12 * Math.sin(th)).addScaledVector(Y, .35);
      const ca = (l1 * l1 + len * len - l2 * l2) / (2 * l1 * len), pp = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
      const knee = d.clone().multiplyScalar(ca).addScaledVector(pp, Math.sqrt(Math.max(0, 1 - ca * ca))), shin = d.clone().multiplyScalar(len).addScaledVector(knee, -l1).normalize();
      aim(s + 'UpLeg', knee, pp); aim(s + 'Leg', shin, pp);
      delta(s + 'Foot', rot(yaw, o[i + 4], 0));
      const down = Math.max(0, o[i + 4]), ground = 1 - sm(o[i + 1] - .126 - .13 * Math.sin(down), .02, .1);
      delta(s + 'ToeBase', rot(yaw, o[i + 4] - down * ground, 0));

      delta(s + 'Shoulder', chest);
      const swing = Math.max(-.6, Math.min(.75, sw * 1.35)), out = .22 + arms * .75;
      const ud = V(sg * out, -1, swing).normalize().applyQuaternion(chest), bend = .75 + arms * .35 + Math.max(0, swing) * .7;
      const fwd = V(-sg * .25, 0, 1).applyQuaternion(chest), fp = fwd.clone().addScaledVector(ud, -fwd.dot(ud)).normalize();
      const fd = ud.clone().multiplyScalar(Math.cos(bend)).addScaledVector(fp, Math.sin(bend));
      aim(s + 'Arm', ud, fp); aim(s + 'ForeArm', fd, fp); setW(s + 'Hand', wq[s + 'ForeArm'].clone().multiply(restQ[s + 'ForeArm'].clone().invert()).multiply(restQ[s + 'Hand']));
    }
  }
  // relaxed fingers
  skel.bones.forEach(b => { const m = /^(Left|Right)Hand(Index|Middle|Ring|Pinky)[123]$/.exec(b.name); if (m) b.rotateX(.32); });
  return { root, pose };
}
