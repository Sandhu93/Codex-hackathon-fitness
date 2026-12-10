# Printable case, style B, for the rev 0.2 board. Frame: x right, y to rear, z=0 board underside (mm).
import cadquery as cq, os, json, sys
OUT='/mnt/user-data/outputs/B_case'; os.makedirs(OUT,exist_ok=True)
W,H,R=121.0,96.0,9.0
CX,CY=57.5,45.0
FLOOR,CEIL,ZB,ZT=-13.4,14.0,-15.2,16.0
HOLES=[(4,80),(57,86),(4,4),(111,4),(111,55)]          # M3 mounting holes on the board
LEDS=[(48,70),(48,67),(48,64)]
STOP=(76,36)
NOTCH_Y=[42,25]                                          # finger clip and shin sensor cables

def rbox(w,h,r,z1,z2,cx=CX,cy=CY):
    return cq.Workplane('XY').rect(w,h).extrude(z2-z1).edges('|Z').fillet(r).translate((cx,cy,z1))
def box(x1,x2,y1,y2,z1,z2):
    return cq.Workplane('XY').box(x2-x1,y2-y1,z2-z1,centered=False).translate((x1,y1,z1))
def cyl(x,y,d,z1,z2):
    return cq.Workplane('XY').circle(d/2).extrude(z2-z1).translate((x,y,z1))
def pill(x,y,w,h,z1,z2):
    return rbox(w,h,min(w,h)/2-0.01,z1,z2,x,y)

body=rbox(W,H,R,ZB,ZT).faces('>Z').edges().fillet(1.6).faces('<Z').edges().fillet(1.6)
cav=rbox(116.5,91.5,4.5,FLOOR,CEIL).faces('>Z').edges().fillet(4.0)
shell=body.cut(cav)
top=shell.intersect(rbox(160,140,1,0,40)); base=shell.intersect(rbox(160,140,1,-40,0))

# groove for the teal band
groove=rbox(W+2,H+2,R+1,-1.2,3.0).cut(rbox(W-2.4,H-2.4,R-1.2,-2,4))
top=top.cut(groove); base=base.cut(groove)
band=rbox(W-0.9,H-0.9,R-0.45,-1.15,2.95).cut(rbox(W-2.4,H-2.4,R-1.2,-2,4))

# strap wings, flush with the bottom so the base prints flat
for sgn in (-1,1):
    wing=rbox(70,17,6,ZB,ZB+4.0,CX,CY+sgn*(H/2+5.5))
    wing=wing.cut(pill(CX,CY+sgn*(H/2+8.0),54,5.0,-40,40)).faces('>Z').edges().fillet(1.2)
    base=base.union(wing.cut(rbox(W-2.4,H-2.4,R-1.2,-40,40)))

# screw posts: M3 x 12 from below, through the base post and the board, into the lid post
for x,y in HOLES:
    base=base.union(cyl(x,y,8.0,FLOOR-0.1,0.0))
    base=base.cut(cyl(x,y,6.0,ZB-1,-4.0)).cut(cyl(x,y,3.4,-4.2,0.5))
    top=top.union(cyl(x,y,6.4,1.6,CEIL+0.5).intersect(body))
    top=top.cut(cyl(x,y,2.6,1.0,10.5))
posts_keep=body                                           # nothing may stick out of the outline
base=base.cut(cyl(0,0,0.1,50,51)); 

# right side: pads and charger plug
cuts=[cq.Workplane('YZ').center(30,5.8).rect(17,10).extrude(14,both=True).edges('|X').fillet(2.0).translate((CX+W/2,0,0))]
# left side: open notches, so the sensor cables drop in before the lid closes
xl=CX-W/2
for yy in NOTCH_Y:
    n=box(xl-8,xl+8,yy-3.2,yy+3.2,-0.01,6.0).union(cq.Workplane('YZ').center(yy,6.0).circle(3.2).extrude(8,both=True).translate((xl,0,0)))
    cuts.append(n)
# front: on/off switch slot
cuts.append(cq.Workplane('XZ').center(36,4.5).slot2D(9,3.8).extrude(8,both=True).translate((0,CY-H/2,0)))
for c in cuts: top=top.cut(c); base=base.cut(c); band=band.cut(c)

# buzzer holes
for i in range(-2,3):
    for j in range(-2,3):
        if abs(i)+abs(j)<=3: top=top.cut(cyl(16+i*2.8,49+j*2.8,1.5,10,30))

# stop button: recess, hole and a cap held in by its own flange under the lid
sx,sy=STOP
top=top.cut(pill(sx,sy,31,17,ZT-1.0,ZT+3)).cut(pill(sx,sy,27,13,5,30))
cap=pill(sx,sy,26,12,13.0,ZT+0.4).faces('>Z').edges().fillet(1.2).union(pill(sx,sy,29.5,15.5,12.6,13.8))

