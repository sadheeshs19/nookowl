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
      foil=mat('foil','#FFC22E',.8,.2,.6), holo=mat('holo','#FFFFFF',.75,.22,.6,holo=True), ink=mat('ink','#1C1917',0,.3,.8))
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

# ---------- shared medal parts
CY=-.5; R=.98
def ribbon(stripes,metal,w=.56,top=1.62,bot=.72):
    g=Polygon([(-w,top),(w,top),(w,bot+.34),(.13,bot),(-.13,bot),(-w,bot+.34)])
    total=sum(s[0] for s in stripes); x=-w
    for wd,c in stripes:
        x2=x+2*w*wd/total; slab(g.intersection(box(x,-9,x2+.0005,9)),-.04,.08,c,.012); x=x2
    slab(rrect(-w-.09,top-.05,w+.09,top+.13,.05),-.09,.18,metal,.045)
    ring(0,.6,0,.125,.034,metal)
    ring(0,CY+R+.04,0,.085,.036,metal,(0,radians(90),0))
def coin(metal,field,beads=True,edge=None):
    if edge is not None: slab(mv(edge,0,CY),-.1,.12,metal,.035)
    lathe([(0,-.09),(R-.04,-.09),(R,-.05),(R,.07),(R-.03,.12),(R-.09,.12),(R-.13,.075),(R-.13,.03),(0,.03)],metal,loc=(0,CY,0))
    lathe([(0,.036),(R-.13,.036)],field,loc=(0,CY,0))
    if beads:
        n=56
        for i in range(n):
            a=2*pi*i/n; ball((R-.18)*cos(a),CY+(R-.18)*sin(a),.045,.026,metal)

# ---------- gifts
def first_prize():
    w=cloth('#FFF6E6'); c=cloth('#B3202E'); ribbon([(2,c),(.5,w),(1.4,c),(.5,w),(2,c)],M['gold'])
    coin(M['gold'],M['goldmat'])
    for g in laurel(.6,0,CY-.02): slab(g,.03,.06,M['gold'],.022)
    text('1',0,CY+.02,.035,1.0,.08,M['gold'],bevel=.022)
def best_listener():
    t=cloth('#0F6B6B'); w=cloth('#F4F7F7'); ribbon([(1,t),(.7,w),(1.6,t),(.7,w),(1,t)],M['silver'])
    coin(M['silver'],enamel('#0E7C7B'))
    arc=Point(0,-.02).buffer(.5,96).difference(Point(0,-.02).buffer(.41,96)).intersection(box(-1,-.02,1,1))
    cups=unary_union([rrect(-.6,-.38,-.34,.08,.1),rrect(.34,-.38,.6,.08,.1)])
    slab(mv(unary_union([arc,cups]),0,CY),.03,.09,M['silver'],.035)
    for i,h in enumerate((.1,.22,.34,.22,.1)): slab(mv(rrect(-.032,-h/1.5,.032,h/1.5,.031),(i-2)*.115,CY-.12),.03,.06,M['silver'],.025)
def storyteller():
    g=cloth('#1F5A3C'); w=cloth('#E9C46A'); ribbon([(1.2,g),(.35,w),(2.2,g),(.35,w),(1.2,g)],M['bronze'])
    coin(M['bronze'],M['bronzemat'])
    def page(s):
        top=[(s*.02,.22)]+[(s*(.02+.56*t/12),.22+.13*sin(pi*(t/12)**.75)) for t in range(1,13)]
        bot=[(s*(.02+.56*t/12),-.3+.13*sin(pi*(t/12)**.75)) for t in range(12,-1,-1)]
        return Polygon(top+bot)
    for s in (1,-1):
        slab(mv(page(s).buffer(.045),0,CY-.05),.03,.045,M['bronze'],.018)
        slab(mv(page(s),0,CY-.02),.07,.045,M['cream'],.018)
        for k in range(3): slab(mv(LineString([(s*(.09+.42*t/8),.13-.12*k+.12*sin(pi*(t/8*.8+.1)**.75)-.02) for t in range(9)]).buffer(.013),0,CY-.04),.112,.012,M['bronzemat'],.004)
    for x,y,r in ((0,.56,.13),(-.27,.47,.075),(.27,.47,.075)): slab(mv(star(4,r,r*.36),x,CY+y),.03,.05,M['bronze'],.015)
