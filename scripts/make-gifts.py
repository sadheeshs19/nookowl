"""Nooks Owl gifts: models and renders every gift as a transparent PNG.
   python3 gifts.py [size] [samples] [id,id,...]"""
import bpy, sys, math, random
from math import sin, cos, pi, radians
from shapely.geometry import Polygon, Point, LineString, box, MultiPolygon
from shapely.ops import unary_union
from shapely import affinity as A

SIZE=int(sys.argv[1]) if len(sys.argv)>1 else 360
SAMPLES=int(sys.argv[2]) if len(sys.argv)>2 else 32
ONLY=sys.argv[3].split(',') if len(sys.argv)>3 else None
SERIF='/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf'
SANS='/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf'

def lin(h):
    h=h.lstrip('#'); o=[]
    for i in (0,2,4):
        c=int(h[i:i+2],16)/255; o.append(c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4)
    return (*o,1)

def mat(name,color,metal=0,rough=.4,coat=0,bump=0,scale=60,sheen=0,holo=False,weave=False):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree; b=n.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=lin(color); b.inputs['Metallic'].default_value=metal
    b.inputs['Roughness'].default_value=rough; b.inputs['Coat Weight'].default_value=coat
    b.inputs['Coat Roughness'].default_value=.04; b.inputs['Sheen Weight'].default_value=sheen
    if bump:
        tc=n.nodes.new('ShaderNodeTexCoord')
        t=n.nodes.new('ShaderNodeTexWave' if weave else 'ShaderNodeTexNoise')
        t.inputs['Scale'].default_value=scale
        if weave: t.bands_direction='Y'
        n.links.new(tc.outputs['Object'],t.inputs['Vector'])
        bp=n.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=bump; bp.inputs['Distance'].default_value=.02
        n.links.new(t.outputs[0],bp.inputs['Height']); n.links.new(bp.outputs[0],b.inputs['Normal'])
    if holo:
        lw=n.nodes.new('ShaderNodeTexCoord'); w=n.nodes.new('ShaderNodeTexWave'); w.inputs['Scale'].default_value=.55; w.inputs['Distortion'].default_value=2.5; w.bands_direction='DIAGONAL'
        r=n.nodes.new('ShaderNodeValToRGB'); cs=['#FFE27A','#FFC2A0','#FFD9F0','#BFE3FF','#CFFFE0','#FFE27A']
        while len(r.color_ramp.elements)<len(cs): r.color_ramp.elements.new(.5)
        for i,c in enumerate(cs): r.color_ramp.elements[i].position=i/(len(cs)-1); r.color_ramp.elements[i].color=lin(c)
        n.links.new(lw.outputs['Object'],w.inputs['Vector']); n.links.new(w.outputs[1],r.inputs[0]); n.links.new(r.outputs[0],b.inputs['Base Color'])
    return m

M={}
def mats():
    M.clear()
    M.update(gold=mat('gold','#F2BE4A',1,.2), goldmat=mat('goldmat','#E0A63A',1,.42,bump=.12,scale=90),
      silver=mat('silver','#E3E6EA',1,.18), silvermat=mat('silvermat','#C3C9D1',1,.42,bump=.12,scale=90),
      bronze=mat('bronze','#C98250',1,.24), bronzemat=mat('bronzemat','#9C5A33',1,.45,bump=.12,scale=90),
      white=mat('white','#FFFFFF',0,.35,.3), cream=mat('cream','#FFF3DC',0,.3,.6), wood=mat('wood','#3A2014',0,.3,.6),
      foil=mat('foil','#FFC22E',.8,.2,.6), spark=mat('spark','#FFE08A',.45,.3,.6), holo=mat('holo','#FFFFFF',.75,.22,.6,holo=True), ink=mat('ink','#1C1917',0,.3,.8))
def enamel(h): return mat('en'+h,h,0,.16,1)
def cloth(h): return mat('cl'+h,h,0,.62,0,bump=.35,scale=26,sheen=.4,weave=True)
def satin(h): return mat('sa'+h,h,0,.38,0,bump=.1,scale=30,sheen=.5,weave=True)

ROOT=None
def add(o,m=None):
    bpy.context.collection.objects.link(o) if o.name not in bpy.context.collection.objects else None
    if m: o.data.materials.append(m)
    o.parent=ROOT; return o
def polys(g):
    if g.is_empty: return []
    return [g] if isinstance(g,Polygon) else [p for p in g.geoms if isinstance(p,Polygon)]
def slab(g,z,h,m,bevel=.02,res=4):
    """Extrude a 2D shape from z to z+h with rounded edges."""
    c=bpy.data.curves.new('s','CURVE'); c.dimensions='2D'; c.fill_mode='BOTH'
    b=min(bevel,h/2-.0005); c.extrude=h/2-b; c.bevel_depth=b; c.offset=-b; c.bevel_resolution=res
    for p in polys(g):
        for ring in [p.exterior,*p.interiors]:
            pts=list(ring.coords)[:-1]
            if len(pts)<3: continue
            s=c.splines.new('POLY'); s.points.add(len(pts)-1); s.use_cyclic_u=True
            for q,(x,y) in zip(s.points,pts): q.co=(x,y,0,1)
    o=bpy.data.objects.new('s',c); o.location.z=z+h/2; return add(o,m)
def text(t,x,y,z,size,h,m,font=SERIF,bevel=.012,space=1):
    c=bpy.data.curves.new('t','FONT'); c.body=t; c.font=bpy.data.fonts.load(font,check_existing=True)
    c.size=size; c.align_x='CENTER'; c.align_y='CENTER'; c.extrude=h/2; c.bevel_depth=bevel; c.bevel_resolution=3; c.space_character=space
    o=bpy.data.objects.new('t',c); o.location=(x,y,z+h/2); return add(o,m)