# status light: clear part with a bar on top and a column down to the three LEDs
slot=pill(48,69,50,3.4,CEIL-1,ZT+1)
top=top.cut(slot)
column=box(46,50,62.5,71.5,3.4,CEIL)
top=top.cut(box(45.7,50.3,62.2,71.8,10,CEIL+0.01))
lamp=slot.intersect(body).union(column).union(box(23,73,66.5,71.5,CEIL-1.0,CEIL))
top=top.cut(box(22.8,73.2,66.3,71.7,CEIL-1.0,CEIL))

# switch cap and the two cable plugs
knob=cq.Workplane('XZ').center(35,4.5).slot2D(5.5,3.4).extrude(3.6).translate((0,CY-H/2+2.4,0))
knob=knob.union(box(29,41,CY-H/2+2.3,CY-H/2+3.1,1.75,7.4))
def plug(yy):
    prof=lambda r,t,x0: box(x0,x0+t,yy-r,yy+r,0.05,6.0).union(cq.Workplane('YZ').center(yy,6.0).circle(r).extrude(t).translate((x0,0,0)))
    g=prof(3.15,2.4,xl).union(prof(4.2,1.0,xl-1.0))
    hole=cq.Workplane('YZ').center(yy,6.0).circle(1.7).extrude(12,both=True).translate((xl,0,0))
    slit=box(xl-3,xl+5,yy-0.4,yy+0.4,-1,6.0)
    return g.cut(hole).cut(slit)

PARTS={'base':base,'lid':top,'band_teal':band,'stop_cap_red':cap,'light_pipe_clear':lamp,'switch_cap':knob,
       'cable_plug_clip':plug(NOTCH_Y[0]),'cable_plug_shin':plug(NOTCH_Y[1])}

board=[s.translate(cq.Vector(-50,140,0)) for s in cq.importers.importStep('/home/claude/hw/pcb/nmes_unit.step').solids().vals()]
bbb=[b.BoundingBox() for b in board]
def overlap(a,bb_a,b,bb_b):
    if bb_b.xmin>bb_a.xmax or bb_b.xmax<bb_a.xmin or bb_b.ymin>bb_a.ymax or bb_b.ymax<bb_a.ymin or bb_b.zmin>bb_a.zmax or bb_b.zmax<bb_a.zmin: return 0
    return a.intersect(b).Volume()

report={}
for k,v in PARTS.items():
    sols=v.solids().vals()
    hits=[]
    for s in sols:
        bs=s.BoundingBox()
        for b,bb in zip(board,bbb):
            vol=overlap(s,bs,b,bb)
            if vol>0.01: hits.append((round(vol,2),[round(a,1) for a in (bb.xmin,bb.xmax,bb.ymin,bb.ymax,bb.zmin,bb.zmax)]))
    report[k]=dict(solids=len(sols),valid=all(s.isValid() for s in sols),board_clashes=hits[:12])
keys=list(PARTS)
clash=[]
for i,a in enumerate(keys):
    for b in keys[i+1:]:
        vol=sum(x.intersect(y).Volume() for x in PARTS[a].solids().vals() for y in PARTS[b].solids().vals())
        if vol>0.05: clash.append((a,b,round(vol,2)))
report['part_clashes']=clash
print(json.dumps(report,indent=1))
if '--export' in sys.argv:
    asm=cq.Assembly(name='nmes_case_B')
    col={'base':(0.2,0.22,0.24),'lid':(0.89,0.87,0.84),'band_teal':(0.17,0.56,0.51),'stop_cap_red':(0.79,0.2,0.17),
         'light_pipe_clear':(0.6,0.95,0.85),'switch_cap':(0.55,0.58,0.6),'cable_plug_clip':(0.1,0.11,0.12),'cable_plug_shin':(0.1,0.11,0.12)}
    for k,v in PARTS.items():
        cq.exporters.export(v,f'{OUT}/{k}.step')
        # lid prints upside down, everything is exported sitting on z=0
        p=v.rotate((0,0,0),(1,0,0),180) if k=='lid' else v
        bb=p.val().BoundingBox()
        for s in p.solids().vals()[1:]: bb.add(s.BoundingBox())
        cq.exporters.export(p.translate((0,0,-bb.zmin)),f'{OUT}/{k}.stl',tolerance=0.04,angularTolerance=0.1)
        asm.add(v,name=k,color=cq.Color(*col[k]))
    asm.save(f'{OUT}/case_B_assembly.step')
