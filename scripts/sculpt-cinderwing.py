"""Rebuild the Cinderwing source and game mesh in Blender 5.3, in background mode."""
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
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene.render.fps = 30
scene.frame_start, scene.frame_end = 1, 49
random.seed(7832)
vesper = '--vesper' in __import__('sys').argv
species = 'Vesper' if vesper else 'Cinderwing'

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

if vesper:
    blood,scarlet,garnet,lacquer=0x251050,0x7539b8,0x432078,0xf598ff
    wine,hide,ink,ebony=0x130f38,0x34134c,0x14062a,0x202056
    gold,ochre,brass,gleam,bone,flame=0x80eaff,0x7963ac,0x38429c,0xd1ffff,0xeeceff,0x92ffff

verts, faces, colors, surface, bones, weights = [], [], [], [], {}, {}
def joint(name, origin, parent=None):
    global active
    active=name
    bones[name]=(origin,parent)
    weights[name]=[]
def choose(name):
    global active
    active=name
def silhouette(p,name):
    # Match the reference's wide planted stance, lifted chest and open wings.
    x,y,z=p
    if vesper:
        if name.startswith('Wing'):
            return xyz((x*1.38, .72+(y-.72)*.74,z*1.1))
        if name in ('Neck','Skull','Jaw'):
            f=min(1,max(0,(y-.65)/.44))
            return xyz((x*.94,y-.18*f,z+.39*f))
        if name.startswith('Tail'):
            return xyz((x*.65,y+.04+.24*max(0,-z-1.03),z*1.43))
        return xyz((x*.73,y,z))
    if name.startswith('Wing'):
        return xyz((x*1.105,y+.102*(y-.72),z*.71))
    if name in ('Skull','Jaw','Neck'):
        return xyz((x,y+.106*min(1,max(0,(y-.63)/.48)),z))
    if name.startswith('Tail'):
        return xyz((x,y,z-.085))
    low=min(1,max(0,(.63-y)/.54))
    return xyz((x*(1.13+.29*low),y,z*(1.12+.26*low) if z<0 else z+.079*low))

def vert(p, color, value=1):
    index=len(verts)
    verts.append(silhouette(p,active))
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

joint('Chest',(0,.52,0))
# Pelvis, abdomen, pronounced breast and near-vertical cervical column.
tube([(0,.51,-.648,.046),(0,.53,-.496,.166),(0,.514,-.327,.19),(0,.507,-.132,.168),
      (0,.55,.048,.229),(0,.59,.195,.248),(0,.643,.327,.191),(0,.71,.391,.117)],
     lambda t,a:hide if sin(a)<-.41 else garnet,22,4,aspect=1.16)
joint('Neck',(0,.642,.239),'Chest')
neck=[(0,.608,.255,.211),(0,.739,.327,.194),(0,.887,.335,.155),(0,1.002,.358,.122),
      (0,1.104,.414,.105),(0,1.18,.493,.117)]
tube(neck,lambda t,a:ochre if sin(a)>.7 else garnet,18,4,aspect=.91)
for i in range(9):
    t=i/8
    y=.694+.453*t
    z=.315+.131*t**3
    r=.197-.094*t
    scale((0,y,z+r*.9),(0,-.2,1),(0,-1,-.21),r*.71,.114,.029,brass,1,gold)
    if i%2==0:gem((0,y,z+r*.9+.026),.012)
    for s in (-1,1):
        for j in range(4):
            a=.692+j*.645
            normal=(s*sin(a),0,cos(a))
            p=(normal[0]*r,y+.02*(j%2),z+normal[2]*r*.94)
            scale(p,normal,(s*.31,-.88,-.48),r*.446,.14-.043*t,.031,random.choice([scarlet,garnet,scarlet]),0,lacquer if j==1 else None)
    spur((0,y,z-r*.83),(0,y+.031,z-r*1.32),(0,y+.063,z-r*1.65),.039,ebony,ink)
# Gold breastplate, spear point inlays and a fiery cabochon.
choose('Chest')
for i in range(5):
    y=.401+i*.064
    z=.422+.095*sin(i*.415)
    scale((0,y,z),(0,-.3,1),(0,-1,0),.118+i*.023,.149,.041,ochre,1,gold)