def lathe(prof,m,axis='Z',seg=128,loc=(0,0,0)):
    v=[];f=[];n=len(prof)
    for i in range(seg):
        a=2*pi*i/seg
        for r,z in prof: v.append((r*cos(a),r*sin(a),z) if axis=='Z' else (r*cos(a),z,-r*sin(a)))
    for i in range(seg):
        j=(i+1)%seg
        for k in range(n-1): f.append((i*n+k,j*n+k,j*n+k+1,i*n+k+1))
    me=bpy.data.meshes.new('l'); me.from_pydata(v,[],f); me.update()
    for p in me.polygons: p.use_smooth=True
    me.set_sharp_from_angle(angle=radians(38))
    o=bpy.data.objects.new('l',me); o.location=loc; return add(o,m)
def tube(pts,r,m,cyc=False,smooth=True):
    c=bpy.data.curves.new('c','CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=5; c.use_fill_caps=True; c.resolution_u=12
    if smooth:
        s=c.splines.new('BEZIER'); s.bezier_points.add(len(pts)-1)
        for b,p in zip(s.bezier_points,pts): b.co=p; b.handle_left_type=b.handle_right_type='AUTO'
    else:
        s=c.splines.new('POLY'); s.points.add(len(pts)-1)
        for b,p in zip(s.points,pts): b.co=(*p,1)
    s.use_cyclic_u=cyc; o=bpy.data.objects.new('c',c); return add(o,m)
def ball(x,y,z,r,m,sz=1):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=14,radius=r,location=(x,y,z)); o=bpy.context.object
    o.scale.z=sz
    for p in o.data.polygons: p.use_smooth=True
    o.data.materials.append(m); o.parent=ROOT; return o
