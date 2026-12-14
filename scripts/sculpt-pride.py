"""Rebuild the three quadruped bosses in Blender 5.3, in background mode."""
from math import sin, cos, pi, sqrt, radians
from pathlib import Path
import random
import bpy
import numpy as np
from mathutils import Vector as V

ROOT = Path(__file__).resolve().parents[1]
STUDIO = ROOT / 'build/boss-studio'
OUT = ROOT / 'public/art/bosses'
OUT.mkdir(exist_ok=True, parents=True)

bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene.render.fps = 30
scene.frame_start, scene.frame_end = 1, 49
random.seed(7832)

# Sculpt in game space and rotate exactly once into Blender Z-up coordinates.
def xyz(p):
    x,y,z=p
    return x,-z,y

X,Y,Z = V((1,0,0)), V((0,1,0)), V((0,0,1))
blood=0x690d25
scarlet=0xb91c34
garnet=0x8c132d
lacquer=0xe34642
wine=0x410f20
hide=0x611827
ink=0x211421
ebony=0x392638
gold=0xe6a347
ochre=0x945028
brass=0xb26d2f
gleam=0xffdb87
bone=0xffdfab
flame=0xffb626

verts, faces, colors, surface, bones, weights = [], [], [], [], {}, {}
def joint(name, origin, parent=None):
    global active
    active=name
    bones[name]=(origin,parent)
    weights[name]=[]
def choose(name):
    global active
    active=name
def vert(p, color, value=1):
    index=len(verts)
    verts.append(xyz(p))
    weights[active].append(index)
    gain=value*random.uniform(.938,1.052)
    colors.append(tuple(min(1,gain*((color>>shift&255)/255)**2.2) for shift in (16,8,0))+(1,))
    return index
def face(indices, mat=0):
    faces.append(indices)
    surface.append(mat)
def strip(a,b,mat=0):
    for i in range(len(a)):
        j=(i+1)%len(a)
        face((a[i],a[j],b[j],b[i]),mat)

def curve(points,steps):
    v=[V(p) for p in points]
    for i in range(len(v)-1):
        a,b,c,d=v[max(i-1,0)],v[i],v[i+1],v[min(i+2,len(v)-1)]
        for k in range(steps):
            t=k/steps
            yield .5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3)
    yield v[-1]

def tube(points,color,n=9,steps=2,mat=0,aspect=1,rib=0,assign=None,axis=None):
    path=list(curve(points,steps))
    p=[V(v[:3]) for v in path]
    guide=V(axis) if axis is not None else X
    prev=None
    for i,center in enumerate(p):
        if assign: choose(assign(i/(len(p)-1)))
        d=(p[min(i+1,len(p)-1)]-p[max(i-1,0)]).normalized()
        if abs(d.dot(guide))>.98:guide=Y if abs(d.y)<.9 else Z
        u=(guide-d*d.dot(guide)).normalized()
        guide=u
        v=d.cross(u)
        radius=max(.0004,path[i][3])
        pulse=1 if not rib else (1.045 if i%rib==0 else .97)
        ring=[]
        for j in range(n):
            a=2*pi*j/n
            pos=center+radius*pulse*(u*cos(a)+v*sin(a)*aspect)
            col=color(i/(len(p)-1),a) if callable(color) else color
            ring.append(vert(pos,col,(.86+.14*sin(a))*(.68 if rib and i%rib==1 else 1)))
        if prev: strip(prev,ring,mat)
        else: face(tuple(reversed(ring)),mat)
        prev=ring
    face(tuple(prev),mat)

def muscle(p,size,color,mat=0,n=12,rings=7,tilt=0,roll=0):
    p=V(p)
    a,b,c=size
    u=V((cos(roll),sin(roll),0))
    v=V((-sin(roll)*cos(tilt),cos(roll)*cos(tilt),sin(tilt)))
    w=u.cross(v)
    prev=None
    for i in range(rings+1):
        theta=(i/rings-.5)*(pi-.012)
        ring=[]
        for j in range(n):
            angle=j*2*pi/n
            q=p+cos(theta)*(a*u*cos(angle)+b*v*sin(angle))+w*c*sin(theta)
            ring.append(vert(q,color,.88+.115*sin(angle)))
        if prev:strip(prev,ring,mat)
        else:face(tuple(reversed(ring)),mat)
        prev=ring
    face(tuple(prev),mat)

