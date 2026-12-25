'use strict';
/* Escrito sin funciones muy nuevas de JavaScript para que abra en navegadores de TV antiguos */
const $ = id => document.getElementById(id);
const el = (tag, props, ...kids) => {
  const e = document.createElement(tag);
  for (const k in props || {}) { if (k in e) e[k] = props[k]; else e.setAttribute(k, props[k]); }
  kids.forEach(k => { if (k != null) e.append(k); });
  return e;
};
const fill = (box, ...kids) => { while (box.firstChild) box.removeChild(box.firstChild); kids.forEach(k => { if (k != null) box.append(k); }); };
const plain = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem('gordostv.' + k)); return v == null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('gordostv.' + k, JSON.stringify(v)); } catch (e) {} }
};
/* iconos dibujados: no dependen de los simbolos que traiga la letra del televisor */
const ICONS = {
  up: 'M12 5l9 13H3z', down: 'M12 19L3 6h18z', left: 'M5 12l13-9v18z', right: 'M19 12L6 21V3z', back: 'M9 3v4h6a6 6 0 010 12H6v-3h9a3 3 0 000-6H9v4L2 8.500z', pause: 'M5 4h5v16H5zM14 4h5v16h-5z',
  star: 'M12 2l3 6.700 7.300.800-5.500 4.900 1.600 7.200L12 17.900l-6.400 3.700 1.600-7.200L1.700 9.500 9 8.700z',
  tv: 'M1 4h22v14H1zM3 6v10h18V6zM7 20h10v2H7z', film: 'M2 4h20v16H2zM4 6v2h2V6zM4 11v2h2v-2zM4 16v2h2v-2zM18 6v2h2V6zM18 11v2h2v-2zM18 16v2h2v-2zM8 6v5h8V6zM8 13v5h8v-5z',
  series: 'M2 9h20v13H2zM4 11v9h16v-9zM4 5.500h16v2H4zM7 2h10v2H7z', anime: 'M12 1l3 8 8 3-8 3-3 8-3-8-8-3 8-3z'
};
const ico = n => { const d = document.createElement('div'); d.innerHTML = '<svg class="ico" viewBox="0 0 24 24" fill-rule="evenodd" aria-hidden="true"><path d="' + ICONS[n] + '"/></svg>'; return d.firstChild; };
const keyIcon = k => el('i', {}, ICONS[k] ? ico(k) : k);
const timed = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(no, ms))]);
/* sin decir de que pagina viene: Imgur y otros niegan el logo si lo saben */
const picture = u => el('img', { referrerPolicy: 'no-referrer', alt: '', src: u, onerror() { this.remove(); } });
const MENU = ['Películas', 'Series', 'Anime'];
const BASE = PELICULAS;
const OUT = new Set(QUITADOS.split(/\s+/).filter(Boolean));
const video = $('v'), bar = $('bar'), ui = $('ui');
let list = [], chans = [], listFail = 0, favs = store.get('favs', []), hist = store.get('hist', []), histT = 0, histFor = null;
const uniq = a => { const seen = new Set(); return a.filter(x => !seen.has(x.u) && seen.add(x.u)); };
const all = () => uniq(list.concat(BASE));
const find = u => all().find(x => x.u === u);
const time = () => new Date().toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });

/* ---------- categorias ----------
   Las listas traen grupos como "Animation;Kids". Cada canal queda en una sola categoria:
   la primera de esta tabla que coincida (lo especifico va antes que lo general).
   CATS da el orden en que se ven en el menu. */
const RULES = [
  ['Infantil', 'kids animation'], ['Deportes', 'sports'], ['Religión', 'religious'], ['Economía', 'business'],
  ['Noticias', 'news weather'], ['Gobierno', 'legislative'], ['Música', 'music'], ['Compras', 'shop'],
  ['Cine y series', 'movies series classic'], ['Cultura', 'documentary science education culture'],
  ['Estilo de vida', 'lifestyle cooking travel outdoor auto relax woman'],
  ['Entretenimiento', 'entertainment comedy family interactive'], ['General', 'general public'], ['Otros', 'undefined']
].map(r => [r[0], r[1].split(' ')]);
const CATS = ['Noticias', 'Deportes', 'Cine y series', 'Entretenimiento', 'Infantil', 'Música', 'Cultura', 'Estilo de vida', 'Economía', 'General', 'Religión', 'Gobierno', 'Compras', 'Pluto TV'];
function category(g) {
  const parts = g.split(';').map(t => t.trim()).filter(Boolean), low = parts.map(plain);
  const hit = RULES.find(r => r[1].some(w => low.includes(w)));
  return hit ? hit[0] : parts[0] || 'Otros'; /* un grupo escrito por ti se respeta tal cual */
}
/* categorias conocidas en su orden, despues las tuyas y "Otros" al final */
const catRank = c => { const i = CATS.indexOf(c); return c === 'Otros' ? 999 : i < 0 ? 500 : i; };

