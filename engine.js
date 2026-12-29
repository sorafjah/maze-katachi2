/* 迷路を決めるところ（画面とは無関係。テストからも使う） */
(function (root) {
  'use strict';
  function rng(seed) {                       // mulberry32
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const GOAL_LEN = [0.38, 0.42, 0.45];       // 正解の道の長さ（部屋数に対する割合）
  const HARD = 1;                            // 難しいから上は、分かれ道と深い行き止まりを増やす
  const BIAS = [[0.75, 0.5], [0.45, 0.12], [0.4, 0.06]];

  /* どの部屋も必ず一本の道でつながる木を作る（だから必ず解ける） */
  function carve(m, rand, level) {
    const n = m.cells.length, par = Array.from({ length: n }, (_, i) => i);
    const find = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
    const cand = [];
    m.edges.forEach((e, i) => {
      if (!e[3]) return;
      // すじは長く残し、部品の境目（太い線）はなるべく開けない
      // むずかしいでは、すじもよく開けて、輪をたどるだけでは進めないようにする
      const [rim, arc] = BIAS[level];
      cand.push([rand() + (e[2] === 1 ? rim : e[3] === 2 ? arc : 0), i]);
    });
    cand.sort((a, b) => a[0] - b[0]);
    const open = new Set(), adj = Array.from({ length: n }, () => []);
    for (const [, i] of cand) {
      const e = m.edges[i], a = find(e[0]), b = find(e[1]);
      if (a === b) continue;
      par[a] = b; open.add(i);
      adj[e[0]].push([e[1], i]); adj[e[1]].push([e[0], i]);
    }
    return { open, adj };
  }
  function bfs(adj, s) {
    const d = new Int32Array(adj.length).fill(-1), p = new Int32Array(adj.length).fill(-1);
    d[s] = 0; const q = [s];
    for (let h = 0; h < q.length; h++) for (const [v] of adj[q[h]]) if (d[v] < 0) { d[v] = d[q[h]] + 1; p[v] = q[h]; q.push(v); }
    return { d, p };
  }
  /* 迷いやすさ：正解の道から横にのびる行き止まりの深さ（深いほど引き返すのが大変） */
  function lure(adj, path) {
    const on = new Set(path); let sum = 0;
    const size = (v, from) => { let n = 1; for (const [u] of adj[v]) if (u !== from) n += size(u, v); return n; };
    path.slice(0, -1).forEach(v => { for (const [u] of adj[v]) if (!on.has(u)) sum += Math.min(30, size(u, v)) ** 1.3; });
    return sum / adj.length;
  }
  function pathTo(p, t) { const r = []; for (let v = t; v >= 0; v = p[v]) r.push(v); return r.reverse(); }

  /* 壁の先に残る短いトゲは描かない（先が空いているので、消しても道は変わらない） */
  function twigs(m, open) {
    const hide = new Set(open), key = (xy, k) => Math.round(xy[k ? xy.length - 2 : 0] * 2) + ',' + Math.round(xy[k ? xy.length - 1 : 1] * 2);
    const deg = new Map(), add = (k, v) => deg.set(k, (deg.get(k) || 0) + v);
    m.edges.forEach((e, i) => { if (!open.has(i)) { add(key(e[4], 0), 1); add(key(e[4], 1), 1); } });
    m.edges.forEach((e, i) => {
      if (open.has(i) || e[2] === 2) return;
      const xy = e[4]; let L = 0; for (let j = 2; j < xy.length; j += 2) L += Math.hypot(xy[j] - xy[j - 2], xy[j + 1] - xy[j - 1]);
      if (L > m.w * 0.42) return;
      const a = key(xy, 0), b = key(xy, 1);
      if (deg.get(a) === 1 || deg.get(b) === 1) { hide.add(i); add(a, -1); add(b, -1); }
    });
    return hide;
  }

  /* allow: スタートとゴールに使える部屋（印刷では外がわの部屋だけ） */
  function make(m, level, seed, allow) {
    const rand = rng(seed), n = m.cells.length, C = m.cells;
    const span = Math.max(m.size[0], m.size[1]), target = Math.round(n * GOAL_LEN[level]);
    let best = null;
    for (let k = 0; k < (level >= HARD ? 48 : 24); k++) {
      const t = carve(m, rand, level);
      const ends = []; t.adj.forEach((a, i) => { if (allow ? allow.has(i) : a.length === 1 && C[i][2] >= 0.36) ends.push(i); });
      for (let j = 0; j < 4 && ends.length > 1; j++) {
        const s = ends[Math.floor(rand() * ends.length)], { d, p } = bfs(t.adj, s);
        for (const g of ends) {
          if (g === s) continue;
          const far = Math.hypot(C[g][0] - C[s][0], C[g][1] - C[s][1]) / span;
          if (far < 0.4) continue;
          let score = Math.abs(d[g] - target) / target + (0.7 - Math.min(0.7, far)) * 0.8 + rand() * 0.1;
          if (level >= HARD && (!best || score - 2 < best.score)) score -= Math.min(2, lure(t.adj, pathTo(p, g)) * 0.6);
          if (!best || score < best.score) best = { score, t, s, g, p };
        }
      }
    }
    const { t, s, g, p } = best;
    return { open: t.open, hide: twigs(m, t.open), adj: t.adj, start: s, goal: g, path: pathTo(p, g), seed };
  }
  /* 壁のまん中の点（通り抜ける所） */
  function mid(xy) {
    let L = 0; const s = [];
    for (let i = 2; i < xy.length; i += 2) { const l = Math.hypot(xy[i] - xy[i - 2], xy[i + 1] - xy[i - 1]); s.push(l); L += l; }
    let r = L / 2;
    for (let i = 0; i < s.length; i++) {
      if (r <= s[i]) { const k = r / s[i], j = i * 2; return [xy[j] + (xy[j + 2] - xy[j]) * k, xy[j + 1] + (xy[j + 3] - xy[j + 1]) * k]; }
      r -= s[i];
    }
    return [xy[0], xy[1]];
  }
  root.Maze = { make, bfs, pathTo, mid, rng };
})(globalThis);
