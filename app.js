(() => {
  'use strict';
  const D = MAZE_DATA, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const R = (k, r) => `<ruby>${k}<rt>${r}</rt></ruby>`;
  // 地の色（線の色も同じ）と、なぞった道の色
  const SHAPES = [
    ['heart', 'ハート', '#b5606f', '#3f8fa8'], ['star', R('星', 'ほし'), '#586f9e', '#e2973c'],
    ['rabbit', 'ウサギ', '#82699a', '#e2973c'], ['car', 'クルマ', '#487d85', '#dd7357'],
    ['fish', R('魚', 'さかな'), '#497a9e', '#dd7357'], ['whale', 'クジラ', '#56678a', '#e2973c'],
    ['butterfly', 'チョウ', '#ac6a49', '#3f8fa8'], ['flower', R('花', 'はな'), '#a55f86', '#479a86'],
    ['apple', 'リンゴ', '#a75457', '#3f8fa8'], ['mushroom', 'キノコ', '#8b6754', '#3f93a8'],
    ['rocket', 'ロケット', '#6d6495', '#e2883f'], ['turtle', 'カメ', '#527b65', '#dd8148'],
  ].map(([id, name, dye, pop]) => ({ id, name, dye, pop,
    line: '#' + [1, 3, 5].map(i => Math.round(parseInt(dye.substr(i, 2), 16) * 0.65 + parseInt('#3f4059'.substr(i, 2), 16) * 0.35).toString(16).padStart(2, '0')).join('') }));   // 迷路の線は地より少しこく
  const LEVELS = ['やさしい', 'ふつう', 'むずかしい'];
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem('katachi2-' + k)) ?? d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem('katachi2-' + k, JSON.stringify(v)); } catch (e) {} };

  // 段階を一つずらしたので、前の記録は一つ下の段階へ引きつぐ（前の「やさしい」は消える）
  const shift = w => Object.fromEntries(Object.keys(w).filter(k => !k.endsWith('0')).map(k => [k.slice(0, -1) + (k.slice(-1) - 1), 1]));
  let level = Math.min(2, Math.max(0, load('level3', load('level2', 1) - 1) | 0)), won = load('won3', null) || shift(load('won2', null) || shift(load('won', {})));
  const newSeed = () => (Math.random() * 2 ** 31) | 0;
  const poly = (c, xy, close) => { c.moveTo(xy[0], xy[1]); for (let i = 2; i < xy.length; i += 2) c.lineTo(xy[i], xy[i + 1]); if (close) c.closePath(); };

  /* 迷路の絵（布と線） */
  function drawMaze(c, m, z, dye, thick = 1) {
    c.lineCap = c.lineJoin = 'round';
    cloth(c, m); drawWalls(c, m, z, dye, thick);
  }
  function cloth(c, m) { c.fillStyle = '#fff'; c.beginPath(); m.out.concat(m.deco).forEach(p => poly(c, p, 1)); c.fill(); }
  function ink(c, m) {   // ふちどりと、目や窓
    c.beginPath(); m.out.forEach(p => poly(c, p, 1)); c.lineWidth = 11; c.stroke();
    c.beginPath(); m.solid.forEach(p => poly(c, p, 1)); c.lineWidth = 9; c.stroke(); c.fill();
  }
  function drawWalls(c, m, z, dye, thick = 1) {
    c.strokeStyle = c.fillStyle = dye;
    for (const kind of [0, 1]) {
      c.beginPath(); m.edges.forEach((e, i) => { if (e[2] === kind && !z.hide.has(i)) poly(c, e[4]); });
      c.lineWidth = lineW(m, kind) * thick; c.stroke();
    }
    ink(c, m);
  }
  const lineW = (m, kind) => kind === 0 ? m.w * 0.05 + 2.6 : kind === 1 ? m.w * 0.05 + 6 : 11;

  /* ---- 形を選ぶ画面 ---- */
  const tiles = $('#tiles');
  tiles.innerHTML = SHAPES.map(s => `<button class="tile" data-id="${s.id}" style="--c:${s.dye}"><canvas></canvas><span>${s.name}</span></button>`).join('');
  $$('.levels').forEach(b => { b.innerHTML = LEVELS.map((t, i) => `<button data-lv="${i}"><span>${t}</span></button>`).join(''); });
  function paintTiles() {
    if ($('#pick').hidden) return;
    $$('.tile').forEach((b, k) => {
      const s = SHAPES[k], m = D[s.id][level], cv = b.firstChild, r = b.getBoundingClientRect(), q = Math.min(3, devicePixelRatio || 1);
      cv.width = r.width * q; cv.height = r.height * q;
      const c = cv.getContext('2d'), foot = 34, sc = Math.min((r.width - 26) / m.size[0], (r.height - foot - 14) / m.size[1]);
      c.scale(q, q); c.translate((r.width - m.size[0] * sc) / 2, 11 + (r.height - foot - 14 - m.size[1] * sc) / 2); c.scale(sc, sc);
      drawMaze(c, m, Maze.make(m, 0, 11 + k), s.line, Math.max(1, 0.24 / sc));
      b.querySelector('i')?.remove();
      if (won[s.id + level]) b.insertAdjacentHTML('beforeend', '<i role="img" aria-label="クリア"><svg viewBox="0 0 24 24"><path d="M5 13l5 5 9-11"/></svg></i>');
    });
  }
  function syncLevels() { $$('[data-lv]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.lv === level)); }
  $$('[data-lv]').forEach(b => b.onclick = () => {
    if (+b.dataset.lv === level) return;
    level = +b.dataset.lv; save('level3', level); syncLevels();
    if ($('#pick').hidden) start(shape); else paintTiles();
  });
  tiles.onclick = e => { const b = e.target.closest('.tile'); if (b) start(SHAPES.find(s => s.id === b.dataset.id)); };
  function showPick() { $('#play').hidden = true; $('#pick').hidden = false; cancelAnimationFrame(raf); raf = 0; paintTiles(); }

  /* ---- 迷路の画面 ---- */
  const cv = $('#cv'), ctx = cv.getContext('2d'), base = document.createElement('canvas');
  let shape, m, z, raf = 0, W = 0, H = 0, dpr = 1, fit = 1, view = { s: 1, x: 0, y: 0 };
  let cur, trail, seen, leg, queue, pts, down, hint, t0, tWin, moved, order, segs, par;

  /* 見え方：s=大きさ、x,y=左上。指2本で自由に動かせる */
  const zoomed = () => view.s > fit * 1.02;
  const maxS = () => Math.max(fit * 2.5, 64 / m.w);
  function clamp(v) {
    const s = Math.max(fit, Math.min(maxS(), v.s)), w = m.size[0] * s, h = m.size[1] * s, mg = 30;
    const c = (o, len, box, mid) => len + 2 * mg <= box ? mid : Math.min(mg, Math.max(box - len - mg, o));
    return { s, x: c(v.x, w, W, (W - w) / 2), y: c(v.y, h, H, 30 + (H - 42 - h) / 2) };
  }
  const whole = () => clamp({ s: fit, x: 0, y: 0 });
  /* 点 at（画面）を動かさずに、大きさを s にする。to はその点の行き先 */
  const scaleAt = (s, at, to = at) => { const k = Math.max(fit, Math.min(maxS(), s)) / view.s; view = clamp({ s: view.s * k, x: to[0] - (at[0] - view.x) * k, y: to[1] - (at[1] - view.y) * k }); syncZoom(); };
  const centerBall = s => { const [bx, by] = ball(); view = clamp({ s, x: W / 2 - bx * s, y: H / 2 - by * s }); syncZoom(); };
  let zLabel = null;
  function syncZoom() {
    const z_ = zoomed(); $('#tip').hidden = z_;
    if (z_ === zLabel) return; zLabel = z_;
    $('#zoom span').innerHTML = z_ ? R('全体', 'ぜんたい') : R('大', 'おお') + 'きく';
    $('#zoom').setAttribute('aria-pressed', z_);
  }
  /* 大きくしてなぞっているとき、玉が端に来たら画面がついていく */
  function follow(dt) {
    if (!zoomed() || !leg || touches.size > 1) return;
    const [bx, by] = ball(), sx = view.x + bx * view.s, sy = view.y + by * view.s, mx = Math.min(W * 0.3, 110), my = Math.min(H * 0.25, 130);
    const over = (p, m_, len) => p < m_ ? m_ - p : p > len - m_ ? len - m_ - p : 0, k = 1 - Math.exp(-dt * 7);
    view = clamp({ s: view.s, x: view.x + over(sx, mx, W) * k, y: view.y + over(sy, my, H) * k });
  }

  function start(s, seed = newSeed()) {
    shape = s; m = D[s.id][level]; z = Maze.make(m, level, seed);
    par = Maze.bfs(z.adj, z.start).p;
    $('#pick').hidden = true; $('#play').hidden = false;
    $('#play').style.setProperty('--dye', s.dye); syncLevels();
    // すじが外から内へ順にあらわれる：部屋の壁を、輪郭からの近さの順に並べる
    const rim = new Set(); m.edges.forEach(e => { if (e[0] < 0) rim.add(e[1]); });
    const dep = new Int32Array(m.cells.length).fill(-1); const q = [...rim]; q.forEach(i => dep[i] = 0);
    const near = m.cells.map(() => []); m.edges.forEach(e => { if (e[0] >= 0) { near[e[0]].push(e[1]); near[e[1]].push(e[0]); } });
    for (let h = 0; h < q.length; h++) for (const v of near[q[h]]) if (dep[v] < 0) { dep[v] = dep[q[h]] + 1; q.push(v); }
    const mx = Math.max(1, ...dep);
    order = m.edges.map(e => e[0] < 0 ? 0 : (dep[e[0]] + dep[e[1]] + 1) / (2 * mx + 1));
    // 部屋から入口までの線（玉の通り道）
    segs = new Map();
    z.open.forEach(i => { const e = m.edges[i], q = Maze.mid(e[4]); [0, 1].forEach(k => { const c = m.cells[e[k]]; segs.set(e[k] + '-' + e[1 - k], e[5 + k] ? [[c[0], c[1]], e[5 + k], q] : [[c[0], c[1]], q]); }); });
    view.s = 0; reset(); resize(); t0 = performance.now();
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function reset() {
    cur = z.start; trail = [cur]; seen = new Set([cur]); leg = null; queue = []; pts = []; down = false; hint = null; moved = false; tWin = 0;
    if (view.s) { view = whole(); syncZoom(); }
    $('#done').hidden = true; $('#tools').hidden = false; $('#tip').classList.remove('off'); $('#say').textContent = '';
  }
  function resize() {
    if ($('#play').hidden) return paintTiles();
    const r = $('#stage').getBoundingClientRect(); W = r.width; H = r.height; dpr = Math.min(3, devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    const old = fit; fit = Math.min((W - 26) / m.size[0], (H - 50) / m.size[1]);
    view = view.s > old * 1.02 ? clamp(view) : whole();
    zLabel = null; syncZoom(); paintBase();
  }
  /* 線の絵は全体表示の大きさで一度だけ作る（大きすぎる絵はスマホで出ないので上限あり） */
  function paintBase() {
    const k = Math.min(fit * dpr, Math.sqrt(8e6 / ((m.size[0] + 24) * (m.size[1] + 24))));
    base.width = Math.ceil((m.size[0] + 24) * k); base.height = Math.ceil((m.size[1] + 24) * k); base.k = k;
    const c = base.getContext('2d'); c.scale(k, k); c.translate(12, 12); drawWalls(c, m, z, shape.line);
  }

  /* 玉の位置と、部屋から部屋への道 */
  const way = (a, b) => { const p = segs.get(a + '-' + b), q = segs.get(b + '-' + a); return [...p, ...q.slice(0, -1).reverse()]; };
  function along(p, t) {
    let L = 0; const l = []; for (let i = 1; i < p.length; i++) { const d = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); l.push(d); L += d; }
    let r = t * L; const out = [p[0]];
    for (let i = 0; i < l.length; i++) { if (r <= l[i] || i === l.length - 1) { const k = l[i] ? Math.min(1, r / l[i]) : 1; out.push([p[i][0] + (p[i + 1][0] - p[i][0]) * k, p[i][1] + (p[i + 1][1] - p[i][1]) * k]); return out; } r -= l[i]; out.push(p[i + 1]); }
    return out;
  }
  function ball() { if (leg) return along(leg.p, leg.t).at(-1); const c = m.cells[cur]; return [c[0], c[1]]; }

  function dist(c, p) {               // 指から部屋の通り道までの近さ
    let b = Math.hypot(m.cells[c][0] - p[0], m.cells[c][1] - p[1]);
    for (const [v] of z.adj[c]) { const s = segs.get(c + '-' + v); for (let i = 1; i < s.length; i++) {
      const [ax, ay] = s[i - 1], dx = s[i][0] - ax, dy = s[i][1] - ay, t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / (dx * dx + dy * dy || 1)));
      b = Math.min(b, Math.hypot(p[0] - ax - t * dx, p[1] - ay - t * dy) + m.w * 0.02 * i); } }
    return b;
  }
  /* 指の場所へ道がつながっていれば、そこまで進む。壁の向こうへは行かない */
  function aim(p) {
    const at = queue.length ? queue.at(-1) : leg ? leg.b : cur, lim = 7;
    const { d, p: back } = Maze.bfs(z.adj, at), on = new Set(trail);
    let best = at, bd = dist(at, p);
    for (let i = 0; i < d.length; i++) if (i !== at && (d[i] <= lim || on.has(i))) { const q = dist(i, p) + (d[i] > lim ? m.w * 0.2 : 0); if (q < bd - m.w * 0.06) { bd = q; best = i; } }
    if (best === at || bd > m.w * 1.05) return;
    queue.push(...Maze.pathTo(back, best).slice(1));
  }
  function step(dt) {
    if (tWin) return;
    if (!leg && !queue.length && pts.length) { aim(pts.length > 1 ? pts.shift() : pts[0]); if (!down && pts.length === 1) pts.length = 0; }
    if (!leg && !queue.length && zoomed() && down && finger) aim(world(finger));
    let go = dt * (8 + 2.2 * queue.length + pts.length * 0.5);
    while (go > 0) {
      if (!leg) { if (!queue.length) break; const b = queue.shift(); leg = { a: cur, b, p: way(cur, b), t: 0, back: trail.at(-2) === b }; if (!moved) { moved = true; $('#tip').classList.add('off'); } }
      const k = Math.min(go, 1 - leg.t); leg.t += k; go -= k;
      if (leg.t >= 1 - 1e-9) {
        if (leg.back) trail.pop(); else trail.push(leg.b);
        cur = leg.b; seen.add(cur); leg = null;
        if (hint && !hint.includes(cur) || hint && cur === hint.at(-1)) hint = null;
        if (cur === z.goal) return win();
      }
    }
  }
  function win() {
    tWin = performance.now(); queue = []; pts = []; hint = null; won[shape.id + level] = 1; save('won3', won);
    view = whole(); syncZoom();
    $('#tools').hidden = true; $('#done').hidden = false; $('#harder').hidden = level === 2; $('#say').textContent = 'ゴール！';
    requestAnimationFrame(() => resize());
  }

  /* ---- 描く ---- */
  function stroke(p, width, color) {
    ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < p.length - 1; i++) ctx.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
    ctx.lineTo(p.at(-1)[0], p.at(-1)[1]); ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke();
  }
  function route(cells) { const p = []; for (let i = 1; i < cells.length; i++) p.push(...way(cells[i - 1], cells[i]).slice(i > 1 ? 1 : 0)); return p; }
  function flag(x, y, w, t) {
    const h = w * 0.62, b = y + w * 0.3, k = calm ? 0 : Math.sin(t / 260) * w * 0.03;
    ctx.fillStyle = shape.pop;
    ctx.beginPath(); ctx.moveTo(x - w * 0.14, b - h); ctx.quadraticCurveTo(x + w * 0.06, b - h - k, x + w * 0.27, b - h * 0.72 + k); ctx.lineTo(x - w * 0.14, b - h * 0.42); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - w * 0.15, b); ctx.lineTo(x - w * 0.15, b - h); ctx.lineWidth = w * 0.075; ctx.strokeStyle = '#3f4059'; ctx.stroke();
  }
  let last = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame); const dt = Math.min(1 / 30, (now - last) / 1000 || 0); last = now; step(dt); draw(now, dt);
  }
  function draw(now, dt) {
    follow(dt);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(view.s * dpr, 0, 0, view.s * dpr, view.x * dpr, view.y * dpr); ctx.lineCap = ctx.lineJoin = 'round';
    cloth(ctx, m);
    const w = m.w, b = ball(), age = (now - t0) / 900;
    const gc = m.cells[z.goal], sc = m.cells[z.start];
    // 見つけるための光は、線より下にしく（線をかくさない）
    const glow = (x, y, r, a) => { ctx.globalAlpha = a; ctx.fillStyle = shape.pop; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.globalAlpha = 1; };
    const far = Math.max(w, 18 / view.s);
    if (!tWin) glow(gc[0], gc[1], far * 1.1, 0.4);
    if (!moved) { const u = calm ? 0.4 : (now / 1300) % 1; glow(b[0], b[1], far * (0.5 + u * 1.3), (1 - u) * 0.6); }
    // 前に通って引き返した道は、うすく残す
    ctx.globalAlpha = 0.17; const on = new Set(trail); for (const c of seen) if (!on.has(c)) stroke(way(par[c], c), w * 0.34, shape.pop); ctx.globalAlpha = 1;
    // いまの道
    let line;
    if (leg && leg.back) line = [...route(trail.slice(0, -1)), ...along(way(leg.b, leg.a), 1 - leg.t)];
    else { line = route(trail); if (leg) line.push(...along(leg.p, leg.t)); }
    if (line.length > 1) stroke(line, w * 0.34, shape.pop);
    // ヒント：次に進む所
    if (hint) { const p = route(hint); let acc = 0; ctx.fillStyle = '#3f4059';
      for (let i = 1, n = 0; i < p.length; i++) { const L = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); while (acc < L) { const u = acc / L, r = w * (0.075 + (calm ? 0.02 : 0.045 * Math.max(0, Math.sin(now / 170 - n * 0.7)))); ctx.beginPath(); ctx.arc(p[i - 1][0] + (p[i][0] - p[i - 1][0]) * u, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * u, r, 0, 7); ctx.fill(); acc += w * 0.36; n++; } acc -= L; } }
    // 線
    if (age < 1.15 && !calm) growing(age);
    else if (tWin && !calm) rippling((now - tWin) / 1000);
    else if (view.s * dpr > base.k * 1.1) drawWalls(ctx, m, z, shape.line);   // 大きく見るときは線を直接かく（ぼやけない）
    else ctx.drawImage(base, -12, -12, base.width / base.k, base.height / base.k);
    if (!tWin) flag(gc[0], gc[1], w, now);
    if (moved) { ctx.beginPath(); ctx.arc(sc[0], sc[1], w * 0.2, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = w * 0.09; ctx.strokeStyle = shape.pop; ctx.stroke(); }
    // 玉
    const pr = w * 0.24;
    ctx.beginPath(); ctx.arc(b[0], b[1], pr, 0, 7); ctx.fillStyle = '#3f4059'; ctx.fill();
    ctx.beginPath(); ctx.arc(b[0], b[1], pr * 0.62, 0, 7); ctx.fillStyle = '#f4cb55'; ctx.fill();
  }
  /* はじまり：線が外から内へするすると伸びる */
  function growing(a) {
    ctx.strokeStyle = ctx.fillStyle = shape.line;
    m.edges.forEach((e, i) => { if (z.hide.has(i) || e[2] === 2) return; const u = Math.min(1, Math.max(0, (a - order[i] * 0.72) / 0.36)); if (!u) return;
      const xy = e[4], n = Math.max(2, Math.ceil(xy.length / 2 * u)); ctx.globalAlpha = u; ctx.beginPath(); poly(ctx, xy.slice(0, n * 2)); ctx.lineWidth = lineW(m, e[2]); ctx.stroke(); });
    ctx.globalAlpha = 1; ink(ctx, m);
  }
  /* ゴール：旗から波がひろがって、線が波うつ */
  const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.substr(i, 2), 16) * (1 - t) + parseInt(b.substr(i, 2), 16) * t).toString(16).padStart(2, '0')).join('');
  function rippling(t) {
    const g = m.cells[z.goal], fade = Math.min(1, t * 1.5), pal = rippling.id === shape.id ? rippling.pal : (rippling.id = shape.id, rippling.pal = Array.from({ length: 9 }, (_, i) => mix(shape.line, shape.pop, i / 8)));
    m.edges.forEach((e, i) => { if (z.hide.has(i) || e[2] === 2) return; const xy = e[4], h = (xy.length >> 2) << 1, d = Math.hypot(xy[h] - g[0], xy[h + 1] - g[1]) / 1000;
      const front = Math.max(0, Math.min(1, (t * 0.9 - d) * 4)), s = (0.5 + 0.5 * Math.sin((d * 2.6 - t * 0.55) * Math.PI * 2)) ** 2 * front * fade;
      ctx.beginPath(); poly(ctx, xy); ctx.strokeStyle = pal[Math.round(s * 8)]; ctx.lineWidth = lineW(m, e[2]) * (1 + s * 0.9); ctx.stroke(); });
    ctx.fillStyle = ctx.strokeStyle = shape.line; ink(ctx, m);
  }

  /* ---- 白黒の印刷 ---- */
  const PAD = 130;
  /* 外がわの部屋のうち、矢印と文字を形の外に置ける所 */
  function doors() {
    const c = document.createElement('canvas').getContext('2d'); c.beginPath(); m.out.concat(m.deco).forEach(p => poly(c, p, 1));
    const free = (x, y) => !c.isPointInPath(x, y) && x > -PAD + 70 && x < m.size[0] + PAD - 70 && y > -PAD + 24 && y < m.size[1] + PAD - 24;
    const out = new Map();
    m.edges.forEach(e => {
      if (e[0] >= 0 || e[1] < 0) return;
      const cell = m.cells[e[1]], p = Maze.mid(e[4]), dx = p[0] - cell[0], dy = p[1] - cell[1], l = Math.hypot(dx, dy) || 1, n = [dx / l, dy / l];
      const at = d => [p[0] + n[0] * d, p[1] + n[1] * d];
      for (let d = 8; d <= 90; d += 6) if (!free(...at(d))) return;
      const t = at(96);
      if (![-60, 0, 60].every(a => [-18, 18].every(b => free(t[0] + a, t[1] + b)))) return;
      out.set(e[1], { p, n, t, at });
    });
    return out;
  }
  function sheet(q, d, answer) {
    const c2 = document.createElement('canvas'), k = 2400 / (m.size[0] + PAD * 2);
    c2.width = 2400; c2.height = Math.ceil((m.size[1] + PAD * 2) * k);
    const c = c2.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, c2.width, c2.height);
    c.scale(k, k); c.translate(PAD, PAD); drawMaze(c, m, q, '#000');
    c.lineWidth = 4; c.strokeStyle = '#000'; c.beginPath(); m.deco.forEach(p => poly(c, p, 1)); c.stroke();
    if (answer) {
      const cells = m.cells, p = [];
      for (let i = 1; i < q.path.length; i++) {
        const a = q.path[i - 1], b = q.path[i], e = m.edges[q.adj[a].find(v => v[0] === b)[1]], mid = Maze.mid(e[4]), va = e[0] === a ? e[5] : e[6], vb = e[0] === b ? e[5] : e[6];
        if (i === 1) p.push(cells[a]); if (va) p.push(va); p.push(mid); if (vb) p.push(vb); p.push(cells[b]);
      }
      c.beginPath(); c.moveTo(d.get(q.start).p[0], d.get(q.start).p[1]); p.forEach(v => c.lineTo(v[0], v[1])); c.lineTo(...d.get(q.goal).p);
      c.lineWidth = m.w * 0.36; c.strokeStyle = '#8a8a8a'; c.stroke();
    }
    // スタートとゴールは、形の外に矢印で示す
    [[q.start, 'スタート', true], [q.goal, 'ゴール', false]].forEach(([cell, text, inward]) => {
      const { t, at, n, p } = d.get(cell);
      // 外わくをあけて、入口と出口にする
      const h = m.w * 0.34; c.lineCap = 'butt'; c.strokeStyle = '#fff'; c.lineWidth = 18; c.beginPath(); c.moveTo(p[0] - n[1] * h, p[1] + n[0] * h); c.lineTo(p[0] + n[1] * h, p[1] - n[0] * h); c.stroke(); c.lineCap = 'round';
      const a = at(inward ? 70 : 14), b = at(inward ? 14 : 70);
      c.strokeStyle = c.fillStyle = '#000'; c.lineWidth = 9; c.beginPath(); c.moveTo(...a); c.lineTo(b[0], b[1]); c.stroke();
      const u = inward ? [-n[0], -n[1]] : n;
      c.beginPath(); c.moveTo(b[0] + u[0] * 8, b[1] + u[1] * 8); c.lineTo(b[0] - u[0] * 20 - u[1] * 17, b[1] - u[1] * 20 + u[0] * 17); c.lineTo(b[0] - u[0] * 20 + u[1] * 17, b[1] - u[1] * 20 - u[0] * 17); c.fill();
      c.font = '700 34px "BIZ UDPGothic",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, t[0], t[1]);
    });
    return c2.toDataURL('image/png');
  }
  function buildPaper(withAnswer) {
    const d = doors(), q = Maze.make(m, level, z.seed, new Set(d.keys()));
    const page = ans => `<section class="page"><header><h2>${shape.name}の${R('迷路', 'めいろ')}${ans ? '（' + R('答', 'こた') + 'え）' : ''}<small>${LEVELS[level]}</small></h2><p>${R('名前', 'なまえ')}</p></header><img alt="" src="${sheet(q, d, ans)}"></section>`;
    $('#paper').innerHTML = page(false) + (withAnswer ? page(true) : '');
  }
  async function print(withAnswer) {
    $('#ask').close(); buildPaper(withAnswer);
    await Promise.all($$('#paper img').map(i => i.decode().catch(() => {})));
    window.print();
  }
  $('#print').onclick = () => $('#ask').showModal();
  $('#p1').onclick = () => print(false); $('#p2').onclick = () => print(true); $('#p0').onclick = () => $('#ask').close();

  /* ---- 操作 ---- */
  let finger = null;
  const world = f => [(f[0] - view.x) / view.s, (f[1] - view.y) / view.s];
  const put = e => { const r = cv.getBoundingClientRect(); finger = [e.clientX - r.left, e.clientY - r.top]; const p = world(finger), l = pts.at(-1); if (!l || Math.hypot(p[0] - l[0], p[1] - l[1]) > m.w * 0.25) pts.push(p); };
  let pid = null, pinch = null;
  const touches = new Map();
  const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const two = () => { const [a, b] = [...touches.values()]; return { mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])) }; };
  const stopTrace = () => { pid = null; down = false; finger = null; pts = []; };
  cv.onpointerdown = e => {
    if (e.isPrimary) { touches.clear(); pinch = null; stopTrace(); }
    touches.set(e.pointerId, at(e)); try { cv.setPointerCapture(e.pointerId); } catch (x) {}
    if (touches.size === 2) { stopTrace(); queue = []; pinch = two(); }   // 2本目が触れたら、なぞるのをやめて拡大・移動
    else if (touches.size === 1 && !tWin) { pid = e.pointerId; down = true; put(e); }
  };
  cv.onpointermove = e => {
    if (!touches.has(e.pointerId)) return;
    touches.set(e.pointerId, at(e));
    if (touches.size > 1) { const n = two(); if (pinch) scaleAt(view.s * n.d / pinch.d, pinch.mid, n.mid); pinch = n; }
    else if (e.pointerId === pid && !tWin) (e.getCoalescedEvents?.() || []).concat(e).forEach(put);
  };
  cv.onpointerup = cv.onpointercancel = e => {
    touches.delete(e.pointerId); pinch = touches.size > 1 ? two() : null;
    if (e.pointerId === pid) stopTrace();
  };
  cv.addEventListener('wheel', e => { e.preventDefault(); scaleAt(view.s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), at(e)); }, { passive: false });
  cv.oncontextmenu = e => e.preventDefault();
  addEventListener('keydown', e => {
    const v = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (!v || $('#play').hidden || tWin) return; e.preventDefault(); if (leg || queue.length) return;
    const c = m.cells[cur]; let b = null, bs = 0.3;
    for (const [n] of z.adj[cur]) { const q = segs.get(cur + '-' + n).at(-1), l = Math.hypot(q[0] - c[0], q[1] - c[1]), s = ((q[0] - c[0]) * v[0] + (q[1] - c[1]) * v[1]) / l; if (s > bs) { bs = s; b = n; } }
    if (b !== null) queue.push(b);
  });
  $('#back').onclick = $('#other').onclick = showPick;
  $('#retry').onclick = () => { reset(); touches.clear(); };
  $('#next').onclick = $('#again').onclick = () => start(shape);
  $('#harder').onclick = () => { level = Math.min(2, level + 1); save('level3', level); start(shape); };
  $('#hint').onclick = () => { if (tWin) return; const at = queue.at(-1) ?? leg?.b ?? cur; hint = Maze.pathTo(Maze.bfs(z.adj, at).p, z.goal).slice(0, 7);
    const [bx, by] = ball(), sx = view.x + bx * view.s, sy = view.y + by * view.s; if (sx < 0 || sx > W || sy < 0 || sy > H) centerBall(view.s); if (!moved) $('#tip').classList.add('off'); };
  $('#zoom').onclick = () => { if (zoomed()) { view = whole(); syncZoom(); } else centerBall(Math.max(40 / m.w, fit * 2)); };
  addEventListener('resize', resize); new ResizeObserver(resize).observe($('#stage'));
  document.fonts?.ready.then(() => { if (!$('#pick').hidden) paintTiles(); });
  syncLevels(); paintTiles();
  window.__G = { paper: a => buildPaper(a), get s() { return { shape: shape?.id, level, cur, start: z?.start, goal: z?.goal, path: z?.path, won: !!tWin, moved, zoomed: m ? zoomed() : false, view: { ...view }, busy: !!(leg || queue?.length || pts?.length), px: m ? fit * m.w : 0 }; }, start: (id, lv, seed) => { level = lv; start(SHAPES.find(s => s.id === id), seed); }, screen: c => { const r = cv.getBoundingClientRect(); return [r.left + view.x + c[0] * view.s, r.top + view.y + c[1] * view.s]; }, route: a => route(a), cells: () => m.cells, drawMaze, D, ahead: () => Maze.pathTo(Maze.bfs(z.adj, cur).p, z.goal)[1] };
})();