for s in (-1,1):
    tube([(0,.536,.537,.018),(s*.112,.636,.492,.022),(s*.214,.72,.339,.014),(s*.262,.796,.242,.002)],gold,8,3,1)
    for i in range(4):
        gem((s*(.046+.032*i),.59+.027*i,.528-.018*i),.009)
scale((0,.654,.521),Z,-Y,.077,.145,.027,gold,1,gleam)
scale((0,.656,.542),Z,-Y,.045,.106,.026,scarlet,1)
gem((0,.661,.569),.019,flame,2)

# Embossed border rails and interlocking chevrons over the sternum.
for sign in (-1,1):
    for j in range(4):
        y=.422+.059*j
        z=.474+.086*sin(j*.446)
        tube([(0,y,z,.006),(sign*.053,y+.041,z-.016,.009),
              (sign*(.103+.012*j),y+.067,z-.084,.004)],gleam,6,2,1)
        gem((sign*.05,y+.044,z-.012),.008,brass,1)
    for i in range(5):
        t=i/5
        y=.748+.392*t
        z=.512-.077*t+.072*t**3
        tube([(0,y,z+.011,.003),(sign*(.059-.019*t),y+.025,z+.003,.004),
              (sign*(.094-.027*t),y+.076,z-.058,.002)],gold,5,2,1)
# Zigzag molten seams follow the raised edges of the gorget.
for s in (-1,1):
    tube([(0,.54,.556,.004),(s*.047,.59,.552,.009),(s*.039,.616,.563,.005),
          (s*.09,.665,.531,.008),(s*.099,.688,.507,.004),(s*.168,.716,.428,.002)],flame,6,2,2)
# Distinct upper jaw and articulated mandible. Paired brow crests shelter the slit pupils.
joint('Skull',(0,1.141,.459),'Neck')
muscle((0,1.218,.537),(.164,.141,.181),garnet,n=18,rings=10)
tube([(0,1.235,.54,.131),(0,1.206,.634,.117),(0,1.187,.731,.085),(0,1.183,.785,.067),(0,1.176,.808,.018)],
     scarlet,14,3,aspect=.649)
muscle((0,1.141,.694),(.084,.024,.112),ink)
for s in (-1,1):
    # Crown spines and a second row of articulated cheek scales.
    for i in range(3):
        x=s*(.082+.035*i)
        spur((x,1.32-.027*i,.492),(x+s*.05,1.425-.031*i,.402),
             (x+s*.089,1.486-.043*i,.28-.027*i),.034,ebony,gold,1)
        scale((s*.157,1.235-.029*i,.562-.026*i),(s,.24,.32),
              (s*.48,-.42,-1),.038,.123,.025,garnet,0,gold)
    tube([(s*.034,1.306,.65,.005),(s*.103,1.315,.603,.008),
          (s*.136,1.34,.554,.002)],flame,6,2,2)
    # Fine relief around the brow ridges.
    for k in range(5):
        scale((s*(.046+k*.027),1.27+k*.017,.688-k*.026),
              (s*.24,.51,1),(s*.6,.59,-.62),.025,.08,.018,garnet,0,lacquer)
    if vesper:
        # Broad diagonal roots, recurved ice tips and a tiered fan of cheek fins.
        tube([(s*.08,1.27,.50,.104),(s*.23,1.39,.45,.091),(s*.41,1.49,.35,.072),
              (s*.49,1.57,.29,.048),(s*.465,1.67,.25,.028),(s*.293,1.824,.075,.001)],
              lambda t,a:gleam if t>.83 else gold if t>.37 else brass,12,6,1,rib=5)
        for i in range(4):
            scale((s*.132,1.244-.046*i,.526),(s,.4,.68),(s*.92,.43-.23*i,-.83),
                  .071,.272-.022*i,.043,scarlet,1,gold)
        spur((s*.05,1.32,.553),(s*.072,1.432,.55),(s*.106,1.529,.423),.041,scarlet,flame,2)
    else:
        # Swept ivory horns with heavy fluted roots and upturned inward tips.
        tube([(s*.092,1.269,.493,.071),(s*.193,1.283,.445,.094),(s*.322,1.281,.427,.087),
              (s*.421,1.304,.442,.077),(s*.442,1.381,.473,.058),(s*.397,1.458,.474,.041),
              (s*.306,1.533,.411,.022),(s*.243,1.584,.351,.002)],
             lambda t,a: bone if t>.66 else gold if t<.23 or .32<t<.36 else 0xc48655 if cos(a)>.0 else 0x744138,
             16,8,0,rib=4,axis=Y)
        spur((s*.316,1.268,.446),(s*.37,1.196,.44),(s*.326,1.141,.397),.042,ebony,gold,1)
    muscle((s*.113,1.246,.651),(.056,.044,.033),ink,n=10,rings=6,roll=.346*s)
    muscle((s*.118,1.245,.672),(.038,.02,.022),flame,2,12,7,roll=.352*s)
    muscle((s*.12,1.245,.694),(.006,.018,.004),ink,n=7,rings=4)
    gem((s*.112,1.253,.695),.0047,0xfff4b7,2)
    tube([(s*.023,1.243,.698,.014),(s*.103,1.287,.653,.026),(s*.169,1.329,.562,.031),(s*.201,1.359,.475,.002)],
         scarlet,9,3)
    muscle((s*.043,1.21,.772),(.018,.016,.029),wine,n=8,rings=4,tilt=.6)
    for j in range(4):
        y=1.264-j*.042
        z=.541+j*.009
        spur((s*.134,y,z),(s*.209,y+.017-j*.008,z-.059),(s*(.256-j*.008),y+.053-j*.042,z-.133),.034,garnet,ebony)
        scale((s*.149,y,z+.051),(s,.08,.29),(s*.3,-.4,-1),.044,.112,.022,scarlet,0,lacquer)
    for j in range(4):
        x=s*(.057+.013*j)
        z=.76-.034*j
        spur((x,1.153,z),(x+s*.002,1.117,z+.008),(x-s*.011,1.073+.012*j,z+.002),.012,bone,gleam)
    for i in range(3):
        scale((s*.055,1.337-i*.027,.496+i*.058),(s*.37,1,.3),(s*.3,.52,-1),.046,.116,.028,garnet,0,lacquer)
