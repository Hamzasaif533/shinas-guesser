// Screens, rounds, scoring, daily challenge, challenge codes and leaderboard.
(function () {
  'use strict';
  const $ = id => document.getElementById(id), D = window.SHINAS;
  const ROUNDS = 5, MAX = 5000, KEY = 'shinas-guesser';
  const LEVELS = { explore: { time: 0, names: true }, standard: { time: 120, names: true }, expert: { time: 40, names: false } }, ORDER = Object.keys(LEVELS);
  const fmt = n => n.toLocaleString('en-GB');
  // Within 25 m is a perfect score; about 1,900 points at 800 m.
  const points = d => d <= 25 ? MAX : Math.round(MAX * Math.exp(-(d - 25) / 800));
  const SPOTS = window.SPOTS.map(s => ({ ...s, x: (s.lon - D.origin.lon) * 111320 * Math.cos(D.origin.lat * Math.PI / 180), z: (D.origin.lat - s.lat) * 110780 }));
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  // Storage can be unavailable (private windows); the game still runs without it.
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(`${KEY}:${k}`)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(`${KEY}:${k}`, JSON.stringify(v)); return true; } catch { return false; } }
  };

  // ---------- language ----------
  let lang = store.get('lang', null) || ((navigator.language || '').startsWith('ar') ? 'ar' : 'en'); if (!TEXT[lang]) lang = 'en';
  const t = (k, v = {}) => TEXT[lang][k].replace(/\{(\w+)\}/g, (_, n) => v[n]);
  const dist = d => d < 1000 ? `${Math.round(d)} ${t('m')}` : `${(d / 1000).toFixed(1)} ${t('km')}`;
  const near = s => { const l = D.labels.map(l => [Math.hypot(l[1] - s.x, l[2] - s.z), l]).sort((a, b) => a[0] - b[0])[0][1]; return lang === 'ar' ? l[4] : l[0]; };
  const maps = {};
  function language(code) {
    lang = code; store.set('lang', code); document.documentElement.lang = code; document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr'; document.title = t('title');
    document.querySelectorAll('[data-t]').forEach(e => { e.textContent = t(e.dataset.t); });
    $('lang').lang = code === 'ar' ? 'en' : 'ar'; Object.values(maps).forEach(m => m.language(code)); drawHome();
  }
  $('lang').onclick = () => language(lang === 'ar' ? 'en' : 'ar');

  // ---------- small helpers ----------
  const say = s => { $('live').textContent = ''; setTimeout(() => { $('live').textContent = s; }, 50); };
  let toastTimer = 0;
  function toast(s) { $('toast').textContent = s; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4000); }
  function ask(text, yes, no) {
    $('askText').textContent = text; $('askYes').textContent = yes; $('askNo').textContent = no; $('ask').returnValue = ''; $('ask').showModal(); $('askNo').focus();
    return new Promise(r => { $('ask').onclose = () => r($('ask').returnValue === 'yes'); });
  }
  let counter = 0;
  function countUp(e, to, draw) {
    cancelAnimationFrame(counter); if (calm.matches || document.hidden || !to) { e.textContent = draw(to); return; }
    const t0 = performance.now(), step = now => { const p = Math.min(1, Math.max(0, (now - t0) / 900)); e.textContent = draw(Math.round(to * (1 - Math.pow(1 - p, 3)))); if (p < 1) counter = requestAnimationFrame(step); };
    counter = requestAnimationFrame(step);
  }
  const node = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };

  // ---------- which places: a seed always gives the same five ----------
  const SEEDS = 270000, ABC = '23456789ABCDEFGHJKMNPQRSTVWXYZ', CHECK = [1, 7, 11, 13];
  function random(a) { return () => { a = a + 0x6D2B79F5 | 0; let x = Math.imul(a ^ a >>> 15, 1 | a); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; }; }
  function placesFor(seed) {
    const r = random(seed), pool = SPOTS.slice(), out = [];
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    for (const s of pool) if (out.length < ROUNDS && out.every(o => Math.hypot(o.x - s.x, o.z - s.z) > 500)) out.push(s);
    return out;
  }
  // Of 80 random sets, take the one with the fewest places seen lately.
  function freshSeed() {
    const seen = new Set(store.get('seen', [])); let best = 0, low = 99;
    for (let i = 0; i < 80 && low; i++) { const s = Math.floor(Math.random() * SEEDS), n = placesFor(s).filter(p => seen.has(p.pano)).length; if (n < low) { low = n; best = s; } }
    return best;
  }
  // Challenge code: four characters for the places and level, one to catch typing mistakes.
  function encode(seed, level) {
    let n = seed * 3 + ORDER.indexOf(level), d = []; for (let i = 0; i < 4; i++) { d.unshift(n % 30); n = Math.floor(n / 30); }
    return [...d, d.reduce((a, v, i) => a + v * CHECK[i], 0) % 30].map(i => ABC[i]).join('');
  }
  function decode(code) {
    const d = [...code.toUpperCase().replace(/[^A-Z0-9]/g, '')].map(c => ABC.indexOf(c));
    if (d.length !== 5 || d.includes(-1) || d.slice(0, 4).reduce((a, v, i) => a + v * CHECK[i], 0) % 30 !== d[4]) return null;
    const n = d.slice(0, 4).reduce((a, v) => a * 30 + v, 0); return { seed: Math.floor(n / 3), level: ORDER[n % 3] };
  }
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Muscat' }).format(new Date());   // one day for everyone, on Oman time
  const dayNumber = s => Math.round(Date.parse(s + 'T00:00:00Z') / 864e5);

  // ---------- home ----------
  for (const k of ORDER) {
    const lab = node('label'), inp = node('input'), sp = node('span'); inp.type = 'radio'; inp.name = 'level'; inp.value = k; inp.setAttribute('aria-describedby', 'levelText'); sp.dataset.t = k; lab.append(inp, sp); $('levels').append(lab);
  }
  const level = () => document.querySelector('input[name=level]:checked').value;
  { const last = store.get('level', 'explore'); document.querySelector(`input[value=${LEVELS[last] ? last : 'explore'}]`).checked = true; }
  function drawHome() {
    const k = level(), list = store.get('board:' + k, []), st = store.get('stats:' + k, null), d = store.get('daily', null), done = d && d.date === today();
    $('levelText').textContent = t(k + 'Text'); $('lbTitle').textContent = t('board', { level: t(k) }); $('clearBoard').hidden = !list.length;
    $('stats').hidden = !st; if (st) $('stats').textContent = t('games', { n: fmt(st.n), a: fmt(Math.round(st.sum / st.n)), b: fmt(st.best) });
    $('dailyText').textContent = done ? t('dailyDone', { n: fmt(d.score) }) : t('dailyText'); $('daily').disabled = !!done;
    $('scores').hidden = !list.length && !st;
    $('board').replaceChildren(...list.map((r, i) => {
      const li = node('li'); li.append(node('span', i + 1), node('b', r.name), node('span', fmt(r.score))); return li;
    }));
  }
  $('levels').addEventListener('change', () => { store.set('level', level()); drawHome(); });
  $('clearBoard').onclick = async () => { if (await ask(t('askClear'), t('yesClear'), t('cancel'))) { store.set('board:' + level(), []); drawHome(); } };

  // ---------- Street View frames ----------
  // Google's standard "Embed a map" address for one 360 photo. The next round loads early, out of sight.
  const embed = s => `https://www.google.com/maps/embed?pb=!4v1766600000000!6m8!1m7!1s${s.pano}!2m2!1d${s.lat}!2d${s.lon}!3f${s.heading || 0}!4f0!5f0.8`;
  const frames = new Map();
  function frame(s) {
    if (frames.has(s)) return frames.get(s);
    const f = node('iframe'); f.title = t('view'); f.referrerPolicy = 'no-referrer-when-downgrade'; f.tabIndex = -1;
    f.ready = new Promise(r => { f.onload = () => { f.classList.add('in'); setTimeout(r, 3000); }; setTimeout(r, 20000); });
    f.src = embed(s); $('view').append(f); frames.set(s, f); return f;
  }
  const drop = s => { const f = frames.get(s); if (f) { f.remove(); frames.delete(s); } };
  const keepOnly = list => { for (const s of [...frames.keys()]) if (!list.includes(s)) drop(s); };

  // While you read the home screen the first street is already loading, so Play feels instant.
  let ready = null;
  function prepare() {
    const c = navigator.connection; if (G || ready || !navigator.onLine || (c && c.saveData)) return;
    const seed = freshSeed(); ready = { seed, places: placesFor(seed) }; frame(ready.places[0]);
  }

  // ---------- game ----------
  let G = null, timer = 0;
  const show = s => { document.body.dataset.screen = s; };
  function goHome() { clearInterval(timer); G = null; ready = null; keepOnly([]); show('home'); drawHome(); setTimeout(prepare, 1200); }

  function start({ seed, level: k, daily }) {
    $('offline').hidden = navigator.onLine; if (!navigator.onLine) { if (document.body.dataset.screen !== 'home') goHome(); $('offline').hidden = false; return; }
    const spots = placesFor(seed); keepOnly([spots[0]]); ready = null;
    store.set('seen', store.get('seen', []).concat(spots.map(s => s.pano)).slice(-25));
    G = { key: k, level: LEVELS[k], seed, daily, spots, i: 0, total: 0, log: [], pin: null, open: false }; round();
  }
  const play = () => { const p = ready || { seed: freshSeed() }; start({ seed: p.seed, level: level() }); };

  function round() {
    const L = G.level, me = G, i = G.i, s = G.spots[i];
    G.pin = null; G.open = true; show('play'); $('offline').hidden = true;
    const f = frame(s); frames.forEach((o, k) => o.classList.toggle('on', k === s)); f.tabIndex = 0;
    $('sRound').textContent = t('of', { a: i + 1, b: G.spots.length }); $('sScore').textContent = fmt(G.total);
    $('dots').replaceChildren(...G.spots.map((_, n) => node('i', undefined, n < i ? 'done' : n === i ? 'now' : '')));
    maps.guess = maps.guess || TownMap($('guessMap'), (x, z) => {
      if (!G || !G.open) return;
      G.pin = { x, z }; maps.guess.setPin('guess', x, z); $('guess').disabled = false; $('guess').textContent = t('guess'); if (G.level.names) say(t('pinned', { p: near(G.pin) }));
    });
    maps.guess.clear(); maps.guess.names(L.names); bigMap(false); peek(false); maps.guess.fit();
    $('guess').disabled = true; $('guess').textContent = t('place');
    clearInterval(timer); $('timeBox').hidden = !L.time; document.body.classList.remove('low');
    let shown = -1;
    const clock = n => {
      if (n === shown) return; shown = n; $('sTime').textContent = `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; document.body.classList.toggle('low', n <= 10);
      if (n === 30 || n === 10) say(t('left', { n }));
    };
    if (L.time) clock(L.time);
    f.ready.then(() => {
      if (G !== me || !G.open || G.i !== i) return;
      if (i + 1 < G.spots.length) frame(G.spots[i + 1]);
      if (!L.time) return;
      const end = Date.now() + L.time * 1000;     // the clock starts once the picture has loaded
      timer = setInterval(() => { const n = Math.max(0, Math.ceil((end - Date.now()) / 1000)); clock(n); if (!n) finish(true); }, 200);
    });
  }

  function finish(late) {
    if (!G || !G.open) return;
    G.open = false; clearInterval(timer); document.body.classList.remove('low'); if ($('ask').open) $('ask').close();
    const s = G.spots[G.i], g = G.pin, d = g ? Math.hypot(g.x - s.x, g.z - s.z) : null, pts = g ? points(d) : 0;
    G.total += pts; G.log.push({ s, g, d, pts }); drop(s); show('result');
    maps.result = maps.result || TownMap($('resultMap'));
    maps.result.clear(); maps.result.fit(); maps.result.addPair(g, s); maps.result.fit(g ? [g, s] : [s], 1000);
    countUp($('rPoints'), pts, n => t('points', { n: fmt(n) })); $('rBar').style.setProperty('--p', pts / MAX);
    $('rAway').textContent = (late && g ? t('timeUp') + '. ' : '') + (!g ? `${t('timeUp')}. ${t('noPin')}.` : pts === MAX ? t('perfect') : t('away', { d: dist(d) }));
    $('rText').textContent = t('real', { p: near(s) }); $('keyYours').hidden = !g;
    $('rLink').href = `https://www.google.com/maps/@?api=1&map_action=pano&pano=${s.pano}&viewpoint=${s.lat},${s.lon}`;
    $('next').textContent = G.i + 1 < G.spots.length ? t('next') : t('seeFinal'); $('next').focus();
    say(`${t('points', { n: fmt(pts) })}. ${$('rAway').textContent}. ${$('rText').textContent}`);
  }

  function final() {
    show('final'); keepOnly([]);
    const best = G.spots.length * MAX, f = G.total / best, k = 'stats:' + G.key, everyone = G.log.flatMap(r => r.g ? [r.g, r.s] : [r.s]);
    maps.final = maps.final || TownMap($('finalMap'));
    maps.final.clear(); maps.final.fit(); G.log.forEach((r, i) => maps.final.addPair(r.g, r.s, String(i + 1))); maps.final.fit(everyone, 1000);
    let record = false;
    if (G.daily) {
      const old = store.get('daily', null), run = old && dayNumber(G.daily) - dayNumber(old.date) === 1 ? old.run + 1 : 1;
      store.set('daily', { date: G.daily, score: G.total, run }); G.run = run;
    } else {
      const st = store.get(k, null) || { n: 0, sum: 0, best: (store.get('board:' + G.key, [])[0] || { score: 0 }).score };
      record = G.total > st.best && st.best > 0; store.set(k, { n: st.n + 1, sum: st.sum + G.total, best: Math.max(st.best, G.total) });
    }
    $('fTitle').textContent = t(f > .85 ? 'f3' : f > .6 ? 'f2' : f > .35 ? 'f1' : 'f0'); $('fBar').style.setProperty('--p', f);
    countUp($('fTotal'), G.total, n => t('of', { a: fmt(n), b: fmt(best) }));
    $('fNote').hidden = !record && !G.daily; $('fNote').textContent = G.daily ? t('streak', { n: G.run }) : t('best');
    $('fRounds').replaceChildren(...G.log.map((r, i) => {
      const li = node('li'), b = node('button'), m = node('span'); b.type = 'button'; b.setAttribute('aria-pressed', 'false');
      m.append(node('b', t('nearP', { p: near(r.s) })), node('small', r.d === null ? t('noPin') : t('away', { d: dist(r.d) })));
      b.append(node('span', i + 1, 'num'), m, node('span', fmt(r.pts)));
      b.onclick = () => {
        const on = b.getAttribute('aria-pressed') !== 'true'; $('fRounds').querySelectorAll('button').forEach(o => o.setAttribute('aria-pressed', 'false'));
        b.setAttribute('aria-pressed', on); maps.final.only(on ? String(i + 1) : ''); maps.final.fit(on ? (r.g ? [r.g, r.s] : [r.s]) : everyone, 700);
      };
      li.append(b); return li;
    }));
    $('codeBox').hidden = !!G.daily; if (!G.daily) $('code').textContent = encode(G.seed, G.key);
    $('save').hidden = $('again').hidden = !!G.daily; $('saved').hidden = true; $('name').value = store.get('name', ''); $('fTitle').focus();
  }

  // ---------- controls ----------
  function bigMap(on) { $('guessBox').classList.toggle('big', on); $('size').textContent = t(on ? 'smaller' : 'bigger'); }
  // With a mouse the map opens up as you reach it and shrinks when you leave, like other guessing games.
  // Google's frame swallows mouse events, so while the map is open ("peek") the frame ignores the mouse and #view notices you leaving.
  const mouse = matchMedia('(hover: hover) and (pointer: fine) and (min-width: 901px) and (min-height: 481px)'); let leave = 0;
  const peek = on => document.body.classList.toggle('peek', on), away = () => { peek(false); clearTimeout(leave); leave = setTimeout(() => bigMap(false), 350); };
  $('guessBox').addEventListener('pointermove', e => {
    // Only a real movement counts: the box can also appear under a mouse that is standing still.
    if (e.pointerType === 'mouse' && mouse.matches && !e.buttons && (e.movementX || e.movementY)) { clearTimeout(leave); bigMap(true); peek(true); }
  });
  $('view').addEventListener('pointermove', () => { if (document.body.classList.contains('peek')) away(); });
  $('guessBox').addEventListener('pointerleave', () => { if (document.body.classList.contains('peek')) away(); });
  addEventListener('blur', () => { if (mouse.matches) { peek(false); bigMap(false); } });   // clicking into the street hands the page's focus to Google's frame

  const next = () => { if (!G || G.open) return; if (++G.i < G.spots.length) round(); else final(); };
  $('play').onclick = play; $('toHome').onclick = goHome;
  $('again').onclick = () => start({ seed: freshSeed(), level: G.key });
  $('daily').onclick = () => { const d = today(); start({ seed: dayNumber(d) * 7919 % SEEDS, level: 'standard', daily: d }); };
  $('codeForm').addEventListener('submit', e => { e.preventDefault(); const c = decode($('codeIn').value); $('codeBad').hidden = !!c; if (c) start(c); else $('codeIn').focus(); });
  $('codeIn').addEventListener('input', () => { $('codeBad').hidden = true; });
  $('guess').onclick = () => { if (G && G.pin) finish(false); }; $('next').onclick = next;
  $('quit').onclick = async () => { const me = G; if (await ask(t('askQuit'), t('quit'), t('keep')) && G === me && me.open) goHome(); };
  $('size').onclick = () => bigMap(!$('guessBox').classList.contains('big'));
  $('back').onclick = () => { const s = G && G.spots[G.i]; if (s) { drop(s); const f = frame(s); f.classList.add('on'); f.tabIndex = 0; } };
  document.addEventListener('keydown', e => {
    if (!G || !G.open || $('ask').open || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.key.toLowerCase() === 'm') bigMap(!$('guessBox').classList.contains('big'));
    else if (e.key === 'Enter' && G.pin && !e.target.closest('button')) { e.preventDefault(); finish(false); }   // or the same press would also hit Next round
  });
  addEventListener('offline', () => { if (G) toast(t('lost')); });
  addEventListener('online', () => { $('offline').hidden = true; });

  $('save').addEventListener('submit', e => {
    e.preventDefault(); const name = $('name').value.trim(); if (!name || !G) return;
    const list = store.get('board:' + G.key, []), row = { name, score: G.total, at: Date.now() };
    list.push(row); list.sort((a, b) => b.score - a.score); const rank = list.indexOf(row) + 1;
    const ok = store.set('board:' + G.key, list.slice(0, 10)); store.set('name', name);
    $('save').hidden = true; $('saved').hidden = false; $('saved').textContent = !ok ? t('noStore') : rank > 10 ? t('notTop', { r: rank }) : t('saved', { r: rank, level: t(G.key) });
  });

  language(lang); goHome();
  // A link such as index.html#K7QF2 opens with the code filled in.
  if (decode(location.hash.slice(1))) $('codeIn').value = location.hash.slice(1).toUpperCase();
})();