def scale(p,outward,toward,w,length,height,col,mat=0,edge=None):
    # The curled point stands proud of the following plate and casts a narrow shadow.
    o=V(outward).normalized()
    a=V(toward)
    a=(a-o*o.dot(a)).normalized()
    b=a.cross(o)
    center=V(p)
    outline=[(0,-.51,-.23),(.76,-.35,-.14),(1,.013,0),(.62,.339,.26),(0,.737,.61),(-.62,.339,.26),(-1,.013,0),(-.76,-.35,-.14)]
    ring=[vert(center+b*x*w+a*y*length+o*z*height,edge or col,.73 if y<0 else 1.19) for x,y,z in outline]
    peak=vert(center+o*height+a*length*.042,col,1.19)
    keel=vert(center-o*height*.61,col,.51)
    for i in range(8):
        j=(i+1)%8
        face((ring[i],ring[j],peak),mat)
        face((ring[j],ring[i],keel),mat)

def spur(a,b,c,r,color=ebony,tip=bone,mat=0):
    tube([(*a,r),(*b,r*.59),(*c,.0006)],lambda t,_:color if t<.57 else tip,n=8,steps=3,mat=mat)
def gem(p,s,col=gleam,mat=1):
    muscle(p,(s,s*.83,s),col,mat,7,4)


def crystal(base,tip,r,material=1):
    d=V(tip)-V(base)
    mid=V(base)+d*.51
    tube([(*base,r*.51),(*mid,r),(*tip,.0004)],trim,5,1,material)
    tube([(*mid,r*.22),(*(V(tip)+d*.067),.001)],light,5,1,2)
def armor(p,n,size):
    scale(p,n,(0,-.96,-.34),size,size*1.58,size*.39,steel,1,trim)
    scale(V(p)+V(n)*size*.24,n,(0,-.96,-.34),size*.68,size*1.04,size*.27,steel,1,trim)
    gem(V(p)+V(n)*size*.51,size*.121,light,2)

