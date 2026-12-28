"""形 → 迷路の部屋と壁（../data.js）を作る。
輪郭から内側へ等間隔に写した曲線を「すじ」にし、すじの間を短い線で区切って部屋にする。
どの壁を開けるかは、遊ぶたびに engine.js が決める。
"""
import json, math, sys, os
import numpy as np
from shapely.geometry import Polygon, Point, LineString, MultiLineString
from shapely.ops import unary_union, polygonize, linemerge, nearest_points, substring, split as shp_split
from shapely import STRtree, maximum_inscribed_circle, node
import shapely
from shapes import SHAPES, MORE, load

LEVELS = [50, 105, 185]      # めやすの部屋数
CALM = 16000                 # これより小さい穴は流れに影響させない
RHO = 0.42                   # すじの丸み・残す中央の広さ（通路幅に対する比）
L = 1.4                      # 部屋の長さ

def polys(g):
    return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and not p.is_empty]

def rings_of(P, w, calm):
    # やさしい・ふつうでは、目などの小さなぬりつぶしで流れを乱さない（輪郭だけに沿わせる）
    hole = Polygon() if not calm else unary_union([Polygon(r) for r in P.interiors if Polygon(r).area < CALM])
    if not hole.is_empty: return [P]+[g for r in rings_of(P.union(hole), w, False)[1:] for g in [r.difference(hole)] if not g.is_empty]
    out = [P]; k = 1
    while True:
        r = P.buffer(-(k*w+RHO*w), 24).buffer(RHO*w, 24)
        r = [p for p in polys(r) if p.area > 0.9*w*w]
        if not r: return out
        out.append(unary_union(r)); k += 1

def waste(parts, w):
    """すじの間に入りきらずに余る幅の量。小さいほど通路の太さがそろう"""
    s = 0
    for P in parts:
        k = 0
        while True:
            a = P.buffer(-k*w, 8)
            if a.area < 1: break
            s += a.area-P.buffer(-(k*w+RHO*w), 8).buffer(RHO*w, 8).area; k += 1
    return s/sum(p.area for p in parts)

def spokes(rs, w):
    lines = []; seeds = []
    for k in range(len(rs)-1, 0, -1):
        tgt = rs[k-1].boundary; new = []; kept = []
        for poly in polys(rs[k]):
            for ring in [poly.exterior, *poly.interiors]:
                ring = LineString(ring.coords); T = ring.length
                pos = sorted(ring.project(Point(s)) for s in seeds if ring.distance(Point(s)) < 1e-3*w)
                if not pos: pos = [0.37*T]
                allp = [(p, 0) for p in pos]
                for a, b in zip(pos, pos[1:]+[pos[0]+T]):
                    n = round((b-a)/(L*w))
                    allp += [((a+(b-a)*i/n) % T, 1) for i in range(1, n)]
                for p, pri in sorted(allp, key=lambda q: (q[1], q[0])):
                    a = ring.interpolate(p); b = nearest_points(tgt, a)[0]
                    d = a.distance(b)
                    if d > 1.35*w or d < .5*w: continue
                    if any(a.distance(x) < .8*w or b.distance(y) < .8*w for x, y in kept): continue
                    kept.append((a, b)); lines.append(ext(a, b, w)); new.append((b.x, b.y))
        seeds = new
    return lines

def ext(a, b, w):
    """両はしを少しのばして、確実に交わらせる"""
    d = np.array([b.x-a.x, b.y-a.y]); d /= np.linalg.norm(d); e = .02*w
    return LineString([(a.x-d[0]*e, a.y-d[1]*e), (b.x+d[0]*e, b.y+d[1]*e)])

