# blender -b A.blend -P kit.py : tailor the kit, drape it with cloth physics, export the game GLB and render previews
import bpy, bmesh, math, os, sys, importlib, time
from mathutils import Vector, Matrix, Quaternion
t0=time.time(); P='bl_ext.user_default.mpfb.services.'
O=bpy.data.objects; rig=next(o for o in O if o.type=='ARMATURE'); body=next(o for o in O if o.type=='MESH' and len(o.data.vertices)>15000)
N={'shirt':'elvs_crude_t-shirt_male','shorts':'elvs_male_swim_shorts1','socks':'joepal_crude_high_socks','shoes':'punkduck_running_shoes_01','hair':'short02','eyes':'high-poly','brows':'eyebrow001','lashes':'eyelashes01'}
part={k:O[v] for k,v in N.items()}
importlib.import_module(P+'targetservice').TargetService.bake_targets(body)
B=rig.data.bones; hd=lambda n:B['mixamorig:'+n].head_local.copy()
S=.898/((hd('LeftUpLeg')-hd('LeftLeg')).length+(hd('LeftLeg')-hd('LeftFoot')).length); print('SCALE',S)
for o in [body]+list(part.values()): o.data.transform(Matrix.Scale(S,4)); o.data.update()
rig.data.transform(Matrix.Scale(S,4))
def act(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
def loops(bm):
    left={e for e in bm.edges if e.is_boundary}; out=[]
    while left:
        st=[left.pop()]; L=set(st)
        while st:
            for v in st.pop().verts:
                for f in v.link_edges:
                    if f in left: left.discard(f); L.add(f); st.append(f)
        out.append(list(L))
    return out
cen=lambda es:sum((v.co for v in {v for e in es for v in e.verts}),Vector())/len({v for e in es for v in e.verts})
sh=part['shirt']; bm=bmesh.new(); bm.from_mesh(sh.data); Ls=loops(bm); print('LOOPS',[(len(l),tuple(round(x,2) for x in cen(l))) for l in Ls])
Ls=sorted([l for l in Ls if len(l)>8],key=lambda l:cen(l).z); hem=Ls[0]; neck=max(Ls,key=lambda l:cen(l).z-abs(cen(l).x)*3); cuffs=[l for l in Ls if l is not hem and l is not neck]
def extrude(es,fn):
    r=bmesh.ops.extrude_edge_only(bm,edges=es)['geom']; vs=[v for v in r if isinstance(v,bmesh.types.BMVert)]; c=sum((v.co for v in vs),Vector())/len(vs)
    for v in vs: v.co=fn(v.co,c)
    return [e for e in r if isinstance(e,bmesh.types.BMEdge)]
for i in range(4): hem=extrude(hem,lambda p,c:Vector((c.x+(p.x-c.x)*1.035,c.y+(p.y-c.y)*1.05,p.z-.04)))
for l in cuffs:
    d=(hd('LeftForeArm')-hd('LeftArm')).normalized(); 
    if cen(l).x<0: d.x*=-1
    for i in range(2): l=extrude(l,lambda p,c:c+(p-c)*1.03+d*.03)
nc=hd('Neck')*.5+hd('Head')*.5
for i,(k,dz) in enumerate(((.28,.012),(.3,.012),(.3,.010))):
    def f(p,c):
        d=Vector((p.x,p.y-nc.y,0)); r=d.length; q=d.normalized()*(r+(.078-r)*k) if r>.078 else d; return Vector((q.x,q.y+nc.y,p.z+dz*(1 if p.z<nc.z-.02 else 0)))
    neck=extrude(neck,f)
nv={v.index for v in ()}; bm.normal_update()
bm.verts.index_update(); pin=[v.index for v in {v for e in neck for v in e.verts}]
bm.to_mesh(sh.data); bm.free(); sh.data.update()
for o in (sh,):
    o.modifiers.clear(); o.vertex_groups.clear(); g=o.vertex_groups.new(name='pin'); g.add(pin,1,'REPLACE')
    act(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    m=o.modifiers.new('s','SUBSURF'); m.levels=2; bpy.ops.object.modifier_apply(modifier='s')
    m=o.modifiers.new('d','DISPLACE'); m.strength=.012; m.mid_level=0; bpy.ops.object.modifier_apply(modifier='d')
print('SHIRT',len(sh.data.polygons),round(time.time()-t0,1))
# physics: body and shorts collide in rest pose
col=body.copy(); col.data=body.data.copy(); bpy.context.collection.objects.link(col); col.modifiers.clear(); act(col)
m=col.modifiers.new('k','MASK'); m.vertex_group='body'; bpy.ops.object.modifier_apply(modifier='k')
for o in (col,part['shorts']): 
    o.modifiers.new('c','COLLISION'); o.collision.thickness_outer=.004; o.collision.cloth_friction=8
cl=sh.modifiers.new('cloth','CLOTH'); s=cl.settings; s.quality=7; s.mass=.25; s.tension_stiffness=12; s.compression_stiffness=8; s.shear_stiffness=5; s.bending_stiffness=.25; s.vertex_group_mass='pin'; s.air_damping=2; cl.collision_settings.distance_min=.004; cl.collision_settings.collision_quality=3
sc=bpy.context.scene; cl.point_cache.frame_start=1; cl.point_cache.frame_end=45
for f in range(1,46): sc.frame_set(f)
act(sh); bpy.ops.object.modifier_apply(modifier='cloth'); print('CLOTH',round(time.time()-t0,1),'dims',[round(x,2) for x in sh.dimensions])
part['shorts'].modifiers.remove(part['shorts'].modifiers['c'])
col.name='col'; bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('drape.blend'))
