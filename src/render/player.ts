import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ANKLE } from '../systems/animator.ts';
import { BONE, boneDelta, type MocapState } from '../systems/mocap.ts';

export interface Player { root: T.Group; pose(o: number[], dt: number, mocap: MocapState): void }

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Y = V(0, 1, 0), Z = V(0, 0, 1);
const sm = (x: number, a: number, b: number) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

/** Jersey print. The model's UVs are a flat front (left half) and back (right half) projection at 1 px = 1 mm. */
function jerseyTexture() {
  const c = document.createElement('canvas'); c.width = 1800; c.height = 800; const g = c.getContext('2d')!;
  const at = (x: number, height: number, back = false): [number, number] => [back ? 1350 - x * 1000 : 450 + x * 1000, (1.6 - height) * 1000];
  g.fillStyle = '#0aa873'; g.fillRect(0, 0, 1800, 800);
  g.fillStyle = 'rgba(3,62,48,.34)'; for (let x = -450; x < 1350 + 900; x += 60) g.fillRect(x, 0, 30, 800);
  const text = (s: string, [x, y]: [number, number], size: number, squeeze = .78) => {
    g.save(); g.translate(x, y); g.scale(squeeze, 1); g.font = `900 ${size}px "Arial Black", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = size * .07; g.strokeStyle = '#04382c'; g.strokeText(s, 0, 0); g.fillStyle = '#fff'; g.fillText(s, 0, 0); g.restore();
  };
  text('10', at(0, 1.22, true), 270); text('10', at(0, 1.22), 95);
  const [x, y] = at(.085, 1.345); g.fillStyle = '#f7c948'; g.beginPath(); g.moveTo(x - 24, y - 28); g.lineTo(x + 24, y - 28); g.lineTo(x + 24, y + 6); g.lineTo(x, y + 34); g.lineTo(x - 24, y + 6); g.fill();
  const t = new T.CanvasTexture(c); t.flipY = false; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}

export async function createPlayer(): Promise<Player> {
  const gltf = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/player.glb`);
  const root = gltf.scene; root.updateMatrixWorld(true);
  const by: Record<string, T.Object3D> = {}, P: Record<string, T.Vector3> = {}, restQ: Record<string, T.Quaternion> = {}, bones: T.Bone[] = [];
  let soleY = 0;
  root.traverse(o => {
    if (o instanceof T.Bone) {
      o.name = o.name.replace(/^mixamorig:?/, ''); by[o.name] = o; bones.push(o); // Mixamo clips use the same skeleton
      P[o.name] = o.getWorldPosition(V()); restQ[o.name] = o.getWorldQuaternion(new T.Quaternion());
    } else if (o instanceof T.Mesh) {
      o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
      const m = o.material as T.MeshStandardMaterial, n = m.name; m.metalness = 0; m.transparent = false; m.depthWrite = true; // skin and hair export as blended
      if (n === 'kit_shoes') { o.geometry.computeBoundingBox(); soleY = o.geometry.boundingBox!.min.y; }
      if (n === 'kit_shirt') { m.color.set(0xffffff); m.map = jerseyTexture(); m.side = T.DoubleSide; }
      if (n === 'kit_shorts') m.side = T.DoubleSide;
      if (/^hair/.test(o.name)) { m.alphaTest = .35; m.side = T.DoubleSide; m.roughness = .65; }
      if (/^(brows|lashes)/.test(o.name)) { m.alphaTest = 0; m.transparent = true; m.depthWrite = false; o.castShadow = false; }
      if (/^eyes/.test(o.name)) { m.alphaTest = .5; m.roughness = .12; } // drops the clear cornea shell in front of the iris
      if (/^body/.test(o.name)) m.roughness = .55;
    }
  });
  const drop = P.LeftFoot.y - soleY - ANKLE; // choreography assumes soles on the ground with the ankle at ANKLE

  // ---- Pose solver -------------------------------------------------------
  const wq: Record<string, T.Quaternion> = {}, Q = () => new T.Quaternion(), e = new T.Euler(), hipsParentInv = by.Hips.parent!.matrixWorld.clone().invert(), hipsParentQ = by.Hips.parent!.getWorldQuaternion(Q());
  const rot = (y: number, x: number, z: number) => Q().setFromEuler(e.set(x, y, z, 'YXZ'));
  let mo: MocapState, heading = Q(), lean = [0, 0, 0, 0];
  const FEINT: Record<string, number> = { Hips: .55, Spine: .75, Spine1: .95, Spine2: 1.15, Neck: .7, Head: .35 };
  // Captured motion takes over the torso, head and arms; legs always go through IK so feet and ball stay exact.
  const captured = (name: string, q: T.Quaternion) => {
    if (!(name in BONE) || /Leg|Foot|Toe/.test(name)) return q;
    // body feints lean the whole upper body, growing from the hips to the shoulders; the arms open up to balance
    const [pitch, roll, open, lift] = lean, k = (FEINT[name] ?? 1) * mo.skillW, side = name.startsWith('Left') ? 1 : -1;
    const tilt = heading.clone().multiply(rot(0, pitch * k, roll * k)); if (/Arm|Hand/.test(name)) tilt.multiply(rot(0, -Math.max(0, side * lift) * 1.15, 0)).multiply(rot(0, 0, side * (open + Math.max(0, side * roll) * .9) * mo.skillW));
    for (const c of ['idle', 'dribble'] as const) { const w = mo[`${c}W`]; if (w > .002) q.slerp(Q().set(...boneDelta(c, name, mo[c])).premultiply(tilt).multiply(restQ[name]), w); }
    return q;
  };
  const setW = (name: string, q: T.Quaternion) => { q = captured(name, q.clone()); const b = by[name], pq = wq[b.parent!.name] || hipsParentQ; b.quaternion.copy(pq).invert().multiply(q); wq[name] = q; };
  const delta = (name: string, d: T.Quaternion) => setW(name, d.clone().multiply(restQ[name]));
  const m4 = new T.Matrix4(), basis = (d: T.Vector3, pole: T.Vector3) => { const x = V().crossVectors(pole, d).normalize(); return Q().setFromRotationMatrix(m4.makeBasis(x, d, V().crossVectors(x, d))); };
  const limb = (a: string, b: string) => { const d = P[b].clone().sub(P[a]).normalize(); return basis(d, Z).invert(); };
  const L0: Record<string, T.Quaternion> = {}; for (const s of ['Left', 'Right']) { L0[s + 'UpLeg'] = limb(s + 'UpLeg', s + 'Leg'); L0[s + 'Leg'] = limb(s + 'Leg', s + 'Foot'); L0[s + 'Arm'] = limb(s + 'Arm', s + 'ForeArm'); L0[s + 'ForeArm'] = limb(s + 'ForeArm', s + 'Hand'); }
  const aim = (name: string, d: T.Vector3, pole: T.Vector3) => delta(name, basis(d, pole).multiply(L0[name]));
  const l1 = P.LeftUpLeg.distanceTo(P.LeftLeg), l2 = P.LeftLeg.distanceTo(P.LeftFoot);
  const spring = { L: 0, R: 0, tw: 0, look: null as number | null };

  function pose(o: number[], dt: number, mocap: MocapState) {
    mo = mocap; heading = rot(o[20], 0, 0); lean = [o[4] - .22, o[5], o[6] * .3, o[21]];
    const [hx, hy, hz, th, pit, rol, arms] = o, k = 1 - Math.exp(-dt * 13);
    by.Hips.position.set(hx, hy + drop, hz).applyMatrix4(hipsParentInv);
    const f = (i: number) => (o[i] - hx) * Math.sin(th) + (o[i + 2] - hz) * Math.cos(th), fl = f(7), fr = f(12);
    spring.tw += ((fl - fr) * .55 - spring.tw) * k; spring.L += (fr - spring.L) * k; spring.R += (fl - spring.R) * k;
    delta('Hips', rot(th, pit * .45, rol * .7)); const pelvis = wq.Hips.clone().multiply(restQ.Hips.clone().invert());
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
  bones.forEach(b => { const m = /^(Left|Right)Hand(Index|Middle|Ring|Pinky)[123]$/.exec(b.name); if (m) b.rotateX(.32); });
  return { root, pose };
}
