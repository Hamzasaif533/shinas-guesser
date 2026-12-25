// Satellite map of Shinas with pan, zoom, pins and keyboard control. North is up.
// Pictures: Esri World Imagery. If they can't load, the drawn OpenStreetMap map shows instead.
(function () {
  'use strict';
  const D = window.SHINAS, NS = 'http://www.w3.org/2000/svg';
  const FULL = [-3350, -3550, 5900, 6900];   // x, y, width, height in metres
  const el = (n, a, parent) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (parent) parent.append(e); return e; };
  const pts = p => p.map(q => q.join(',')).join(' ');
  const path = list => list.map(g => 'M' + g.map(q => q.join(' ')).join('L')).join('');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const pen = document.createElement('canvas').getContext('2d');
  // Satellite picture squares ("tiles"), placed on the game's metre grid.
  const TILES = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/', RAD = Math.PI / 180, MX = 111320 * Math.cos(D.origin.lat * RAD), MZ = 110780, NEAR = 18, FAR = 13;
  const tileX = (x, n) => (D.origin.lon + x / MX + 180) / 360 * n, tileY = (z, n) => (1 - Math.asinh(Math.tan((D.origin.lat - z / MZ) * RAD)) / Math.PI) / 2 * n;
  const worldX = (tx, n) => (tx / n * 360 - 180 - D.origin.lon) * MX, worldZ = (ty, n) => (D.origin.lat - Math.atan(Math.sinh(Math.PI * (1 - 2 * ty / n))) / RAD) * MZ;
  // SVG path text is the slow part to build, so every map shares it.
  const PATHS = { wadis: path(D.wadis), piers: path(D.piers), minor: path(D.roads.minor), mid: path(D.roads.mid), major: path(D.roads.major) };

  function TownMap(host, onPick) {
    const svg = el('svg', { class: 'map', 'aria-hidden': 'true' }); host.append(svg);
    const base = el('g', { class: 'drawn' }, svg), photo = el('g', {}, svg), names = el('g', {}, svg), over = el('g', {}, svg);
    // The coast data stops at the edge of town; carry the sea on so no view shows where it ends.
    const zs = D.sea.map(p => p[1]), top = Math.min(...zs), low = Math.max(...zs);
    el('polygon', { points: pts(D.sea.map(([x, z]) => [x > 8000 ? 30000 : z === top ? x - 1200 : z === low ? x + 1200 : x, z === top ? -30000 : z === low ? 30000 : z])), class: 'm-sea' }, base);
    el('path', { d: PATHS.wadis, class: 'm-wadi' }, base);
    D.beach.forEach(p => el('polygon', { points: pts(p), class: 'm-beach' }, base));
    D.parks.forEach(p => el('polygon', { points: pts(p), class: 'm-park' }, base));
    el('path', { d: PATHS.piers, class: 'm-pier' }, base);
    // Road widths follow the zoom, so streets stay readable at every size.
    const WIDTH = { minor: [2.6, 1.3], mid: [5.5, 3.6], major: [6.5, 4.4] }, roads = [];
    for (const i of [0, 1]) for (const k of ['minor', 'mid', 'major']) roads.push([el('path', { d: PATHS[k], class: `m-road ${i ? k : 'case'}${k === 'minor' ? ' plain' : ''}` }, base), WIDTH[k][i]]);
    const labels = D.labels.map(([en, x, z, rank, ar]) => ({ e: el('text', { class: 'm-label' }, names), en, ar, x, z, rank }));
    labels.push({ e: el('text', { class: 'm-label sea' }, names), en: TEXT.en.sea, ar: TEXT.ar.sea, x: 2000, z: 700, rank: 3 });
    labels.sort((a, b) => a.rank - b.rank);

    const scale = document.createElement('div'); scale.className = 'scale'; scale.dir = 'auto'; scale.setAttribute('aria-hidden', 'true'); host.append(scale);
    // The picture and map owners require this credit. No links on the guessing map, where they'd be hit by accident.
    const credit = document.createElement('div'); credit.className = 'credit'; host.append(credit);
    [['Esri, Vantor, Earthstar Geographics', 'https://www.esri.com'], ['© OpenStreetMap', 'https://www.openstreetmap.org/copyright']].forEach(([t, href]) => { const e = document.createElement(onPick ? 'span' : 'a'); e.textContent = t; if (!onPick) { e.href = href; e.target = '_blank'; e.rel = 'noopener'; } credit.append(e); });
    let pins = [], lines = [], view = FULL.slice(), named = true, W = 0, H = 0, drawn = 0, frame = 0, fly = 0, T = TEXT.en;

    const unit = () => Math.max(view[2] / (W || 1), view[3] / (H || 1));   // metres per pixel
    const later = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(); }); };
    const tiles = new Map();
    // Load the squares covering a view. Older ones stay underneath until the sharp ones have arrived, so there are no gaps.
    function load(v) {
      if (!W) return;
      const u = Math.max(v[2] / W, v[3] / H), z = Math.max(FAR, Math.min(NEAR, Math.ceil(Math.log2(40075017 * Math.cos(D.origin.lat * RAD) / 256 / u * Math.min(2, devicePixelRatio || 1)) - .4)));
      const cx = v[0] + v[2] / 2, cz = v[1] + v[3] / 2, need = new Set();
      for (const lv of z === FAR ? [FAR] : [FAR, z]) {
        const n = 2 ** lv, x1 = Math.floor(tileX(cx + W * u / 2, n)), y1 = Math.floor(tileY(cz + H * u / 2, n));
        for (let x = Math.floor(tileX(cx - W * u / 2, n)); x <= x1; x++) for (let y = Math.floor(tileY(cz - H * u / 2, n)); y <= y1; y++) {
          const id = `${lv}/${y}/${x}`; need.add(id); if (tiles.has(id)) continue;
          const left = worldX(x, n), up = worldZ(y, n), w = worldX(x + 1, n) - left, h = worldZ(y + 1, n) - up, pad = w / 100;   // a little overlap hides the joins
          const e = el('image', { x: left, y: up, width: w + pad, height: h + pad, preserveAspectRatio: 'none' }), o = { e, lv, ok: false }; tiles.set(id, o);
          e.addEventListener('load', () => { o.ok = true; host.classList.remove('nophoto'); tidy(); });
          e.addEventListener('error', () => { e.remove(); tiles.delete(id); if (![...tiles.values()].some(q => q.ok)) host.classList.add('nophoto'); });
          const after = [...photo.children].find(c => +c.dataset.lv > lv); e.dataset.lv = lv; photo.insertBefore(e, after || null); e.setAttribute('href', TILES + id);
        }
      }
      wanted = need; tidy();
    }
    let wanted = new Set();
    const tidy = () => { if ([...wanted].every(id => tiles.has(id) && tiles.get(id).ok)) for (const [id, o] of tiles) if (!wanted.has(id) && o.lv !== FAR) { o.e.remove(); tiles.delete(id); } };
    function draw() {
      if (!W) return;
      const u = unit(), k = Math.min(1.9, Math.max(1, Math.sqrt(10 / u))), cx = view[0] + view[2] / 2, cz = view[1] + view[3] / 2;
      svg.setAttribute('viewBox', view.map(v => v.toFixed(1)).join(' '));
      if (!fly) load(view);
      if (u !== drawn) { drawn = u; roads.forEach(([e, w]) => e.setAttribute('stroke-width', (w * u * k).toFixed(2))); }
      // Names never overlap each other, pins, the zoom buttons or the edge; more important places win.
      const taken = [[W - 60, 0, W, 104], [0, H - 22, W, H], ...pins.map(p => { const x = (p.x - cx) / u + W / 2, y = (p.z - cz) / u + H / 2; return [x - 12, y - 38, x + 12, y]; })];
      labels.forEach(l => {
        const x = (l.x - cx) / u + W / 2, y = (l.z - cz) / u + H / 2, box = [x - l.w / 2 - 4, y - 14, x + l.w / 2 + 4, y + 6];
        const ok = named && u < (l.rank === 2 ? 14 : 44) && box[0] > 0 && box[1] > 0 && box[2] < W && box[3] < H && !taken.some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]);
        if (ok) { taken.push(box); l.e.setAttribute('transform', `translate(${l.x} ${l.z}) scale(${u})`); }
        if (l.on !== ok) l.e.style.display = (l.on = ok) ? '' : 'none';
      });
      pins.forEach(p => p.g.setAttribute('transform', `translate(${p.x} ${p.z}) scale(${u})`));
      lines.forEach(l => { l.setAttribute('stroke-width', (l.edge ? 6 : 3) * u); if (!l.edge) l.setAttribute('stroke-dasharray', `${7 * u} ${6 * u}`); });
      const len = [100, 200, 500, 1000, 2000].filter(m => m / u <= 90).pop() || 50;
      scale.style.width = len / u + 'px'; scale.textContent = len < 1000 ? `${len} ${T.m}` : `${len / 1000} ${T.km}`;
    }
    function toWorld(cx, cy) {
      const r = svg.getBoundingClientRect(), u = unit();
      return [view[0] + view[2] / 2 + (cx - r.left - r.width / 2) * u, view[1] + view[3] / 2 + (cy - r.top - r.height / 2) * u];
    }
    function clamp() {
      const cx = Math.max(FULL[0], Math.min(FULL[0] + FULL[2], view[0] + view[2] / 2)), cz = Math.max(FULL[1], Math.min(FULL[1] + FULL[3], view[1] + view[3] / 2));
      view[0] = cx - view[2] / 2; view[1] = cz - view[3] / 2;
    }
    const stop = () => { cancelAnimationFrame(fly); fly = 0; };
    function zoomAt(f, cx, cy) {
      stop(); const w = Math.max(350, Math.min(FULL[2] * 1.15, view[2] * f)); f = w / view[2];
      const [x, z] = cx === undefined ? [view[0] + view[2] / 2, view[1] + view[3] / 2] : toWorld(cx, cy);
      view = [x - (x - view[0]) * f, z - (z - view[1]) * f, w, view[3] * f]; clamp(); later();
    }
    const move = (dx, dz) => { stop(); view[0] += dx; view[1] += dz; clamp(); later(); };
    // Show the whole town, or the given points; with ms, glide there.
    function fit(points, ms) {
      stop(); let to = FULL.slice();
      if (points) {
        const xs = points.map(p => p.x), zs = points.map(p => p.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), w = Math.max(900, (x1 - x0) * 1.5), h = Math.max(900, (z1 - z0) * 1.6);
        to = [(x0 + x1 - w) / 2, (z0 + z1 - h) / 2 - h * .04, w, h];
      }
      if (!ms || calm.matches || document.hidden) { view = to; draw(); return; }
      const from = view.slice(), t0 = performance.now();
      const step = now => {
        const t = Math.min(1, Math.max(0, (now - t0) / ms)), e = 1 - Math.pow(1 - t, 3);
        view = from.map((v, i) => i < 2 ? 0 : v * Math.pow(to[i] / v, e));
        for (const i of [0, 1]) { const a = from[i] + from[i + 2] / 2, b = to[i] + to[i + 2] / 2; view[i] = a + (b - a) * e - view[i + 2] / 2; }
        if (t === 1) fly = 0; draw(); if (t < 1) fly = requestAnimationFrame(step);
      };
      fly = requestAnimationFrame(step); load(to);   // fetch the destination while gliding there
    }
    function pin(kind, x, z, text) {
      const g = el('g', { class: 'pin ' + kind }, over), drop = el('g', { class: 'drop' }, g);
      el('path', { d: 'M0 0C-3-9-13-14-13-25a13 13 0 1 1 26 0C13-14 3-9 0 0z' }, drop);
      if (text) { const t = el('text', { y: -20 }, drop); t.textContent = text; }
      else if (kind === 'actual') el('path', { class: 'star', d: 'M0-33l2.4 5.2 5.6.6-4.2 3.8 1.2 5.6L0-20.7l-5 2.9 1.2-5.6L-8-27.2l5.6-.6z' }, drop);
      else el('circle', { cy: -25, r: 4.5 }, drop);
      pins.push({ g, x, z, kind, text });
    }

    const ptr = new Map(); let moved = 0, pinch = 0, aim = true;
    svg.addEventListener('pointerdown', e => { try { svg.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } stop(); if (!ptr.size) moved = 0; ptr.set(e.pointerId, [e.clientX, e.clientY]); });
    svg.addEventListener('pointermove', e => {
      const o = ptr.get(e.pointerId); if (!o) return;
      const dx = e.clientX - o[0], dy = e.clientY - o[1];
      ptr.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
      if (ptr.size === 2) {
        const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
        if (pinch) zoomAt(pinch / d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; moved = 99; return;
      }
      if (moved > 6) { const u = unit(); move(-dx * u, -dy * u); }
    });
    const end = e => {
      if (!ptr.delete(e.pointerId)) return; pinch = 0;
      if (e.type === 'pointerup' && moved <= 6 && onPick) { const [x, z] = toWorld(e.clientX, e.clientY); onPick(x, z); aim = false; }
    };
    svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
    svg.addEventListener('wheel', e => { e.preventDefault(); const d = e.deltaMode ? e.deltaY * 33 : e.deltaY; zoomAt(Math.exp(Math.max(-150, Math.min(150, d)) * .0022), e.clientX, e.clientY); }, { passive: false });

    // Keyboard: arrows move, + and - zoom, Enter drops the pin at the crosshair.
    host.tabIndex = 0; host.setAttribute('role', 'application');
    if (onPick) { const c = document.createElement('div'); c.className = 'cross'; host.append(c); }
    host.addEventListener('keydown', e => {
      if (e.target !== host || e.ctrlKey || e.metaKey || e.altKey) return;
      const s = 60 * unit(), dir = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key];
      if (dir) { move(...dir); aim = true; } else if (e.key === '+' || e.key === '=') zoomAt(1 / 1.4); else if (e.key === '-') zoomAt(1.4);
      // Enter drops the pin; pressing it again without moving is left to the game, which submits the guess.
      else if (onPick && (e.key === ' ' || (e.key === 'Enter' && aim))) { onPick(view[0] + view[2] / 2, view[1] + view[3] / 2); aim = false; } else return;
      e.preventDefault(); e.stopPropagation();
    });

    const bar = document.createElement('div'); bar.className = 'zoom';
    const zb = [['+', 1 / 1.6], ['−', 1.6]].map(([t, f]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = () => zoomAt(f); bar.append(b); return b; });
    host.append(bar);

    function language(code) {
      T = TEXT[code]; host.setAttribute('aria-label', onPick ? T.mapHelp : T.mapHelp.split('. ').slice(0, 1)[0]);
      zb[0].setAttribute('aria-label', T.zoomIn); zb[1].setAttribute('aria-label', T.zoomOut);
      const font = getComputedStyle(document.documentElement).fontFamily;
      labels.forEach(l => { l.e.textContent = l[code]; pen.font = `600 ${l.rank === 3 ? 15 : 13}px ${font}`; l.w = pen.measureText(l[code]).width; });
      draw();
    }
    language(document.documentElement.lang === 'ar' ? 'ar' : 'en');
    new ResizeObserver(r => { W = r[0].contentRect.width; H = r[0].contentRect.height; draw(); }).observe(svg);
    { const r = svg.getBoundingClientRect(); W = r.width; H = r.height; }

    return {
      fit, language, names(v) { named = v; draw(); },
      clear() { over.replaceChildren(); pins = []; lines = []; aim = true; },
      setPin(kind, x, z) { pins.filter(p => p.kind === kind).forEach(p => p.g.remove()); pins = pins.filter(p => p.kind !== kind); pin(kind, x, z); draw(); },
      // Show one numbered pair on its own, or all of them again.
      only(text) { [...pins, ...lines.map(l => ({ g: l, text: l.dataset.pair }))].forEach(p => { p.g.style.display = !text || p.text === text ? '' : 'none'; }); },
      addPair(guess, actual, text) {
        if (guess) { for (const edge of [false, true]) { const l = el('line', { x1: guess.x, y1: guess.z, x2: actual.x, y2: actual.z, class: edge ? 'm-link edge' : 'm-link' }); l.edge = edge; l.dataset.pair = text || ''; over.prepend(l); lines.push(l); } pin('guess', guess.x, guess.z, text); }
        pin('actual', actual.x, actual.z, text); draw();
      }
    };
  }
  window.TownMap = TownMap;
})();
