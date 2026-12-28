"""迷路の形。座標は 1000×1000 の中（y は下向き）。
parts : 上に重なる順。上の部品が下の部品を切り抜き、境目が太い線になる
solid : 目や窓など、通れない「ぬりつぶし」
"""
import math
import numpy as np
from shapely.geometry import Polygon, Point, box, LineString
from shapely.affinity import scale, rotate, translate
from shapely.ops import unary_union, polygonize
import shapely

def E(cx, cy, rx, ry=None, a=0):
    p = scale(Point(0, 0).buffer(1, 64), rx, ry or rx)
    return translate(rotate(p, a, origin=(0, 0)), cx, cy)

def spline(pts, n=24):
    """点を通るなめらかな閉曲線（求心カットマル・ロム）"""
    P = [np.array(p, float) for p in pts]; m = len(P); out = []
    for i in range(m):
        p0, p1, p2, p3 = P[i-1], P[i], P[(i+1) % m], P[(i+2) % m]
        t0 = 0; t1 = t0+np.linalg.norm(p1-p0)**.5; t2 = t1+np.linalg.norm(p2-p1)**.5; t3 = t2+np.linalg.norm(p3-p2)**.5
        for t in np.linspace(t1, t2, n, endpoint=False):
            a1 = (t1-t)/(t1-t0)*p0+(t-t0)/(t1-t0)*p1
            a2 = (t2-t)/(t2-t1)*p1+(t-t1)/(t2-t1)*p2
            a3 = (t3-t)/(t3-t2)*p2+(t-t2)/(t3-t2)*p3
            b1 = (t2-t)/(t2-t0)*a1+(t-t0)/(t2-t0)*a2
            b2 = (t3-t)/(t3-t1)*a2+(t-t1)/(t3-t1)*a3
            out.append(tuple((t2-t)/(t2-t1)*b1+(t-t1)/(t2-t1)*b2))
    return Polygon(out).buffer(0)

def soft(g, r_out, r_in=None):
    """角を丸める。r_out=出っぱり、r_in=へこみ"""
    r_in = r_out if r_in is None else r_in
    g = g.buffer(-r_out, 32).buffer(r_out, 32)
    return g.buffer(r_in, 32).buffer(-r_in, 32) if r_in else g

def mirror(g): return scale(g, -1, 1, origin=(500, 0))

def heart():
    pts = []
    for i in range(400):
        t = 2*math.pi*i/400
        x = 16*math.sin(t)**3
        y = 13*math.cos(t)-5*math.cos(2*t)-2*math.cos(3*t)-math.cos(4*t)
        pts.append((500+x*30, 460-y*30))
    return dict(parts=[soft(Polygon(pts), 22, 10)], solid=[])

def star():
    p = []
    for i in range(10):
        r = 520 if i % 2 == 0 else 285
        a = -math.pi/2+i*math.pi/5
        p.append((500+r*math.cos(a), 540+r*math.sin(a)))
    return dict(parts=[soft(Polygon(p), 42, 30)], solid=[])

def rabbit():
    head = E(500, 690, 330, 275)
    ear = E(350, 285, 112, 285, -9)
    return dict(parts=[head, ear, mirror(ear)],
                solid=[E(375, 655, 30, 40), E(625, 655, 30, 40), soft(Polygon([(455, 745), (545, 745), (500, 795)]), 12, 0)])

def car():
    cab = spline([(235, 480), (330, 265), (420, 215), (600, 215), (690, 265), (790, 480), (500, 540)])
    cab = soft(Polygon([(190, 520), (315, 215), (665, 215), (800, 520)]), 60, 0)
    low = box(20, 450, 980, 740)
    low = soft(low, 95, 0)
    body = soft(unary_union([cab, low]), 20, 45)
    w1, w2 = E(255, 735, 135), E(745, 735, 135)
    win1 = soft(Polygon([(290, 425), (355, 292), (470, 292), (470, 425)]), 18, 0)
    win2 = soft(Polygon([(535, 425), (535, 292), (632, 292), (695, 425)]), 18, 0)
    return dict(parts=[w1, w2, body], solid=[win1, win2, E(255, 735, 38), E(745, 735, 38)])

def fish():
    body = spline([(30, 500), (160, 330), (380, 225), (600, 290), (740, 440), (740, 560), (600, 710), (380, 775), (160, 670)])
    tail = spline([(690, 500), (800, 370), (930, 235), (985, 270), (925, 500), (985, 730), (930, 765), (800, 630)])
    top = spline([(330, 300), (400, 130), (560, 95), (640, 190), (640, 340), (500, 400)])
    bot = spline([(400, 700), (430, 850), (540, 900), (600, 830), (600, 680), (500, 620)])
    return dict(parts=[body, tail, top, bot], solid=[E(225, 440, 34)])

def whale():
    body = spline([(40, 560), (70, 380), (230, 260), (430, 255), (590, 330), (700, 430), (785, 400), (795, 330),
                   (700, 290), (655, 190), (700, 150), (800, 180), (865, 250), (925, 165), (1010, 135), (1045, 180), (1010, 290), (940, 350), (945, 520),
                   (840, 700), (620, 800), (330, 805), (120, 730)])
    belly = spline([(-80, 640), (120, 640), (330, 675), (560, 690), (700, 650), (900, 800), (500, 1000), (0, 950)])
    belly = belly.intersection(body)
    return dict(parts=[belly, body], solid=[E(190, 520, 32)])

