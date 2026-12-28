/* 全部の形×難しさで、たくさんの迷路を作って確かめる： node tools/test.js [回数] */
require('../data.js'); require('../engine.js');
const N = +process.argv[2] || 300, D = globalThis.MAZE_DATA; let bad = 0, total = 0;
const seg = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(px - ax - t * dx, py - ay - t * dy); };
for (const [name, lv] of Object.entries(D)) lv.forEach((m, L) => {
  let lens = [], clear = 9, br = 0, narrow = 9, worst = '';
  for (let s = 1; s <= N; s++) {
    total++;
    const z = Maze.make(m, L, s * 7919 + L), { d } = Maze.bfs(z.adj, z.start);
    const all = [...d].every(v => v >= 0), tree = z.open.size === m.cells.length - 1;
    const step = z.path.every((c, i) => !i || z.adj[c].some(([v]) => v === z.path[i - 1]));
    if (!all || !tree || !step || z.path[0] !== z.start || z.path.at(-1) !== z.goal) { bad++; console.log('NG', name, L, s); }
    lens.push(z.path.length); br += z.path.slice(1, -1).filter(c => z.adj[c].length > 2).length;
    if (s <= 12) {   // 玉の通り道と、閉じている壁との近さ（通路幅に対する比）
      const walls = m.edges.filter((e, i) => !z.open.has(i));
      for (const i of z.open) {
        const e = m.edges[i], q = Maze.mid(e[4]), xy = e[4];
        narrow = Math.min(narrow, Math.hypot(xy[0] - xy.at(-2), xy[1] - xy.at(-1)) / m.w);
        for (const h of [0, 1]) for (let k = 0; k <= 16; k++) {
          const c = e[h], A = m.cells[c], V = e[5 + h] || [(A[0] + q[0]) / 2, (A[1] + q[1]) / 2], [P, R, u] = k <= 8 ? [A, V, k / 8] : [V, q, (k - 8) / 8];
          const x = P[0] + (R[0] - P[0]) * u, y = P[1] + (R[1] - P[1]) * u;
          for (const w of walls) { if (w[0] !== c && w[1] !== c) continue; for (let j = 2; j < w[4].length; j += 2) { const r = seg(x, y, w[4][j - 2], w[4][j - 1], w[4][j], w[4][j + 1]) / m.w; if (r < clear) { clear = r; worst = c + '-' + i; } } }
        }
      }
    }
  }
  lens.sort((a, b) => a - b);
  console.log(name.padEnd(10), 'L' + L, '幅', m.w, '部屋', m.cells.length, '正解の道', lens[0], lens[N >> 1], lens[N - 1], '分かれ道', (br / N).toFixed(1), '壁との近さ', clear.toFixed(2), worst, '入口の幅', narrow.toFixed(2));
});
console.log(bad ? `失敗 ${bad}` : `全部OK`, `${total}問`); process.exit(bad ? 1 : 0);