def night_owl():
    n=cloth('#1C2657'); y=cloth('#F0B93A'); ribbon([(1.5,n),(.3,y),(.5,n),(.3,y),(1.5,n)],M['gold'])
    global R; keep=R; R=.84
    e=star(16,1.1,.86,.02); coin(M['gold'],enamel('#22306B'),False,e); R=keep
    eyes,holes,pup,tuft,beak=owl(.62,0,CY-.02)
    slab(unary_union(eyes),.03,.09,M['gold'],.03)
    for h in holes: slab(h,.075,.055,M['cream'],.015)
    for p in pup: slab(p,.12,.03,M['ink'],.012)
    for t in tuft: slab(t.buffer(.012),.03,.08,M['gold'],.02)
    slab(beak,.05,.1,M['gold'],.02)
    for x,yy,r in ((0,.5,.1),(-.28,.44,.05),(.3,.46,.06),(-.12,-.52,.05),(.2,-.47,.07)): slab(mv(star(4,r,r*.34),x,CY+yy),.03,.04,M['gold'],.01)
def class_monitor():
    g=enamel('#8E1B2B')
    slab(rrect(-1.32,.98,1.32,1.5,.12),-.08,.16,M['gold'],.05)
    slab(rrect(-1.23,1.06,1.23,1.42,.07),.075,.02,mat('bar','#7A1424',0,.75),.006)
    text('CLASS MONITOR',0,1.235,.09,.265,.02,M['gold'],SANS,.007,1.06)
    for x in (-.55,.55):
        ring(x,.9,0,.09,.028,M['gold']); ring(x,.76,0,.09,.028,M['gold'],(0,radians(90),0)); ring(x,.62,0,.09,.028,M['gold'])
    def shield(s):
        pts=[(-.86,.5),(0,.62),(.86,.5)]
        side=[(.86-.86*(t/16)**2.3,.5-1.9*(t/16)) for t in range(1,17)]
        p=Polygon([(-.86,.5),(-.43,.5),(0,.62),(.43,.5),(.86,.5)]+side+[(-x,y) for x,y in side[-2::-1]])
        return p.buffer(-.05,16).buffer(.05+s,16)
    slab(shield(.04),-.09,.18,M['gold'],.055); slab(shield(-.07),.08,.02,g,.008)
    slab(shield(-.105).difference(shield(-.13)),.09,.03,M['gold'],.01)
    slab(mv(star(5,.4,.17,.012),0,-.18),.09,.11,M['gold'],.045)
    for l in laurel(.5,0,-.2,6,-72,20,.2,.045): slab(l,.09,.05,M['gold'],.018)
def trophy():
    g=M['gold']
    outer=[(0,-.62),(.12,-.62),(.13,-.45),(.2,-.36),(.13,-.27),(.16,-.15),(.38,.02),(.62,.32),(.76,.75),(.82,1.2),(.88,1.28),(.88,1.34),(.8,1.34)]
    inner=[(.76,1.2),(.7,.78),(.55,.36),(.3,.12),(0,.05)]
    lathe(outer+inner,g,'Y'); lathe([(0,-.86),(.5,-.86),(.52,-.8),(.44,-.72),(.2,-.62),(0,-.6)],g,'Y')
    lathe([(0,-1.42),(.66,-1.42),(.68,-1.38),(.64,-.92),(.6,-.87),(0,-.87)],M['wood'],'Y')
    lathe([(.68,-1.44),(.72,-1.42),(.72,-1.36),(.67,-1.34)],g,'Y')
    for s in (1,-1): tube([(s*.8,1.08,0),(s*1.12,1.12,0),(s*1.28,.82,0),(s*1.08,.45,0),(s*.72,.24,0),(s*.5,.16,0)],.055,g)
    slab(mv(star(5,.33,.145,.01),0,.72),.7,.16,M['cream'],.025)
    slab(rrect(-.44,-1.29,.44,-1.0,.03),.58,.12,g,.015)
    text('BEST FRIEND',0,-1.145,.695,.125,.012,M['ink'],SANS,.001,1.05)