def split_face(f, w, depth=0):
    """大きすぎる部屋を、いちばん短い線で二つに分ける"""
    if depth > 8: return []
    if f.interiors: return open_hole(f, w, depth)
    if f.area < 2.5*w*w: return []
    ext_ring = LineString(f.exterior.coords); T = ext_ring.length; best = None
    n = max(24, int(T/(.2*w)))
    for i in range(n):
        s = T*i/n; p = ext_ring.interpolate(s); q0 = ext_ring.interpolate(max(0, s-.05*w)); q1 = ext_ring.interpolate(min(T, s+.05*w))
        t = np.array([q1.x-q0.x, q1.y-q0.y]); ln = np.linalg.norm(t)
        if ln < 1e-6: continue
        t /= ln; nx, ny = -t[1], t[0]
        if not f.contains(Point(p.x+nx*.05*w, p.y+ny*.05*w)): nx, ny = -nx, -ny
        ray = LineString([(p.x+nx*.03*w, p.y+ny*.03*w), (p.x+nx*2.6*w, p.y+ny*3.5*w)])
        hit = ray.intersection(f.boundary)
        if hit.is_empty: continue
        o = Point(ray.coords[0]); h = min((Point(c) for g in getattr(hit, 'geoms', [hit]) for c in g.coords), key=o.distance)
        c = p.distance(h)
        if c > (3.4 if f.area > 4*w*w else 2.5)*w or c < .5*w: continue
        chord = ext(p, h, w); pc = list(polygonize(node(unary_union([f.boundary, chord]))))
        pc = [x for x in pc if x.area > .01*w*w and f.contains(x.representative_point())]
        if len(pc) != 2: continue
        a, b = pc[0].area, pc[1].area
        if min(a, b) < .8*w*w: continue
        sc = c/w+1.3*abs(a-b)/(a+b)
        if best is None or sc < best[0]: best = (sc, chord, pc)
    if best is None: return []
    return [best[1]]+sum((split_face(x, w, depth+1) for x in best[2]), [])

def open_hole(f, w, depth):
    """目などの穴をぐるっと囲む部屋を、穴から外へ出る二本の線で分ける"""
    ring = LineString(f.interiors[0].coords); T = ring.length
    rest = unary_union([LineString(f.exterior.coords)]+[LineString(r.coords) for r in f.interiors[1:]])
    c = []; fb = f.buffer(.05)
    for i in range(72):
        p = ring.interpolate(T*i/72); q = nearest_points(rest, p)[0]
        ln = LineString([p, q])
        if p.distance(q) > .3*w and ln.within(fb): c.append((p.distance(q), i, p, q))
    if not c: return []
    a = min(c, key=lambda t: t[0]); far = [t for t in c if min((t[1]-a[1]) % 72, (a[1]-t[1]) % 72) >= 18]
    out = [ext(a[2], a[3], w)]
    if far: b = min(far, key=lambda t: t[0]); out.append(ext(b[2], b[3], w))
    pc = [x for x in polygonize(shapely.unary_union([f.boundary]+out, grid_size=.02)) if f.contains(x.representative_point())]
    return out+sum((split_face(x, w, depth+1) for x in pc if len(x.interiors) < len(f.interiors)), [])

def via(f, c, q, door, w):
    """部屋の中心 c から入口 q まで、壁からはなれて通るための中つぎ点（いらなければ 0）"""
    walls = f.boundary.difference(door.buffer(.02*w))
    base = LineString([c, q]).distance(walls)
    if base >= .31*w: return 0
    x0, y0, x1, y1 = f.bounds; g = .11*w
    X, Y = np.meshgrid(np.arange(x0, x1, g), np.arange(y0, y1, g)); P = shapely.points(X.ravel(), Y.ravel())
    P = P[shapely.contains(f, P)]; P = P[shapely.distance(P, walls) >= .2*w]
    if not len(P): return 0
    co = shapely.get_coordinates(P); C = np.array([c.x, c.y]); Q = np.array([q.x, q.y])
    A = shapely.linestrings(np.stack([np.broadcast_to(C, co.shape), co], 1)); B = shapely.linestrings(np.stack([co, np.broadcast_to(Q, co.shape)], 1))
    clr = np.minimum(shapely.distance(A, walls), shapely.distance(B, walls))/w
    ln = (np.linalg.norm(co-C, axis=1)+np.linalg.norm(co-Q, axis=1))/w
    i = int(np.argmax(np.minimum(clr, .36)-.03*ln))
    return [round(co[i][0], 1), round(co[i][1], 1)] if clr[i] > base/w+.03 else 0

def chop(ls, w):
    n = max(1, round(ls.length/(1.3*w)))
    return [substring(ls, i/n, (i+1)/n, normalized=True) for i in range(n)]