def butterfly():
    body = soft(unary_union([E(500, 540, 70, 330), E(500, 225, 86, 86)]), 5, 40)
    up = spline([(500, 480), (430, 330), (300, 170), (130, 110), (30, 190), (40, 360), (140, 500), (300, 560), (500, 560)])
    lo = spline([(500, 520), (300, 540), (160, 610), (120, 740), (190, 870), (320, 890), (430, 780), (500, 640)])
    ant = LineString([(478, 160), (455, 95), (405, 55)]).buffer(9).union(E(400, 50, 20))
    return dict(parts=[body, up, mirror(up), lo, mirror(lo)], solid=[ant.difference(body), mirror(ant).difference(body), E(185, 280, 34), E(815, 280, 34), E(265, 745, 28), E(735, 745, 28)])

def apple():
    b = spline([(500, 330), (610, 270), (760, 265), (890, 370), (925, 540), (870, 750), (740, 910), (610, 950), (500, 920),
                (390, 950), (260, 910), (130, 750), (75, 540), (110, 370), (240, 265), (390, 270)])
    leaf = spline([(515, 300), (560, 170), (680, 85), (850, 70), (830, 180), (730, 285), (610, 320)])
    stem = soft(Polygon([(478, 350), (440, 130), (495, 110), (528, 350)]), 14, 0)
    return dict(parts=[b, leaf], solid=[stem.difference(b.buffer(-1)).difference(leaf)], outside_solid=True)

def mushroom():
    cap = spline([(500, 70), (740, 120), (920, 290), (965, 490), (880, 580), (700, 600), (500, 605), (300, 600), (120, 580), (35, 490), (80, 290), (260, 120)])
    stem = spline([(500, 540), (650, 560), (680, 700), (735, 860), (660, 945), (500, 960), (340, 945), (265, 860), (320, 700), (350, 560)])
    return dict(parts=[cap, stem], solid=[E(500, 300, 50, 44), E(250, 400, 36, 42, 12), E(750, 400, 36, 42, -12)])

def rocket():
    body = spline([(500, 10), (620, 130), (690, 330), (700, 540), (650, 760), (500, 785), (350, 760), (300, 540), (310, 330), (380, 130)])
    fin = spline([(330, 520), (200, 610), (130, 760), (125, 900), (170, 920), (270, 840), (400, 780), (400, 600)])
    fl = spline([(400, 740), (375, 850), (430, 930), (500, 1000), (570, 930), (625, 850), (600, 740)])
    win = E(500, 345, 72)
    return dict(parts=[body, fin, mirror(fin), fl], solid=[win])

def turtle():
    shell = E(500, 530, 330, 330)
    inner = Polygon([(500+185*math.cos(math.pi/6+i*math.pi/3), 530+185*math.sin(math.pi/6+i*math.pi/3)) for i in range(6)])
    inner = soft(inner, 30, 0)
    head = E(500, 145, 120, 135)
    leg = E(205, 285, 105, 150, -45)
    leg2 = E(205, 785, 100, 140, 45)
    tail = soft(Polygon([(440, 820), (560, 820), (500, 985)]), 14, 0)
    return dict(parts=[inner, shell, head, leg, mirror(leg), leg2, mirror(leg2)], solid=[tail.difference(shell), E(450, 105, 17), E(550, 105, 17)])

def flower():
    c = E(500, 500, 140)
    ps = [rotate(E(500, 225, 165, 215), 60*i, origin=(500, 500)) for i in range(6)]
    # となりの花びらとの境目は、ちょうど真ん中の直線にする
    out = []
    for i, p in enumerate(ps):
        a = math.radians(-90+60*i); R = 1500
        wedge = Polygon([(500, 500)]+[(500+R*math.cos(a+d), 500+R*math.sin(a+d)) for d in (-math.pi/6, math.pi/6)])
        out.append(p.intersection(wedge))
    return dict(parts=[c]+out, solid=[])

SHAPES = [
    ('heart', heart), ('star', star), ('rabbit', rabbit), ('car', car),
    ('fish', fish), ('whale', whale), ('butterfly', butterfly), ('flower', flower),
    ('apple', apple), ('mushroom', mushroom), ('rocket', rocket), ('turtle', turtle),
]

# 部品の多い形は、すじの本数が足りなくならないよう部屋を少し増やす
MORE = dict(mushroom=1.35, turtle=1.5, butterfly=1.45, rabbit=1.3, car=1.1)

def load(fn):
    """部品を重なり順に切り分け、1000 の枠いっぱいにそろえる"""
    s = fn(); parts = []; used = None
    full = unary_union(s['parts']+s['solid'])
    solid = list(s['solid'])
    sol = unary_union(solid) if solid else Polygon()
    for p in s['parts']:
        q = p if used is None else p.difference(used)
        used = p if used is None else used.union(p)
        parts += [g for g in getattr(q, 'geoms', [q]) if g.geom_type == 'Polygon' and g.area > 1500]
    x0, y0, x1, y1 = full.bounds; k = 1000/max(x1-x0, y1-y0)
    f = lambda g: translate(scale(g, k, k, origin=(0, 0)), -x0*k, -y0*k)
    parts = [f(p) for p in parts]
    # 部品どうしの境目の点をそろえる（すき間や重なりを残さない）
    net = shapely.unary_union([p.boundary for p in parts], grid_size=.02)
    parts = [q for q in polygonize(net) if q.area > 500 and any(p.contains(q.representative_point()) for p in parts)]
    return parts, [f(g) for g in solid if not g.is_empty], ((x1-x0)*k, (y1-y0)*k)
