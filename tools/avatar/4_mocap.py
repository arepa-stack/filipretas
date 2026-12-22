# blender -b kit.blend -P 4_mocap.py -- <mixamo dir> <out.json>
# Retargets Mixamo clips to the avatar as world-space rotation deltas from its rest pose (glTF axes).
import bpy, sys, os, json, base64, numpy as np
from mathutils import Quaternion, Vector
src,out=sys.argv[sys.argv.index('--')+1:][:2]
CLIPS={'idle':'pack/offensive idle.fbx','dribble':'Dribble.fbx'}
BONES=['Hips','Spine','Spine1','Spine2','Neck','Head']+[s+b for s in('Left','Right') for b in('Shoulder','Arm','ForeArm','Hand','UpLeg','Leg','Foot','ToeBase')]
CHILD={'Arm':'ForeArm','ForeArm':'Hand','UpLeg':'Leg','Leg':'Foot'}
mine=next(o for o in bpy.data.objects if o.type=='ARMATURE')
def rest(rig):
    mw=rig.matrix_world; g={b.name.split(':')[-1]:b for b in rig.data.bones}
    return {n:(mw@g[n].matrix_local).to_quaternion() for n in BONES},{n:mw@g[n].head_local for n in BONES}
def direction(p,n):
    k=next((k for k in ('ForeArm','UpLeg','Arm','Leg') if n.endswith(k)),None)
    return (p[n[:-len(k)]+CHILD[k]]-p[n]).normalized() if k else None
_,mp=rest(mine); leg=lambda p:(p['LeftUpLeg']-p['LeftLeg']).length+(p['LeftLeg']-p['LeftFoot']).length
yup=lambda q:(q.x,q.z,-q.y,q.w)
res={'bones':BONES,'clips':{}}; sc=bpy.context.scene
for name,f in CLIPS.items():
    old=set(bpy.data.objects); sc.render.fps=30; bpy.ops.import_scene.fbx(filepath=os.path.join(src,f)); rig=next(o for o in set(bpy.data.objects)-old if o.type=='ARMATURE')
    rq,rp=rest(rig); k=leg(mp)/leg(rp); align={}
    for n in BONES:
        d,s=direction(mp,n),direction(rp,n); align[n]=d.rotation_difference(s) if d else Quaternion()
    for s in('Left','Right'): align[s+'Hand']=align[s+'ForeArm']
    a,b=map(int,rig.animation_data.action.frame_range); pb={x.name.split(':')[-1]:x for x in rig.pose.bones}; Q=[];H=[];F=[]
    for fr in range(a,b+1):
        sc.frame_set(fr); mw=rig.matrix_world; Q.append([yup((mw@pb[n].matrix).to_quaternion()@rq[n].inverted()@align[n]) for n in BONES])
        w=[mw@pb[n].matrix.translation for n in('Hips','LeftFoot','RightFoot')]; H.append(w[0].copy()); F.append([w[1].copy(),w[2].copy()])
    n=len(Q); t=(H[-1]-H[0]); dur=(n-1)/30; H0=H[0].copy(); base=[H0+t*(i/(n-1)) for i in range(n)]; az=rp['LeftFoot'].z
    mean=sum(((h-b0) for h,b0 in zip(H,base)),Vector())/n
    hip=[[(h-b0-mean).x*k,(h.z-az)*k,-(h-b0-mean).y*k] for h,b0 in zip(H,base)]
    feet=[[c for p in fs for c in((p-b0-mean).x*k,(p.z-az)*k,-(p-b0-mean).y*k)] for fs,b0 in zip(F,base)]
    q=np.array(Q); err=np.degrees(2*np.arccos(np.clip(np.abs((q[0]*q[-1]).sum(-1)),0,1))).max()
    b64=lambda x,s,t:base64.b64encode((np.array(x)*s).round().astype(t).tobytes()).decode()
    res['clips'][name]={'frames':n,'dur':dur,'speed':t.length*k/dur if t.length>.3 else 0,'q':b64(q,32767,'<i2'),'hips':b64(hip,10000,'<i2'),'feet':b64(feet,10000,'<i2')}
    print('CLIP',name,n,'speed',round(t.length*k/dur,2),'scale',round(k,3),'loop err deg',round(float(err),1),'arm rest',tuple(round(x,2) for x in direction(rp,'LeftArm')),'hip h',round(hip[0][1],3))
json.dump(res,open(out,'w')); print('SIZE',os.path.getsize(out)//1024,'KB')