def ribbon_bookmark():
    c=satin('#B3202E'); w=.42
    # soft folds along the length
    n=60; seg=[]
    v=[];f=[]
    for i in range(n+1):
        t=i/n; y=1.6-3.0*t; z=.1*sin(t*5.2)+.05*sin(t*11)
        for k in range(9):
            x=-w+2*w*k/8; yy=y-(0 if t<1 else 0)
            if t>.86: yy=y+ (t-.86)/.14*.36*(1-abs(x)/w)
            v.append((x+.03*sin(t*6),yy,z+.02*cos(x*4)))
    for i in range(n):
        for k in range(8): a=i*9+k; f.append((a,a+9,a+10,a+1))
    me=bpy.data.meshes.new('r'); me.from_pydata(v,[],f)
    for p in me.polygons:p.use_smooth=True
    o=bpy.data.objects.new('r',me); add(o,c); s=o.modifiers.new('s','SOLIDIFY'); s.thickness=.035
    slab(rrect(-w-.06,1.5,w+.09,1.74,.05),-.06,.17,M['gold'],.04)
    slab(mv(star(5,.27,.12,.008),.02,.62),.1,.06,M['gold'],.022)
    for y in (.1,-.18,-.46): slab(mv(star(4,.075,.03),0,y),.11,.04,M['gold'],.01)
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
        for s in (1,-1):
            cuts.append(LineString([(cx(t)+s*.05,y0+L*t),(cx(t)+s*.62,y0+L*t+.36)]).buffer(.011))
    for t,s in ((.42,1),(.63,-1),(.78,1)): cuts.append(Polygon([(cx(t)+s*.12,y0+L*t+.05),(cx(t)+s*.7,y0+L*t+.33),(cx(t)+s*.7,y0+L*t+.47)]))
    slab(g.difference(unary_union(cuts)),-.03,.06,M['goldmat'],.018)
    tube([(cx(t/20),y0+L*t/20,.02) for t in range(0,20)],.034,b)
    ring(cx(0),y0-.02,0,.085,.026,b)
    red=satin('#1E5B8C'); x0=cx(0)
    tube([(x0,y0-.08,0),(x0+.25,y0-.02,.04),(x0+.62,y0+.22,.05),(x0+.86,y0+.42,.02),(x0+.93,y0+.3,0)],.022,red)
    tx,ty=x0+.93,y0+.3
    lathe([(0,.0),(.05,0),(.085,-.03),(.085,-.17),(.07,-.2),(0,-.2)],b,'Y',48,(tx,ty,0))
    random.seed(4)
    for i in range(110):
        a=random.random()*2*pi; r=.07*math.sqrt(random.random()); sp=1.9+random.random()*.5
        tube([(tx+r*cos(a),ty-.18,r*sin(a)),(tx+r*sp*cos(a)*.95,ty-.5,r*sp*sin(a)),(tx+r*sp*1.05*cos(a)+.01,ty-.86-random.random()*.03,r*sp*sin(a))],.0085,red)
def sticker(shape,pad=.13):
    slab(shape.buffer(pad,32).buffer(.05,32).buffer(-.05,32),-.05,.05,M['white'],.018)
def sticker_star():
    s=mv(star(5,1.38,.66,.05),0,-.1); sticker(s,.16)
    n=10; v=[(0,-.1,.42)]
    for z in (.1,0):
        for i in range(n): q=1.36 if i%2==0 else .64; a=pi/2+i*pi/5; v.append((q*cos(a),q*sin(a)-.1,z))
    f=[(0,1+i,1+(i+1)%n) for i in range(n)]+[(1+i,11+i,11+(i+1)%n,1+(i+1)%n) for i in range(n)]
    me=bpy.data.meshes.new('st'); me.from_pydata(v,[],f); o=bpy.data.objects.new('st',me); add(o,M['foil'])
    b=o.modifiers.new('b','BEVEL'); b.width=.035; b.segments=4; b.limit_method='ANGLE'; b.angle_limit=radians(8); o.data.shade_smooth()
