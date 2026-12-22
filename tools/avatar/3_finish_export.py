# blender -b drape.blend -P kit2.py
import bpy, math, os, time
from mathutils import Vector, Quaternion
t0=time.time(); O=bpy.data.objects; sc=bpy.context.scene; rig=next(o for o in O if o.type=='ARMATURE'); col=O['col']; body=next(o for o in O if o.type=='MESH' and o is not col and o.name.startswith('Human'))
N={'shirt':'elvs_crude_t-shirt_male','shorts':'elvs_male_swim_shorts1','socks':'joepal_crude_high_socks','shoes':'punkduck_running_shoes_01','hair':'short02','eyes':'high-poly','brows':'eyebrow001','lashes':'eyelashes01'}
part={k:O[v] for k,v in N.items()}; sh=part['shirt']
def act(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
# skin weights from the body underneath
sh.vertex_groups.clear()
for g in col.vertex_groups:
    if g.name.startswith('mixamorig'): sh.vertex_groups.new(name=g.name)
dt=sh.modifiers.new('w','DATA_TRANSFER'); dt.object=col; dt.use_vert_data=True; dt.data_types_verts={'VGROUP_WEIGHTS'}; dt.vert_mapping='POLYINTERP_NEAREST'; dt.layers_vgroup_select_src='ALL'; dt.layers_vgroup_select_dst='NAME'
act(sh); bpy.ops.object.modifier_apply(modifier='w')
for g in [g for g in sh.vertex_groups if not g.name.startswith('mixamorig')]: sh.vertex_groups.remove(g)
bpy.ops.object.mode_set(mode='WEIGHT_PAINT'); bpy.ops.object.vertex_group_smooth(group_select_mode='ALL',factor=.5,repeat=6); bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL',limit=4); bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL',lock_active=False); bpy.ops.object.mode_set(mode='OBJECT')
O.remove(col); a=sh.modifiers.new('Armature','ARMATURE'); a.object=rig; sh.parent=rig
# planar front/back UVs so the crest and number can be painted flat
uv=sh.data.uv_layers.active or sh.data.uv_layers.new(); 
for p in sh.data.polygons:
    p.use_smooth=True
    for li in p.loop_indices:
        c=sh.data.vertices[sh.data.loops[li].vertex_index].co; uv.data[li].uv=((.25+c.x/1.8) if p.normal.y<0 else (.75-c.x/1.8),(c.z-.8)/.8)
for k,rgb in dict(shirt=(.01,.42,.24),shorts=(.9,.92,.94),socks=(.01,.35,.2),shoes=(1,.12,.03)).items():
    o=part[k]; mt=bpy.data.materials.new('kit_'+k); mt.use_nodes=True; b=mt.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*rgb,1); b.inputs['Roughness'].default_value=.35 if k=='shoes' else .8; mt.use_backface_culling=False
    o.data.materials.clear(); o.data.materials.append(mt)
    for p in o.data.polygons: p.use_smooth=True; p.material_index=0
for k in ('shorts','socks'): act(part[k]); m=part[k].modifiers.new('s','SUBSURF'); m.levels=1; bpy.ops.object.modifier_move_to_index(modifier='s',index=0); bpy.ops.object.modifier_apply(modifier='s')
import bmesh
def push(o,fn):
    o.data.update(); n=[v.normal.copy() for v in o.data.vertices]
    for v,k in zip(o.data.vertices,n): v.co+=k*fn(v.co)
def cut(o,test):
    bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm,geom=[f for f in bm.faces if test(f.calc_center_median())],context='FACES'); bm.to_mesh(o.data); bm.free()
ank=rig.data.bones['mixamorig:LeftFoot'].head_local.z; hem=min(v.co.z for v in sh.data.vertices); print('ANKLE',ank,'SOLE',min(v.co.z for v in part['shoes'].data.vertices),'HEM',hem)
push(part['socks'],lambda c:.006 if c.z>ank+.1 else .002); cut(part['socks'],lambda c:c.z<ank-.005); push(part['shoes'],lambda c:.004)
cut(part['shorts'],lambda c:c.z>hem+.09)
push(sh,lambda c:.004*max(0,min(1,(hem+.22-c.z)/.2)))
for k,o in part.items(): o.name=o.data.name=k
body.name=body.data.name='body'; act(body)
for m in list(body.modifiers):
    if m.type=='MASK': bpy.ops.object.modifier_apply(modifier=m.name)
low=min(v.co.z for v in part['shorts'].data.vertices); cut(body,lambda c:low+.09<c.z<1.2 and abs(c.x)<.24)
for im in bpy.data.images:
    if max(im.size)>1024: k=1024/max(im.size); im.scale(int(im.size[0]*k),int(im.size[1]*k))
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('kit.blend'))
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=os.path.abspath('footballer.glb'),export_format='GLB',use_selection=True,export_animations=False,export_yup=True,export_apply=False,export_image_format='AUTO')
print('GLB',os.path.getsize('footballer.glb')//1024,'KB',{o.name:len(o.data.polygons) for o in [body]+list(part.values())},round(time.time()-t0,1))
sc.render.engine='BLENDER_EEVEE_NEXT'; sc.eevee.taa_render_samples=16; sc.render.resolution_x=520; sc.render.resolution_y=900
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; n=w.node_tree.nodes['Background'].inputs; n[0].default_value=(.32,.42,.38,1); n[1].default_value=.8
for e,r in ((3,(50,0,35)),(2,(60,0,-120))):
    l=O.new('l',bpy.data.lights.new('l','SUN')); l.data.energy=e; l.rotation_euler=[math.radians(x) for x in r]; sc.collection.objects.link(l)
c=O.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera=c; c.data.lens=70
def shot(n,az,dist=6,z=.93):
    t=Vector((0,0,z)); c.location=t+Vector((math.sin(az)*dist,-math.cos(az)*dist,.25)); c.rotation_euler=(t-c.location).to_track_quat('-Z','Y').to_euler(); sc.render.filepath=os.path.abspath(f'K_{n}.png'); bpy.ops.render.render(write_still=True)
def rot(n,axis,deg):
    b=rig.pose.bones['mixamorig:'+n]; b.rotation_mode='QUATERNION'; R=b.bone.matrix_local.to_quaternion(); b.rotation_quaternion=(R.inverted()@Quaternion(axis,math.radians(deg))@R)@b.rotation_quaternion
X=(1,0,0);Y=(0,1,0)
shot('rest',.35); rot('LeftArm',Y,35); rot('RightArm',Y,-35); shot('back',math.pi-.5); shot('face',.45,1.7,1.72)
rot('LeftUpLeg',X,-75); rot('LeftLeg',X,85); rot('RightUpLeg',X,18); rot('RightLeg',X,25); rot('LeftForeArm',X,-60); rot('RightForeArm',X,-70); shot('bend',.9); print('END',round(time.time()-t0,1))