for i in range(4):
    y=1.331-.04*i
    z=.494+.069*i
    spur((0,y,z),(0,y+.066-i*.008,z-.023),(0,y+.134-i*.027,z-.076),.033,garnet,ink)
scale((0,1.299,.636),(0,.71,.7),Z,.047,.112,.029,brass,1,gold)
joint('Jaw',(0,1.121,.554),'Skull')
tube([(0,1.127,.57,.099),(0,1.09,.669,.088),(0,1.094,.764,.068),(0,1.104,.792,.009)],hide,12,3,aspect=.414)
spur((0,1.076,.754),(0,1.021,.724),(0,.993,.689),.029,gold,gleam,1)
for s in (-1,1):
    spur((s*.042,1.097,.774),(s*.049,1.122,.784),(s*.046,1.14,.785),.009,bone,gleam)

# Raised dorsal chevrons and swept, articulated tail.
choose('Chest')
for i in range(10):
    z=.214-i*.083
    y=.837-.137*(i/9)**.83
    for s in (-1,1):
        for j in range(4):
            a=.238+.37*j
            r=.23-.047*sin(pi*i/9)
            scale((s*r*sin(a),y-r*1.12*(1-cos(a)),z),(s*sin(a),cos(a),0),(.28*s,.1,-1),
                  .063,.142,.029,random.choice([blood,scarlet,garnet]))
    spur((0,y-.02,z),(0,y+.055,z-.041),(0,y+.111,z-.115),.044,ebony,ink)

tail=[(0,.534,-.435,.154),(.046,.502,-.682,.112),(.139,.412,-.88,.081),
      (.263,.321,-1.029,.064),(.406,.299,-1.173,.046),(.539,.336,-1.356,.031),(.59,.412,-1.538,.017)]
for i,p in enumerate(tail[:-1]):
    joint('Tail.%d'%i,p[:3],'Tail.%d'%(i-1) if i else 'Chest')