def sticker_mug():
    body=rrect(-.85,-1.15,.55,.45,.26); handle=mv(disc(.46),.62,-.3).difference(mv(disc(.25),.62,-.3))
    st=[]
    for x in (-.52,-.15,.22): st.append(LineString([(x+.1*sin(t/10*2*pi),.68+.62*t/10) for t in range(11)]).buffer(.065))
    full=unary_union([body,handle]); sticker(unary_union([full]+st).buffer(.14).buffer(-.14))
    r=enamel('#E2574C'); slab(handle.difference(body.buffer(-.05)),0,.13,r,.06,8); slab(body,0,.2,r,.1,8)
    slab(rrect(-.74,.2,.44,.4,.1),.15,.09,enamel('#5A2E1C'),.04)
    for g in st: slab(g,0,.11,enamel('#F3C9A5'),.05,8)
    c=mv(disc(.12),0,0); h=unary_union([mv(disc(.17),-.125,.05),mv(disc(.17),.125,.05),Polygon([(-.275,-.03),(.275,-.03),(0,-.33)])]).buffer(.03).buffer(-.09,16).buffer(.06,16)
    slab(mv(h,-.15,-.4),.16,.1,M['cream'],.03)
def sticker_moon():
    m=disc(1.15,0,-.05).difference(disc(.98,.55,.25)).buffer(-.05,32).buffer(.05,32)
    stars=[mv(star(5,.36,.18,.03),.52,.5),mv(star(5,.2,.1,.02),.98,-.02),mv(star(5,.17,.085,.015),.3,-.12)]
    back=disc(1.38,0,-.02); slab(back.buffer(.12),-.05,.05,M['white'],.018); slab(back,0,.07,enamel('#33407A'),.03)
    slab(m,.05,.2,enamel('#FFD35C'),.1,8)
    for s in stars: slab(s,.05,.12,enamel('#FFE9A8'),.022,6)
    # a sleepy face
    slab(LineString([(-.78+.14*cos(a),-.18+.1*sin(a)) for a in [pi+pi*i/12 for i in range(13)]]).buffer(.026),.235,.03,M['ink'],.012)
    slab(disc(.085,-.62,-.44),.235,.02,enamel('#FF9E6B'),.008)
def sticker_plane():
    k=lambda p:Polygon(p)
    left=k([(1.35,1.0),(-1.35,.12),(-.52,-.22)]); fold=k([(1.35,1.0),(-.52,-.22),(-.42,-1.05)]); belly=k([(-.42,-1.05),(-.12,-.46),(1.35,1.0)]); right=k([(1.35,1.0),(-.12,-.46),(.62,-.92)])
    trail=[disc(.055,-.72-.24*i,-1.0-.12*i+.05*i*i) for i in range(3)]
    allp=unary_union([left,fold,belly,right]); sticker(unary_union([allp.buffer(.02)]+trail).buffer(.12).buffer(-.12))
    slab(left.buffer(-.01).buffer(.02),.02,.14,enamel('#7CC4F2'),.05); slab(right.buffer(-.01).buffer(.02),.02,.14,enamel('#5AAEE6'),.05)
    slab(fold,0,.08,enamel('#2F78B7'),.02); slab(belly,0,.06,enamel('#25629A'),.02)
    for t in trail: slab(t,0,.08,enamel('#5AAEE6'),.035)

G=dict(sticker_star=(sticker_star,(4,-14,-7)),sticker_mug=(sticker_mug,(4,-14,-6)),sticker_moon=(sticker_moon,(4,-14,4)),sticker_plane=(sticker_plane,(4,-14,0)),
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