/* ---------- lista M3U ---------- */
/* live: la lista es solo de canales en vivo, asi que nada va a Peliculas, Series o Anime */
function parseM3U(text, live) {
  const out = []; let cur = null;
  text.replace(/^\uFEFF/, '').split(/\r?\n/).forEach(raw => {
    const line = raw.trim();
    if (/^#EXTINF:/i.test(line)) {
      const at = {}, re = /([\w-]+)="([^"]*)"/g; let m;
      while ((m = re.exec(line))) at[m[1].toLowerCase()] = m[2].trim();
      const name = (line.match(/^#EXTINF:[^,"]*(?:"[^"]*"[^,"]*)*,(.*)$/i) || [])[1];
      cur = { n: (name || at['tvg-name'] || '').trim(), g: at['group-title'] || '', img: at['tvg-logo'] || '', id: at['tvg-id'] };
    } else if (/^#EXTVLCOPT:http-(referrer|user-agent)/i.test(line)) { if (cur) cur.bad = true; }
    else if (/^#EXTGRP:/i.test(line)) { if (cur && !cur.g) cur.g = line.slice(8).trim(); }
    else if (line && line[0] !== '#') {
      if (/^https?:\/\//i.test(line) && !/jmp2\.uk\/plu-/.test(line) && !(cur && OUT.has(cur.id))) {
        const c = cur || { n: '', g: '', img: '' }, sec = live ? null : MENU.find(s => plain(s) === plain(c.g));
        const x = { s: sec || 'TV', n: c.n || 'Canal ' + (out.length + 1), u: location.protocol === 'https:' ? line.replace(/^http:/i, 'https:') : line };
        if (!sec) x.d = category(c.g);
        if (c.id) x.id = c.id;
        if (c.bad || x.u !== line) x.bad = true; /* un navegador casi seguro no puede abrirlo: primero las reservas */
        if (/^https?:\/\//i.test(c.img)) x.img = c.img;
        out.push(x);
      }
      cur = null;
    }
  });
  return uniq(out);
}
/* lista.json la crea cada dia herramientas/revisar.py. u identifica al canal y l son los enlaces que se prueban, en orden */
let loading = true, checked = false;
function fromJson(c) {
  const l = (c.l || [c.u]).filter(u => location.protocol !== 'https:' || /^https:/i.test(u)); /* una pagina https no puede abrir enlaces http */
  if (!l.length || OUT.has(c.id)) return null;
  const x = { s: 'TV', n: c.n, u: c.u, l, id: c.id, num: c.num, d: category(c.g) };
  if (/^https?:\/\//i.test(c.img)) x.img = c.img;
  return x;
}
/* numeros: del 1 al 99 los escritos a mano, desde el 100 los de lista.json. No cambian de un dia a otro */
async function loadList() {
  const isList = u => /\.m3u(\?|$)|[?&]type=m3u/i.test(u), mine = parseM3U(CANALES), own = mine.filter(x => !isList(x.u));
  let day = { canales: [], pluto: {} };
  own.forEach((x, i) => { if (i < 99) x.num = i + 1; });
  listFail = 0;
  try {
    const j = await timed(fetch('datos/lista.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw 0; return r.json(); }), 20000);
    if (j.canales.length) { day = j; checked = true; }
  } catch (e) {}
  /* sin lista.json se usan las listas de iptv-org tal como vienen */
  const parts = await Promise.all(mine.filter(x => isList(x.u) && !(checked && /iptv-org/.test(x.u))).map(async x => {
    try {
      return parseM3U(await timed(fetch(x.u).then(r => { if (!r.ok) throw 0; return r.text(); }), 20000), /iptv-org/.test(x.u));
    } catch (e) { listFail++; return []; }
  }));
  const plu = PLUTO.map(p => ({ s: 'TV', n: p.n, u: 'https://pluto.tv/live-tv/' + p.id, id: 'pluto:' + p.id, num: (day.pluto || {})[p.id], d: 'Pluto TV', img: p.img, pluto: true }));
  list = uniq(own.concat(day.canales.map(fromJson).filter(Boolean), ...parts, plu));
  let next = 100;
  list.forEach(x => { if (x.num >= next) next = x.num + 1; });
  list.forEach(x => { if (x.s === 'TV' && !x.num) x.num = next++; });
  chans = list.filter(x => x.s === 'TV').sort((p, q) => p.num - q.num);
}
/* favoritos, historial y ultimo canal se guardan por enlace. Si el enlace cambia, se reencuentra el canal por su id */
let ids = store.get('ids', {});
const noteId = x => { if (x.id && ids[x.u] !== x.id) { ids[x.u] = x.id; store.set('ids', ids); } };
function adopt() {
  const by = new Map();
  chans.forEach(x => { by.set(x.u, x.u); if (x.id) by.set('id:' + x.id, x.u); });
  chans.forEach(x => (x.l || []).forEach(l => { if (!by.has(l)) by.set(l, x.u); }));
  const fix = u => by.get(u) || by.get('id:' + ids[u]) || u, all = a => Array.from(new Set(a.map(fix)));
  favs = all(favs); hist = all(hist); store.set('favs', favs); store.set('hist', hist);
  const last = fix(store.get('chan')), keep = new Set(favs.concat(hist, last));
  chans.forEach(x => { if (keep.has(x.u)) noteId(x); });
  ch = chans.findIndex(x => x.u === last && !x.pluto);
  if (ch < 0) ch = Math.max(0, chans.findIndex(x => !x.pluto));
}

/* ---------- memoria de fallos ----------
   Un canal que falla 2 veces en este televisor va al final de su grupo y se salta con arriba y abajo, durante 7 dias */
const WEEK = 7 * 864e5;
let flaws = store.get('fallos', {});
Object.keys(flaws).forEach(u => { if (Date.now() - flaws[u].t > WEEK) delete flaws[u]; });
const weak = x => { const f = flaws[x.u]; return !!f && f.n > 1 && Date.now() - f.t < WEEK; };
function flaw(x) {
  /* si no llega ni nuestra propia pagina, lo que falla es internet y no el canal */
  timed(fetch('index.html?' + Date.now(), { method: 'HEAD', cache: 'no-store' }), 5000).then(r => {
    if (!r.ok) return;
    flaws[x.u] = { n: (flaws[x.u] ? flaws[x.u].n : 0) + 1, t: Date.now() }; store.set('fallos', flaws);
  }).catch(() => {});
}
const forgive = x => { if (flaws[x.u]) { delete flaws[x.u]; store.set('fallos', flaws); } };

/* ---------- enlaces de reserva ----------
   iptv-org publica aparte todos los enlaces de cada canal. Se bajan sin frenar el arranque;
   si no llegan, la app funciona igual con el enlace de la lista. Con lista.json no hacen falta: ya los trae. */
const ALTS = 'https://iptv-org.github.io/api/streams.json';
let alts = new Map(), altsReady = Promise.resolve();
let good = store.get('enlaces', {}); /* canal -> reserva que funciono en este aparato */
async function loadAlts() {
  try {
    const ids = new Set(chans.map(x => x.id).filter(Boolean)); if (!ids.size) return;
    const r = await timed(fetch(ALTS), 15000);
    if (!r.ok) return;
    const m = new Map();
    (await r.json()).forEach(a => {
      const id = a.channel + (a.feed ? '@' + a.feed : '');
      if (!ids.has(id) || a.referrer || a.user_agent || !(location.protocol === 'https:' ? /^https:/i : /^https?:/i).test(a.url)) return;
      if (!m.has(id)) m.set(id, []);
      m.get(id).push(a.url);
    });
    alts = m;
  } catch (e) {}
}
function links(x) {
  if (x.l) return x.l;
  const more = (x.id && alts.get(x.id)) || [];
  return x.bad ? more.concat(x.u) : [x.u].concat(more);
}
const linksOf = x => Array.from(new Set(x.id && good[x.id] ? [good[x.id]].concat(links(x)) : links(x)));
function works(x, u) {
  forgive(x);
  if (!x.id || linksOf(x)[0] === u) return;
  if (u === links(x)[0]) delete good[x.id]; else good[x.id] = u;
  store.set('enlaces', good);
}

/* ---------- reproductor ---------- */
let hls = null, now = null, slow = 0, autoMuted = false;
const say = t => fill($('msg'), t ? el('span', { textContent: t }) : null);
const ytId = u => (u.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|live\/|shorts\/)|youtu\.be\/)([\w-]{11})/) || [])[1];
/* historial: se guarda lo que lleva 5 segundos viendose, para no llenarlo al pasar canales */
function seen(item) {
  if (histFor === item) return; /* una pausa de carga no reinicia la cuenta */
  histFor = item; clearTimeout(histT); histT = setTimeout(() => { if (now === item) saw(item); }, 5000);
}
function saw(x) { hist = [x.u].concat(hist.filter(u => u !== x.u)).slice(0, 30); store.set('hist', hist); noteId(x); }
function stop() {
  now = histFor = null; clearTimeout(slow); clearTimeout(histT); say('');
  if (hls) { hls.destroy(); hls = null; }
  const f = $('app').querySelector('iframe'); if (f) f.remove();
  if (video.hasAttribute('src')) { video.removeAttribute('src'); video.load(); }
}
function start() {
  const p = video.play();
  if (p) p.catch(e => {
    if (e.name !== 'NotAllowedError' || video.muted) return;
    video.muted = autoMuted = true; $('mute').hidden = false;
    const q = video.play(); if (q) q.catch(() => {});
  });
}
function sound() {
  if (!autoMuted) return;
  autoMuted = video.muted = false; $('mute').hidden = true;
  if (video.paused && now) start();
}
function play(item) {
  stop(); now = item;
  const fail = () => { clearTimeout(slow); if (now !== item) return; if (item.s === 'TV') flaw(item); say(item.s === 'TV' ? 'Este canal no responde. Prueba con otro.' : 'Este video no se pudo abrir.'); };
  const yt = ytId(item.u);
  if (yt) {
    seen(item);
    $('app').insertBefore(el('iframe', { src: 'https://www.youtube-nocookie.com/embed/' + yt + '?autoplay=1', title: item.n, allow: 'autoplay; fullscreen; encrypted-media', referrerPolicy: 'strict-origin-when-cross-origin' }), bar);
    return;
  }
  const tv = item.s === 'TV', tried = new Set();
  let turn = 0;
  const next = () => {
    if (now !== item) return;
    clearTimeout(slow);
    const u = tv ? linksOf(item).find(l => !tried.has(l)) : tried.size ? null : item.u, mine = ++turn;
    if (hls) { hls.destroy(); hls = null; }
    if (video.hasAttribute('src')) { video.removeAttribute('src'); video.load(); }
    if (!u) { fail(); return; }
    say(tried.size ? 'Probando otro enlace...' : 'Cargando...'); tried.add(u);
    open(u, () => now === item && turn === mine);
  };
  /* on: este intento sigue siendo el actual. Asi un aviso tardio de un enlace viejo no molesta al nuevo */
  const open = (u, on) => {
    const lost = () => { if (!on()) return; clearTimeout(slow); turn++; if (tv) altsReady.then(next); else fail(); };
    slow = setTimeout(lost, tv ? 10000 : 20000);
    video.onplaying = () => { if (on()) { clearTimeout(slow); say(''); seen(item); if (tv) works(item, u); } };
    let again = 0;
    video.onerror = () => {
      if (!video.hasAttribute('src') || !on()) return;
      if (again++ < (tv ? 1 : 2)) setTimeout(() => { if (on()) { video.src = u; start(); } }, 2000); else lost(); /* un rechazo pasajero se reintenta solo */
    };
    const isHls = /\.m3u8(\?|$)/i.test(u) || (tv && !/\.(mp4|webm|ogv|mp3|aac)(\?|$)/i.test(u));
    if (isHls && window.Hls && Hls.isSupported()) {
      let tries = 0;
      hls = new Hls({ maxBufferLength: 20 });
      hls.on(Hls.Events.MANIFEST_PARSED, start);
      hls.on(Hls.Events.ERROR, (_, d) => {
        if (!d.fatal || !on()) return;
        if (d.type === Hls.ErrorTypes.MEDIA_ERROR && tries++ < 2) hls.recoverMediaError();
        else if (d.type === Hls.ErrorTypes.NETWORK_ERROR && !video.currentTime && video.canPlayType('application/vnd.apple.mpegurl')) {
          hls.destroy(); hls = null; video.src = u; start();
        } else lost();
      });
      hls.loadSource(u); hls.attachMedia(video);
    } else { video.src = u; start(); }
  };
  next();
}

/* ---------- TV en vivo ---------- */
let ch = 0, zap = 0, barT = 0, typed = '', typedT = 0;
const hint = (key, text, f) => el('button', { tabIndex: -1, onclick: e => { e.stopPropagation(); f(); } }, keyIcon(key), text);
function showBar(ms) { bar.hidden = false; clearTimeout(barT); if (ms) barT = setTimeout(() => { bar.hidden = true; }, ms); }
function liveBar() {
  const x = chans[ch]; if (!x) return;
  fill(bar, el('div', { className: 'now' }, el('b', { textContent: x.num }),
      el('div', {}, el('strong', { className: 'cut' }, x.n + ' ', favs.includes(x.u) ? ico('star') : null), el('span', { className: 'mut', textContent: x.d || 'En vivo' })), el('span', { className: 'clock', textContent: time() })),
    el('div', { className: 'hints' }, hint('up', 'Siguiente', () => hop(1)), hint('down', 'Anterior', () => hop(-1)), hint('OK', 'Canales', () => go('canales')), hint('left', 'Volver', back)));
  showBar(5000);
}
function tune(i, fast) {
  if (!chans.length) return;
  ch = (i + chans.length) % chans.length; store.set('chan', chans[ch].u);
  if (route === 'live') liveBar();
  clearTimeout(zap); zap = setTimeout(() => { if (isLive(route) && now !== chans[ch]) play(chans[ch]); }, fast ? 0 : 350);
}
/* siguiente o anterior: salta los de Pluto, que no se ven dentro de la app, y los que fallan en este televisor */
function hop(d) {
  const L = chans.length, at = k => ((ch + d * k) % L + L) % L; let other = -1;
  for (let k = 1; k < L; k++) { const x = chans[at(k)]; if (x.pluto) continue; if (!weak(x)) { tune(at(k)); return; } if (other < 0) other = at(k); }
  if (other >= 0) tune(other);
}
function digit(d) {
  typed = (typed + d).slice(-5); $('num').textContent = typed; $('num').hidden = false;
  clearTimeout(typedT); typedT = setTimeout(() => {
    const n = +typed; typed = ''; $('num').hidden = true;
    const x = chans.find(c => c.num === n); if (route !== 'live') return;
    if (x && x.pluto) go('pluto:' + x.u); else if (x) tune(chans.indexOf(x), true); else { say('No existe el canal ' + n); setTimeout(() => { if (!video.paused) say(''); }, 2000); }
  }, 1300);
}

/* lista que solo dibuja las filas visibles: sirve igual con 10 o con 10.000 canales */
function vlist(rows, draw, pick) {
  const box = el('div', { role: 'listbox' }); let items = [], i = 0;
  const L = {
    box, cur: () => items[i], pos: () => i, size: () => items.length,
    set(a, k) { items = a; i = Math.max(0, Math.min(k || 0, a.length - 1)); L.paint(); },
    move(d, stopEnds) { if (!items.length) return; i = stopEnds ? Math.max(0, Math.min(i + d, items.length - 1)) : (i + d + items.length) % items.length; L.paint(); },
    paint() {
      const top = Math.max(0, Math.min(i - (rows >> 1), items.length - rows)), part = items.slice(top, top + rows);
      const arrow = (t, d, on) => el('button', { className: 'arrow', tabIndex: -1, 'aria-hidden': 'true', onclick: () => L.move(d * rows, true) }, on ? ico(t) : null);
      fill(box, arrow('up', -1, top > 0), ...part.map((x, k) => {
        const b = draw(x); b.classList.add('r'); b.tabIndex = -1; b.setAttribute('role', 'option');
        if (top + k === i) { b.classList.add('on'); b.setAttribute('aria-selected', 'true'); }
        b.onclick = () => { i = top + k; L.paint(); pick(x); };
        return b;
      }), arrow('down', 1, top + rows < items.length));
    }
  };
  box.addEventListener('wheel', e => { e.preventDefault(); L.move(e.deltaY > 0 ? 1 : -1, true); }, { passive: false });
  return L;
}
/* ---------- buscador: teclado en pantalla que se maneja con las flechas ---------- */
const KB = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('').concat('Espacio', 'Borrar', 'Limpiar', 'Cerrar');
let query = '', kbPos = 0, findAt = 0, findType = null, ready = null;
const openFind = () => { query = ''; kbPos = findAt = 0; go(route, 2); };
/* primero lo que empieza igual, luego las palabras que empiezan igual y al final el resto */
function search(a, q) {
  q = plain(q).trim(); if (!q) return a;
  const words = q.split(/ +/), out = [[], [], []];
  a.forEach(x => {
    if (!x.k) { const n = plain(x.n); x.k = n + ' ' + n.replace(/[^a-z0-9 ]/g, ''); }
    if (words.every(w => x.k.includes(w))) out[x.k.startsWith(q) ? 0 : x.k.includes(' ' + q) ? 1 : 2].push(x);
  });
  return [].concat(...out);
}
function keyboard(changed) {
  const text = el('div', { className: 'typed cut' });
  const keys = KB.map((c, i) => el('button', { className: i > 35 ? 'key w' : 'key', tabIndex: -1, textContent: c, onmousedown: e => e.preventDefault(), onclick: () => { kbPos = i; press(c); } }));
  const paint = () => { text.textContent = query || 'Escribe el nombre'; text.classList.toggle('none', !query); keys.forEach((b, i) => b.classList.toggle('on', i === kbPos)); };
  const press = c => {
    if (c === 'Cerrar') { back(); return; }
    if (c === 'Espacio') { if (query && query.slice(-1) !== ' ') query += ' '; }
    else if (c === 'Borrar') query = query.slice(0, -1);
    else if (c === 'Limpiar') query = '';
    else query = (query + c).slice(0, 30);
    paint(); changed();
  };
  paint();
  return {
    box: el('div', { className: 'col keys' }, text, el('div', { className: 'kb' }, ...keys)), press,
    /* devuelve true cuando la flecha derecha sale del teclado hacia los resultados */
    key(k, rep) {
      const p = kbPos, wide = p > 35, col = wide ? (p % 2) * 3 : p % 6;
      if (k === 'ok') { if (!rep || KB[p] === 'Borrar') press(KB[p]); return false; }
      if (k === 'right') { if (wide ? col : col === 5) return true; kbPos++; }
      else if (k === 'left') { if (col) kbPos--; }
      else if (k === 'up') { if (p > 37) kbPos -= 2; else if (wide) kbPos = 31 + col; else if (p > 5) kbPos -= 6; }
      else if (k === 'down') { if (p < 30) kbPos += 6; else if (!wide) kbPos = col < 3 ? 36 : 37; else if (p < 38) kbPos += 2; }
      paint(); return false;
    }
  };
}
/* grupos + canales. Se usa en el apartado TV (home) y encima del video a pantalla completa */
/* keepGroup: abrir el grupo pedido aunque el canal actual no este en el. pickU: dejar la seleccion en ese canal al volver de Pluto */
let panelKey = null, panelBox = null, group = 'Todos', keepGroup = false, pickU = null;
function viewChannels(home) {
  const finding = zone === 2;
  const groups = ['Todos', 'Favoritos'].concat(Array.from(new Set(chans.map(x => x.d).filter(Boolean))).sort((a, b) => catRank(a) - catRank(b)));
  const inGroup = x => group === 'Todos' || (group === 'Favoritos' ? favs.includes(x.u) : x.d === group);
  if (!groups.includes(group) || (!keepGroup && !pickU && !inGroup(chans[ch]))) group = 'Todos';
  keepGroup = false;
  const num = new Map(chans.map((x, i) => [x.u, i])), rows = home ? 9 : 10;
  const count = el('small'), title = el('span'), empty = el('p', { className: 'mut', style: 'padding:0 1.8rem' });
  const pickChan = x => {
    if (!x) return;
    if (x.pluto) { pickU = x.u; go('pluto:' + x.u); }
    else if (!home) { tune(num.get(x.u), true); history.go(finding ? -2 : -1); }
    else if (zone && x === chans[ch]) full(); /* segundo OK: pantalla completa */
    else { ch = num.get(x.u); if (zone) show('tv', zone); else go('tv', 1); } /* primer OK: se ve detras del menu */
  };
  const cl = vlist(rows, x => el('button', { className: (x === chans[ch] ? 'play' : '') + (weak(x) ? ' weak' : '') }, el('em', { textContent: x.num }), x.img ? picture(x.img) : null, el('span', { className: 'cut', textContent: x.n }), favs.includes(x.u) ? el('u', {}, ico('star')) : null), pickChan);
  const load = keep => {
    let a = finding ? search(chans, query) : chans.filter(inGroup);
    if (!finding && a.some(weak)) a = a.filter(x => !weak(x)).concat(a.filter(weak));
    title.textContent = finding ? 'Resultados' : group; count.textContent = a.length;
    empty.textContent = a.length ? '' : finding ? 'No hay canales con "' + query + '".' : 'Sin favoritos. Elige un canal y pulsa la flecha derecha para guardarlo.';
    const p = pickU ? a.findIndex(x => x.u === pickU) : -1; pickU = null;
    cl.set(a, keep != null ? keep : p >= 0 ? p : Math.max(0, a.indexOf(chans[ch])));
  };
  const gl = vlist(rows, g => el('button', {}, el('span', { className: 'cut', textContent: g })), g => { group = g; load(); side(1); });
  const kb = finding ? keyboard(() => load(0)) : null;
  const sb = el('button', { className: 'sb', tabIndex: -1, onclick: openFind }, el('span', { textContent: 'Buscar' }));
  const c1 = kb ? kb.box : el('div', { className: 'col' }, sb, gl.box);
  const c2 = el('div', { className: 'col' }, el('div', { className: 'head cut' }, title, count), cl.box, empty,
    el('div', { className: 'foot' }, el('span', {}, keyIcon('OK'), 'Ver'), el('span', {}, keyIcon('right'), 'Favorito'), el('span', {}, keyIcon('left'), finding ? 'Teclado' : 'Grupos')));
  let at = 1; /* 1 canales, 0 grupos o teclado, -1 boton Buscar */
  const side = n => { at = n; if (finding) findAt = n; c1.classList.toggle('act', !n); c2.classList.toggle('act', n > 0); sb.classList.toggle('on', n < 0); };
  if (kb) findType = c => { side(0); kb.press(c); if (panelBox) panelBox(); };
  panelBox = () => {
    const p = ui.querySelector('.prev p'), on = zone && at > 0 && cl.cur() === chans[ch];
    $('app').classList.toggle('on', !!on);
    if (p) p.textContent = !zone ? 'Pulsa OK 2 veces para verlo a pantalla completa' : on ? 'Pulsa OK otra vez para pantalla completa' : at > 0 ? cl.cur() && cl.cur().pluto ? 'Pulsa OK para verlo en Pluto TV' : 'Pulsa OK para verlo' : at ? 'Pulsa OK para buscar un canal' : finding ? 'Escribe el nombre y pulsa la flecha derecha para ir a los resultados' : 'Elige un grupo y pulsa OK';
  };
  panelKey = (k, rep) => {
    const L = at ? cl : gl;
    if (at < 0) { if (k === 'ok') { if (!rep) openFind(); return; } if (k === 'down' || k === 'right') side(0); else if (k === 'up' && home && !rep) { toMenu(); return; } }
    else if (kb && !at) { if (kb.key(k, rep) && cl.size()) side(1); }
    else if (k === 'up' && !at && !L.pos()) { if (!rep) side(-1); }
    else if (k === 'up' && home && !L.pos()) { if (!rep && !finding) toMenu(); }
    else if (k === 'up' || k === 'down') { L.move(k === 'up' ? -1 : 1, rep || home); if (!at) { group = gl.cur(); load(); } }
    else if (k === 'ch+' || k === 'ch-') L.move(k === 'ch+' ? -10 : 10, true);
    else if (k === 'left') side(at ? 0 : -1);
    else if (k === 'right') { if (!at) side(1); else if (cl.cur()) { const pos = cl.pos(); flip(cl.cur().u); load(pos); } }
    else if (k === 'ok' && !rep) { if (at) pickChan(cl.cur()); else side(1); }
    if (route === 'tv' && panelBox) panelBox();
  };
  gl.set(groups, groups.indexOf(group)); load(); side(finding ? findAt : 1);
  if (home && !zone) { c1.classList.remove('act'); c2.classList.remove('act'); }
  return el('div', { className: home ? 'panel home' : 'panel' }, c1, c2);
}
const flip = u => { favs = favs.includes(u) ? favs.filter(x => x !== u) : [u].concat(favs); store.set('favs', favs); const x = find(u); if (x) noteId(x); };

/* ---------- inicio ---------- */
const amount = (n, one, many) => n + ' ' + (n === 1 ? one : many);
const openItem = x => { if (x.s !== 'TV') go('ficha:' + x.u); else if (x.pluto) go('pluto:' + x.u); else { ch = chans.indexOf(x); go('live'); } };
function openTV(g) { group = g; keepGroup = true; go('tv', 1); }
function viewHub() {
  const tile = (icon, name, sub, f, more) => el('button', { className: more ? 'tile big' : 'tile', 'data-k': name, onclick: f }, ico(icon), more ? el('span', { className: 'cut', textContent: more }) : null, el('strong', { textContent: name }), el('span', { className: 'cut', textContent: sub }));
  const section = (s, icon, one, many) => { const n = itemsOf(s).length; return tile(icon, s, amount(n, one, many), () => go('c:' + s, n ? 1 : 0)); };
  const x = chans[ch], last = itemsOf('Historial').slice(0, 4);
  return el('div', { className: 'hub' },
    el('div', { className: 'htop' }, el('div', { className: 'logo' }, 'Gordos ', el('b', { textContent: 'TV' })), el('button', { className: 'sb', 'data-k': 'buscar', onclick: () => { query = ''; kbPos = findAt = 0; go('tv', 2); } }, el('span', { textContent: 'Buscar' })), el('span', { className: 'clock', textContent: time() })),
    el('div', { className: 'tiles' },
      tile('tv', 'TV en vivo', loading ? 'Cargando canales...' : amount(chans.length, 'canal', 'canales'), () => openTV('Todos'), x ? 'Último canal: ' + x.n : ' '),
      el('div', { className: 'four' }, section('Películas', 'film', 'título', 'títulos'), section('Series', 'series', 'título', 'títulos'), section('Anime', 'anime', 'título', 'títulos'),
        tile('star', 'Favoritos', amount(chans.filter(c => favs.includes(c.u)).length, 'canal', 'canales'), () => openTV('Favoritos')))),
    last.length ? el('h2', { textContent: 'Visto hace poco' }) : null,
    last.length ? el('div', { className: 'lasts' }, ...last.map(y => el('button', { className: 'last', 'data-k': 'visto:' + y.u, onclick: () => openItem(y) }, el('div', { className: y.s === 'TV' ? 'pic tv' : 'pic' }, ico(y.s === 'TV' ? 'tv' : 'film'), y.img ? picture(y.img) : null), el('span', { textContent: y.n })))) : null);
}
/* ---------- Pluto TV: solo se puede ver en su propia pagina ---------- */
const AWAY = 'gordostv.pluto';
function viewPluto(u) {
  const x = find(u);
  if (!x) return el('div', { className: 'page' }, el('p', { textContent: loading ? 'Volviendo a Gordos TV...' : 'Este canal ya no está en la lista.' }), el('button', { className: 'btn', textContent: 'Volver', onclick: back }));
  return el('div', { className: 'page notice' }, x.img ? picture(x.img) : null, el('h1', { textContent: x.n }), el('p', { textContent: 'Este canal se abre en Pluto TV. Pulsa Volver para regresar.' }),
    el('div', {}, el('button', { className: 'btn', textContent: 'Abrir', onclick: () => {
      saw(x);
      try { sessionStorage.setItem(AWAY, JSON.stringify({ group, u: pickU, query, findAt })); } catch (e) {}
      location.href = x.u;
    } }), el('button', { className: 'btn', textContent: 'Volver', onclick: back })));
}

/* ---------- menu de arriba, peliculas, series y anime ---------- */
const TABS = [['Inicio', 'inicio'], ['TV', 'tv']].concat(MENU.concat('Historial').map(s => [s, 'c:' + s]));
function topMenu() {
  return el('div', { className: 'nav' }, el('div', { className: 'logo' }, 'Gordos ', el('b', { textContent: 'TV' })), ...TABS.map(t => {
    const b = el('button', { textContent: t[0], 'data-tab': t[1], onclick: () => { if (t[1] === 'inicio') { home(); return; } if (route !== t[1]) swap(t[1]); enter(); } });
    if (t[1] === route) { b.classList.add('here'); b.setAttribute('aria-current', 'page'); }
    return b;
  }), el('span', { className: 'clock', textContent: time() }));
}
function card(x) {
  const i = chans.indexOf(x), pic = el('div', { className: i < 0 ? 'pic' : 'pic tv' }, el('span', { textContent: i < 0 ? x.n : 'Canal ' + x.num }));
  if (x.img) pic.append(picture(x.img));
  return el('button', { className: 'card', 'data-k': x.u, onclick: () => { if (!zone && route.startsWith('c:')) go(route, 1, true); openItem(x); } }, pic, el('p', { textContent: x.n }));
}
const itemsOf = s => { const a = all(); if (s !== 'Historial') return a.filter(x => x.s === s); const m = new Map(a.map(x => [x.u, x])); return hist.map(u => m.get(u)).filter(Boolean); };
const viewGrid = s => {
  const a = itemsOf(s);
  return a.length ? el('div', {}, el('button', { className: 'sb', 'data-k': 'buscar', onclick: openFind }, el('span', { textContent: 'Buscar en ' + s })), el('div', { className: 'grid' }, ...a.map(card))) : el('p', { className: 'mut', textContent: s === 'Historial' ? 'Aquí aparecerá lo que vayas viendo.' : 'Aún no hay nada en ' + s + '.' });
};
function viewFind(s) {
  const a = itemsOf(s), found = el('div', { className: 'found' }), MAX = 60; let at = 0;
  const cards = () => Array.from(found.querySelectorAll('.card'));
  const load = () => {
    const r = search(a, query);
    fill(found, el('h2', {}, 'Resultados', el('small', { textContent: r.length })), r.length ? el('div', { className: 'grid' }, ...r.slice(0, MAX).map(card)) : el('p', { className: 'mut', textContent: 'No hay nada con "' + query + '" en ' + s + '.' }),
      r.length > MAX ? el('p', { className: 'mut', textContent: 'Se muestran ' + MAX + '. Escribe más letras para encontrar el resto.' }) : null);
    found.scrollTop = 0;
  };
  const kb = keyboard(load);
  const side = n => {
    const c = n ? cards() : []; at = findAt = c.length ? 1 : 0; kb.box.classList.toggle('act', !at);
    if (at) focusOn(c.find(b => b.dataset.k === mem[route]) || c[0]); else if (document.activeElement) document.activeElement.blur();
  };
  findType = c => { side(0); kb.press(c); };
  panelKey = (k, rep) => {
    if (!at) { if (kb.key(k, rep)) { delete mem[route]; side(1); } return; }
    const v = ARROWS[k]; if (v && !step(v[0], v[1]) && k === 'left') side(0);
  };
  ready = () => side(findAt);
  load();
  return el('div', { className: 'body finder' }, kb.box, found);
}
function viewInfo(u) {
  const x = find(u); if (!x) return el('div', { className: 'page' }, el('p', { textContent: 'Este título ya no está en la lista.' }), el('button', { className: 'btn', textContent: 'Volver', onclick: back }));
  const rel = all().filter(y => y.s === x.s && y !== x).slice(0, 12);
  return el('div', { className: 'page' }, el('div', { className: 'info' }, el('div', {}, el('h1', { textContent: x.n }),
      el('p', { className: 'mut', textContent: [x.s, x.a, x.m && Math.round(x.m) + ' min'].filter(Boolean).join(' · ') }), el('p', { textContent: x.d || '' }),
      el('button', { className: 'btn', 'data-k': 'play', textContent: 'Reproducir', onclick: () => go('ver:' + u) }),
      x.lic ? el('p', { className: 'mut', style: 'font-size:1.1rem', textContent: 'Licencia: ' + x.lic }) : null), x.img ? picture(x.img) : null),
    ...(rel.length ? [el('h2', { textContent: 'Quizás te guste' }), el('div', { className: 'row' }, ...rel.map(card))] : []));
}
const clockOf = s => { s = Math.floor(s || 0); const m = Math.floor(s / 60) % 60, h = Math.floor(s / 3600), z = n => (n < 10 ? '0' : '') + n; return (h ? h + ':' + z(m) : m) + ':' + z(s % 60); };
let vodPaint = null;
function openVod(u) {
  const x = find(u); if (!x) return back();
  play(x);
  const st = el('b'), t = el('span', { className: 'mut' }), fillLine = el('span'), line = el('div', { className: 'line', onclick: e => { e.stopPropagation(); const r = line.getBoundingClientRect(); if (video.duration) video.currentTime = (e.clientX - r.left) / r.width * video.duration; } }, fillLine);
  vodPaint = () => { const p = video.paused ? 'pause' : 'right'; if (st.dataset.i !== p) { st.dataset.i = p; fill(st, ico(p)); } t.textContent = clockOf(video.currentTime) + ' / ' + clockOf(video.duration); fillLine.style.width = (video.duration ? video.currentTime / video.duration * 100 : 0) + '%'; };
  fill(bar, el('div', { className: 'now' }, st, el('div', {}, el('strong', { className: 'cut', textContent: x.n }), t), el('span', { className: 'clock', textContent: time() })), line,
    el('div', { className: 'hints' }, hint('OK', 'Pausa', toggle), hint('left', '10 s atrás', () => seek(-10)), hint('right', '10 s adelante', () => seek(10)), hint('back', 'Volver', back)));
  vodPaint(); bar.hidden = !!ytId(u); if (!ytId(u)) showBar(5000);
}
const seek = d => { if (video.duration) { video.currentTime = Math.max(0, Math.min(video.duration - 1, video.currentTime + d)); vodPaint(); showBar(video.paused ? 0 : 4000); } };
const toggle = () => { if (video.paused) { start(); showBar(3000); } else { video.pause(); showBar(0); } vodPaint(); };
['timeupdate', 'play', 'pause', 'seeked'].forEach(n => video.addEventListener(n, () => { if (vodPaint) vodPaint(); }));
video.addEventListener('ended', () => { if (route.startsWith('ver:')) back(); });

/* ---------- pantallas y boton volver ----------
   El inicio es el fondo del historial y cada apartado ocupa un solo paso encima: Volver siempre termina en el inicio.
   zone 0 = estas en el menu de arriba, zone 1 = estas dentro del apartado, zone 2 = estas en su buscador */
let route = 'inicio', zone = 0, popAt = 0, armed = false; const mem = { inicio: 'TV en vivo' };
const isLive = r => r === 'tv' || r === 'live' || r === 'canales';
const isFull = r => r === 'live' || r === 'canales' || r.startsWith('ver:');
const depth = () => (history.state && history.state.d) || 0;
const root = document.documentElement;
function go(r, z, instead) {
  remember(); const s = { d: depth() + (instead ? 0 : 1), r, z: z || 0 };
  if (instead) history.replaceState(s, ''); else history.pushState(s, '');
  if (isFull(r) && !document.fullscreenElement && root.requestFullscreen) { const p = root.requestFullscreen(); if (p) p.catch(() => {}); }
  show(r, z);
}
function swap(r) { history.replaceState({ d: depth(), r, z: 0 }, ''); show(r, 0); }
function enter() { if (!zone && (route === 'tv' ? chans.length : ui.querySelector('.body button'))) go(route, 1, true); }
const toMenu = () => { remember(); swap(route); };
const full = () => go('live');
function home() { if (depth()) history.go(-depth()); }
function back() { if (depth()) history.back(); }
const remember = () => { const a = document.activeElement; if (a && a.dataset && a.dataset.k) mem[route] = a.dataset.k; };
function show(r, z) {
  route = r; zone = z || 0; armed = false; panelKey = panelBox = findType = ready = vodPaint = null;
  const at = r.indexOf(':'), name = at < 0 ? r : r.slice(0, at), arg = at < 0 ? '' : r.slice(at + 1);
  bar.hidden = true; clearTimeout(barT);
  $('app').className = r === 'tv' ? 'mini' : '';
  $('msg').style.left = r === 'canales' ? '47rem' : ''; /* el aviso queda al lado de la lista, no encima */
  if (isLive(r)) { if (!chans.length) stop(); else if (now !== chans[ch]) { if (now) stop(); tune(ch, r !== 'tv'); } }
  else if (name !== 'ver') stop();
  if (!isFull(r) && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  if (name === 'inicio') fill(ui, viewHub());
  else if (name === 'pluto') fill(ui, viewPluto(arg));
  else if (name === 'canales') fill(ui, viewChannels(false));
  else if (name === 'ficha') fill(ui, viewInfo(arg));
  else if (name === 'tv' || name === 'c') {
    const x = chans[ch];
    fill(ui, topMenu(), name === 'c' && zone === 2 ? viewFind(arg) : el('div', { className: name === 'c' ? 'body page2' : 'body' }, name === 'c' ? viewGrid(arg) : chans.length ? viewChannels(true) : el('p', { className: 'mut', style: 'padding:3rem 4rem', textContent: loading ? 'Cargando canales...' : listFail ? 'No se pudo abrir la lista. Descárgala y pega su contenido en datos/canales.js.' : 'No hay canales. Pégalos en datos/canales.js.' }),
      name === 'tv' && x ? el('div', { className: 'prev' }, el('strong', { className: 'cut', textContent: x.num + '  ' + x.n }), el('span', { className: 'mut cut', textContent: x.d || 'En vivo' }), el('p', { className: 'mut' })) : null));
  } else fill(ui);
  if (r === 'tv' && panelBox) panelBox();
  if (r === 'live') liveBar();
  if (name === 'ver') openVod(arg);
  const bs = zone < 2 && (name === 'c' || name === 'ficha' || name === 'inicio' || name === 'pluto') ? Array.from(ui.querySelectorAll('.body button,.page button,.hub button')) : [];
  const f = (name === 'tv' || name === 'c') && !zone ? ui.querySelector('.here') : bs.find(b => b.dataset.k === mem[r]) || (name === 'c' && bs.find(b => b.classList.contains('card'))) || bs[0];
  if (f) focusOn(f); else if (document.activeElement) document.activeElement.blur();
  if (ready) ready();
}
addEventListener('popstate', e => { popAt = Date.now(); remember(); const s = e.state || { r: 'inicio' };
  if (route === 'live' && s.r === 'tv' && s.z === 2 && s.d > 1) { history.back(); return; } /* de pantalla completa se vuelve a la lista, aunque el canal saliera de su buscador */
  show(s.r || 'inicio', s.z); });
/* en muchas TV el boton volver solo quita la pantalla completa: aqui tambien regresa un paso */
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) setTimeout(() => { if (isFull(route) && !document.fullscreenElement && Date.now() - popAt > 600) back(); }, 120); });

/* ---------- control remoto ---------- */
function focusOn(b) { b.focus({ preventScroll: true }); if (!b.dataset.tab && route !== 'inicio') b.scrollIntoView({ block: 'center', inline: 'center' }); }
const ARROWS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
function step(dx, dy) {
  const a = document.activeElement, c = r => [r.left + r.width / 2, r.top + r.height / 2], btns = ui.querySelectorAll('.body button:not(.key),.page button,.hub button');
  if (!ui.contains(a)) { if (btns[0]) focusOn(btns[0]); return true; }
  const box = a.getBoundingClientRect(), from = c(box); let best = null, score = Infinity;
  btns.forEach(b => {
    const r = b.getBoundingClientRect(); if (b === a || !r.width) return;
    const p = c(r), x = p[0] - from[0], y = p[1] - from[1], along = x * dx + y * dy, cross = Math.abs(x * dy) + Math.abs(y * dx);
    const level = Math.min(r.bottom, box.bottom) - Math.max(r.top, box.top) > 4;
    if (along < 4 || level !== !!dx) return; /* a los lados, solo lo que esta a la misma altura; arriba y abajo, lo que no */
    const s = along + cross * 2; if (s < score) { score = s; best = b; }
  });
  if (best) focusOn(best);
  return !!best;
}
const KEYS = { 37: 'left', 38: 'up', 39: 'right', 40: 'down', 13: 'ok', 27: 'back', 8: 'back', 33: 'ch+', 34: 'ch-', 427: 'ch+', 428: 'ch-', 179: 'play', 415: 'play', 19: 'play', 10252: 'play', 412: 'left', 417: 'right' };
const NAMES = { ChannelUp: 'ch+', ChannelDown: 'ch-', MediaPlayPause: 'play', Select: 'ok' };
addEventListener('keydown', e => {
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  sound();
  const c = e.keyCode, k = NAMES[e.key] || KEYS[c], d = c >= 48 && c <= 57 ? c - 48 : c >= 96 && c <= 105 ? c - 96 : -1, rep = e.repeat;
  if (findType) { /* tambien se puede escribir con un teclado de verdad o con los numeros del control */
    const w = d >= 0 ? String(d) : c === 32 ? 'Espacio' : e.key === 'Backspace' && query ? 'Borrar' : /^[a-z\u00e0-\u00ff]$/i.test(e.key || '') ? e.key.toUpperCase() : '';
    if (w) { e.preventDefault(); findType(w); return; }
  }
  if (d >= 0) { if (route === 'live') digit(d); return; }
  if (!k) return;
  if (k === 'ok' && ui.contains(document.activeElement)) { if (rep) e.preventDefault(); return; }
  if (k === 'back' && !depth()) return;
  e.preventDefault();
  if (k === 'back') { back(); return; }
  if (route === 'live') {
    if (k === 'up' || k === 'ch+') hop(1); else if (k === 'down' || k === 'ch-') hop(-1);
    else if (k === 'ok' && !rep) go('canales'); else if (k === 'left') back(); else if (k === 'right') liveBar();
  } else if (route.startsWith('ver:')) {
    if ((k === 'ok' || k === 'play') && !rep) toggle(); else if (k === 'left' || k === 'right') seek((k === 'left' ? -1 : 1) * (rep ? 30 : 10)); else showBar(video.paused ? 0 : 4000);
  } else if (!zone && (route === 'tv' || route.startsWith('c:'))) {
    const i = TABS.findIndex(t => t[1] === route), n = i + (k === 'right' ? 1 : k === 'left' ? -1 : 0);
    if (k === 'down' || k === 'ok') enter(); else if (n === 0) home(); else if (n !== i && TABS[n]) swap(TABS[n][1]); else if (!ui.contains(document.activeElement)) focusOn(ui.querySelector('.here'));
  } else if (panelKey) panelKey(k, rep);
  else {
    const v = ARROWS[k];
    if (v && !step(v[0], v[1]) && k === 'up' && route.startsWith('c:') && !rep) toMenu();
  }
});
/* puntero: controles tipo mouse (LG) o navegadores con cursor */
let idleT = 0;
const wake = () => { document.body.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => document.body.classList.add('idle'), 3000); };
addEventListener('mousemove', () => { wake(); if (route === 'live' && bar.hidden) liveBar(); else if (route.startsWith('ver:') && bar.hidden) showBar(4000); });
$('app').addEventListener('click', e => {
  sound();
  if (!document.contains(e.target)) return; /* el boton pulsado ya cambio de pantalla */
  if (ui.contains(e.target) && !e.target.classList.contains('body')) return;
  if (route === 'tv') { if (chans.length) { if (armed) full(); else { enter(); armed = true; } } } /* dos clics en la emision */ else if (route === 'live') go('canales'); else if (route === 'canales') back(); else if (route.startsWith('ver:')) toggle();
});
video.addEventListener('wheel', e => { if (route === 'live') hop(e.deltaY < 0 ? 1 : -1); });
setInterval(() => { document.querySelectorAll('.clock').forEach(c => { c.textContent = time(); }); }, 20000);
const fit = () => { root.style.fontSize = Math.min(innerWidth / 80, innerHeight / 45) + 'px'; };
addEventListener('resize', fit); fit(); wake();
/* al volver de Pluto la pagina puede seguir viva (pageshow) o cargarse de nuevo (away): en los dos casos se regresa a donde estabas */
addEventListener('pageshow', e => { if (e.persisted && route.startsWith('pluto:')) { try { sessionStorage.removeItem(AWAY); } catch (x) {} back(); } });
addEventListener('DOMContentLoaded', async () => {
  let away = null; const s = history.state;
  try { away = JSON.parse(sessionStorage.getItem(AWAY)); sessionStorage.removeItem(AWAY); } catch (e) {}
  if (away && s && s.r) { group = away.group; pickU = away.u; query = away.query; findAt = away.findAt; show(s.r, s.z); }
  else { away = null; history.replaceState({ d: 0, r: 'inicio', z: 0 }, ''); show('inicio'); }
  await loadList(); loading = false; adopt();
  if (!checked) altsReady = loadAlts();
  if (away && route.startsWith('pluto:')) back();
  else if (route === 'inicio' || route === 'tv' || route === 'c:Historial') { remember(); show(route, zone); }
});
