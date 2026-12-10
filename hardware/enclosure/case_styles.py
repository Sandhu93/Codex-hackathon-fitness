# Three case styles around the rev 0.2 board. Board-local frame, mm: x right, y towards rear, z=0 board underside.
import cadquery as cq, math, sys, os, json
OUT='/home/claude/hw/case/mesh'
CX,CY=57.5,45.0
FLOOR,CEIL=-13.4,14.0          # inside of the case
ZB,ZT=-15.2,16.0               # outside
SPLIT=0.0                      # top / base parting line

def rbox(w,h,r,z1,z2,cx=CX,cy=CY):
    return cq.Workplane('XY').rect(w,h).extrude(z2-z1).edges('|Z').fillet(r).translate((cx,cy,z1))
def cyl(x,y,d,z1,z2):
    return cq.Workplane('XY').circle(d/2).extrude(z2-z1).translate((x,y,z1))
def pill(x,y,w,h,z1,z2):
    return rbox(w,h,min(w,h)/2-0.01,z1,z2,x,y)

STYLE={
 'A_pebble':dict(W=124,H=99,R=14,top=8.0,bot=4.0,crown=1.6),
 'B_band'  :dict(W=121,H=96,R=9,top=1.6,bot=1.6,crown=0),
 'C_panel' :dict(W=121,H=96,R=10,top=5.0,bot=3.0,crown=0),
}
STOP={'A_pebble':(74,37),'B_band':(76,36),'C_panel':(76,36)}

def build(name):
    p=STYLE[name]; W,H,R=p['W'],p['H'],p['R']
    zt=ZT+p['crown']
    body=rbox(W,H,R,ZB,zt)
    if p['crown']:
        half=math.hypot(W/2,H/2); Rs=half**2/(2*p['crown'])
        body=body.intersect(cq.Workplane('XY').sphere(Rs).translate((CX,CY,zt-Rs)))
    body=body.faces('>Z').edges().fillet(p['top'])
    body=body.faces('<Z').edges().fillet(p['bot'])
    cav=rbox(116.5,91.5,4.5,FLOOR,CEIL)
    cav=cav.faces('>Z').edges().fillet(4.0)
    shell=body.cut(cav)
    big=lambda z1,z2: rbox(160,140,1,z1,z2)
    top=shell.intersect(big(SPLIT,40)); base=shell.intersect(big(-40,SPLIT))
    parts={}
    # strap wings (front and rear), 52 mm slot for the strap
    for sgn in (-1,1):
        yc=CY+sgn*(H/2+5.5)
        wing=rbox(70,17,6,ZB+0.6,ZB+4.6,CX,yc)
        wing=wing.cut(pill(CX,CY+sgn*(H/2+8.0),54,5.0,-40,40))
        wing=wing.faces('>Z').edges().fillet(1.2)
        base=base.union(wing.cut(cav))
    base=base.cut(rbox(116.5,91.5,4.5,FLOOR,SPLIT+0.01))
    # side openings
    def side_hole(x,y,z,d): return cq.Workplane('YZ').center(y,z).circle(d/2).extrude(14,both=True).translate((x,0,0))
    cuts=[]
    xl=CX-W/2
    for yy in (42,25): cuts.append(side_hole(xl,yy,6.0,6.4))
    plug=cq.Workplane('YZ').center(30,5.8).rect(17,10).extrude(14,both=True).edges('|X').fillet(2.0).translate((CX+W/2,0,0))
    cuts.append(plug)
    slot=cq.Workplane('XZ').center(37,4.5).slot2D(13,4.6).extrude(8,both=True).translate((0,CY-H/2,0))
    cuts.append(slot)
    for c in cuts: top=top.cut(c); base=base.cut(c)
    # speaker holes above the buzzer
    for i in range(-2,3):
        for j in range(-2,3):
            if abs(i)+abs(j)<=3: top=top.cut(cyl(16+i*2.8,49+j*2.8,1.5,10,30))
    # cable grommets and switch knob
    g=None
    for yy in (42,25):
        t=cq.Workplane('YZ').center(yy,6.0).circle(4.4).circle(2.2).extrude(3.0).translate((xl-1.4,0,0))
        g=t if g is None else g.union(t)
    parts['grommet']=g
    parts['knob']=cq.Workplane('XZ').center(34.5,4.5).slot2D(5.5,3.4).extrude(2.4).translate((0,CY-H/2+1.6,0))
    sx,sy=STOP[name]
    zsurf=zt                                   # top surface height near the middle
    if name=='A_pebble':
        rec=cyl(sx,sy,25,zsurf-3.4,zsurf+6)
        top=top.cut(rec)
        top=top.union(cyl(sx,sy,25,zsurf-5.0,zsurf-3.4)).cut(cyl(sx,sy,19.6,zsurf-8,zsurf+6))
        parts['stop']=cyl(sx,sy,18.6,zsurf-6,zsurf-0.6).faces('>Z').edges().fillet(2.6)
        strip=pill(48,64,6.0,24,CEIL-0.5,zsurf+1)
        parts['light']=strip.intersect(body.translate((0,0,0.05)))
        top=top.cut(strip)
    elif name=='B_band':
        band_out=rbox(W+2,H+2,R+1,-1.2,3.0).cut(rbox(W-2.4,H-2.4,R-1.2,-2,4))
        top=top.cut(band_out); base=base.cut(band_out)
        band=rbox(W-0.9,H-0.9,R-0.45,-1.2,3.0).cut(rbox(W-2.4,H-2.4,R-1.2,-2,4))
        for c in cuts: band=band.cut(c)
        parts['band']=band
        top=top.cut(pill(sx,sy,31,17,ZT-1.8,ZT+3)).cut(pill(sx,sy,27,13,0,30))
        parts['stop']=pill(sx,sy,26,12,ZT-5,ZT+0.4).faces('>Z').edges().fillet(1.2)
        strip=pill(48,69,50,3.4,CEIL-0.5,ZT+1)
        parts['light']=strip.intersect(body)
        top=top.cut(strip)
    else:
        plate=rbox(84,76,9,ZT-1.1,ZT,66,45)
        top=top.cut(rbox(84.4,76.4,9.2,ZT-1.1,ZT+5,66,45))
        dots=None
        for yy in (70,67,64):
            d=cyl(48,yy,2.5,CEIL-0.5,ZT+0.02); top=top.cut(d); plate=plate.cut(d)
            dots=d.intersect(body) if dots is None else dots.union(d.intersect(body))
        parts['light']=dots
        hole=cyl(sx,sy,22,0,30); top=top.cut(hole); plate=plate.cut(hole)
        parts['panel']=plate
        parts['ring']=cyl(sx,sy,21.8,ZT-2,ZT+0.2).cut(cyl(sx,sy,18.2,0,30))
        parts['stop']=cyl(sx,sy,17.6,ZT-5,ZT+0.8).faces('>Z').edges().fillet(1.6)
    parts['top']=top; parts['base']=base
    return parts