def ring(x,y,z,R,r,m,rot=(0,0,0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R,minor_radius=r,major_segments=64,minor_segments=16,location=(x,y,z),rotation=rot); o=bpy.context.object
    for p in o.data.polygons: p.use_smooth=True
    o.data.materials.append(m); o.parent=ROOT; return o

# ---------- 2D shapes
def star(n=5,R=1,r=.5,rnd=0,rot=pi/2):
    p=Polygon([((R if i%2==0 else r)*cos(rot+i*pi/n),(R if i%2==0 else r)*sin(rot+i*pi/n)) for i in range(2*n)])
    if rnd: p=p.buffer(-rnd,32).buffer(2*rnd,32).buffer(-rnd,32)
    return p
def rrect(x0,y0,x1,y1,r): return box(x0+r,y0+r,x1-r,y1-r).buffer(r,24)
def disc(r,x=0,y=0): return Point(x,y).buffer(r,96)
def mv(g,x,y): return A.translate(g,x,y)
def leaf(l,w): return disc(1.0).intersection(mv(disc(1.0),0,1.35)) and Polygon([(l*t/20,w*sin(pi*(t/20)**.8)) for t in range(21)]+[(l*t/20,-w*sin(pi*(t/20)**.8)) for t in range(19,0,-1)])
def laurel(R,cx,cy,n=7,a0=-78,a1=52,l=.24,w=.055):
    out=[]
    for side in (1,-1):
        for i in range(n):
            a=radians(a0+(a1-a0)*i/(n-1)); x,y=R*cos(a),R*sin(a)
            for d in (34,-26):
                g=A.rotate(leaf(l*(1-.03*i),w),math.degrees(a)+90-d*1.0,origin=(0,0)); g=mv(g,x,y)
                if side<0: g=A.scale(g,-1,1,origin=(0,0))
                out.append(mv(g,cx,cy))
    return out
def owl(s=1,x=0,y=0):
    """The Nooks owl: ring eyes, tufts, beak (same proportions as the logo)."""
    T=lambda px,py:((px-100)*s/36+x,-(py-84)*s/36+y)
    eyes=[Point(*T(82,84)).buffer(18.5*s/36,64),Point(*T(118,84)).buffer(18.5*s/36,64)]
    holes=[Point(*T(82,84)).buffer(12.8*s/36,64),Point(*T(118,84)).buffer(12.8*s/36,64)]
    pup=[Point(*T(84,86)).buffer(6.6*s/36,48),Point(*T(120,86)).buffer(6.6*s/36,48)]
    tuft=[Polygon([T(65.5,78.6),T(76.6,67.5),T(62.2,50.9)]),Polygon([T(134.5,78.6),T(123.4,67.5),T(137.8,50.9)])]
    beak=Polygon([T(94,98),T(106,98),T(100,110)])
    return eyes,holes,pup,tuft,beak

# ---------- jewellery parts
def glitter(h,base=.55):
    """Enamel full of tiny metal flakes, each catching the light its own way."""
    m=mat('gl'+h,h,base,.22,1); n=m.node_tree; b=n.nodes['Principled BSDF']
    tc=n.nodes.new('ShaderNodeTexCoord'); v=n.nodes.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value=46
    sub=n.nodes.new('ShaderNodeVectorMath'); sub.operation='SUBTRACT'; sub.inputs[1].default_value=(.5,.5,.5)
    sc=n.nodes.new('ShaderNodeVectorMath'); sc.operation='SCALE'; sc.inputs['Scale'].default_value=.75
    g=n.nodes.new('ShaderNodeNewGeometry'); ad=n.nodes.new('ShaderNodeVectorMath'); nm=n.nodes.new('ShaderNodeVectorMath'); nm.operation='NORMALIZE'
    L=n.links.new; L(tc.outputs['Object'],v.inputs['Vector']); L(v.outputs['Color'],sub.inputs[0]); L(sub.outputs[0],sc.inputs[0])
    L(g.outputs['Normal'],ad.inputs[0]); L(sc.outputs[0],ad.inputs[1]); L(ad.outputs[0],nm.inputs[0]); L(nm.outputs[0],b.inputs['Normal'])
    return m
def pearl(h='#FFFFFF',metal=.25,t=420):
    m=mat('pe'+h,h,metal,.2,.8); b=m.node_tree.nodes['Principled BSDF']; b.inputs['Thin Film Thickness'].default_value=t; b.inputs['Thin Film IOR'].default_value=1.5; return m
def mesh(v,f,m,smooth=False,loc=(0,0,0),bev=0):
    me=bpy.data.meshes.new('m'); me.from_pydata(v,[],f); me.update()
    o=bpy.data.objects.new('m',me); o.location=loc
    if smooth: me.shade_smooth()
    add(o,m)
    if bev:
        d=o.modifiers.new('b','BEVEL'); d.width=bev; d.segments=3; d.limit_method='ANGLE'; d.angle_limit=radians(8); me.shade_smooth()
    return o
def fstar(x,y,z,R,r,h,m,n=5,side=.05,rot=pi/2,bev=0):
    """A faceted star: every arm folds to a ridge like cut metal."""
    v=[(0,0,side+h)]; k=2*n
    for zz in (side,0):
        for i in range(k): q=R if i%2==0 else r; a=rot+i*pi/n; v.append((q*cos(a),q*sin(a),zz))
    f=[(0,1+i,1+(i+1)%k) for i in range(k)]+[(1+i,1+k+i,1+k+(i+1)%k,1+(i+1)%k) for i in range(k)]
    return mesh(v,f,m,loc=(x,y,z),bev=bev)
def gem(x,y,z,r,h,set_=None,n=12):
    """A round brilliant in a metal setting."""
    m=mat('gem'+h,h,.72,.035,1)
    v=[];f=[]
    for q,zz,o in ((1,0,0),(1,.1,0),(.78,.42,.5),(.5,.6,0)):
        for i in range(n): a=2*pi*(i+o)/n; v.append((r*q*cos(a),r*q*sin(a),r*zz))
    for l in range(3):
        for i in range(n):
            j=(i+1)%n; a0,a1,b0,b1=l*n+i,l*n+j,(l+1)*n+i,(l+1)*n+j
            if l==1: f+=[(a0,a1,b0),(b0,a1,b1)]
            elif l==2: f+=[(a0,b1,b0),(a0,a1,b1)]
            else: f.append((a0,a1,b1,b0))
    f.append(tuple(3*n+i for i in range(n))); mesh(v,f,m,loc=(x,y,z))
    if set_:
        ring(x,y,z+r*.05,r*1.08,r*.16,set_)
        for i in range(4): a=pi/4+i*pi/2; ball(x+r*1.0*cos(a),y+r*1.0*sin(a),z+r*.2,r*.17,set_)
def rays(shape,cx,cy,z,h,m,n=40,rad=3):
    """An engraved sunburst: thin raised rays, seen through the enamel."""
    for i in range(n):
        a,b=2*pi*i/n,2*pi*(i+.55)/n
        w=Polygon([(cx,cy),(cx+rad*cos(a),cy+rad*sin(a)),(cx+rad*cos(b),cy+rad*sin(b))]).intersection(shape)
        if w.area>1e-4: slab(w,z,h,m,h*.45,2)
def rope(cx,cy,z,Rr,r,m,n=84):
    """A twisted-rope edge."""
    for i in range(n):
        a=2*pi*i/n; o=ball(cx+Rr*cos(a),cy+Rr*sin(a),z,r,m); o.scale=(.62,1.35,.9); o.rotation_euler[2]=a+.65
def beads(shape,z,r,m,step=.075):
    l=shape.exterior; k=int(l.length/step)
    for i in range(k): p=l.interpolate(l.length*i/k); ball(p.x,p.y,z,r,m)
def xf(o,rx=0,ry=0,rz=0,sc=(1,1,1),t=(0,0,0)):
    import mathutils as mu
    M=mu.Matrix.Translation(t)@mu.Matrix.Diagonal((*sc,1))@mu.Euler((radians(rx),radians(ry),radians(rz))).to_matrix().to_4x4()@mu.Matrix.Translation(o.location)
    o.data.transform(M); o.location=(0,0,0); return o

# ---------- shared medal parts
CY=-.5; R=.98
def ribbon(stripes,metal,w=.6,top=1.62,bot=.72,jewel=None):
    g=Polygon([(-w,top),(w,top),(w,bot+.36),(.13,bot),(-.13,bot),(-w,bot+.36)])
    total=sum(s[0] for s in stripes); x=-w
    for wd,c in stripes:
        x2=x+2*w*wd/total; slab(g.intersection(box(x,-9,x2+.0005,9)),-.04,.08,c,.012); x=x2
    # a brooch bar with stepped ends
    slab(unary_union([rrect(-w-.12,top-.07,w+.12,top+.15,.05),rrect(-w-.2,top-.02,w+.2,top+.1,.05)]),-.1,.2,metal,.05)
    slab(rrect(-w-.02,top-.005,w+.02,top+.085,.03),.1,.035,metal,.014)
    if jewel: gem(0,top+.04,.12,.1,jewel,metal)
    ring(0,.6,0,.13,.038,metal); ring(0,CY+R+.05,0,.09,.04,metal,(0,radians(90),0))
def coin(metal,field,edge=None,band=None,raym=None,rin=.0):
    if edge is not None: slab(mv(edge,0,CY),-.1,.12,metal,.035)
    lathe([(0,-.1),(R-.04,-.1),(R,-.06),(R,.08),(R-.03,.14),(R-.07,.15),(R-.11,.14),(R-.15,.08),(R-.15,.03),(0,.03)],metal,loc=(0,CY,0))
    lathe([(0,.036),(R-.15,.036)],field,loc=(0,CY,0))
    rope(0,CY,.085,R-.185,.036,metal)
    if raym: rays(disc(R-.23,0,CY),0,CY,.03,.022,raym,44)
    if band:
        lathe([(.44,.05),(.45,.062),(R-.25,.062),(R-.24,.05)],band,loc=(0,CY,0)); ring(0,CY,.055,.44,.026,metal)

# ---------- gifts
def first_prize():
    w=cloth('#FFF6E6'); c=cloth('#B3202E'); y=cloth('#E3AC35'); ribbon([(1.6,c),(.25,y),(.6,w),(1.5,c),(.6,w),(.25,y),(1.6,c)],M['gold'],jewel='#D5162C')
    coin(M['gold'],M['goldmat'],band=glitter('#A81526',.45)); rays(disc(.42,0,CY),0,CY,.03,.02,M['gold'],30)
    for g in laurel(.595,0,CY-.02,8,-80,62,.23,.062): slab(g,.06,.06,M['gold'],.024)
    text('1',0,CY+.015,.05,.8,.13,M['silver'],bevel=.026)
    gem(0,CY+.6,.07,.075,'#F4F8FF',M['gold'])
def best_listener():
    t=cloth('#0B5C63'); w=cloth('#F4F7F7'); y=cloth('#C9D1D6'); ribbon([(1,t),(.2,y),(.7,w),(.2,y),(1.4,t),(.2,y),(.7,w),(.2,y),(1,t)],M['silver'],jewel='#19B8C4')
    e=glitter('#0C7F86',.5); coin(M['silver'],e,raym=enamel('#12939A'))
    arc=Point(0,-.02).buffer(.5,96).difference(Point(0,-.02).buffer(.405,96)).intersection(box(-1,-.02,1,1))
    cups=unary_union([rrect(-.62,-.38,-.35,.09,.1),rrect(.35,-.38,.62,.09,.1)])
    slab(mv(unary_union([arc,cups]),0,CY),.04,.13,M['silver'],.05)
    for s in (1,-1): gem(s*.485,CY-.145,.16,.085,'#19B8C4',M['silver'])
    for i,h in enumerate((.12,.24,.38,.24,.12)): slab(mv(rrect(-.034,-h/1.5,.034,h/1.5,.033),(i-2)*.115,CY-.12),.04,.09,M['gold'],.032)
def storyteller():
    g=cloth('#1F5A3C'); w=cloth('#E9C46A'); ribbon([(1.2,g),(.18,w),(.25,g),(.3,w),(1.7,g),(.3,w),(.25,g),(.18,w),(1.2,g)],M['bronze'],jewel='#19A463')
    coin(M['bronze'],M['bronzemat'],raym=M['bronze'])
    def page(s):
        top=[(s*.02,.22)]+[(s*(.02+.56*t/12),.22+.13*sin(pi*(t/12)**.75)) for t in range(1,13)]
        bot=[(s*(.02+.56*t/12),-.3+.13*sin(pi*(t/12)**.75)) for t in range(12,-1,-1)]
        return Polygon(top+bot)
    for s in (1,-1):
        slab(mv(page(s).buffer(.055),0,CY-.06),.04,.06,enamel('#14603C'),.02)
        for k in range(2): slab(mv(page(s).buffer(.02-.01*k),0,CY-.04),.09+.03*k,.03,M['gold'],.01)
        slab(mv(page(s),0,CY-.02),.15,.04,M['cream'],.018)
        for k in range(3): slab(mv(LineString([(s*(.09+.42*t/8),.13-.12*k+.12*sin(pi*(t/8*.8+.1)**.75)-.02) for t in range(9)]).buffer(.013),0,CY-.04),.187,.012,M['bronzemat'],.004)
    for x,y,r in ((0,.54,.17),(-.29,.46,.095),(.29,.46,.095)): fstar(x,CY+y,.05,r,r*.34,.05,M['spark'],4,.03)
    slab(Polygon([(.05,-.2),(.13,-.2),(.13,-.62),(.09,-.56),(.05,-.62)]),.19,.03,enamel('#C22A34'),.01)
def night_owl():
    n=cloth('#1C2657'); y=cloth('#F0B93A'); ribbon([(1.2,n),(.22,y),(.3,n),(.22,y),(1,n),(.22,y),(.3,n),(.22,y),(1.2,n)],M['gold'],jewel='#2C5BE0')
    global R; keep=R; R=.84
    e=star(16,1.14,.86,.015); coin(M['gold'],glitter('#1B2A78',.45),e)
    for i in range(16): a=pi/2+i*pi/8; ball(1.02*cos(a),CY+1.02*sin(a),.03,.03,M['silver'])
    R=keep
    eyes,holes,pup,tuft,beak=owl(.62,0,CY-.02)
    slab(unary_union(eyes),.03,.12,M['gold'],.045)
    for h in holes: slab(h,.09,.07,M['cream'],.02)
    for h in holes: slab(h.buffer(-.055),.15,.02,enamel('#F2A516'),.008)
    for p in pup: slab(p,.165,.03,M['ink'],.012)
    for h in holes: c=h.centroid; ball(c.x+.08,c.y+.06,.2,.028,M['white'])
    for t in tuft: slab(t.buffer(.02),.03,.1,M['gold'],.03)
    slab(beak.buffer(.01),.06,.15,M['gold'],.04)
    for x,yy,r in ((0,.52,.13),(-.3,.45,.07),(.31,.46,.08),(-.14,-.53,.065),(.2,-.48,.09)): fstar(x,CY+yy,.045,r*1.1,r*.36,.04,M['spark'],4,.03)
def shield(s,top=.62):
    side=[(.86-.86*(t/20)**2.3,.5-1.9*(t/20)) for t in range(1,21)]
    p=Polygon([(-.86,.5),(-.62,.56),(-.43,.5),(-.2,.55),(0,top),(.2,.55),(.43,.5),(.62,.56),(.86,.5)]+side+[(-x,y) for x,y in side[-2::-1]])
    return p.buffer(-.05,16).buffer(.05+s,16)
def class_monitor():
    g=M['gold']; sv=M['silver']; red=glitter('#9E1226',.5); navy=enamel('#13204F')
    # name bar: a jeweller's plaque with notched ends and a ruby at each side
    pl=unary_union([rrect(-1.36,1.02,1.36,1.52,.08),rrect(-1.5,1.12,1.5,1.42,.06)])
    slab(pl,-.09,.18,g,.06); slab(pl.buffer(-.055),.08,.03,sv,.012); slab(pl.buffer(-.085),.1,.02,mat('bar','#0F1A45',0,.6),.006)
    text('CLASS MONITOR',0,1.268,.115,.262,.03,g,SANS,.008,1.05)
    for s in (1,-1): gem(s*1.41,1.27,.09,.075,'#D5162C',g)
    for x in (-.5,.5):
        for i,(y,rot) in enumerate(((.92,(0,0,0)),(.8,(0,radians(90),0)),(.68,(0,0,0)))): ring(x,y,0,.085,.028,g,rot)
    # a wreath of gold laurel behind the shield
    for l in laurel(1.02,0,-.28,11,-84,42,.36,.1): slab(l,-.1,.09,g,.035)
    for s in (1,-1):
        for i in range(5): a=radians(-70+24*i); ball(s*1.13*cos(a),-.28+1.13*sin(a),.0,.042,mat('berry','#D5162C',.6,.08,1))
    # the shield: gold rope, silver step, glitter enamel over an engraved sunburst
    slab(shield(.05),-.09,.2,g,.06); beads(shield(-.02),.115,.027,g,.062)
    slab(shield(-.07),.09,.04,sv,.016); slab(shield(-.105),.11,.025,red,.008)
    rays(shield(-.12),0,-.12,.125,.018,enamel('#B5182F'),44)
    # crown on top
    cr=Polygon([(-.3,.55),(-.36,.86),(-.17,.72),(0,.93),(.17,.72),(.36,.86),(.3,.55)]); slab(cr.buffer(.012),.05,.16,g,.045)
    slab(rrect(-.31,.52,.31,.63,.03),.06,.19,g,.03)
    for x,y,r in ((-.36,.88,.04),(0,.95,.05),(.36,.88,.04)): ball(x,y,.14,r,sv)
    for x,c in ((-.19,'#2C5BE0'),(0,'#D5162C'),(.19,'#2C5BE0')): gem(x,.575,.24,.038,c)
    # the star, folded like cut metal, with a brilliant at its heart
    fstar(0,-.14,.12,.56,.235,.02,sv,5,.05); fstar(0,-.14,.17,.49,.2,.17,g,5,.03)
    gem(0,-.14,.31,.125,'#2C5BE0',sv)
    for x,y in ((-.17,-.82),(.17,-.82),(0,-.98)): fstar(x,y,.13,.095,.042,.05,M['spark'],5,.02)
def trophy():
    g=M['gold']; red=glitter('#9E1226',.5)
    outer=[(0,-.62),(.12,-.62),(.13,-.45),(.21,-.36),(.13,-.27),(.16,-.15),(.38,.02),(.62,.32),(.76,.75),(.8,1.02),(.84,1.04),(.84,1.1),(.81,1.12),(.83,1.22),(.9,1.28),(.9,1.35),(.82,1.36)]
    inner=[(.78,1.2),(.7,.78),(.55,.36),(.3,.12),(0,.05)]
    lathe(outer+inner,g,'Y'); lathe([(0,-.86),(.5,-.86),(.52,-.8),(.44,-.72),(.2,-.62),(0,-.6)],g,'Y')
    for i in range(28):
        a=2*pi*i/28; o=ball(.5*cos(a),.13,.5*sin(a),.05,g); o.scale=(.55,2.6,.55); o.rotation_euler=(0,-a,0); o.rotation_euler[2]=-.75; o.location=(.49*cos(a),.17,.49*sin(a))
    lathe([(0,-1.5),(.7,-1.5),(.73,-1.45),(.68,-.95),(.62,-.87),(0,-.87)],M['wood'],'Y')
    for y,rr in ((-1.5,.75),(-.93,.69)): lathe([(rr-.05,y-.05),(rr,y-.03),(rr,y+.03),(rr-.05,y+.05)],g,'Y')
    for s in (1,-1):
        tube([(s*.82,1.14,0),(s*1.1,1.26,0),(s*1.34,1.02,0),(s*1.24,.62,0),(s*.92,.36,0),(s*.62,.3,0)],.062,g)
        tube([(s*.62,.3,0),(s*.74,.14,0),(s*.92,.2,0),(s*.88,.34,0)],.04,g); ball(s*1.3,1.16,0,.085,g); ball(s*.88,.33,0,.06,g)
    for l in laurel(.42,0,.66,8,-80,50,.2,.05): xf(slab(l,0,.05,g,.018),t=(0,0,.72))
    fstar(0,.68,.72,.33,.14,.12,M['silver'],5,.05); gem(0,.68,.86,.075,'#D5162C',g)
    slab(rrect(-.5,-1.38,.5,-1.04,.04),.62,.14,g,.02); text('BEST FRIEND',0,-1.21,.755,.142,.014,M['ink'],SANS,.001,1.05)
def ribbon_bookmark():
    c=satin('#A81526'); y=M['gold']; w=.46
    def strip(x0,x1,dz,m,cut=0,th=.035):
        n=70; v=[];f=[]; K=8
        for i in range(n+1):
            t=i/n; yy0=1.5-2.95*t; z=.12*sin(t*5.2)+.05*sin(t*11)
            for k in range(K+1):
                x=x0+(x1-x0)*k/K; yy=yy0+((t-.86)/.14*.38*(1-abs(x)/w) if t>.86 else 0)
                v.append((x+.03*sin(t*6),yy,z+.02*cos(x*4)+dz))
        for i in range(n):
            for k in range(K): a=i*(K+1)+k; f.append((a,a+K+1,a+K+2,a+1))
        o=mesh(v,f,m,True); s=o.modifiers.new('s','SOLIDIFY'); s.thickness=th
    strip(-w,w,0,c)
    for s in (1,-1): strip(*(sorted((s*(w-.1),s*(w-.05)))),.022,y,th=.02)
    slab(unary_union([rrect(-w-.1,1.44,w+.1,1.7,.06),disc(.24,0,1.66)]),-.07,.2,y,.055); gem(0,1.62,.12,.14,'#D5162C',y)
    for l in laurel(.31,0,.62,6,-80,40,.18,.045): slab(l,.13,.04,y,.015)
    fstar(0,.64,.12,.25,.1,.1,y,5,.03)
    for i,yy in enumerate((.08,-.2,-.48)): fstar(.0,yy,.1-.03*i,.09-.012*i,.03,.04,y,4,.015)
def feather_bookmark():
    b=M['gold']; L=2.55; y0=-.95
    W=lambda t:.56*(sin(pi*min(1,t*1.02)**.72)**.8 if 0<t<1/1.02 else 0)
    def cx(t): return .2*sin(t*2.2)-.1
    left=[];right=[]
    for i in range(1,90):
        t=.2+.8*i/90; tt=i/90
        left.append((cx(t)-W(tt),y0+L*t)); right.append((cx(t)+W(tt)*.86,y0+L*t))
    g=Polygon(left+right[::-1]).buffer(0)
    cuts=[]
    for i in range(3,15):
        t=.2+.8*i/16
        for s in (1,-1): cuts.append(LineString([(cx(t)+s*.05,y0+L*t),(cx(t)+s*.66,y0+L*t+.36)]).buffer(.011))
    for t,s in ((.42,1),(.63,-1),(.78,1)): cuts.append(Polygon([(cx(t)+s*.12,y0+L*t+.05),(cx(t)+s*.75,y0+L*t+.33),(cx(t)+s*.75,y0+L*t+.47)]))
    f=g.difference(unary_union(cuts)); slab(f,-.03,.06,b,.022)
    inner=A.scale(g,.55,.8,origin=(cx(.6),y0+L*.55)).difference(unary_union(cuts)); slab(inner,.02,.035,M['silver'],.014)
    tube([(cx(t/20),y0+L*t/20,.05) for t in range(0,20)],.036,b)
    ring(cx(0),y0-.02,0,.085,.028,b); gem(cx(.17),y0+L*.17,.06,.1,'#2C5BE0',b)
    blue=satin('#1D3F9A'); x0=cx(0)
    tube([(x0,y0-.08,0),(x0+.25,y0-.02,.04),(x0+.62,y0+.22,.05),(x0+.86,y0+.42,.02),(x0+.93,y0+.3,0)],.024,blue)
    ball(x0+.62,y0+.22,.05,.07,mat('bd','#2C5BE0',.7,.06,1)); tx,ty=x0+.93,y0+.3
    lathe([(0,.02),(.06,0),(.1,-.04),(.1,-.18),(.08,-.21),(0,-.21)],b,'Y',48,(tx,ty,0)); random.seed(4)
    for i in range(140):
        a=random.random()*2*pi; r=.08*math.sqrt(random.random()); sp=1.9+random.random()*.5
        tube([(tx+r*cos(a),ty-.18,r*sin(a)),(tx+r*sp*cos(a)*.95,ty-.52,r*sp*sin(a)),(tx+r*sp*1.05*cos(a)+.01,ty-.9-random.random()*.03,r*sp*sin(a))],.0085,blue)
def sticker(shape,pad=.13):
    s=shape.buffer(pad,32).buffer(.05,32).buffer(-.05,32); slab(s,-.06,.06,pearl(),.025)
def cloud(x,y,s,z,m,h=.2):
    c=unary_union([disc(.3*s,x-.42*s,y),disc(.42*s,x,y+.14*s),disc(.32*s,x+.42*s,y+.02*s),rrect(x-.7*s,y-.3*s,x+.72*s,y+.02*s,.15*s)]); slab(c,z,h,m,h*.48,8); return c
def sticker_star():
    s=mv(star(5,1.4,.7,.05),0,-.1); sticker(s,.12); slab(s.buffer(.02),0,.06,glitter('#1B2A78',.5),.02)
    fstar(0,-.1,.05,1.3,.58,.02,M['silver'],5,.05); fstar(0,-.1,.1,1.2,.52,.42,mat('sg','#FFC53A',1,.27),5,.05,bev=.012)
    gem(0,-.1,.48,.13,'#D5162C',M['silver'])
def sticker_mug():
    coral=mat('glz','#D9382F',0,.1,1); g=M['gold']
    prof=[(0,-.95),(.42,-.95),(.5,-.9),(.62,-.6),(.7,-.2),(.72,.3),(.74,.36),(.7,.38),(.66,.34),(.64,.2),(0,.2)]
    base=unary_union([rrect(-1.0,-1.22,.86,.62,.3),disc(.52,.72,-.22),rrect(-.62,.4,.42,1.45,.3)]); sticker(base,.06)
    T=dict(rx=22,sc=(1,1,.55),t=(-.1,0,.32))
    xf(lathe([(0,-1.0),(.7,-1.0),(.98,-.9),(1.0,-.87),(.95,-.86),(.6,-.94),(0,-.94)],coral,'Y'),**T); xf(lathe([(.955,-.885),(.99,-.895),(1.01,-.87),(.98,-.85),(.95,-.86)],g,'Y'),**T)
    xf(tube([(.64,.14,0),(.98,.2,0),(1.12,-.12,0),(.98,-.46,0),(.6,-.58,0)],.085,coral),**T)
    xf(lathe(prof,coral,'Y'),**T); xf(lathe([(.665,.34),(.7,.39),(.75,.365),(.735,.31)],g,'Y'),**T); xf(lathe([(0,.22),(.65,.22)],enamel('#4A2212'),'Y'),**T)
    for x,z,r in ((-.2,.12,18),(.16,-.1,-20),(.12,.3,40)):
        bpy.ops.mesh.primitive_cube_add(size=.24); o=bpy.context.object; o.parent=ROOT; o.data.materials.append(M['cream']); d=o.modifiers.new('b','BEVEL'); d.width=.07; d.segments=5; o.data.shade_smooth()
        o.location=(x,.27,z); o.rotation_euler=(0,0,0); xf(o,rx=0); xf(o,**T)
    h=unary_union([disc(.17,-.125,.05),disc(.17,.125,.05),Polygon([(-.275,-.03),(.275,-.03),(0,-.33)])]).buffer(.03).buffer(-.08,16).buffer(.06,16); h=A.scale(h,1.25,1.25,origin=(0,0))
    slab(mv(h.buffer(.035),-.1,-.2),.62,.12,g,.05); slab(mv(h.buffer(-.03),-.1,-.2),.72,.05,glitter('#F2BE4A',.9),.02)
    # steam that curls into a heart
    for s in (1,-1): tube([(-.1+s*.04,.62,.2),(-.1-s*.12,.78,.2),(-.1+s*.1,.96,.2),(-.1+s*.36,1.2,.2),(-.1+s*.24,1.42,.2),(-.1,1.26,.2)],.045,pearl('#FFF3E2',.35,380))
def crescent(R1,R2,dx,dy,z,h,m,n=64):
    """A crescent moon with a sharp ridge, like folded gold."""
    a0=radians(18); v=[];f=[]
    d=math.hypot(dx,dy); th=math.atan2(dy,dx); k=(R1*R1-R2*R2+d*d)/(2*d); al=math.acos(k/R1); be=math.atan2(math.sqrt(R1*R1-k*k),k-d)
    for i in range(n+1):
        t=i/n; a=th+al+(2*pi-2*al)*t; b=th+be+(2*pi-2*be)*t
        o=(R1*cos(a),R1*sin(a)); q=(dx+R2*cos(b),dy+R2*sin(b)); e=sin(pi*t)**.6
        mx=(o[0]*.55+q[0]*.45,o[1]*.55+q[1]*.45)
        v+=[(*o,0),(*o,.05),(*mx,.05+h*e),(*q,.05),(*q,0)]
    for i in range(n):
        for k in range(4): a=i*5+k; f.append((a,a+1,a+6,a+5))
    o=mesh(v,f,m,loc=(0,0,z)); o.data.shade_smooth(); o.data.set_sharp_from_angle(angle=radians(25)); return o
def sticker_moon():
    g=M['gold']; back=disc(1.36,0,0); slab(back.buffer(.12),-.06,.06,pearl(),.025); slab(back,0,.05,g,.02); slab(disc(1.27),.03,.04,glitter('#1B2A78',.45),.01)
    ring(0,0,.06,1.3,.05,g); rope(0,0,.09,1.3,.045,g,110)
    crescent(1.02,.84,.42,.3,.07,.32,g)
    for x,y,r in ((.42,.62,.27),(.86,.12,.16),(.2,.02,.12),(.78,.78,.09),(-.02,.42,.08)): fstar(x,y,.07,r,r*.42,r*.4,M['spark'],5,.03)
    cl=pearl('#FFFFFF',.2,400); cloud(.62,-.82,.62,.1,cl,.24); cloud(-.62,-1.0,.42,.1,cl,.2)
    # a little owl asleep on the moon
    br=mat('ow','#8A4B25',0,.45,.4); cr=mat('oc','#F6D9A8',0,.45,.4); X,Y=.08,-.42
    def egg(x,y,z,r,m,s): o=ball(x,y,z,r,m); o.scale=s; return o
    egg(X,Y,.3,.3,br,(1,1.12,.75)); egg(X,Y-.06,.42,.2,cr,(1,1.1,.6)); egg(X,Y+.2,.38,.25,br,(1.1,.85,.8))
    for s in (1,-1):
        slab(Polygon([(X+s*.08,Y+.36),(X+s*.27,Y+.3),(X+s*.27,Y+.56)]).buffer(.02),.3,.14,br,.05); egg(X+s*.115,Y+.21,.53,.1,cr,(1,1,.5))
        slab(LineString([(X+s*.115+.062*cos(a),Y+.215+.045*sin(a)) for a in [pi+pi*i/12 for i in range(13)]]).buffer(.014),.575,.02,M['ink'],.008); egg(X+s*.27,Y-.04,.32,.17,mat('ow2','#6B3517',0,.45,.4),(.5,1.2,.8))
    fstar(X,Y+.13,.56,.05,.03,.04,mat('bk','#F2A516',.2,.2,1),3,.02,-pi/2)
def sticker_plane():
    white=pearl('#FFFFFF',.1,360); blue=mat('pb','#8FC6F2',.15,.25,.6); g=M['gold']
    N=(1.32,1.0,.42); L=(-1.3,.36,.5); C=(-.52,-.3,.42); F=(-.3,-.98,.08); D=(-.1,-.42,.4); Rr=(.62,-.98,.55)
    fp=unary_union([Polygon([p[:2] for p in t]) for t in ((N,L,C),(N,C,F),(N,F,D),(N,D,Rr))])
    c1=cloud(-.62,-.72,.95,0,pearl('#DCEBFF',.2,420),.22); c2=cloud(.62,-.62,.62,0,pearl('#DCEBFF',.2,420),.18); slab(unary_union([fp.buffer(.05),c1,c2,disc(.2,-1.12,.86),rrect(-1.2,.3,-.6,.9,.1)]).buffer(.1,32).buffer(.12,32).buffer(-.12,32),-.07,.06,pearl(),.025)
    def tri(p,q,r,m): o=mesh([p,q,r],[(0,1,2)],m); s=o.modifiers.new('s','SOLIDIFY'); s.thickness=.03; s.offset=0
    tri(N,L,C,white); tri(N,C,F,blue); tri(N,F,D,mat('pb2','#5F9FDB',.15,.25,.6)); tri(N,D,Rr,white)
    lerp=lambda a,b,t:tuple(a[i]+(b[i]-a[i])*t for i in range(3))
    reds=enamel('#D5162C'); blues=enamel('#1D3F9A')
    for a,b in ((L,C),(D,Rr)):
        k=9
        for i in range(k):
            t0,t1=(i+.18)/k,(i+.72)/k; sk=.05
            q=[lerp(a,b,t0),lerp(a,b,t1),lerp(lerp(a,b,min(1,t1+sk)),N,.1),lerp(lerp(a,b,min(1,t0+sk)),N,.1)]; q=[(x,y,z+.022) for x,y,z in q]
            mesh(q,[(0,1,2,3)],reds if i%2 else blues)
    for a,b in ((L,N),(N,Rr),(N,C),(N,D)): tube([a,b],.016,g,smooth=False)
    h=unary_union([disc(.17,-.125,.05),disc(.17,.125,.05),Polygon([(-.275,-.03),(.275,-.03),(0,-.33)])]).buffer(.03).buffer(-.08,16).buffer(.06,16)
    slab(mv(A.scale(h,.62,.62,origin=(0,0)),-1.12,.88),0,.14,mat('rh','#D5162C',.6,.1,1),.06)
    for x,y in ((-.92,.74),(-.76,.66),(-.6,.6)): ball(x,y,.03,.035,g)

G=dict(sticker_star=(sticker_star,(4,-14,-7)),sticker_mug=(sticker_mug,(4,-14,-3)),sticker_moon=(sticker_moon,(4,-14,4)),sticker_plane=(sticker_plane,(4,-14,0)),
 ribbon_bookmark=(ribbon_bookmark,(4,-22,-16)),feather_bookmark=(feather_bookmark,(-6,-16,-12)),
 first_prize=(first_prize,(-9,-20,0)),best_listener=(best_listener,(-9,-20,0)),storyteller=(storyteller,(-9,-20,0)),night_owl=(night_owl,(-9,-20,0)),class_monitor=(class_monitor,(-9,-16,0)),
 trophy=(trophy,(16,-14,0)))

def scene():
    global ROOT
    bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene; mats()
    s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.samples=SAMPLES; s.cycles.use_denoising=True; s.cycles.max_bounces=6
    s.render.resolution_x=s.render.resolution_y=SIZE; s.render.film_transparent=True
    s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'
    s.view_settings.view_transform='Khronos PBR Neutral'
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; n=w.node_tree; bg=n.nodes['Background']
    tc=n.nodes.new('ShaderNodeTexCoord'); sp=n.nodes.new('ShaderNodeSeparateXYZ'); mp=n.nodes.new('ShaderNodeMapRange'); mp.inputs[1].default_value=-1
    r=n.nodes.new('ShaderNodeValToRGB'); e=r.color_ramp.elements
    e[0].position=0; e[0].color=(.3,.24,.18,1); e[1].position=1; e[1].color=(1,.98,.95,1)
    for p,c in ((.4,(.42,.36,.3,1)),(.52,(.62,.58,.54,1)),(.62,(.4,.38,.36,1)),(.8,(.95,.93,.9,1))): x=e.new(p); x.color=c
    n.links.new(tc.outputs['Generated'],sp.inputs[0]); n.links.new(sp.outputs[1],mp.inputs[0]); n.links.new(mp.outputs[0],r.inputs[0]); n.links.new(r.outputs[0],bg.inputs[0]); bg.inputs[1].default_value=.8
    import mathutils
    def area(loc,size,pw,col=(1,1,1)):
        l=bpy.data.lights.new('a','AREA'); l.energy=pw; l.size=size[0]; l.shape='RECTANGLE'; l.size_y=size[1]; l.color=col
        o=bpy.data.objects.new('a',l); o.location=loc; o.rotation_euler=(-mathutils.Vector(loc)).to_track_quat('-Z','Y').to_euler(); s.collection.objects.link(o)
    area((-4,5,6),(3.5,3.5),420,(1,.97,.92)); area((5,1,5),(1.2,5),160,(.95,.97,1)); area((-1,-5,4),(5,1),50,(1,.9,.8)); area((0,4,-4),(5,2),200); area((-9,4,8),(5,7),120,(1,.98,.95)); area((-2,9,7),(8,2),260)
    cam=bpy.data.cameras.new('c'); cam.lens=84; o=bpy.data.objects.new('c',cam); o.location=(0,.05,10.4); s.collection.objects.link(o); s.camera=o
    ROOT=bpy.data.objects.new('root',None); s.collection.objects.link(ROOT)

def fit(k,margin=.04):
    from PIL import Image
    p=f'gifts-out/{k}.png'; im=Image.open(p); b=im.getchannel('A').point(lambda v:255 if v>8 else 0).getbbox()
    assert b[0]>0 and b[1]>0 and b[2]<im.width and b[3]<im.height,(k,'cut off',b)
    im=im.crop(b); n=int(max(im.size)/(1-2*margin)); o=Image.new('RGBA',(n,n),(0,0,0,0)); o.paste(im,((n-im.width)//2,(n-im.height)//2)); o.save(p)

if __name__=='__main__':
    for k,(fn,rot) in G.items():
        if ONLY and k not in ONLY: continue
        scene(); fn(); ROOT.rotation_euler=[radians(a) for a in rot]
        bpy.context.scene.render.filepath=f'gifts-out/{k}.png'; bpy.ops.render.render(write_still=True); fit(k)
