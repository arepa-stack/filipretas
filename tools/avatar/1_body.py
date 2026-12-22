# blender -b -P build.py -- <out> <shirt> <shorts> <shoes> <hair> <skin>
import bpy, sys, os, math, importlib
from mathutils import Quaternion, Vector
a=sys.argv[sys.argv.index('--')+1:]; out,shirt,shorts,shoes,hair,skin=a[:6]
P='bl_ext.user_default.mpfb.services.'
g=lambda m,c:getattr(importlib.import_module(P+m),c)
H=g('humanservice','HumanService'); T=g('targetservice','TargetService'); D=g('locationservice','LocationService').get_user_data()
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
m=T.get_default_macro_info_dict(); print('MACRO',m)
m.update(gender=1.0,age=.5,muscle=.74,weight=.46,proportions=.8,height=.56)
m['race']=dict(asian=.15,caucasian=.55,african=.30)
body=H.create_human(macro_detail_dict=m); rig=H.add_builtin_rig(body,'mixamo')
def asset(kind,name,typ,sub=0):
    d=os.path.join(D,kind,name); f=[x for x in os.listdir(d) if x.endswith('.mhclo')][0]
    o=H.add_mhclo_asset(os.path.join(d,f),body,asset_type=typ,subdiv_levels=sub); o.name=name; return o
parts={}
parts['shirt']=asset('clothes',shirt,'Clothes'); parts['shorts']=asset('clothes',shorts,'Clothes'); parts['socks']=asset('clothes','joepal_crude_high_socks','Clothes'); parts['shoes']=asset('clothes',shoes,'Clothes')
parts['hair']=asset('hair',hair,'Hair'); parts['eyes']=asset('eyes','high-poly','Eyes'); parts['brows']=asset('eyebrows','eyebrow001','Eyebrows'); parts['lashes']=asset('eyelashes','eyelashes01','Eyelashes')
d=os.path.join(D,'skins',skin); H.set_character_skin(os.path.join(d,[x for x in os.listdir(d) if x.endswith('.mhmat')][0]),body,skin_type='MAKESKIN')
print('BONES',[b.name for b in rig.data.bones][:80])
for k,o in parts.items(): print('PART',k,o.name,len(o.data.polygons),[x.name+':'+x.type for x in o.modifiers],o.parent and o.parent.name)
print('BODY',len(body.data.polygons),[x.name+':'+x.type for x in body.modifiers],'dims',tuple(round(v,3) for v in body.dimensions), 'shapekeys', body.data.shape_keys and len(body.data.shape_keys.key_blocks))
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out+'.blend'))
# preview
sc=bpy.context.scene; sc.render.engine='BLENDER_EEVEE_NEXT'; sc.eevee.taa_render_samples=24; sc.render.resolution_x=520; sc.render.resolution_y=900; sc.view_settings.view_transform='AgX'
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.32,.42,.38,1); w.node_tree.nodes['Background'].inputs[1].default_value=.8
for e,r,s in ((3,(50,0,35),4),(2,(60,0,-120),2)):
    l=bpy.data.objects.new('l',bpy.data.lights.new('l','SUN')); l.data.energy=e; l.rotation_euler=[math.radians(x) for x in r]; sc.collection.objects.link(l)
c=bpy.data.objects.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera=c; c.data.lens=70
h=body.dimensions.z
def shot(n,az,dist=5.2,z=.5):
    t=Vector((0,0,h*z)); c.location=t+Vector((math.sin(az)*dist,-math.cos(az)*dist,.25)); c.rotation_euler=(t-c.location).to_track_quat('-Z','Y').to_euler(); sc.render.filepath=os.path.abspath(f'{out}_{n}.png'); bpy.ops.render.render(write_still=True)
def rot(n,axis,deg):
    b=[b for b in rig.pose.bones if b.name.split(':')[-1]==n][0]; b.rotation_mode='QUATERNION'; R=(rig.matrix_world@b.bone.matrix_local).to_quaternion(); b.rotation_quaternion=(R.inverted()@Quaternion(axis,math.radians(deg))@R)@b.rotation_quaternion
X=(1,0,0);Y=(0,1,0)
rot('LeftArm',Y,48); rot('RightArm',Y,-48)
shot('front',.35); shot('back',math.pi-.4); shot('face',.45,1.5,.92)
rot('LeftUpLeg',X,-75); rot('LeftLeg',X,85); rot('RightUpLeg',X,18); rot('RightLeg',X,25); rot('LeftForeArm',X,-60); rot('RightForeArm',X,-70)
shot('bend',.9)