if __name__=='__main__':
    board=cq.importers.importStep('/home/claude/hw/pcb/nmes_unit.step').solids().vals()
    board=[s.translate(cq.Vector(-50,140,0)) for s in board]
    report={}
    for name in STYLE:
        parts=build(name)
        d=f'{OUT}/{name}'; os.makedirs(d,exist_ok=True)
        hits={}
        for k,v in parts.items():
            cq.exporters.export(v,f'{d}/{k}.stl',tolerance=0.05,angularTolerance=0.12)
            if k in ('top','base','band','panel','stop','light','ring'):
                for solid in v.solids().vals():
                    bb=solid.BoundingBox()
                    for i,b in enumerate(board):
                        o=b.BoundingBox()
                        if o.xmin>bb.xmax or o.xmax<bb.xmin or o.ymin>bb.ymax or o.ymax<bb.ymin or o.zmin>bb.zmax or o.zmax<bb.zmin: continue
                        vol=solid.intersect(b).Volume()
                        if vol>0.01:
                            hits.setdefault(k,[]).append((i,round(vol,2),[round(a,1) for a in (o.xmin,o.xmax,o.ymin,o.ymax,o.zmin,o.zmax)]))
        bbs=[s.BoundingBox() for v in parts.values() for s in v.solids().vals()]
        size=[round(max(b.xmax for b in bbs)-min(b.xmin for b in bbs),1),round(max(b.ymax for b in bbs)-min(b.ymin for b in bbs),1),round(max(b.zmax for b in bbs)-min(b.zmin for b in bbs),1)]
        report[name]=dict(size=size,solids={k:len(v.solids().vals()) for k,v in parts.items()},hits=hits)
        print(name,json.dumps(report[name]),flush=True)