for model in ['Skoll','Aurelion','PaleRider']:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    bpy.context.preferences.filepaths.save_version=0
    scene.render.fps=30
    scene.frame_start,scene.frame_end=1,49
    verts, faces, colors, surface, bones, weights = [], [], [], [], {}, {}
    wolf=model=='Skoll'
    lion=model=='Aurelion'
    horse=model=='PaleRider'
    fur,pale,shadow,steel,trim,light,emission={
        'Skoll':(0x889fd1,0xe0eeff,0x42567b,0x3a4662,0xb3d2ef,0x319aff,(.016,.33,1,1)),
        'Aurelion':(0xce8241,0xffdda1,0x8c411c,0x9d5716,0xffc54b,0xffc230,(1,.38,.006,1)),
        'PaleRider':(0x152537,0xd4e1de,0x102132,0x344454,0x8299a6,0x17ffff,(.002,.78,.91,1))
    }[model]
    # TripoSR gives X across the body, +Y toward the tail and Z up. Robust
    # cross sections preserve silhouette while rejecting isolated floaters.
    cloud=STUDIO/'fullbody'/(model+'.npz')
    if cloud.exists():
        v=np.load(cloud)['vertices']
        v=(v-v.min(0))/np.ptp(v,axis=0)
        def heights(pos):
            return np.percentile(v[np.abs(v[:,1]-pos)<.05,2],[3,50,97])*1.6
        plume_floor,plume_mid,plume_top=heights(.90)
        mane_top=heights(.30)[2]
    else:
        plume_floor,plume_mid,plume_top,mane_top={
            'Skoll':(.448,.832,1.264,1.44),'Aurelion':(.768,1.12,1.424,1.52),
            'PaleRider':(.32,.592,1.024,1.456)}[model]
    bone=0xffdfab
    h=.866 if horse else .742
    radius=.235 if lion else .205
    joint('Chest',(0,h,0))
    tube([(0,h,-.719,.046),(0,h,-.553,radius),(0,h+.018,-.394,radius*1.11),
          (0,h+.041,-.193,radius*.825),(0,h,.084,radius),(0,h,.279,radius*1.19),(0,h,.459,radius*.704),(0,h,.52,.073)],
          lambda t,a:fur if sin(a)>-.61 else shadow,20,4,aspect=1.26)
    for s in (-1,1):
        if horse:
            for j in range(7):
                z=.255-j*.108
                tube([(0,h+.254,z,.023),(s*.161,h+.18,z-.031,.026),(s*.235,h-.026,z-.052,.022),
                      (s*.168,h-.196,z-.107,.012)],pale,7,3)
                gem((s*.224,h+.044,z-.047),.017,light,2)
        else:
            for i in range(7):
                z=.204-i*.119
                for j in range(4):
                    a=.113+j*.401
                    n=(s*sin(a),cos(a),0)
                    p=(n[0]*radius,h+radius*1.24*n[1],z)
                    scale(p,n,(s*.21,-.39,-1),.067,.162,.041,fur if j%2 else shadow,0,pale if j==2 and wolf else None)
    for j in range(5):
        z=.19-j*.159
        scale((0,h+.26,z),Y,-Z,.165,.219,.047,steel,1,trim)
        if not horse:crystal((0,h+.289,z),(0,h+.401,z-.107),.035)
    joint('Neck',(0,h,.271),'Chest')
    y=1.248 if horse else 1.118 if wolf else 1.077
    z=.647 if horse else .678
    tube([(0,h,.274,.238),(0,h+.157,.356,.229),(0,y-.086,z-.161,.169),(0,y,z,.134)],fur,18,4)
    if horse:
        for s in (-1,1):
            for i in range(6):
                t=i/5
                armor((s*(.164-.044*t),.966+.295*t,.332+.18*t),(s,.34,-.11),.123-.036*t)
            for i in range(3):
                zz=.21-.044*i
                spur((s*.279,.844,zz),(s*.325,.672,zz-.016),(s*.334,.405+.062*i,zz-.085),.039,0x14515a,0x197877)
        # Wind-swept ribbons of spectral hair, interleaved with bright curling wisps.
        for i in range(24):
            a=i/23
            x=.107*sin(i*2.41)
            b=.941+a*(mane_top-.152-.941)
            c=.196+a*.385
            tube([(x,b,c,.037),(x*1.56,b+.148,c-.157,.046),(x*2,b+.191,c-.352,.028),
                  (x*2.64,b+.142+.094*cos(i),c-.53,.016),(x*2.51,b+.22+.076*sin(i),c-.711,.001)],
                 light if i%3==0 else 0x0d999e,7,3,2 if i%3==0 else 0)
    else:
        for j in range(3):
            for i in range(25):
                a=2*pi*(i+j*.43)/25
                n=V((sin(a),cos(a),0))
                c=V((0,y-.044-j*.064,z-.019-j*.116))
                k=.418 if lion else .367
                tip=c+n*(k+random.uniform(-.021,.048))+V((0,-.051,-.211))
                tube([(*(c+n*.128),.081),(*(c+n*.254-Z*.067),.068),(*tip,.0006)],
                     random.choice([fur,shadow,trim if lion else pale]),7,2)
                if lion and j in (1,2) and i%2==0:
                    # Large lanceolate amber facets form the outer ring of the mane.
                    tip=c+n*((mane_top-y+.157) if j==1 else .485)-Z*(.307 if j==1 else .159)
                    base=c+n*.159
                    mid=base.lerp(tip,.536)
                    tube([(*base,.047),(*mid,.109),(*tip,.001)],lambda t,a:0xffc134 if cos(a)>.11 else 0xc9580f,5,1,1)
                    line=mid.lerp(tip,.76)
                    tube([(*(mid+Z*.102),.012),(*(line+Z*.032),.001)],light,5,1,2)
        if wolf:
            for s in (-1,1):
                for j in range(5):
                    for i in range(4):
                        a=.36+i*.449
                        o=V((s*sin(a),cos(a),0))
                        c=V((0,y-.023-j*.038,z-.093-j*.078))
                        p=c+o*.205
                        tip=c+o*(.358+.021*sin(i+j))-Z*(.344+.033*i)+Y*.076
                        tube([(*p,.043),(*(p.lerp(tip,.452)+Y*.047),.079),(*tip,.001)],
                             random.choice([fur,pale,0xbacdf1]),7,3)
                for j in range(3):
                    tube([(s*.183,.999,.68,.033),(s*.209+.022*cos(j*2),.846,.654,.028),
                          (s*.236+.018*cos(j*2),.716,.647,.021),(s*.249,.607,.67,.001)],pale,7,4)
                tube([(s*.233,.753,.649,.049),(s*.237,.713,.646,.046)],steel,9,2,1)
                gem((s*.237,.731,.691),.011,light,2)
    joint('Head',(0,y,z-.103),'Neck')
    skull=pale if horse else fur
    muscle((0,y,z),(.191,.182,.21),skull,n=17,rings=11)
    nose=z+(.345 if horse else .334 if wolf else .253)
    ny=y-(.244 if horse else .06)
    tube([(0,y,z,.144),(0,y-.016,z+.111,.121),(0,ny+.019,nose-.081,.092),
          (0,ny,nose,.086)],skull if horse else pale,13,4,aspect=.931)
    if not horse:
        muscle((0,ny+.017,nose+.022),(.077,.048,.048),ink)
    for s in (-1,1):
        ex=s*.108
        if lion:
            muscle((s*.164,y+.11,z-.015),(.085,.088,.058),fur)
            muscle((s*.179,y+.11,z+.021),(.056,.059,.038),shadow)
            muscle((s*.062,ny-.015,nose-.017),(.079,.068,.074),pale)
            for j in range(3):gem((s*(.077+j*.014),ny-.012+j*.012,nose+.051-j*.009),.005,shadow,0)
        else:
            amp=.312 if wolf else .268
            tube([(s*.124,y+.087,z-.052,.091),(s*.164,y+.187,z-.109,.068),(s*.211,y+amp,z-.144,.001)],fur,9,3,aspect=.68)
            scale((s*.164,y+.192,z-.062),(s*.39,.34,1),(s*.27,1,-.47),.041,.135,.012,ink)
        muscle((ex,y+.019,z+.147),(.066,.048,.052),ink,roll=s*.41)
        muscle((ex,y+.017,z+.183),(.046,.023,.024),light,2,roll=s*.48)
        tube([(s*.018,y+.017,z+.218,.013),(s*.105,y+.077,z+.166,.031),
              (s*.197,y+.133,z+.079,.009)],skull,9,3)
        muscle((s*.048,ny+.013,nose+.034),(.019,.031 if horse else .012,.018),ink)
        for j in range(5):
            u=j*.033
            fx=(.064+.008*j)*s
            yy=ny-.044+u*(.58 if horse else .043)
            spur((fx,yy,nose-u),(fx,yy-.032,nose-u+.004),(fx-s*.012,yy-(.111 if j==1 else .057),nose-u),.013,bone,pale)
        if horse:
            tube([(s*.066,ny-.061,nose-.046,.014),(s*.119,ny+.089,nose-.129,.02),(s*.174,y-.011,z+.066,.018),
                  (s*.119,y+.113,z-.136,.021)],steel,9,3,1)
            for j in range(15):
                t=j/14
                p=(s*(.189+.119*sin(pi*t)),y-.093-.356*t-.142*sin(pi*t),z+.033-.578*t)
                gem(p,.024,trim if j%2 else steel)
        else:
            for i in range(5):
                c=V((s*.143,y+.027-i*.036,z+.071))
                spur(c,c+V((s*.076,-.016,-.032)),c+V((s*.144,-.061,-.092)),.041,fur,pale)
    scale((0,y+.141,z+.118),(0,.69,.711),(0,-.49,.861),.173,.243,.046,steel,1,trim)
    scale((0,y+.175,z+.15),(0,.69,.711),(0,-.49,.861),.083,.155,.052,trim,1)
    crystal((0,y+.183,z+.173),(0,y+(.465 if lion else .254),z+.168),.049)
    for s in (-1,1):
        tube([(0,y+.135,z+.184,.017),(s*.126,y+.149,z+.104,.031),(s*.227,y+.093,z+.026,.007)],steel,7,3,1)
        if lion:crystal((s*.065,y+.165,z+.043),(s*.166,y+.338,z-.046),.053)
    # Each horn has a separate rising profile, a metal collar and an inset crest.
    for s in (-1,1):
        if wolf:
            path=[(s*.103,y+.126,z+.04,.069),(s*.173,y+.241,z-.006,.062),
                  (s*.267,y+.31,z-.147,.046),(s*.298,y+.408,z-.24,.027),(s*.249,y+.514,z-.238,.001)]
        elif lion:
            path=[(s*.108,y+.164,z+.061,.071),(s*.194,y+.254,z+.057,.069),
                  (s*.297,y+.331,z-.098,.052),(s*.315,y+.421,z-.213,.028),(s*.26,y+.535,z-.169,.001)]
        else:
            path=[(s*.086,y+.112,z+.068,.042),(s*.125,y+.204,z+.079,.038),
                  (s*.158,y+.29,z+.028,.031),(s*.154,y+.365,z-.079,.016),(s*.128,y+.398,z-.16,.001)]
        tube(path,lambda t,a:trim if cos(a)>.536 else steel,11,5,1,rib=3)
        if wolf:
            tube([(a,b,c+r,r*.132) for a,b,c,r in path[:4]],light,5,3,2)
    if wolf:
        # Raised rhomboid crest and two nested brow rails, following the iron helm silhouette.
        for s in (-1,1):
            tube([(0,y+.062,z+.225,.015),(s*.093,y+.144,z+.189,.024),
                  (s*.207,y+.167,z+.077,.023),(s*.265,y+.082,z-.042,.002)],steel,8,3,1)
            tube([(0,y+.092,z+.224,.008),(s*.114,y+.168,z+.159,.011),
                  (s*.218,y+.183,z+.053,.004)],trim,7,3,1)
            for j in range(4):
                a=j*.21
                spur((s*.184,y-.066-j*.047,z-.106),(s*(.293+a*.07),y-.072-j*.053,z-.161),
                     (s*(.396+a*.078),y-.092-j*.069,z-.23),.047,fur,pale)
        scale((0,y+.183,z+.189),(0,.31,1),-Y,.072,.183,.041,steel,1,trim)
        scale((0,y+.183,z+.225),(0,.31,1),-Y,.043,.118,.021,light,2)
        crystal((0,y+.212,z+.064),(0,y+.362,z-.005),.055)
    if lion:
        for s in (-1,1):
            for j in range(4):
                a=.34+j*.497
                p=V((s*.194*sin(a),y+.193*cos(a),z-.015))
                crystal(p,p+V((s*.178*sin(a),.19*cos(a),-.014)),.059)
    joint('Jaw',(0,y-.086,z+.06),'Head')
    tube([(0,y-.067,z+.05,.112),(0,ny-.117,nose-.126,.085),(0,ny-.126,nose-.017,.069)],
         skull,12,4,aspect=.49)
    muscle((0,ny-.091,nose-.083),(.066,.021,.096),0x691b31)
    for s in (-1,1):
        spur((s*.055,ny-.126,nose-.038),(s*.058,ny-.087,nose-.028),(s*.051,ny-.068,nose-.018),.012,pale,bone)
    if lion:spur((0,ny-.116,nose-.06),(0,ny-.188,nose-.08),(0,ny-.259,nose-.11),.069,pale,fur)
    for s,side in [(-1,'R'),(1,'L')]:
        for back in (False,True):
            limb=('Hind' if back else 'Fore')+'.'+side
            z=-.49 if back else .301
            x=s*.185
            joint(limb,(x,h,z),'Chest')
            knee=(s*.219,h*.556,z+(.106 if back else -.077))
            hock=(s*.235,.245,z+(-.094 if back else .012))
            wrist=(s*.235,.103,z+(-.036 if back else .079))
            tube([(x,h+.146,z,.094),(s*.196,h-.026,z,.154 if back else .132),
                  (s*.221,h*.721,z+(.074 if back else -.044),.114),(*knee,.083)],
                 fur,13,4,aspect=1.26)
            for j in range(3):
                armor((s*(.296-.007*j),h+.053-j*.091,z),(s,.33,.018),.167-j*.018)
            if not horse:
                for j in range(3):crystal((s*.29,h+.114,z-.081*j),(s*.39,h+.282-j*.04,z-.105-j*.088),.037)
            joint('Shin.'+limb,knee,limb)
            tube([(*knee,.081),(*hock,.067),(*wrist,.052)],pale if wolf else fur,12,4)
            mid=V(hock).lerp(V(wrist),.49)
            tube([(*hock,.081),(*mid,.074),(*wrist,.066)],lambda t,a:trim if t<.18 or t>.81 else steel,10,4,1)
            armor(mid+Z*.061,Z,.079)
            joint('Foot.'+limb,wrist,'Shin.'+limb)
            x,y,z=wrist
            if horse:
                tube([(x,.114,z,.059),(x,.069,z+.011,.076),(x,.009,z+.029,.093)],ink,11,2,1,aspect=1.193)
                tube([(x,.041,z+.026,.089),(x,.028,z+.027,.092)],light,11,1,2,aspect=1.18)
            else:
                muscle((x,.075,z+.033),(.101,.071,.112),fur)
                for i in range(4):
                    toe=x+(i-1.5)*.049
                    depth=z+.126-abs(i-1.5)*.018
                    muscle((toe,.045,depth),(.035,.044,.057),pale,n=8,rings=5)
                    spur((toe,.047,depth+.019),(toe,.048,depth+.055),(toe,.002,depth+.088),.019,ink,trim)
    if horse:
        tail=[(0,h+.051,-.59,.113),(.028,plume_top-.04,-.848,.136),(.045,.796,-1.01,.125),
              (.036,plume_mid+.014,-.927,.094),(.064,.513,-1.199,.116),
              (.091,plume_floor,-1.302,.082),(.103,.159,-1.146,.008)]
    elif lion:
        tail=[(0,h,-.561,.054),(.033,.707,-.81,.045),(.081,.621,-.962,.039),
              (.171,.672,-1.139,.034),(.197,.8,-1.247,.032),(.203,.96,-1.251,.028),
              (.188,plume_mid,-1.179,.054)]
    else:
        tail=[(0,h,-.552,.107),(.019,.722,-.773,.146),(.081,plume_mid-.171,-.981,.184),
              (.097,plume_mid-.058,-1.178,.211),(.128,plume_mid+.116,-1.226,.194),
              (.114,plume_top-.178,-1.134,.138),(.086,plume_top-.04,-1.032,.035)]
    for i,p in enumerate(tail[:-1]):joint('Tail.%d'%i,p[:3],'Tail.%d'%(i-1) if i else 'Chest')
    def tailJoint(t):return 'Tail.%d'%min(5,int(t*6))
    tube(tail,fur,12,5,assign=tailJoint)
    if lion:
        choose('Tail.5')
        tube([(.203,.94,-1.251,.066),(.194,1.017,-1.226,.058)],gold,10,2,1)
        for side in (-1,1):gem((.196+side*.056,.987,-1.239),.027,light,2)
        for j in range(13):
            a=j*pi*2/13
            tube([(.189,.991,-1.231,.029),(.174+.067*sin(a),plume_mid+.013,-1.181+.069*cos(a),.064),
                  (.128+.129*sin(a),plume_top-.139+.11*cos(a),-1.04,.058),
                  (.096+.154*sin(a),plume_top-.168+.131*cos(a),-.874,.023),
                  (.082+.151*sin(a),plume_top-.274+.134*cos(a),-.819,.001)],
                 random.choice([fur,trim,0xe9a044,pale]),7,3)
    elif horse:
        for j in range(16):
            a=j*2*pi/16
            tube([(x+r*cos(a),y+r*sin(a),z+.111*sin(a+i*.24),.046 if i<5 else .021 if i==5 else .001)
                  for i,(x,y,z,r) in enumerate(tail)],
                 light if j%4==0 else 0x119998,7,5,2 if j%4==0 else 0,assign=tailJoint)
    else:
        # Sweep overlapping tufts around the articulated plume's changing tangent.
        for i,(x,y,z,r) in enumerate(curve(tail,2)):
            choose(tailJoint(i/12))
            tangent=V(tail[min(6,i//2+1)][:3])-V(tail[max(0,i//2-1)][:3])
            tangent.normalize()
            bitan=tangent.cross(X).normalized()
            for j in range(10):
                a=(j+i*.43)*pi/5
                n=cos(a)*X+bitan*sin(a)
                c=V((x,y,z))
                tip=c+n*(r+.093)+tangent*.194+Y*(.057*sin(a)+.053)
                tube([(*(c+n*r*.54),.049),(*(c+n*(r+.023)+tangent*.064),.067),(*tip,.001)],
                     random.choice([fur,0xbfd5f9,pale if i>6 else shadow]),7,3)
    # Paint the sculpt per vertex and multiply by a packed seamless grain map for close-ups.
    if horse:
        for name, indices in weights.items():
            if name.startswith('Foot.'):
                for i in indices:
                    x,z,y=verts[i]
                    verts[i]=(x,z,.001+.79*(y+.023))
    mesh=bpy.data.meshes.new(model+' • relief and scale mail')
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    body=bpy.data.objects.new(model,mesh)
    scene.collection.objects.link(body)
    paint=mesh.color_attributes.new(name='Pigment',type='BYTE_COLOR',domain='POINT')
    mesh.color_attributes.active_color=paint
    paint.data.foreach_set('color',np.asarray(colors,dtype=np.float32).ravel())
    uv=mesh.uv_layers.new(name='Grain')
    uv.data.foreach_set('uv',np.asarray([((verts[l.vertex_index][0]+verts[l.vertex_index][1]*.384)*2.4,
                               (verts[l.vertex_index][2]+verts[l.vertex_index][1]*.566)*2.4) for l in mesh.loops],dtype=np.float32).ravel())
    tex=bpy.data.images.new('Fired scale patina',width=256,height=256,alpha=False)
    noise=np.random.default_rng(233).normal(0,.037,(256,256))
    a,b=np.mgrid[:256,:256]*pi/128
    patina=np.clip(.934+noise+.03*np.sin(12*a+3*np.cos(6*b))*.84+.041*np.cos(b*5+np.sin(7*a)),.68,1)
    tex.pixels.foreach_set(np.stack((patina,patina,patina,np.ones_like(patina)),axis=-1).astype('f').ravel())
    tex.pack()
    for index,(name,metal,roughness) in enumerate([('Guard hairs',.12,.47),('Inlaid metal',.61,.33),('Spirit glow',.17,.21),('Wine silk',.08,.56)]):
        mat=bpy.data.materials.new(name)
        mat.use_nodes=True
        node=mat.node_tree.nodes.get('Principled BSDF')
        node.inputs['Metallic'].default_value=metal
        node.inputs['Roughness'].default_value=roughness
        attr=mat.node_tree.nodes.new('ShaderNodeVertexColor')
        attr.layer_name='Pigment'
        attr.location=(-659,271)
        if index==2:
            node.inputs['Emission Color'].default_value=emission
            node.inputs['Emission Strength'].default_value=3.4
            mat.node_tree.links.new(attr.outputs['Color'],node.inputs['Base Color'])
        else:
            image=mat.node_tree.nodes.new('ShaderNodeTexImage')
            image.image=tex
            image.location=(-717,-34)
            mix=mat.node_tree.nodes.new('ShaderNodeMixRGB')
            mix.blend_type='MULTIPLY'
            mix.inputs[0].default_value=1
            mix.location=(-322,240)
            mat.node_tree.links.new(image.outputs['Color'],mix.inputs[1])
            mat.node_tree.links.new(attr.outputs['Color'],mix.inputs[2])
            mat.node_tree.links.new(mix.outputs[0],node.inputs['Base Color'])
        mesh.materials.append(mat)
    mesh.polygons.foreach_set('material_index',np.asarray(surface,dtype=np.int32))
    for poly in mesh.polygons:
        poly.use_smooth=len(poly.vertices)==4

    arm=bpy.data.armatures.new(model+' skeleton')
    rig=bpy.data.objects.new(model+' rig',arm)
    scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active=rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for name,(head,parent) in bones.items():
        bone=arm.edit_bones.new(name)
        bone.head=xyz(head)
        bone.tail=bone.head+V((0,.065,0))
        if parent:bone.parent=arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    body.parent=rig
    mod=body.modifiers.new('Articulation','ARMATURE')
    mod.object=rig
    for name,ids in weights.items():
        body.vertex_groups.new(name=name).add(ids,1,'REPLACE')

    def pose(name,rx=0,ry=0,rz=0,offset=(0,0,0)):
        b=rig.pose.bones[name]
        b.rotation_mode='XYZ'
        b.rotation_euler=xyz((rx,ry,rz))
        b.location=xyz(offset)
        b.keyframe_insert(data_path='rotation_euler',frame=frame)
        b.keyframe_insert(data_path='location',frame=frame)

    for frame in range(1,50,2):
        t=(frame-1)*pi/24
        rise=.009*(1-cos(2*t))
        pose('Chest',offset=(0,rise,0))
        pose('Neck',.039*sin(2*t),.061*sin(t))
        pose('Head',-.047*sin(2*t-.27),-.032*sin(t))
        pose('Jaw',.043*(1+sin(t-.7)))
        for i in range(6):
            pose('Tail.%d'%i,.043*sin(t-i*.58),.093*sin(t-i*.623))
        for s,side in [(-1,'R'),(1,'L')]:
            for back in (False,True):
                limb=('Hind' if back else 'Fore')+'.'+side
                ph=t+pi*(s<0)+pi*back
                stride=.208*sin(ph)
                flex=max(0,cos(ph))*.28
                pose(limb,stride-.54*flex)
                pose('Shin.'+limb,flex)
                pose('Foot.'+limb,-stride-.46*flex)
                bpy.context.view_layer.update()
                foot=rig.pose.bones['Foot.'+limb]
                delta=V((0,0,bones[foot.name][0][1]+.058*max(0,cos(ph))**2-foot.head.z))
                foot.location=foot.parent.matrix.to_3x3().inverted()@delta
                foot.keyframe_insert(data_path='location',frame=frame)

    rig.animation_data.action.name='Walk'
    scene.frame_set(1)
    bpy.context.view_layer.update()
    mesh.calc_loop_triangles()
    print('SCULPT',len(mesh.loop_triangles),'triangles',len(bones),'bones',flush=True)
    bpy.ops.export_scene.gltf(filepath=str(OUT/(model+'.glb')),export_format='GLB',export_yup=True,
        export_animations=True,export_animation_mode='ACTIONS',export_frame_range=True,export_force_sampling=True,
        export_materials='EXPORT',export_vertex_color='ACTIVE',export_image_format='AUTO',export_texcoords=True,
        export_cameras=False,export_lights=False,export_extras=False)
    # Blender parents the skinned mesh to the untransformed armature. glTF treats skin
    # matrices as global, so make the mesh a sibling of this identity node on export.
    import json,struct
    asset=OUT/(model+'.glb')
    binary=asset.read_bytes()
    offset=20+struct.unpack_from('<I',binary,12)[0]
    doc=json.loads(binary[20:offset])
    for root in doc['scenes'][0]['nodes'][:]:
        parent=doc['nodes'][root]
        if set(parent) <= {'children','name'}:
            for child in parent.get('children',[])[:]:
                if 'skin' in doc['nodes'][child]:
                    parent['children'].remove(child)
                    doc['scenes'][0]['nodes'].append(child)
    encoded=json.dumps(doc,ensure_ascii=False,separators=(',',':')).encode('utf-8')
    encoded+=b' '*(-len(encoded)%4)
    payload=struct.pack('<I4s',len(encoded),b'JSON')+encoded+binary[offset:]
    asset.write_bytes(binary[:8]+struct.pack('<I',12+len(payload))+payload)

    # Keep a studio camera and three-point lighting in the editable source alone.
    def orient(obj,point):
        obj.rotation_euler=(V(xyz(point))-obj.location).to_track_quat('-Z','Y').to_euler()
    def lamp(name,pos,power,size,col):
        data=bpy.data.lights.new(name,'AREA')
        data.energy=power
        data.shape='DISK'
        data.size=size
        data.color=col
        ob=bpy.data.objects.new(name,data)
        scene.collection.objects.link(ob)
        ob.location=xyz(pos)
        orient(ob,(0,.73,0))
    world=bpy.data.worlds.new('Blue hour')
    scene.world=world
    world.color=(.028,.037,.058)
    lamp('Softbox',(2.5,4.5,2.5),410,3.4,(1,.86,.76))
    lamp('Edge',(-3,2,-2),550,2.8,(.66,.79,1))
    lamp('Bounce',(-2,.68,2.5),136,2.3,(1,.68,.55))
    cam=bpy.data.objects.new('Portrait',bpy.data.cameras.new('Portrait'))
    scene.collection.objects.link(cam)
    cam.location=xyz((2.6,2.65,4.4))
    orient(cam,(0,.736,-.18))
    cam.data.type='ORTHO'
    cam.data.ortho_scale=3.04
    scene.camera=cam
    scene.render.engine='CYCLES'
    scene.cycles.samples=3
    scene.cycles.use_denoising=True
    scene.render.resolution_x=540
    scene.render.resolution_y=510
    scene.render.resolution_percentage=100
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    rig.hide_set(True)
    body.select_set(True)
    bpy.context.view_layer.objects.active=body
    bpy.ops.wm.save_as_mainfile(filepath=str(STUDIO/(model+'.blend')))
    if '--preview' in __import__('sys').argv:
        scene.render.filepath=str(STUDIO/'temp'/(model+'-check.png'))
        bpy.ops.render.render(write_still=True)