tube(tail,lambda t,a:brass if sin(a)>.54 else garnet,13,6,rib=3,assign=lambda t:'Tail.%d'%min(5,int(t*6)))
for i,p in enumerate(curve(tail,4)):
    choose('Tail.%d'%min(5,i//4))
    x,y,z,r=p
    for s in (-1,1):
        scale((x+s*r*.62,y+r*.73,z),(s*.7,.74,0),(.3,-.12,-1),r*.961,r*1.13+.043,r*.431,scarlet,0,lacquer if i%3==0 else None)
    spur((x,y+r*.81,z),(x+.015,y+r*1.45,z-r*.46),(x+.036,y+r*1.81,z-r*1.08),r*.38,ebony,ink)
for s in (-1,1):
    spur((.576,.393,-1.491),(.59+s*.071,.438,-1.584),(.575+s*.064,.493,-1.694),.033,garnet,gold,1)
scale((.593,.43,-1.553),Y,-Z,.078,.194,.044,garnet,1,gold)

for s,side in [(-1,'R'),(1,'L')]:
    for back in (False,True):
        limb=('Hind' if back else 'Fore')+'.'+side
        z=-.405 if back else .21
        x=.169*s
        joint(limb,(x,.551,z),'Chest')
        if back:
            tube([(x,.596,z,.128),(s*.204,.455,z+.037,.146),(s*.232,.326,z+.139,.097),
                  (s*.236,.278,z+.142,.073)],garnet,13,3,aspect=1.22)
            knee=(s*.239,.317,z+.135)
            hock=(s*.259,.179,z-.038)
            wrist=(s*.257,.082,z+.012)
        else:
            tube([(x,.677,z,.093),(s*.209,.565,z,.125),(s*.235,.451,z-.071,.092),(s*.241,.343,z-.079,.08)],garnet,13,3)
            knee=(s*.235,.366,z-.071)
            hock=(s*.242,.255,z+.008)
            wrist=(s*.258,.084,z+.062)
        muscle((s*.213,.498,z),(.112,.159,.135),blood)
        for i in range(3):
            for j in range(6):
                a=j*.644-.281
                scale((s*(.203+.122*sin(a)),.658-.071*i,z+.146*cos(a)),(s*sin(a),.263,cos(a)),(s*.32,-1,-.306),
                      .069,.138,.034,random.choice([garnet,scarlet]),0,gold if i==0 else lacquer)
        for i in range(3):
            spur((s*.246,.68,z-.074*i),(s*.316,.724,z-.087*i),(s*.379,.819,z-.116*i-.043),.037,ebony,ink)
        for j in range(5):
            center=V((s*.211,.515,z)).lerp(V(knee),.11+j*.168)
            for a in (.189,.677,1.133,1.663,2.101):
                n=V((s*sin(a),0,cos(a)))
                p=center+n*((.137 if back else .103)-.005*j)
                scale(p,n,(s*.175,-1,-.24),.042,.076,.018,
                      random.choice([blood,garnet,scarlet]),0,scarlet if j==1 else None)
        joint('Shin.'+limb,knee,limb)
        tube([(*knee,.079),(*hock,.066),(*wrist,.047)],hide,12,3)
        mid=V(hock).lerp(V(wrist),.42)
        tube([(*hock,.081),(*mid,.066),(*wrist,.053)],lambda t,a:gold if t<.12 or t>.91 else brass,11,4,1)
        scale((mid.x,mid.y+.013,mid.z+.064),Z,-Y,.077,.167,.035,ochre,1,gold)
        for hand in (-1,1):
            tube([(mid.x,mid.y-.074,mid.z+.082,.004),(mid.x+hand*.041,mid.y+.005,mid.z+.089,.006),
                  (mid.x+hand*.058,mid.y+.043,mid.z+.055,.003)],gleam,6,3,1)
        gem((mid.x,mid.y+.041,mid.z+.097),.014,scarlet,1)
        spur((hock[0]+s*.039,hock[1],hock[2]),(hock[0]+s*.076,hock[1]+.042,hock[2]-.058),
             (hock[0]+s*.089,hock[1]+.118,hock[2]-.12),.029,brass,gold,1)
        joint('Foot.'+limb,wrist,'Shin.'+limb)
        x,y,z=wrist
        muscle((x,.066,z+.021),(.095,.061,.116),garnet)
        for i in range(4):
            f=i-1.5
            toe=x+f*.057
            depth=z+.142-abs(f)*.018
            tube([(x+f*.027,.074,z+.039,.041),(toe,.054,depth-.035,.039),(toe,.042,depth,.029)],scarlet,8,2)
            spur((toe,.05,depth-.009),(toe+f*.007,.063,depth+.058),(toe+f*.019,.002,depth+.111),.031,brass,bone,1)
            scale((toe,.085,depth-.026),Y,Z,.028,.059,.012,garnet,0,lacquer)
    # Continuous, cambered membrane panels hanging between five knuckled wing fingers.
    name='Wing.'+side
    joint(name,(s*.117,.717,.109),'Chest')
    root=V((s*.128,.721,.101))
    elbow=V((s*.388,.943,-.286))
    hand=V((s*.768,1.376,.004))
    tube([(*root,.081),(*elbow,.066),(s*.589,1.105,-.176,.049),(*hand,.052)],blood,12,4)
    for i in range(9):
        t=(i+.34)/9
        p=root.lerp(elbow,t)
        for a in (-.31,.492,1.19):
            direction=V((s*cos(a),sin(a),.81)).normalized()
            scale(p+direction*(.066-.014*t),direction,elbow-root,.051,.096,.022,
                  random.choice([scarlet,garnet]),0,lacquer if i%3==0 else None)
    for t in (.282,.355,.807):
        tube([(*root.lerp(elbow,t-.023),.091-t*.018),(*root.lerp(elbow,t+.023),.091-t*.018)],gold,12,1,1)
    tips=[V((s*x,y,z)) for x,y,z in [(.182,.651,-.551),(.474,.646,-.883),(.833,.669,-1.021),(1.171,.611,-.836),(1.34,.588,-.358)]]
    if vesper:
        # Full-body flight study: a tall elbow, scalloped outer fingers and a hooked tip.
        tips=[V((s*x,y,z)) for x,y,z in [(.19,.56,-.49),(.51,.38,-.81),(.88,.42,-.91),(1.19,.5,-.65),(1.43,.81,-.29)]]
    def rib(j,t):
        p=hand.lerp(tips[j],t)
        bow=sin(pi*t)
        p+=V((s*(.089 if j>1 else -.059),.116,-.072))*bow
        return p
    for j in range(4):
        grid=[]
        for i in range(13):
            t=.004+.996*i/12
            row=[]
            for k in range(10):
                q=k/9
                u=sin(q*pi)
                p=rib(j,t).lerp(rib(j+1,t),q)
                p+=u*V((s*.019*sin(t*pi),.137*t**4-.057*sin(t*pi),.129*t**4-.041*sin(t*pi)))
                row.append(vert(p,0x7928cd if vesper else 0xcf2833,.28+.91*u**.51*(.59+.41*t)-.17*cos(q*pi*8)*t+.065*sin(72*t+23*q)))
            if grid:
                for k in range(9):
                    face((grid[-1][k],row[k],row[k+1],grid[-1][k+1]),3)
            grid.append(row)
    for j in range(4):
        for frac in (.29,.61):
            path=[]
            for i in range(9):
                t=.035+i*.117
                q=frac+.018*sin(8*t+j)
                u=sin(q*pi)
                p=rib(j,t).lerp(rib(j+1,t),q)
                p+=u*V((s*.019*sin(t*pi),.137*t**4-.057*sin(t*pi),.129*t**4-.041*sin(t*pi)))
                path.append((*p,.0041-.0025*t))
            tube(path,0x6e1027,5,1)
            # Branching capillaries and hot fissures at the wing roots.
            for branch in range(3):
                points=[]
                for step in range(6):
                    d=step/5
                    t=.18+.21*branch+.165*d
                    q=frac+.018*sin(8*t+j)+(.141 if branch%2 else -.134)*d**.7
                    p=rib(j,t).lerp(rib(j+1,t),q)
                    p+=sin(q*pi)*V((s*.019*sin(t*pi),.137*t**4-.057*sin(t*pi),.129*t**4-.041*sin(t*pi)))
                    points.append((*p,.005*(1-.88*d)))
                tube(points,flame if branch==0 else (0xc776ff if vesper else 0xf45235),5,1,2 if branch==0 else 0)
    for j in range(5):
        tube([(*rib(j,i/7),(.044 if j in (0,4) else .024)*(1-.77*i/7)) for i in range(8)],wine,8,2)
        if j in (0,4):
            for i in range(9):
                t=(i+.514)/10
                p=rib(j,t)
                scale(p+Y*.026,(s*.264,.782,.567),rib(j,t+.02)-p,.053-.023*t,.123,.025,scarlet,0,lacquer)
        p=tips[j]
        spur(p,p+V((s*.011,-.042,-.031)),p+V((-s*.017,-.097,-.039)),.014,brass,gold,1)
    for i in range(7):
        p=elbow.lerp(hand,i/7)
        scale(p+Y*.038,(0,1,.207),(s*.744,.433,.149),.066,.116,.031,scarlet,0,lacquer)
    muscle(hand,(.065,.06,.077),garnet)
    spur(hand,hand+V((-s*.053,.053,.081)),hand+V((-s*.076,.013,.148)),.039,brass,gleam,1)
    for j in range(3):
        p=hand.lerp(elbow,.13+j*.167)
        spur(p,p+V((s*.056,.076,-.017)),p+V((s*.119,.102,-.054)),.023,garnet,ink)

# Paint the sculpt per vertex and multiply by a packed seamless grain map for close-ups.
mesh=bpy.data.meshes.new('Cinderwing • relief and scale mail')
mesh.from_pydata(verts,[],faces)
mesh.update()
body=bpy.data.objects.new(species,mesh)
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
for index,(name,metal,roughness) in enumerate([('Vermilion scales',.12,.47),('Chased gold',.61,.33),('Sunfire',.17,.21),('Wine silk',.08,.56)]):
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    node=mat.node_tree.nodes.get('Principled BSDF')
    node.inputs['Metallic'].default_value=metal
    node.inputs['Roughness'].default_value=roughness
    attr=mat.node_tree.nodes.new('ShaderNodeVertexColor')
    attr.layer_name='Pigment'
    attr.location=(-659,271)
    if index==2:
        node.inputs['Emission Color'].default_value=(.16,.76,1,1) if vesper else (1,.28,.013,1)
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

arm=bpy.data.armatures.new('Cinderwing skeleton')
rig=bpy.data.objects.new(species+' rig',arm)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig
rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for name,(head,parent) in bones.items():
    bone=arm.edit_bones.new(name)
    bone.head=silhouette(head,name)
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
    rise=.075*sin(t-.5) if vesper else .009*(1-cos(2*t))
    pose('Chest',offset=(0,rise,0))
    pose('Neck',.039*sin(2*t),.061*sin(t))
    pose('Skull',-.047*sin(2*t-.27),-.032*sin(t))
    pose('Jaw',.043*(1+sin(t-.7)))
    for i in range(6):
        pose('Tail.%d'%i,.043*sin(t-i*.58),.093*sin(t-i*.623))
    for s,side in [(-1,'R'),(1,'L')]:
        pose('Wing.'+side,.043*sin(t),s*.069*sin(t+.9),s*(.415 if vesper else .202)*sin(t-.3))
        for back in (False,True):
            limb=('Hind' if back else 'Fore')+'.'+side
            if vesper:
                pose(limb,(.94 if back else .44)+.093*sin(t+back))
                pose('Shin.'+limb,-.38)
                pose('Foot.'+limb,.88)
                continue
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

rig.animation_data.action.name='Flight' if vesper else 'Walk'
scene.frame_set(1)
bpy.context.view_layer.update()
mesh.calc_loop_triangles()
print('SCULPT',len(mesh.loop_triangles),'triangles',len(bones),'bones',flush=True)
bpy.ops.export_scene.gltf(filepath=str(OUT/(species+'.glb')),export_format='GLB',export_yup=True,
    export_animations=True,export_animation_mode='ACTIONS',export_frame_range=True,export_force_sampling=True,
    export_materials='EXPORT',export_vertex_color='ACTIVE',export_image_format='AUTO',export_texcoords=True,
    export_cameras=False,export_lights=False,export_extras=False)
# Blender parents the skinned mesh to the untransformed armature. glTF treats skin
# matrices as global, so make the mesh a sibling of this identity node on export.
import json,struct
asset=OUT/(species+'.glb')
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
cam.data.ortho_scale=4.3 if vesper else 3.5
scene.camera=cam
scene.render.engine='CYCLES'
scene.cycles.samples=5
scene.cycles.use_denoising=True
scene.render.resolution_x=800
scene.render.resolution_y=740
scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
rig.hide_set(True)
body.select_set(True)
bpy.context.view_layer.objects.active=body
bpy.ops.wm.save_as_mainfile(filepath=str(STUDIO/(species+'.blend')))
if '--preview' in __import__('sys').argv:
    scene.render.filepath=str(STUDIO/('temp/'+species+'-check.png'))
    bpy.ops.render.render(write_still=True)