def build(name, fn, ncell):
    lev = LEVELS.index(ncell)
    parts, solid, size = load(fn)
    sol = unary_union(solid) if solid else Polygon()
    area = sum(p.difference(sol).area for p in parts)
    ncell = ncell*(1+(MORE.get(name, 1)-1)*{50: 1, 105: .5, 185: .2}[ncell]); w0 = math.sqrt(area/(ncell*1.35))
    # 通路の太さを少しずつ変えて、余りがいちばん少ないものを使う
    # 細すぎる部品（この難しさでは道にならないもの）は、となりとつなげる
    def usable(w):
        good, thin = [], []
        for p in parts:
            (good if 2*maximum_inscribed_circle(p).length >= 1.0*w else thin).append(p)
        for t in thin:
            j = max(range(len(good)), key=lambda i: good[i].buffer(1).intersection(t).area)
            m = good[j].union(t.buffer(.5)).buffer(0); good[j] = max(polys(m), key=lambda g: g.area)
        return [g for p in good for g in polys(p.difference(sol))], len(thin)
    cand = [w0*(.88+.02*i) for i in range(12)]
    w = min(cand, key=lambda v: waste(usable(v)[0], v)+.05*abs(v/w0-1))
    ps, nthin = usable(w)
    lines = []; flow = []
    feats = [p.boundary for p in ps]
    for P in ps:
        rs = rings_of(P, w, lev == 0 or lev == 1 and name not in ('butterfly', 'mushroom'))
        ln = [r.boundary for r in rs]+spokes(rs, w); flow += [r.boundary for r in rs]
        net = shapely.unary_union(ln, grid_size=.02)
        for f in polygonize(net):
            if P.contains(f.representative_point()): ln += split_face(f, w)
        lines += ln
    net = shapely.unary_union(lines, grid_size=.02)
    whole = unary_union(ps).buffer(.2)
    faces = [f for f in polygonize(net) if whole.contains(f.representative_point()) and not (solid and sol.buffer(-1).contains(f.representative_point()))]
    net = unary_union([f.boundary for f in faces])   # 部屋のまわりの線だけ残す（はみ出しは消える）
    merged = linemerge(net); chains = list(getattr(merged, 'geoms', [merged]))
    tree = STRtree(faces)
    def side(c, sgn):
        m = c.interpolate(.5, normalized=True); a = c.interpolate(max(0, c.length/2-.3)); b = c.interpolate(min(c.length, c.length/2+.3))
        d = math.hypot(b.x-a.x, b.y-a.y) or 1; e = .15
        q = Point(m.x-sgn*(b.y-a.y)/d*e, m.y+sgn*(b.x-a.x)/d*e)
        for i in tree.query(q):
            if faces[i].contains(q): return int(i)
        return -1
    E = [[c, side(c, 1), side(c, -1)] for c in chains if c.length > 1e-6]
    # 小さすぎる・細すぎる部屋は、となりと一つにする
    grp = list(range(len(faces)))
    def find(i):
        while grp[i] != i: i = grp[i]
        return i
    geo = dict(enumerate(faces))
    while True:
        small = [(g.area, i) for i, g in geo.items() if g.area < .62*w*w or 2*maximum_inscribed_circle(g).length < .66*w]
        small.sort(); done = True
        for _, i in small:
            sh = {}
            for c, a, b in E:
                if a < 0 or b < 0: continue
                a, b = find(a), find(b)
                if a != b and i in (a, b): j = a+b-i; sh[j] = sh.get(j, 0)+c.length*(1-.12*geo[j].area/(w*w))
            if not sh: continue
            j = max(sh, key=sh.get); grp[i] = j; geo[j] = polys(unary_union([geo[j], geo[i]]).buffer(.05).buffer(-.05))[0]; del geo[i]; done = False; break
        if done: break
    # となりと線を共有しない、目に見えない大きさのかけらは捨てる
    alone = {i for i in geo if geo[i].area < .05*w*w and not any(a >= 0 and b >= 0 and find(a) != find(b) and i in (find(a), find(b)) for _, a, b in E)}
    for i in alone: del geo[i]
    E = [[c, -1 if a >= 0 and find(a) in alone else a, -1 if b >= 0 and find(b) in alone else b] for c, a, b in E]
    while True:
        ids = {g: n for n, g in enumerate(geo)}
        cells = []
        for g, f in geo.items():
            c = f.centroid; clr = f.boundary.distance(c) if f.contains(c) else 0
            mic = maximum_inscribed_circle(f)
            if clr < .72*mic.length: c = Point(mic.coords[0]); clr = mic.length
            cells.append([round(c.x, 1), round(c.y, 1), round(clr/w, 2)])
        flowb = unary_union(flow).buffer(.3)
    # 部品の境目（太い線）かどうか
        fb = unary_union(feats).buffer(.3)
        # 同じ部屋どうしの線を消したあと、切れ目をつなぎ直す
        pair = {}
        for c, a, b in E:
            a = ids[find(a)] if a >= 0 else -1; b = ids[find(b)] if b >= 0 else -1
            if a == b: continue
            k = (min(a, b), max(a, b), int(fb.contains(c)))
            pair.setdefault(k, []).append(c)
        edges = []; objs = []; xy = lambda c: [v for x, y in c.simplify(.25).coords for v in (round(x, 1), round(y, 1))]
        for (a, b, f), cs in pair.items():
            m = linemerge(MultiLineString(cs)) if len(cs) > 1 else cs[0]
            for c in getattr(m, 'geoms', [m]):
                if a < 0: edges.append([a, b, 2, 0, xy(c)]); objs.append(c); continue
                for q in chop(c, w):
                    chord = math.dist(q.coords[0], q.coords[-1])
                    door = int(chord >= .72*w and q.length < 2.2*w)*(2 if flowb.contains(q.interpolate(.5, normalized=True)) else 1)   # 1=区切り 2=すじ
                    edges.append([a, b, f, door, xy(q)]); objs.append(q)
        # 入口までの通り道を決める。壁に近すぎて通りにくい入口は使わない
        gs = list(geo.values())
        for e, q in zip(edges, objs):
            if not e[3]: continue
            m = q.interpolate(.5, normalized=True); ok = True
            for i in e[:2]:
                v = via(gs[i], Point(cells[i][:2]), m, q, w); e.append(v)
                way = LineString([cells[i][:2]]+([v] if v else [])+[(m.x, m.y)])
                ok &= way.distance(gs[i].boundary.difference(q.buffer(.02*w))) >= .25*w
            if not ok: e[3] = 0; del e[5:]
        # つながりの確認
        par = list(range(len(cells)))
        def fd(i):
            while par[i] != i: i = par[i]
            return i
        for a, b, f, d, *_ in edges:
            if d: par[fd(a)] = fd(b)
        nc = len({fd(i) for i in range(len(cells))})
        if nc == 1: break
        # 入口を作れない部屋があれば、いちばん長く接するとなりと一つにする
        comp = {}
        for i in range(len(cells)): comp.setdefault(fd(i), []).append(i)
        small = min(comp.values(), key=len); back = {n: g for g, n in ids.items()}; sh = {}
        for a, b, f, d, p, *_ in edges:
            if a >= 0 and (a in small) != (b in small):
                sh[(a, b)] = sh.get((a, b), 0)+math.dist(p[:2], p[-2:])
        a, b = max(sh, key=sh.get); a, b = back[a], back[b]
        grp[a] = b; geo[b] = polys(unary_union([geo[a], geo[b]]).buffer(.05).buffer(-.05))[0]; del geo[a]
    sol_out = [[v for x, y in p.simplify(.2).exterior.coords[:-1] for v in (round(x, 1), round(y, 1))] for s in solid for p in polys(s)]
    whole = unary_union([p.buffer(.1) for p in ps]); inside = [unary_union([Polygon(q.exterior) for q in polys(whole)]).contains(Polygon(list(zip(p[::2], p[1::2]))).representative_point()) for p in sol_out]
    deco = [p for p, k in zip(sol_out, inside) if not k]; sol_out = [p for p, k in zip(sol_out, inside) if k]
    outl = [[v for x, y in r.simplify(.3).coords[:-1] for v in (round(x, 1), round(y, 1))] for p in polys(whole) for r in [p.exterior]]
    print(f'{name:10s} n={ncell:3.0f} w={w:5.1f} cells={len(cells):3d} edges={len(edges):4d} 連結={nc} まとめた部品={nthin} 最小半径={min(c[2] for c in cells)} 余り={waste(ps, w):.3f}', flush=True)
    return dict(w=round(w, 1), size=[round(size[0]), round(size[1])], cells=cells, edges=edges, solid=sol_out, deco=deco, out=outl), nc

if __name__ == '__main__':
    only = sys.argv[1:]; from concurrent.futures import ProcessPoolExecutor
    jobs = [(n, f, c) for n, f in SHAPES if not only or n in only for c in LEVELS]
    with ProcessPoolExecutor() as ex: res = list(ex.map(build, *zip(*jobs)))
    data = {}
    for (n, _, _), (d, _) in zip(jobs, res): data.setdefault(n, []).append(d)
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data.js') if not only else '/tmp/data_part.js'
    open(out, 'w').write('/* tools/build.py が作ったデータ。手で直さない */\nglobalThis.MAZE_DATA='+json.dumps(data, separators=(',', ':'))+';\n')
    print(os.path.getsize(out)//1024, 'KB')
    assert all(nc == 1 for _, nc in res), 'つながらない部屋があります'
