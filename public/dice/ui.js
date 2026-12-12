/* HIT POINTS - UI, pixel renderer, screens. Depends on engine.js (window.Engine). */
(function () {
'use strict';
const E = window.Engine;
const app = document.getElementById('app');
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} },
};
let settings = Object.assign({ mode: 'key', sound: true, fast: false }, store.get('ddice.set', {}));
/* Speed: auto-played at-bats always run one notch faster than the at-bats you call yourself. */
const SPEEDS = ['normal', 'fast', 'turbo'];
if (!SPEEDS.includes(settings.speed)) settings.speed = settings.speed === 'turbo' ? 'turbo' : 'fast';
const SPEED = {
  normal: { anim: 0.75, pre: 150, post: 300, postRun: 600, pull: 400, dice: 650, read: 3200 },
  fast:   { anim: 0.4,  pre: 30,  post: 90,  postRun: 280, pull: 180, dice: 330, read: 2400 },
  turbo:  { anim: 0.16, pre: 0,   post: 25,  postRun: 110, pull: 60,  dice: 120, read: 1600 },
  instant:{ anim: 0.05, pre: 0,   post: 4,   postRun: 45,  pull: 20,  dice: 0,   read: 0 },
};
const speedFor = auto => SPEED[auto ? ['fast', 'turbo', 'instant'][SPEEDS.indexOf(settings.speed)] : settings.speed];
const nextSpeed = () => { settings.speed = SPEEDS[(SPEEDS.indexOf(settings.speed) + 1) % 3]; settings.fast = settings.speed !== 'normal'; saveSettings(); };
let meta = Object.assign({ runs: 0, best: 0, titles: 0, bestWins: 0, onboarded: false, tips: {}, tipsOff: false, lastTeam: null, hof: {}, pressure: 0, daily: {}, gauntletBest: 0 }, store.get('ddice.meta', {}));
const saveMeta = () => { if (!window.__noAutosave) store.set('ddice.meta', meta); };
if (window.Engine && Engine.setUnlocked) Engine.setUnlocked(Object.keys(meta.ach || {}));
meta.trophies = meta.trophies || [];
/* titles won before the Trophy Case existed still get a trophy */
while (meta.trophies.length < (meta.titles || 0)) meta.trophies.unshift({ legacy: true });
if (meta.flix && window.Engine) window.Engine.unlockFlix();
/* Front Office: owned unlocks + Fans. Players from before this update get Fans for the runs they already played. */
if (meta.fans == null) { meta.fans = meta.runs * 25 + meta.titles * 100; meta.fo = []; }
meta.fo = meta.fo || [];
if (meta.best >= 9 && !meta.fo.includes('gauntlet')) meta.fo.push('gauntlet');
const owns = id => meta.fo.includes(id);
const perks = () => meta.fo.slice();
let pendingTeam = null;
/* drop saves from before the MLB-cities update */
(function () { const r = store.get('ddice.run', null); if (r && !(r.v >= 2)) store.del('ddice.run'); })();
let run = null;
let draft = null;
const saveSettings = () => store.set('ddice.set', settings);
/* ---------- autosave ----------
   Every at-bat, every purchase and every screen change writes to this device. The last 3 between-game
   snapshots are kept as backups, and the app asks the browser not to evict its storage. */
let lastFlash = 0;
function flashSaved() {
  const now = Date.now(); if (now - lastFlash < 1500) return; lastFlash = now;
  let el = document.getElementById('saved');
  if (!el) { el = document.createElement('div'); el.id = 'saved'; el.textContent = 'SAVED'; document.body.appendChild(el); }
  el.classList.add('on'); clearTimeout(flashSaved.t); flashSaved.t = setTimeout(() => el.classList.remove('on'), 900);
}
function saveRun(quiet) {
  if (!run) return;
  run.savedAt = Date.now();
  if (window.__noAutosave) return;
  try { localStorage.setItem('ddice.run', JSON.stringify(run)); if (!quiet) flashSaved(); } catch (e) {}
}
function runLabel(r) {
  const T = E.TEAMS[r.team] || { nick: '?' };
  const m = r.mode === 'season' || !r.mode ? (r.pressure ? 'P' + r.pressure + ' SEASON' : 'SEASON') : (E.MODES[r.mode] ? E.MODES[r.mode].name : 'SEASON');
  const where = r.done ? 'FINAL' : r.mode === 'gauntlet' ? 'GAME ' + (r.stage + 1) : E.stageLabel(r, Math.min(r.stage, 11));
  return `${T.nick} &middot; ${m} &middot; ${where} &middot; ${r.wins}-${r.losses}`;
}
function backupRun() {
  if (!run || run.done) return;
  const ring = store.get('ddice.bak', []).filter(b => b.run && b.run.seed !== run.seed || (b.run && b.run.stage !== run.stage));
  ring.unshift({ at: Date.now(), run: JSON.parse(JSON.stringify(run)) });
  store.set('ddice.bak', ring.slice(0, 3));
}
function ago(t) {
  if (!t) return '';
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'just now' : m < 60 ? m + 'm ago' : m < 1440 ? Math.round(m / 60) + 'h ago' : Math.round(m / 1440) + 'd ago';
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveRun(true); });
window.addEventListener('pagehide', () => saveRun(true));
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
function collect(p) { if (p && p.name && !meta.hof[p.name]) { meta.hof[p.name] = p.tier || 'C'; saveMeta(); } }
function collectRoster() { if (!run) return; E.clubOf(run).forEach(collect); }
let pendingMode = { mode: 'season', pressure: 0 };
const todayKey = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

/* ---------- audio ---------- */
let ac = null;
function beep(seq) {
  if (!settings.sound) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    let t = ac.currentTime;
    for (const [f, d, type, v] of seq) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'square'; o.frequency.value = f;
      g.gain.setValueAtTime(v || 0.04, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + d); t += d * 0.85;
    }
  } catch (e) {}
}
const SND = {
  click: [[700, 0.03]], buy: [[600, 0.05], [900, 0.08]], bad: [[150, 0.14, 'sawtooth']],
  hit: [[440, 0.05], [660, 0.08]],
  slam: [[523, 0.08], [659, 0.08], [784, 0.08], [1046, 0.12], [784, 0.08], [1046, 0.12], [1318, 0.35]],
  hr: [[523, 0.07], [659, 0.07], [784, 0.07], [1046, 0.22]],
  out: [[220, 0.1, 'triangle']], k: [[320, 0.05], [200, 0.1]], bb: [[500, 0.05]],
  win: [[523, 0.1], [659, 0.1], [784, 0.1], [1046, 0.1], [784, 0.08], [1046, 0.3]],
  lose: [[330, 0.2, 'triangle'], [262, 0.2, 'triangle'], [196, 0.4, 'triangle']],
  steal: [[500, 0.04], [700, 0.04], [900, 0.05]],
};
const snd = k => beep(SND[k]);
SND.crit = [[784, 0.05], [988, 0.05], [1175, 0.05], [1568, 0.18]];
SND.nat1 = [[200, 0.08, 'sawtooth'], [140, 0.22, 'sawtooth']];
/* dice clatter: short filtered noise bursts */
let noiseBuf = null;
function rattle(n) {
  if (!settings.sound) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.05, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); }
    let t = ac.currentTime;
    for (let i = 0; i < (n || 1); i++) {
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = 1800 + Math.random() * 2200; f.Q.value = 4; g.gain.value = 0.35;
      s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t); t += 0.035 + Math.random() * 0.03;
    }
  } catch (e) {}
}
/* vibration: Android browsers only. iPhone browsers don't allow it. */
function buzz(p) { if (settings.vibe === false) return; try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }

/* ---------- portraits ---------- */
const SKIN = ['#ffcd75', '#e8a87c', '#c68642', '#8d5524'];
const HAIR = ['#1a1c2c', '#5d275d', '#b0541f', '#333c57', '#c9a227'];
const CAPS = ['#b13e53', '#3b5dc9', '#38b764', '#ef7d57', '#5d275d', '#41a6f6'];
const ptCache = {};
function myCap() { const k = (run && run.team) || pendingTeam; return k && E.TEAMS[k] ? E.TEAMS[k].colors[0] : null; }
function portrait(p, capColor) {
  capColor = capColor || myCap();
  const key = p.look + p.kind + (capColor || '');
  if (ptCache[key]) return ptCache[key];
  let s = p.look;
  const r = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const skin = SKIN[Math.floor(r() * 4)], hair = HAIR[Math.floor(r() * 5)], cap = capColor || CAPS[Math.floor(r() * 6)];
  const cv = document.createElement('canvas'); cv.width = 12; cv.height = 12;
  const x = cv.getContext('2d');
  const R = (c, a, b, w, h) => { x.fillStyle = c; x.fillRect(a, b, w, h); };
  R(cap, 1, 10, 10, 2); R('#f4f4f4', 5, 10, 2, 2); // jersey
  R(skin, 5, 9, 2, 1); R(skin, 3, 4, 6, 5);
  R(hair, 2, 4, 1, 3); R(hair, 9, 4, 1, 3);
  R(cap, 3, 1, 6, 3); R(cap, 2, 3, 8, 1); R(p.kind === 'bat' ? '#f4f4f4' : '#ffcd75', 5, 2, 2, 1);
  R('#1a1c2c', 4, 5, 1, 1); R('#1a1c2c', 7, 5, 1, 1);
  R(r() < 0.35 ? hair : '#b13e53', 5, 7, 2, 1);
  return (ptCache[key] = cv.toDataURL());
}
function ballIcon() {
  const cv = document.createElement('canvas'); cv.width = 16; cv.height = 16;
  const x = cv.getContext('2d');
  for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
    const d = Math.hypot(i - 7.5, j - 7.5);
    if (d < 7.6) { x.fillStyle = d > 6.2 ? '#94b0c2' : '#f4f4f4'; x.fillRect(i, j, 1, 1); }
  }
  x.fillStyle = '#b13e53';
  [[3, 3], [3, 5], [2, 7], [3, 9], [3, 11], [12, 3], [12, 5], [13, 7], [12, 9], [12, 11]].forEach(([a, b]) => x.fillRect(a, b, 1, 1));
  [[4, 4], [4, 6], [4, 8], [4, 10], [11, 4], [11, 6], [11, 8], [11, 10]].forEach(([a, b]) => x.fillRect(a, b, 1, 1));
  return cv.toDataURL();
}

/* ---------- field renderer ---------- */
const Field = (() => {
  const W = 160, H = 100;
  const B = [[80, 90], [120, 60], [80, 30], [40, 60]]; // home, 1B, 2B, 3B
  const FIELD_SPOTS = [[80, 62], [80, 97], [112, 62], [98, 42], [62, 42], [48, 62], [34, 30], [80, 18], [126, 30]]; // P C 1B 2B SS 3B LF CF RF
  const US = ['#f4f4f4', '#41a6f6'];
  let cv, ctx, bg, raf = 0;
  let st = { batSide: 'opp', stat: [null, null, null], batter: null, pitcher: null, colors: { us: US, opp: ['#b13e53', '#f4f4f4'] }, anim: null, parts: [], swing: false, fielders: true };

  function buildBG() {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'), img = x.createImageData(W, H);
    const put = (X, Y, hex) => { const i = (Y * W + X) * 4; img.data[i] = parseInt(hex.slice(1, 3), 16); img.data[i + 1] = parseInt(hex.slice(3, 5), 16); img.data[i + 2] = parseInt(hex.slice(5, 7), 16); img.data[i + 3] = 255; };
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      const dx = X - 80, dy = 90 - Y, dist = Math.hypot(dx, dy);
      const foul = dy < Math.abs(dx) * 0.75 - 0.5;
      let col;
      if (dist > 86) col = ((X * 7 + Y * 13) % 11 === 0) ? '#b13e53' : ((X * 5 + Y * 3) % 9 === 0 ? '#ffcd75' : ((X + Y) % 2 ? '#29366f' : '#333c57'));
      else if (dist > 82.5) col = '#ffcd75';
      else if (dist > 80) col = '#29366f';
      else if (dist > 73) col = '#a05b2c';
      else {
        const stripe = Math.floor(dist / 7) % 2;
        col = foul ? (stripe ? '#2d8a47' : '#287a3d') : (stripe ? '#3ba55c' : '#33954f');
        const dd = Math.abs(X - 80) / 40 + Math.abs(Y - 60) / 30;
        const inner = dd <= 0.6 && Math.hypot(dx, Y - 60) > 7;
        if (dd <= 1.2 && !inner && Y < 96) col = '#c68a4e';
        if (Math.hypot(dx, dy) < 10) col = '#c68a4e';
        if (Math.hypot(dx, Y - 60) < 5) col = '#d9a066';
        if (!foul && Math.abs(dy - Math.abs(dx) * 0.75) < 0.7 && dd > 1.2) col = '#f4f4f4';
      }
      put(X, Y, col);
    }
    x.putImageData(img, 0, 0);
    x.fillStyle = '#f4f4f4';
    for (let i = 1; i < 4; i++) x.fillRect(B[i][0] - 2, B[i][1] - 2, 5, 5);
    x.fillRect(B[0][0] - 2, B[0][1] - 1, 5, 3); x.fillRect(B[0][0] - 1, B[0][1] + 1, 3, 1);
    x.fillRect(79, 59, 3, 1);
    return c;
  }
  function px(c, a, b, w, h) { ctx.fillStyle = c; ctx.fillRect(Math.round(a), Math.round(b), w, h); }
  function person(x, y, team, p, pose, flip) {
    const skin = SKIN[(p ? p.look : 3) % 4];
    const shirt = team[0], cap = team[1];
    x = Math.round(x); y = Math.round(y);
    px('#000', x - 3, y, 7, 1); // shadow
    // 1px dark outline so players read against grass and dirt
    ctx.fillStyle = '#10121c';
    ctx.fillRect(x - 3, y - 12, 7, 12); ctx.fillRect(x - 2, y - 13, 5, 1);
    if (pose === 'bat') ctx.fillRect(x + 2, y - 13, 4, 7);
    if (pose === 'swing') ctx.fillRect(x - 10, y - 8, 8, 3);
    px(cap, x - 2, y - 11, 5, 2); px(cap, flip ? x - 3 : x + 1, y - 10, 2, 1);
    px(skin, x - 1, y - 9, 3, 2);
    px(shirt, x - 2, y - 7, 5, 3);
    px('#333c57', x - 2, y - 4, 2, 3); px('#333c57', x + 1, y - 4, 2, 3);
    px('#1a1c2c', x - 2, y - 1, 2, 1); px('#1a1c2c', x + 1, y - 1, 2, 1);
    if (pose === 'bat') { px('#c68a4e', x + 3, y - 8, 1, 1); px('#c68a4e', x + 4, y - 9, 1, 1); px('#c68a4e', x + 4, y - 10, 1, 1); px('#c68a4e', x + 4, y - 11, 1, 1); px('#c68a4e', x + 3, y - 12 , 1, 1); }
    if (pose === 'swing') { for (let i = 0; i < 6; i++) px('#c68a4e', x - 3 - i, y - 7 + (i > 2 ? 0 : 0), 1, 1); px('#f4f4f4', x - 9, y - 7, 1, 1); }
    if (pose === 'wind') { px(skin, x + 2, y - 12, 1, 3); }
    if (pose === 'throw') { px(skin, x - 3, y - 7, 1, 2); }
    if (pose === 'run') { px('#333c57', x - 3, y - 3, 1, 2); }
  }
  function ball(x, y, h) {
    px('#000', x - 1, y + 1, 3, 1);
    px('#f4f4f4', x - 1, y - (h || 0) - 1, 2, 2);
  }
  function pathPos(idxs, u) {
    const pts = idxs.map(i => B[i === 4 ? 0 : i]);
    if (pts.length === 1) return pts[0];
    const segs = pts.length - 1, f = Math.min(0.9999, u) * segs, i = Math.floor(f), t = f - i;
    return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t];
  }
  function basePath(from, to) {
    const a = [];
    if (to === 4) { for (let i = from; i <= 3; i++) a.push(i); a.push(4); }
    else if (to > from) { for (let i = from; i <= to; i++) a.push(i); }
    else a.push(from);
    return a;
  }
  function hash(p) { return p ? (p.look || 1) : 1; }
  function ballPos(ev, v, b) {
    // v: 0..1 after contact. returns [x,y,h]
    const lerp = (a, c, t) => a + (c - a) * t, hsh = hash(b);
    const home = [80, 88];
    const arc = (to, h) => [lerp(home[0], to[0], v), lerp(home[1], to[1], v), Math.sin(v * Math.PI) * h];
    switch (ev.ball) {
      case 'single': return arc([[60, 44], [100, 44], [80, 42], [52, 52], [108, 52]][hsh % 5], 3);
      case 'double': return arc(hsh % 2 ? [24, 30] : [136, 30], 8);
      case 'triple': return arc(hsh % 2 ? [14, 34] : [146, 34], 8);
      case 'hr': return arc([80 + (hsh % 2 ? -52 : 52), -10], 34);
      case 'fo': return arc([[36, 32], [80, 20], [124, 32], [60, 24]][hsh % 4], 26);
      case 'go': { const t = [[50, 60], [110, 60], [66, 46], [94, 46]][hsh % 4]; if (v < 0.5) return [lerp(home[0], t[0], v * 2), lerp(home[1], t[1], v * 2), 0]; return [lerp(t[0], 120, (v - 0.5) * 2), lerp(t[1], 60, (v - 0.5) * 2), 1]; }
      case 'bunt': return [80, lerp(88, 76, Math.min(1, v * 1.5)), 0];
      case 'k': case 'bb': return [80, 92, 0];
    }
    return [80, 90, 0];
  }
  function burst(x, y, n, cols) {
    for (let i = 0; i < n; i++) st.parts.push({ x, y, vx: (Math.random() - 0.5) * 2.4, vy: -Math.random() * 2.2 - 0.4, c: cols[i % cols.length], life: 40 + Math.random() * 20 });
  }
  function draw(now) {
    ctx.drawImage(bg, 0, 0);
    const an = st.anim;
    const defSide = st.batSide === 'us' ? 'opp' : 'us';
    const dTeam = st.colors[defSide], bTeam = st.colors[st.batSide];
    const u = an ? Math.min(1, (now - an.t0) / an.dur) : 0;
    const items = [];
    // fielders
    FIELD_SPOTS.forEach((s, i) => {
      if (i === 0) { items.push({ y: s[1], f: () => person(s[0], s[1], dTeam, st.pitcher, an && u < 0.2 ? 'wind' : (an && u < 0.32 ? 'throw' : 'stand'), false) }); return; }
      items.push({ y: s[1], f: () => person(s[0], s[1], dTeam, null, 'stand', i % 2 === 0) });
    });
    // static runners
    const moving = new Set((an && an.ev.moves ? an.ev.moves : []).map(m => m.p.id));
    st.stat.forEach((r, i) => { if (r && !moving.has(r.p.id)) items.push({ y: B[i + 1][1], f: () => person(B[i + 1][0], B[i + 1][1], st.colors[r.side], r.p, 'stand', false) }); });
    // batter at plate
    const startU = an && an.ev.type === 'steal' ? 0 : 0.34;
    if (st.batter && !(an && u > 0.5 && an.ev.type !== 'pull' && an.ev.type !== 'steal')) {
      const pose = an && an.ev.type === 'pa' && u > 0.22 && u < 0.42 ? 'swing' : 'bat';
      items.push({ y: 90, f: () => person(72, 90, bTeam, st.batter, pose, false) });
    }
    // moving runners
    let lastBall = null;
    if (an) {
      (an.ev.moves || []).forEach(m => {
        const idxs = m.to === -1 ? basePath(m.from, m.at != null ? m.at : m.from) : basePath(m.from, m.to);
        const dur = an.ev.type === 'steal' ? 0.95 : 1 - startU;
        const k = Math.max(0, Math.min(1, (u - (an.ev.type === 'steal' ? 0 : startU)) / dur));
        if (m.to === 4 && k >= 1) return;
        const pos = pathPos(idxs, k);
        const dead = m.to === -1 && k >= 0.97;
        if (m.to === -1 && m.from === 0 && (m.at === 0 || m.at == null)) return;
        items.push({ y: pos[1], f: () => { person(pos[0], pos[1], bTeam, m.p, 'run', false); if (dead) { px('#b13e53', pos[0] - 2, pos[1] - 12, 1, 1); px('#b13e53', pos[0] + 2, pos[1] - 12, 1, 1); px('#b13e53', pos[0], pos[1] - 11, 1, 1); px('#b13e53', pos[0] - 2, pos[1] - 10, 1, 1); px('#b13e53', pos[0] + 2, pos[1] - 10, 1, 1); } } });
      });
      // ball
      if (an.ev.type === 'pa' || an.ev.type === 'bunt') {
        if (u < 0.3) { const t = u / 0.3; lastBall = [80, 62 + (88 - 62) * t, 0]; }
        else lastBall = ballPos(an.ev, (u - 0.3) / 0.7, st.batter);
      }
      if (an.ev.ball === 'hr' && u > 0.62 && !an.burst) { an.burst = true; burst(an.ev.hrx || 80, 8, 26, ['#ffcd75', '#f4f4f4', '#b13e53', '#73eff7']);
        if (an.ev.slam) { [20, 50, 80, 110, 140].forEach((x, i) => setTimeout(() => { burst(x, 20 + (i % 2) * 15, 34, ['#ffcd75', '#a7f070', '#73eff7', '#ef7d57', '#f4f4f4']); kick(); }, i * 160)); } }
    }
    items.sort((a, b) => a.y - b.y).forEach(i => i.f());
    if (lastBall) ball(lastBall[0], lastBall[1], lastBall[2]);
    // particles
    st.parts = st.parts.filter(p => p.life > 0);
    st.parts.forEach(p => { p.x += p.vx; p.y += p.vy; p.vy += 0.09; p.life--; px(p.c, p.x, p.y, 2, 2); });
    if (an && u >= 1) { const a = an; st.anim = null; a.res(); }
    if (st.anim || st.parts.length) raf = requestAnimationFrame(draw); else raf = 0;
  }
  function kick() { if (!raf) raf = requestAnimationFrame(draw); }
  return {
    mount() { cv = $('#field'); ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false; bg = bg || buildBG(); kick(); },
    setColors(opp, us) { st.colors.opp = [opp[0], opp[1]]; if (us) st.colors.us = ['#f4f4f4', us[0]]; },
    setState(G) {
      st.batSide = G.half === 'top' ? 'opp' : 'us';
      st.stat = G.bases.map(r => (r ? { p: r.p, side: st.batSide } : null));
      kick(); draw(performance.now());
    },
    setMatch(pa) { st.batSide = pa.side; st.batter = pa.batter; st.pitcher = pa.pitcher; kick(); draw(performance.now()); },
    clearBatter() { st.batter = null; },
    play(ev, mult, G) {
      return new Promise(res => {
        let dur = (ev.type === 'pa' || ev.type === 'bunt') ? 1000 : ev.type === 'steal' ? 750 : 450;
        if (ev.ball === 'hr') dur *= 1.4;
        dur *= (typeof mult === 'number' ? mult : (mult ? 0.5 : 1));
        ev.hrx = 80 + (hash(ev.batter) % 2 ? -52 : 52) * 0.8;
        st.anim = { ev, t0: performance.now(), dur, res };
        st.batSide = ev.side || st.batSide;
        kick();
      }).then(() => {
        st.stat = (ev.basesNow || [null, null, null]).map(r => (r ? { p: r.p, side: ev.side } : null));
        if (ev.halfEnded) st.stat = [null, null, null];
        st.batter = ev.again ? st.batter : null;
        draw(performance.now());
      });
    },
  };
})();

/* ---------- helpers ---------- */
function mount(html) { app.innerHTML = html; const s = app.firstElementChild; if (s) s.scrollTop = 0; }
const pct = v => Math.round(v * 100);
const SC = r => E.scoreOf(r);
const cls = r => (SC(r) >= 12 ? 'hi' : SC(r) <= 8 ? 'lo' : '');
const sgn = n => (n >= 0 ? '+' : '') + n;
const dn = ix => E.DIE_NAME[Math.max(0, Math.min(E.DIE_MAX, ix || 0))];
const st = (lab, r) => `<span>${lab} <b class="${cls(r)}">${SC(r)}</b></span>`;
function diceChips(p) {
  E.giveDice(p);
  const pts = (p.ap || 0) + (p.dp || 0);
  const hd = `<span class="hand" title="${p.kind === 'bat' ? 'Bats' : 'Throws'} ${E.handOf(p) === 'L' ? 'left' : 'right'}">${E.handOf(p)}H</span>`;
  const lv = hd + `<span class="lv">LV ${p.lvl || 1}</span>${pts ? `<span class="lvup">+${pts} PT${pts > 1 ? 'S' : ''}</span>` : ''}`;
  if (p.kind === 'bat') return `<div class="dice"><span class="die" title="Power die">POW ${dn(p.pd)}</span><span class="die" title="Speed die">SPD ${dn(p.sd)}</span>${lv}</div>`;
  return `<div class="dice"><span class="die" title="Movement die">MOVE ${dn(p.md)}</span>${lv}</div>`;
}
function statsHTML(p) {
  if (p.kind === 'bat') return `<div class="stats">${st('CON', p.con)}${st('POW', p.pow)}${st('EYE', p.eye)}${st('SPD', p.spd)}${st('DEF', p.def)}</div>${diceChips(p)}`;
  return `<div class="stats">${st('STF', p.stf)}${st('CTL', p.ctl)}<span>STA <b class="${p.sta >= 15 ? 'hi' : ''}">${p.sta}</b></span></div>${diceChips(p)}`;
}
function traitChip(p) {
  if (!p.trait) return '';
  const t = (E.BAT_TRAITS[p.trait] || E.PIT_TRAITS[p.trait]);
  return `<span class="chip t" title="${t.desc}">${t.name}</span>`;
}
function traitDesc(p) { if (!p.trait) return ''; const t = (E.BAT_TRAITS[p.trait] || E.PIT_TRAITS[p.trait]); return `<div class="dim" style="font-size:18px;line-height:1.5">${t.name}: ${t.desc}</div>`; }
const tierOf = p => p.tier || 'C';
const ROLE = ['SP', 'RP', 'CL'];
const itemBadge = t => `<span class="tb tier-${t}" title="${E.TIERS[t].name}">${t}</span>`;
const tierBadge = p => `<span class="tb tier-${tierOf(p)}" title="${E.TIERS[tierOf(p)].name}">${tierOf(p)}</span>`;
function moodChip(p) {
  if (!p || p.mor == null) return '';
  const m = E.moodOf(p); if (m.mod === 0) return '';
  return `<span class="mood ${m.cls}">${m.name} ${m.mod > 0 ? 'INSP d' + E.inspDie(p) : m.mod <= -6 ? '-2' : '-1'}</span>`;
}
/* lineup label: the spot he's playing, flagged if it isn't his natural position */
function posLabel(p, i) {
  const f = p.fpos || p.pos || E.POS[i];
  return E.outOfPos(p) ? `<span class="oop" title="Natural ${p.pos}">${f}<small>${p.pos}</small></span>` : f;
}
function playerRow(p, pos, extra) {
  return `<div class="pl tier-${tierOf(p)} ${extra && extra.cls || ''}" ${extra && extra.attr || ''}><span class="pos">${pos || (p.kind === 'bat' ? '' : p.kind.toUpperCase())}</span><img class="pt" src="${portrait(p)}" alt=""><div class="info"><div class="nm">${tierBadge(p)}${p.name}</div>${statsHTML(p)}${traitChip(p)}${moodChip(p)}</div><span class="ov">${E.ovr(p)}</span></div>`;
}
function strikesHTML() {
  let h = '<div class="strikes">';
  for (let i = 0; i < E.maxLosses(run); i++) h += `<i class="${i < run.losses ? 'x' : ''}"></i>`;
  return h + '</div>';
}
function modal(html, onMount) {
  const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div class="box">${html}</div>`;
  app.appendChild(m); if (onMount) onMount(m);
  return m;
}
const closeModal = m => { if (m && m.parentNode) m.parentNode.removeChild(m); };

/* ---------- title ---------- */
function screenTitle() {
  const sv = store.get('ddice.run', null);
  const has = !!sv;
  mount(`<div class="screen title">
    <img class="ballbig" src="${ballIcon()}" alt="">
    <h1 class="logo">HIT<br>POINTS</h1>
    <p class="tag">A BASEBALL ROGUELITE. ROLL FOR IT.</p>
    <div class="row" style="flex-direction:column;gap:12px;width:100%;align-items:center">
      ${has ? `<button class="btn go" id="b-cont">CONTINUE<small>${runLabel(sv)}</small><small>autosaved ${ago(sv.savedAt)}</small></button>` : ''}
      <button class="btn ${has ? '' : 'go'}" id="b-new">${meta.onboarded ? 'NEW RUN' : 'PLAY BALL'}</button>
      <button class="btn gold" id="b-fo">FRONT OFFICE<small>${meta.fans} fans to spend</small></button>
      <div class="grid2"><button class="btn" id="b-ach">ACHIEVEMENTS<small>${ACH.filter(a => hasAch(a.id)).length} of ${ACH.length}</small></button><button class="btn" id="b-col">COLLECTION</button></div>
      <div class="grid2"><button class="btn" id="b-his">RUN HISTORY</button><button class="btn" id="b-lb">DAILY BOARD</button></div>
      <button class="btn" id="b-tro">TROPHY CASE<small>${meta.trophies.length} ${meta.trophies.length === 1 ? 'trophy' : 'trophies'}</small></button>
      <button class="btn" id="b-hof">HALL OF FAME</button>
      <button class="btn" id="b-help">HOW TO PLAY</button>
      <button class="btn" id="b-set">SETTINGS</button>
    </div>
    <p class="dim" style="font-size:19px;line-height:1.5">Runs ${meta.runs} &middot; Titles ${meta.titles}<br>Pressure ${meta.pressure}/8 &middot; Gauntlet best ${meta.gauntletBest}</p>
  </div>`);
  $('#b-new').onclick = () => { snd('click'); if (has && !confirmNew) { confirmNew = true; $('#b-new').textContent = 'TAP AGAIN: ERASE RUN'; $('#b-new').classList.add('warn'); return; } confirmNew = false; store.del('ddice.run'); run = null; if (!meta.onboarded) screenIntro(0); else screenModes(); };
  $('#b-hof').onclick = () => { snd('click'); screenHof(); };
  $('#b-tro').onclick = () => { snd('click'); screenTrophies(); };
  $('#b-ach').onclick = () => { snd('click'); screenAch(); };
  $('#b-col').onclick = () => { snd('click'); screenCollection(); };
  $('#b-his').onclick = () => { snd('click'); screenHistory(); };
  $('#b-lb').onclick = () => { snd('click'); screenLeaderboard(); };
  $('#b-fo').onclick = () => { snd('click'); screenFrontOffice(); };
  if (has) $('#b-cont').onclick = () => { snd('click'); run = E.normalizeRun(store.get('ddice.run', null)); if (!run) return screenTitle(); resume(); };
  $('#b-help').onclick = () => { snd('click'); showHelp(); };
  $('#b-set').onclick = () => { snd('click'); showSettings(); };
}
let confirmNew = false;

function showHelp() {
  modal(`<h2>HOW TO PLAY</h2><div class="help">
  <p><span class="y">THE DICE:</span> every at-bat is up to three rolls.<br>1. <span class="c">CONTROL</span>: the pitcher rolls d20 + CTL vs DC ${E.BASE_DC} + the hitter's EYE. Miss twice and it's a walk.<br>2. <span class="c">SWING</span>: the hitter rolls a d20. The button tells you what he needs: his CON and level against the pitcher's STUFF and level. Make it and it's a HIT, every time. Miss by ${E.WHIFF}+ and it's a strikeout. Anything in between is weak contact and an out. A natural 20 (or the crit range, usually 17+ late) is a CRIT: always a hit, with double Power dice.<br>3. <span class="c">HOW FAR</span>: Power die + POW + 1, minus the pitcher's Movement die and the defense's glove. ${E.DBL_AT - 1} or less is a single (${E.DBL_AT - 1} can stretch into a double on a Speed die of ${E.STRETCH_SPD}+), ${E.DBL_AT}-${E.HR_AT - 1} a double (a Speed die of ${E.TRIPLE_SPD}+ makes it a triple), ${E.HR_AT}+ a home run.</p>
  <p><span class="y">SEASON MAP:</span> before every game, pick one off-day stop: Big Shop, Off Day, Training Camp, Mystery, Trick Dealer or the Bookie. Some games can be played as an ELITE: tougher, but +$5, an extra relic and XP. </p>
  <p><span class="y">BOSS SKILLS:</span> every team has one: Sign Stealers, The Shift, Flamethrowers, Lucky Charms, Aces, Mashers, Grinders or Comeback Kids. It's level 1 in the regular season, level 2 in rivalry and Elite games, then 3, 4, 5 and 6 through the playoffs.</p>
  <p><span class="y">DICE TRICKS:</span> one-use items. Carry ${E.TRICK_MAX}. Arm one in the decision panel. Some fire right away (Rally Horn, Hidden Ball, Ice Bucket, Game Film).</p>
  <p><span class="y">MANAGERS:</span> pick one at the start of a run. Each bends one rule. More unlock through achievements, along with new relics and tricks.</p>
  <p><span class="y">CURSED RELICS</span> are cheap and strong, with a catch. Read the fine print.</p>
  <p><span class="y">GUESS THE PITCH:</span> every pitcher throws a FASTBALL, BREAKING ball and CHANGEUP in his own mix. At the plate, SIT ON one: right is ADVANTAGE, wrong is -2. You learn a pitcher's mix after facing him twice (or with a Scouting Report or Game Film). Tells: a winded arm throws more fastballs, and with two outs he goes to his best pitch. On the mound, pick what you throw: their hitters guess off your mix, and a WEAK pitch (under ${E.WEAK_PITCH}%) is -1 Stuff.</p>
  <p><span class="y">BIG SPOTS:</span> on KEY PLAYS you only get the call in close games (within 2) with runners in scoring position, late with anyone on, or when your arm is tired.</p>
  <p><span class="y">PUSH YOUR LUCK:</span> make an out on your own call and you can RE-ROLL it for 1 CLUTCH. After a single or double, you can STRETCH IT for one more base: d20 + Speed die, and a miss is an out.</p>
  <p><span class="y">BENCH:</span> carry up to ${E.BENCH_MAX} extra bats. PINCH HIT in a big spot. Lefty vs righty gives the hitter +1.</p>
  <p><span class="y">MOMENTS:</span> most games, one strange thing happens: a heckler, a tight zone, a pitcher tipping his pitches. Pick a side.</p>
  <p><span class="y">ITEM RARITY:</span> relics and tricks come <span style="color:var(--tC)">COMMON</span>, <span style="color:var(--tU)">UNCOMMON</span>, <span style="color:var(--tR)">RARE</span> and <span style="color:var(--tL)">LEGENDARY</span>. Rare items start showing up around game 3, Legendary around game 7, and the odds keep climbing the deeper you go.</p>
  <p><span class="y">SCORES:</span> stats are 5E-style scores. 10 is average, 20 is the max. Every 2 points over 10 is +1 to the roll (12 = +1, 14 = +2).</p>
  <p><span class="y">DICE GROW:</span> Power, Speed and Movement dice go d4, d6, d8, d10, d12, 2d8. Commons start on a d4, Legends on a d10. Coaches in the shop and level-ups make them bigger.</p>
  <p><span class="y">LEVELS:</span> players earn XP for playing, winning, homers and crits. Every level-up is a point: +1 to a score, or (every 3rd level) a bigger die. Proficiency goes +2, +3, +4 at levels 1, 5, 9. Spend points in the clubhouse.</p>
  <p><span class="y">INSPIRATION:</span> a LOCKED IN hitter banks a d4 each game, FIRED UP a d6. Spend it on one swing.</p>
  <p><span class="y">START SMALL:</span> every run starts with a thin PLAYBOOK (NORMAL, CONTACT, POWER and STEAL at bat; NORMAL and ATTACK on the mound) and 2 relic slots. Buy BUNT, TAKE, NIBBLE, FOUR WIDE and INFIELD IN cards in the shop. You get one more relic slot every 3 wins.</p>
  <p><span class="y">FRONT OFFICE:</span> every run earns Fans, win or lose. Spend them on new modes (Daily, Draft Day, Franchise Legends, Trade Desk, Gauntlet), relic packs and permanent perks.</p>
  <p><span class="y">SEASON:</span> 12 games ending in the World Series against the Sign Stealers. Win one to unlock the next PRESSURE level (8 total).</p>
  <p>Lose ${E.MAX_LOSSES} games and the run ends.</p>
  <p><span class="y">GAMES</span> pick up in the top of the 7th, scoreless: three innings to win it (extras if tied). Your starter is already tired. The sim runs itself. When runners are on, it stops and YOU call the play.</p>
  <p><span class="y">AT BAT:</span> pick an approach (contact, power, patient), steal, or bunt. <span class="y">PITCHING:</span> attack, nibble, walk a guy, or change pitchers before your arm tires.</p>
  <p><span class="y">CLUTCH</span> charges (3 a game) give one at-bat ADVANTAGE (roll two d20s, keep the higher), or give their hitter DISADVANTAGE. Each button shows what the d20 needs.</p>
  <p><span class="y">BETWEEN GAMES:</span> spend gold on relics, free agents and training. Win a game to pick a free reward. Sometimes something weird happens in the clubhouse. Choose wisely.</p>
  <p><span class="y">RARITY:</span> players come <span style="color:var(--tC)">COMMON</span>, <span style="color:var(--tU)">UNCOMMON</span>, <span style="color:var(--tR)">RARE</span> and <span style="color:var(--tL)">LEGENDARY</span>. Better players are rarer. Every player you sign goes in your Hall of Fame.</p>
  <p class="dim">The game saves itself on this device after every at-bat.</p>
  <p class="dim">CON contact, POW power, EYE walks, SPD legs, DEF glove. STF stuff, CTL control, STA stamina (past it, he's Winded and loses Control and Stuff).</p>
  </div><button class="btn go" id="x">GOT IT</button>`, m => { $('#x', m).onclick = () => { snd('click'); closeModal(m); }; });
}
function showSettings(inGame) {
  const render = m => {
    const modes = [['full', 'EVERY BAT', 'Prompt on every plate appearance'], ['key', 'KEY MOMENTS', 'Prompt when runners are on or arm is tired'], ['auto', 'AUTO', 'Sim only. Auto pulls tired pitchers']];
    m.querySelector('.box').innerHTML = `<h2>SETTINGS</h2>
    <h3>DECISIONS</h3>
    ${modes.map(([k, n, d]) => `<button class="btn ${settings.mode === k ? 'on' : ''}" data-m="${k}">${n}<small>${d}</small></button>`).join('')}
    <div class="grid2"><button class="btn ${settings.speed !== 'normal' ? 'on' : ''}" id="fast">SPEED: ${settings.speed.toUpperCase()}<small>auto at-bats go one notch faster</small></button><button class="btn ${settings.sound ? 'on' : ''}" id="snd">SOUND: ${settings.sound ? 'ON' : 'OFF'}</button></div>
    <button class="btn ${settings.vibe !== false ? 'on' : ''}" id="vibe">VIBRATION: ${settings.vibe !== false ? 'ON' : 'OFF'}<small>${navigator.vibrate ? 'buzz on homers, crits and wins' : 'not supported by this browser (iPhone browsers block it)'}</small></button>
    ${inGame ? '' : `<button class="btn gold" id="cloud">CLOUD SAVE: ${meta.cloud && meta.cloud.code ? 'ON' : 'OFF'}<small>${meta.cloud && meta.cloud.code ? 'synced ' + (meta.cloud.at ? ago(meta.cloud.at) : 'not yet') : 'play on more than one device'}</small></button>`}
    <button class="btn ${meta.tipsOff ? '' : 'on'}" id="tips">COACH TIPS: ${meta.tipsOff ? 'OFF' : 'ON'}</button>
    ${inGame ? '<button class="btn warn" id="quit">SAVE AND QUIT TO TITLE</button>' : '<button class="btn" id="replay">REPLAY TUTORIAL</button><button class="btn" id="restore">RESTORE A BACKUP<small>Last 3 between-game autosaves</small></button>'}
    <button class="btn go" id="x">CLOSE</button>`;
    $$('[data-m]', m).forEach(b => b.onclick = () => { settings.mode = b.dataset.m; saveSettings(); snd('click'); render(m); });
    $('#fast', m).onclick = () => { nextSpeed(); snd('click'); render(m); };
    $('#snd', m).onclick = () => { settings.sound = !settings.sound; saveSettings(); snd('click'); render(m); };
    $('#vibe', m).onclick = () => { settings.vibe = settings.vibe === false; saveSettings(); buzz(50); snd('click'); render(m); };
    const cb = $('#cloud', m); if (cb) cb.onclick = () => { snd('click'); closeModal(m); showCloud(); };
    $('#x', m).onclick = () => { snd('click'); closeModal(m); };
    $('#tips', m).onclick = () => { meta.tipsOff = !meta.tipsOff; saveMeta(); snd('click'); render(m); };
    if (!inGame) $('#restore', m).onclick = () => { snd('click'); closeModal(m); showBackups(); };
    if (!inGame) $('#replay', m).onclick = () => { meta.tips = {}; meta.tipsOff = false; meta.onboarded = false; saveMeta(); snd('click'); closeModal(m); screenTitle(); };
    if (inGame) $('#quit', m).onclick = () => { quitGame = true; closeModal(m); location.reload(); };
  };
  const m = modal('', null); render(m);
}
let quitGame = false;
/* ---------- cloud save: a secret sync code, no login ---------- */
const CLOUD_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newCloudCode() { const a = new Uint32Array(12); crypto.getRandomValues(a); return Array.from(a, x => CLOUD_ABC[x % CLOUD_ABC.length]).join(''); }
const fmtCode = c => c.replace(/(.{4})(.{4})(.{4})/, '$1-$2-$3');
const normCodeIn = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
async function cloudPush(force) {
  const cl = meta.cloud; if (!cl || !cl.code) return false;
  if (!force && cl.at && Date.now() - cl.at < 20000) return false;
  try {
    const data = { v: 1, meta, run: store.get('ddice.run', null), settings, at: Date.now() };
    const r = await fetch('/api/hp/save', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: cl.code, data }) });
    if (!r.ok) throw new Error('save ' + r.status);
    if (!meta.cloud) return false; // turned off while it synced
    meta.cloud.at = Date.now(); meta.cloud.err = null; saveMeta(); return true;
  } catch (e) { if (meta.cloud) { meta.cloud.err = String(e.message || e); saveMeta(); } return false; }
}
async function cloudPull(code) {
  const r = await fetch('/api/hp/save?code=' + encodeURIComponent(code));
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('load ' + r.status);
  return (await r.json()).data;
}
function showCloud() {
  const cl = meta.cloud || {};
  const m = modal(`<h2>CLOUD SAVE</h2>
    ${cl.code ? `<p style="font-size:20px;line-height:1.4">Your sync code:</p><div class="code">${fmtCode(cl.code)}</div>
      <p class="dim" style="font-size:18px">Type it on another device to load this progress there. Anyone with the code can load your save, so keep it to yourself. Syncs after every game.</p>
      <p class="dim" style="font-size:18px">Last sync: ${cl.at ? ago(cl.at) : 'never'}${cl.err ? ' <span class="r">(' + cl.err + ')</span>' : ''}</p>
      <div class="grid2"><button class="btn" id="copy">COPY CODE</button><button class="btn gold" id="now">SYNC NOW</button></div>
      <button class="btn warn" id="off">TURN OFF ON THIS DEVICE</button>`
    : `<p style="font-size:20px;line-height:1.4">Back up your achievements, unlocks, trophies and current run, and pick them up on another device. No account needed: you get a secret code.</p>
      <button class="btn gold" id="on">TURN ON CLOUD SAVE</button>`}
    <h3>LOAD FROM ANOTHER DEVICE</h3>
    <input id="cin" class="cin" placeholder="XXXX-XXXX-XXXX" maxlength="16" autocapitalize="characters" autocomplete="off">
    <button class="btn" id="load">LOAD</button><p class="r" id="cmsg" style="font-size:18px"></p>
    <button class="btn go" id="x">CLOSE</button>`);
  const msg = t => { $('#cmsg', m).textContent = t; };
  $('#x', m).onclick = () => { snd('click'); closeModal(m); };
  const on = $('#on', m); if (on) on.onclick = async () => { meta.cloud = { code: newCloudCode() }; saveMeta(); snd('buy'); const ok = await cloudPush(true); closeModal(m); showCloud(); if (!ok) setTimeout(() => { const mm = $('#cmsg'); if (mm) mm.textContent = 'Saved locally; the first upload failed. Check your connection and tap SYNC NOW.'; }, 50); };
  const cp = $('#copy', m); if (cp) cp.onclick = async () => { try { await navigator.clipboard.writeText(fmtCode(cl.code)); cp.textContent = 'COPIED'; } catch (e) { msg('Copy failed. Write it down: ' + fmtCode(cl.code)); } };
  const nw = $('#now', m); if (nw) nw.onclick = async () => { nw.textContent = 'SYNCING...'; const ok = await cloudPush(true); closeModal(m); showCloud(); if (!ok) setTimeout(() => { const mm = $('#cmsg'); if (mm) mm.textContent = 'Sync failed. Are you online?'; }, 50); };
  const off = $('#off', m); if (off) off.onclick = () => { meta.cloud = null; saveMeta(); snd('click'); closeModal(m); showCloud(); };
  $('#load', m).onclick = async () => {
    const code = normCodeIn($('#cin', m).value);
    if (code.length !== 12) { msg('Codes are 12 letters and numbers.'); return; }
    msg('Loading...');
    let data; try { data = await cloudPull(code); } catch (e) { msg('Could not reach the server. Are you online?'); return; }
    if (!data || !data.meta) { msg('No save found for that code.'); return; }
    const when = data.at ? ago(data.at) : 'unknown';
    $('#cmsg', m).innerHTML = `<span class="y">Found a save from ${when}: ${Object.keys(data.meta.ach || {}).length} achievements, ${data.meta.titles || 0} titles${data.run ? ', a run in progress' : ''}.</span><br><button class="btn warn" id="apply">REPLACE THIS DEVICE'S PROGRESS</button>`;
    $('#apply', m).onclick = () => {
      data.meta.cloud = { code, at: Date.now() };
      store.set('ddice.meta', data.meta);
      if (data.run) localStorage.setItem('ddice.run', JSON.stringify(data.run)); else store.del('ddice.run');
      if (data.settings) store.set('ddice.set', data.settings);
      window.__noAutosave = true; location.reload();
    };
  };
}
function showBackups() {
  const ring = store.get('ddice.bak', []);
  const m = modal(`<h2>BACKUPS</h2><p class="dim">Restoring replaces your current run.</p>${ring.length ? ring.map((b, i) => `<button class="btn" data-b="${i}">${runLabel(b.run)}<small>saved ${ago(b.at)}</small></button>`).join('') : '<p>No backups yet. One is made before every game.</p>'}<button class="btn go" id="x">CLOSE</button>`);
  $$('[data-b]', m).forEach(b => b.onclick = () => { run = E.normalizeRun(ring[+b.dataset.b].run); run.G = null; saveRun(); closeModal(m); snd('buy'); resume(); });
  $('#x', m).onclick = () => { snd('click'); closeModal(m); };
}

/* ---------- onboarding ---------- */
const COACH = { look: 424242, kind: 'bat' };
const coachImg = () => portrait(COACH, '#b13e53');
const INTRO = [
  { h: 'WELCOME, SKIPPER', t: 'I\'m Coach Sparky. You run the ballclub. The players play. You make the calls that win or lose it.', art: 'field' },
  { h: 'ONE SEASON PER RUN', t: '8 games against your league. Then the playoffs: Wild Card, Division Series, League Championship, World Series. Lose 3 games and you\'re fired.', art: 'season' },
  { h: 'BIG SPOTS', t: 'The sim plays itself until it matters: a close game, runners in scoring position. Then it\'s your call. Each button shows what the d20 needs.', art: 'odds' },
  { h: 'ROLL FOR IT', t: 'Every at-bat is dice. Roll the number on the button or better and it\'s a hit. Then his Power die fights the pitcher\'s Movement die to see how far it goes. Natural 20? Crit.', art: 'dice' },
  { h: 'GUESS THE PITCH', t: 'Every pitcher throws fastballs, breaking balls and changeups in his own mix. Sit on one: guess right and you roll two dice and keep the best. Guess wrong and it\'s -2. Face him twice to learn his mix.', art: 'pitch' },
  { h: 'PUSH YOUR LUCK', t: 'Made an out on your own call? Spend a CLUTCH to re-roll it. Got a single? Send him for two, but if the throw beats him, he\'s out.', art: 'luck' },
  { h: 'LEVEL UP', t: 'Players earn XP every game. Level-ups raise a score or grow a die: d4, d6, d8, d10, d12, 2d8. Coaches in the shop grow dice too.', art: 'ladder' },
  { h: 'START SMALL, GET BIG', t: 'You start with a thin playbook and 2 relic slots. Win games, earn gold, buy new signs, relics and free agents. Every run earns Fans to unlock new modes in the Front Office.', art: 'relics' },
];
function introArt(kind) {
  if (kind === 'field') return `<img class="ballbig" src="${ballIcon()}" alt="">`;
  if (kind === 'season') {
    const pips = []; for (let i = 0; i < 12; i++) pips.push(`<i class="${i >= 8 ? 'po' : ''}"></i>`);
    return `<div class="pips">${pips.join('')}</div><div class="dim" style="font-size:18px;margin-top:6px">8 GAMES &middot; 4 PLAYOFF ROUNDS</div>`;
  }
  if (kind === 'odds') return `<div style="width:100%;text-align:center"><div class="bigtag">BIG SPOT</div><div class="grid2"><div class="btn go">NORMAL<span class="bnum">15+</span><small class="dh">straight up</small></div><div class="btn">CONTACT<span class="bnum">13+<em class="up">&darr;</em></span><small class="dh">safer, less pop</small></div></div></div>`;
  if (kind === 'dice') return `<div class="rollp" style="display:flex;flex-direction:column;align-items:center">${rrow('SWING', face(17), '15+')}<div class="rcap">POWER vs MOVEMENT</div><div class="rr">${face(6, '', 'dn')}<span class="rmod">+1</span><span class="rop">&minus;</span>${face(2, 'mv', 'dn')}<span class="rvs">=</span><span class="bneed">5</span></div><div class="rverd g">HOME RUN</div></div>`;
  if (kind === 'pitch') return `<div class="pline" style="width:100%"><span class="plab">SIT ON</span><button class="btn sm">NONE<small>no guess</small></button><button class="btn sm on">FB<small>60%</small></button><button class="btn sm">BRK<small>25%</small></button><button class="btn sm">CH<small>15%</small></button></div><div class="pitchl g" style="margin-top:8px">FASTBALL &middot; YOU SAT ON IT</div>`;
  if (kind === 'luck') return `<div class="grid2" style="width:100%"><div class="btn gold">RE-ROLL<small>1 CLUTCH</small></div><div class="btn gold">SEND HIM<span class="bnum">12+</span><small>d20 + d6</small></div></div>`;
  if (kind === 'ladder') return `<div class="dice" style="justify-content:center">${E.DIE_NAME.map(d => `<span class="die">${d}</span>`).join('')}</div>`;
  return `<div><span class="chip">Rally Cap</span><span class="chip">Corked Bat</span><span class="chip">Golden Glove</span><span class="chip t">Lucky Penny</span></div>`;
}
function screenIntro(i) {
  const sl = INTRO[i];
  mount(`<div class="screen title intro">
    <div class="row" style="width:100%"><span class="sp"></span><button class="btn sm" id="skip">SKIP</button></div>
    <img class="pt coachpt" src="${coachImg()}" alt="Coach Sparky">
    <h2>${sl.h}</h2>
    <p class="introtext">${sl.t}</p>
    <div class="introart">${introArt(sl.art)}</div>
    <div class="dots">${INTRO.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</div>
    <button class="btn go" id="next" style="width:230px">${i < INTRO.length - 1 ? 'NEXT' : 'LET\'S GO'}</button>
  </div>`);
  $('#next').onclick = () => { snd('click'); if (i < INTRO.length - 1) screenIntro(i + 1); else { meta.onboarded = true; saveMeta(); screenModes(); } };
  $('#skip').onclick = () => { snd('click'); meta.onboarded = true; saveMeta(); screenModes(); };
}
function screenTeams() {
  const groups = [];
  ['AL', 'NL'].forEach(lg => ['East', 'Central', 'West'].forEach(div => groups.push({ lg, div, keys: Object.keys(E.TEAMS).filter(k => E.TEAMS[k].lg === lg && E.TEAMS[k].div === div) })));
  mount(`<div class="screen">
    <div class="top"><h2 class="sp">PICK YOUR CITY</h2><button class="btn sm" id="back">BACK</button></div>
    <p class="dim">Your city sets your league, your division rivals and your colors.</p>
    ${groups.map(g => `<h3 style="margin-top:4px">${g.lg} ${g.div.toUpperCase()}</h3><div class="teams">${g.keys.map(k => { const T = E.TEAMS[k]; return `<button class="team ${meta.lastTeam === k ? 'last' : ''}" data-t="${k}"><span class="sw" style="background:${T.colors[0]};border-color:${T.colors[1]}"></span><span class="tn"><span class="dim">${T.city}</span><br>${T.nick}</span></button>`; }).join('')}</div>`).join('')}
  </div>`);
  $$('[data-t]').forEach(b => b.onclick = () => {
    snd('buy'); pendingTeam = b.dataset.t; meta.lastTeam = pendingTeam; saveMeta();
    if (pendingMode.mode === 'draft') startDraftDay();
    else if (pendingMode.mode === 'franchise') screenFranchise();
    else if (pendingMode.mode === 'trade') screenTradeRoster();
    else newDraft();
  });
  $('#back').onclick = () => { snd('click'); screenModes(); };
  tips([['teams', 'Pick any club. Your city sets your schedule: division rivals first, then the rest of your league, then the playoffs.', '.teams']]);
}

/* coach tips: one-time callouts that spotlight part of the screen */
let tipQueue = Promise.resolve();
function tips(list) {
  tipQueue = tipQueue.then(async () => { for (const [id, html, sel] of list) await tip(id, html, sel); });
  return tipQueue;
}
function tip(id, html, sel) {
  if (meta.tipsOff || meta.tips[id]) return Promise.resolve();
  const target = sel ? $(sel) : null;
  if (sel && !target) return Promise.resolve();
  // never cover an open popup; the tip comes back next time
  if ([...document.querySelectorAll('.modal')].some(m => !m.classList.contains('coach-ov'))) return Promise.resolve();
  return new Promise(res => {
    let spot = target;
    if (spot && spot.closest('.sticky')) spot = spot.closest('.sticky');
    if (spot) { spot.scrollIntoView({ block: 'center' }); spot.classList.add('spot'); }
    const r = spot ? spot.getBoundingClientRect() : null;
    const low = r && (r.top + r.height / 2) < window.innerHeight * 0.5;
    const ov = document.createElement('div'); ov.className = 'coach-ov';
    app.appendChild(ov);
    const bx = document.createElement('div'); bx.className = 'coach-wrap';
    bx.innerHTML = `<div class="coach ${low ? 'at-bottom' : 'at-top'}"><div class="row" style="align-items:flex-start"><img class="pt" src="${coachImg()}" alt=""><div class="sp"><div class="who">COACH SPARKY</div><div class="ct">${html}</div></div></div><div class="row" style="margin-top:8px"><button class="btn sm" id="tip-off">SKIP ALL TIPS</button><span class="sp"></span><button class="btn sm go" id="tip-ok">GOT IT</button></div></div>`;
    app.appendChild(bx);
    const done = off => { meta.tips[id] = 1; if (off) meta.tipsOff = true; saveMeta(); if (spot) spot.classList.remove('spot'); closeModal(ov); closeModal(bx); snd('click'); res(); };
    $('#tip-ok', bx).onclick = () => done(false);
    $('#tip-off', bx).onclick = () => done(true);
  });
}

/* ---------- modes ---------- */
let pressSel = null;
function screenModes() {
  if (pressSel == null) pressSel = meta.pressure;
  const today = todayKey(), di = E.dailyInfo(today), dd = meta.daily[today];
  const gUnlocked = owns('gauntlet');
  const lockedCard = (k) => { const it = E.FRONT_OFFICE.find(x => x.id === k); return `<div class="d r">Locked. Unlock in the Front Office for ${it.cost} fans.</div><button class="btn gold" data-fo="1">FRONT OFFICE (${meta.fans} fans)</button>`; };
  const P = E.PRESSURE;
  mount(`<div class="screen">
    <div class="top"><h2 class="sp">CHOOSE A MODE</h2><button class="btn sm" id="back">BACK</button></div>
    <div class="px hl mode" id="m-season">
      <h2>${E.MODES.season.name}</h2><div class="d">${E.MODES.season.desc}</div>
      <h3>PRESSURE</h3>
      <div class="press">${P.map((_, i) => `<button data-p="${i}" class="${i === pressSel ? 'on' : ''}" ${i > meta.pressure ? 'disabled' : ''}>${i}</button>`).join('')}</div>
      <div class="d"><span class="y">${P[pressSel].name}:</span> ${pressSel ? P.slice(1, pressSel + 1).map(x => x.desc).join(' ') : P[0].desc}${meta.pressure < 8 ? ` <span class="dim">Win at Pressure ${meta.pressure} to unlock ${meta.pressure + 1}.</span>` : ''}</div>
      <button class="btn go" id="go-season">START SEASON</button>
    </div>
    <div class="px mode" id="m-code">
      <h2>ENTER A CODE</h2><div class="d">Same code, same game: city, rosters, schedule, shops. Share one with a friend and compare, or try a themed roster:</div>
      <div class="codes">${Object.keys(E.SEEDS).map(k => `<button class="chip m" data-code="${k}">${k}</button>`).join('')}</div>
      <div class="row"><input id="code" class="codein" maxlength="20" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="type a code" aria-label="Game code"><button class="btn go" id="go-code">GO</button></div>
    </div>
    <div class="px mode" id="m-daily">
      <h2>${E.MODES.daily.name}</h2><div class="d">${E.MODES.daily.desc}</div>
      <div class="d">Today: <span class="y">${E.teamName(di.team)}</span></div>
      <div>${di.dmods.map(k => `<span class="chip m">${E.DAILY_MODS[k].name}</span>`).join('')}</div>
      <div class="d">${di.dmods.map(k => E.DAILY_MODS[k].desc).join(' ')}</div>
      ${dd ? `<div class="d g">${dd.done ? `Today's result: ${dd.wins}-${dd.losses}${dd.champ ? ', CHAMPIONS' : ''}. Back tomorrow.` : 'Started. Finish it from CONTINUE on the title screen.'}</div>` : ''}
      ${owns('daily') ? `<button class="btn ${dd ? '' : 'go'}" id="go-daily" ${dd ? 'disabled' : ''}>PLAY TODAY</button>` : lockedCard('daily')}
    </div>
    <div class="px mode ${gUnlocked ? '' : 'locked'}" id="m-gauntlet">
      <h2>${E.MODES.gauntlet.name}</h2><div class="d">${E.MODES.gauntlet.desc}</div>
      ${gUnlocked ? `<div class="d">Best: <span class="y">${meta.gauntletBest} wins</span></div><button class="btn go" id="go-gauntlet">START GAUNTLET</button>` : '<div class="d dim">Unlocks free when you reach the playoffs.</div>' + lockedCard('gauntlet')}
    </div>
    ${['draft', 'franchise', 'trade'].map(k => `<div class="px mode ${owns(k) ? '' : 'locked'}" id="m-${k}"><h2>${E.MODES[k].name}</h2><div class="d">${E.MODES[k].desc}</div>${owns(k) ? `<button class="btn go" id="go-${k}">START ${E.MODES[k].name}</button>` : lockedCard(k)}</div>`).join('')}
  </div>`);
  ['draft', 'franchise', 'trade'].forEach(k => { const b = $('#go-' + k); if (b) b.onclick = () => { snd('click'); pendingMode = { mode: k, seed: null }; screenTeams(); }; });
  $$('[data-fo]').forEach(b => b.onclick = () => { snd('click'); screenFrontOffice(true); });
  const goCode = () => {
    const info = E.codeInfo($('#code').value);
    if (!info) { snd('bad'); $('#code').focus(); return; }
    snd('click');
    pendingMode = { mode: 'seeded', seed: info.seed, code: info.code };
    pendingTeam = info.team;
    if (info.known) screenSeedPreview(info); else newDraft();
  };
  $('#go-code').onclick = goCode;
  $$('[data-code]').forEach(b => b.onclick = () => { $('#code').value = b.dataset.code; goCode(); });
  $('#code').addEventListener('keydown', e => { if (e.key === 'Enter') goCode(); });
  $('#back').onclick = () => { snd('click'); screenTitle(); };
  $$('[data-p]').forEach(b => b.onclick = () => { pressSel = +b.dataset.p; snd('click'); const y = $('.screen').scrollTop; screenModes(); $('.screen').scrollTop = y; });
  $('#go-season').onclick = () => { snd('click'); pendingMode = { mode: 'season', pressure: pressSel, seed: null }; screenTeams(); };
  if ($('#go-daily')) $('#go-daily').onclick = () => {
    snd('click'); pendingMode = { mode: 'daily', dmods: di.dmods, dateKey: today, seed: di.seed };
    pendingTeam = di.team; newDraft();
  };
  if ($('#go-gauntlet')) $('#go-gauntlet').onclick = () => { snd('click'); pendingMode = { mode: 'gauntlet', seed: null }; screenTeams(); };
  tips([['modes', 'Start with a <span class="y">SEASON</span>. Win one and you unlock <span class="y">PRESSURE</span> levels, each one harder. The <span class="y">DAILY GAME</span> is a fresh challenge every day.', '#m-season']]);
}

/* ---------- code games ---------- */
function screenSeedPreview(info) {
  const K = info.known, team = E.makeSeedTeam(info.code), T = E.TEAMS[info.team];
  mount(`<div class="screen">
    <div class="top"><h2 class="sp">CODE: ${info.code.toUpperCase()}</h2><button class="btn sm" id="back">BACK</button></div>
    <div class="px hl"><h2>${K.title}</h2><p class="dim" style="font-size:18px;margin-top:6px">${K.desc}</p>
      <p style="font-size:18px;margin-top:6px">Playing as the <span class="y">${E.teamName(info.team)}</span>. Starting relic: <span class="y">${E.RELICS[K.relic].name}</span>.</p>
      ${(K.dmods || []).length ? `<div style="margin-top:6px">${K.dmods.map(k => `<span class="chip m">${E.DAILY_MODS[k].name}</span>`).join('')}</div>` : ''}</div>
    <h3>STARTING LINEUP</h3>
    <div style="display:flex;flex-direction:column;gap:5px">${team.lineup.map((p, i) => playerRow(p, team.positions[i])).join('')}</div>
    <h3>PITCHING STAFF</h3>
    <div style="display:flex;flex-direction:column;gap:5px">${team.pitchers.map((p, i) => playerRow(p, ROLE[i])).join('')}</div>
    <h3>STILL OUT THERE (${team.pool.length})</h3>
    <div class="hof">${team.pool.map(n => `<span class="tier-${(E.TIERS && window.PT_PLAYERS.WHO[n] ? window.PT_PLAYERS.WHO[n].tier : 'C')}">${n}</span>`).join('')}</div>
    <div class="sticky"><button class="btn go" style="width:100%" id="ok">PLAY BALL</button></div>
  </div>`);
  $('#back').onclick = () => { snd('click'); screenModes(); };
  $('#ok').onclick = () => {
    snd('buy');
    if (info.code === 'flix' && !meta.flix) { meta.flix = true; saveMeta(); E.unlockFlix(); }
    run = E.startRun({ key: 'custom', team: { lineup: team.lineup, pitchers: team.pitchers }, relic: team.relic }, info.seed, info.team,
      { mode: 'seeded', code: info.code, namePool: team.pool, dmods: team.dmods });
    collectRoster(); saveRun(); backupRun(); afterStart();
  };
}

/* ---------- managers ---------- */
function afterStart() {
  E.setUnlocked(Object.keys(meta.ach || {}));
  if (run.mode === 'daily' || run.mode === 'seeded') { run.mgr = null; saveRun(); return screenClub(); }
  screenManager();
}
function screenManager() {
  const M = E.MANAGERS;
  mount(`<div class="screen">
    <div class="top"><h2 class="sp">PICK A MANAGER</h2></div>
    <p class="dim">Your manager bends one rule for the whole run. More unlock through achievements.</p>
    ${Object.keys(M).map(k => { const ok = E.mgrOk(k, run), a = M[k].ach && ACH_BY[M[k].ach]; return `<button class="btn ${ok ? '' : 'lockd'}" data-mg="${k}" ${ok ? '' : 'disabled'}>${M[k].name}<small>${ok ? M[k].desc : 'LOCKED: earn ' + (a ? a.name : '?') + (a && a.t !== 'secret' ? ' (' + a.desc.replace(/\.$/, '') + ')' : '')}</small></button>`; }).join('')}
  </div>`);
  $$('[data-mg]').forEach(b => b.onclick = () => { snd('buy'); E.setManager(run, b.dataset.mg); collMark('mgr', b.dataset.mg); saveRun(); screenClub(); });
}

/* ---------- front office ---------- */
function screenFrontOffice(fromModes) {
  const items = E.FRONT_OFFICE;
  mount(`<div class="screen">
    <div class="top"><h2 class="sp">FRONT OFFICE</h2><span class="gold">${meta.fans} FANS</span><button class="btn sm" id="back">BACK</button></div>
    <p class="dim" style="font-size:18px">Every run earns Fans, win or lose. Spend them on permanent upgrades. Your club starts small and grows.</p>
    ${items.map(it => {
      const have = owns(it.id), blocked = it.req && !owns(it.req), afford = meta.fans >= it.cost;
      return `<div class="px fo ${have ? 'own' : ''}"><div class="row"><h3 class="sp">${it.name.toUpperCase()}${it.mode ? ' <span class="chip m">MODE</span>' : ''}</h3>${have ? '<span class="g" style="font-size:20px">OWNED</span>' : `<span class="gold">${it.cost}</span>`}</div>
        <div class="d">${it.desc}${blocked ? ` <span class="r">Needs ${items.find(x => x.id === it.req).name} first.</span>` : ''}</div>
        ${have ? '' : `<button class="btn ${afford && !blocked ? 'go' : ''}" data-buy="${it.id}" ${afford && !blocked ? '' : 'disabled'}>${afford ? 'UNLOCK' : 'NEED ' + (it.cost - meta.fans) + ' MORE FANS'}</button>`}</div>`;
    }).join('')}
  </div>`);
  $('#back').onclick = () => { snd('click'); fromModes ? screenModes() : screenTitle(); };
  $$('[data-buy]').forEach(b => b.onclick = () => {
    const it = items.find(x => x.id === b.dataset.buy);
    if (!it || owns(it.id) || meta.fans < it.cost) return;
    meta.fans -= it.cost; meta.fo.push(it.id); saveMeta(); snd('win');
    const y = $('.screen').scrollTop; screenFrontOffice(fromModes); $('.screen').scrollTop = y;
  });
}

/* ---------- clubhouse events ---------- */
function screenEvent() {
  const ev = E.EVENTS[run.event.id], ch = E.eventChoices(run);
  mount(`<div class="screen">
    <div class="top"><h2 class="sp">MEANWHILE...</h2>${strikesHTML()}<span class="gold">$${run.gold}</span></div>
    <div class="px event">
      <div class="row" style="align-items:flex-start;margin-bottom:8px"><img class="pt" src="${coachImg()}" alt=""><h2 class="sp">${ev.title}</h2></div>
      <p class="story">${ev.text}</p>
    </div>
    <div id="choices" style="display:flex;flex-direction:column;gap:10px">${ch.map((c, i) => `<button class="btn ${i === 0 ? 'go' : ''}" data-c="${i}" ${c.ok ? '' : 'disabled'}>${c.label}<small>${c.desc}${c.ok ? '' : ' (not enough gold)'}</small></button>`).join('')}</div>
  </div>`);
  $$('[data-c]').forEach(b => b.onclick = async () => {
    snd('click');
    const res = E.resolveEvent(run, +b.dataset.c); if (!res) return;
    let extra = '';
    if (res.give) { const ok = await placeItem(res.give); if (!ok) extra = ' You let it go.'; }
    collectRoster(); saveRun();
    $('#choices').innerHTML = `<div class="px"><p class="result">${res.text}${extra}</p></div><button class="btn go" id="ok">BACK TO THE CLUBHOUSE</button>`;
    $('#ok').onclick = () => { snd('click'); screenClub(); };
  });
  tips([['event', 'Between games, weird stuff happens. Every choice has a tradeoff. Some cost gold. Some are free and still cost you.', '.event']]);
}

/* ---------- hall of fame ---------- */
function screenHof() {
  const all = E.allPlayers();
  const tiers = ['L', 'R', 'U', 'C'];
  const got = meta.hof;
  mount(`<div class="screen">
    <div class="top"><h2 class="sp">HALL OF FAME</h2><button class="btn sm" id="back">BACK</button></div>
    <p class="dim">Every player who ever suited up for you. ${Object.keys(got).length} of ${all.length} collected.</p>
    ${tiers.map(t => {
      const list = all.filter(p => p.tier === t), have = list.filter(p => got[p.name]);
      return `<div class="px tier-${t}" style="border-color:var(--tc)">
        <div class="row"><h2 class="sp" style="color:var(--tc)">${E.TIERS[t].name}</h2><span class="gold" style="color:var(--tc)">${have.length}/${list.length}</span></div>
        <div class="bar" style="margin:8px 0"><i style="width:${Math.round(100 * have.length / list.length)}%"></i></div>
        <div class="hof">${have.length ? have.map(p => `<span>${p.name}</span>`).join('') : '<span class="dim" style="border:0;background:none">Nobody yet.</span>'}</div>
      </div>`;
    }).join('')}
  </div>`);
  $('#back').onclick = () => { snd('click'); screenTitle(); };
}

/* ---------- draft day ---------- */
let dd = null;
function startDraftDay() { dd = { seed: (Math.random() * 2 ** 31) | 0, round: 0, picks: [] }; screenDraftDay(); }
function screenDraftDay() {
  const rd = E.draftRound(dd.seed, dd.round, dd.picks.map(p => p.name));
  const slotName = { C: 'CATCHER', '1B': 'FIRST BASE', '2B': 'SECOND BASE', '3B': 'THIRD BASE', SS: 'SHORTSTOP', LF: 'LEFT FIELD', CF: 'CENTER FIELD', RF: 'RIGHT FIELD', DH: 'DESIGNATED HITTER', SP: 'STARTING PITCHER', RP: 'RELIEF PITCHER' }[rd.slot];
  mount(`<div class="screen">
    <div class="top"><h2 class="sp">DRAFT DAY</h2><span class="gold">${dd.round + 1}/12</span><button class="btn sm" id="back">QUIT</button></div>
    <div class="px hl"><h3>ROUND ${dd.round + 1}: ${slotName}</h3><p class="dim" style="font-size:18px;margin-top:4px">${E.teamName(pendingTeam)} are on the clock. Pick one.</p></div>
    <div style="display:flex;flex-direction:column;gap:8px">${rd.options.map((p, i) => `<div data-dp="${i}" style="cursor:pointer">${playerRow(p, rd.slot)}</div>`).join('')}</div>
    ${dd.picks.length ? `<h3>YOUR PICKS</h3><div class="hof">${dd.picks.map((p, i) => `<span class="tier-${p.tier || 'C'}">${E.DRAFT_SLOTS[i]} ${p.name}</span>`).join('')}</div>` : ''}
  </div>`);
  $$('[data-dp]').forEach(b => b.onclick = () => {
    snd('buy'); dd.picks.push(rd.options[+b.dataset.dp]); dd.round++;
    if (dd.round >= 12) { const lineup = dd.picks.slice(0, 9), pitchers = dd.picks.slice(9); screenRelicPick({ lineup, pitchers }, dd.seed, 'Draft complete. Pick a starting relic.'); }
    else screenDraftDay();
  });
  $('#back').onclick = () => { snd('click'); screenModes(); };
  tips([['draftday', 'Draft Day: 12 rounds, one position per round. Rarer players have better stats, but a great Common can beat a bad Rare. Watch the overall number on the right.', '[data-dp="0"]']]);
}

/* ---------- franchise legends ---------- */
function screenFranchise() {
  const seed = (Math.random() * 2 ** 31) | 0;
  const team = E.makeFranchiseTeam(seed, pendingTeam);
  const T = E.TEAMS[pendingTeam];
  mount(`<div class="screen">
    <div class="top"><h2 class="sp">${T.nick.toUpperCase()} LEGENDS</h2><button class="btn sm" id="back">BACK</button></div>
    <p class="dim" style="font-size:18px">The ${E.teamName(pendingTeam)} all-time greats, reunited. They're a step slower than they used to be.</p>
    <h3>LINEUP</h3>
    <div style="display:flex;flex-direction:column;gap:5px">${team.lineup.map((p, i) => playerRow(p, posLabel(p, i))).join('')}</div>
    <h3>PITCHING STAFF</h3>
    <div style="display:flex;flex-direction:column;gap:5px">${team.pitchers.map((p, i) => playerRow(p, ROLE[i])).join('')}</div>
    <div class="grid2"><button class="btn" id="again">SHUFFLE LEGENDS</button><button class="btn go" id="ok">SIGN THEM</button></div>
  </div>`);
  $('#back').onclick = () => { snd('click'); screenTeams(); };
  $('#again').onclick = () => { snd('click'); screenFranchise(); };
  $('#ok').onclick = () => { snd('buy'); screenRelicPick(team, seed, 'Pick a starting relic for the old-timers.'); };
}

/* ---------- trade desk starting roster ---------- */
function screenTradeRoster() {
  const seed = (Math.random() * 2 ** 31) | 0, team = E.makeTradeTeam(seed, pendingTeam), T = E.TEAMS[pendingTeam];
  mount(`<div class="screen">
    <div class="top"><h2 class="sp">${T.nick.toUpperCase()} ROSTER</h2><button class="btn sm" id="back">BACK</button></div>
    <p class="dim" style="font-size:18px">Guys who really played for the ${E.teamName(pendingTeam)}: one Rare, two Uncommon, the rest grinders. Trade your way up.</p>
    <h3>LINEUP</h3>
    <div style="display:flex;flex-direction:column;gap:5px">${team.lineup.map((p, i) => playerRow(p, posLabel(p, i))).join('')}</div>
    <h3>PITCHING STAFF</h3>
    <div style="display:flex;flex-direction:column;gap:5px">${team.pitchers.map((p, i) => playerRow(p, ROLE[i])).join('')}</div>
    <div class="grid2"><button class="btn" id="again">NEW ROSTER</button><button class="btn go" id="ok">SIGN THEM</button></div>
  </div>`);
  $('#back').onclick = () => { snd('click'); screenTeams(); };
  $('#again').onclick = () => { snd('click'); screenTradeRoster(); };
  $('#ok').onclick = () => { snd('buy'); screenRelicPick(team, seed, 'Pick a starting relic, then work the phones.'); };
}

/* ---------- starting relic pick (draft day, franchise) ---------- */
function screenRelicPick(team, seed, line) {
  const choices = E.relicChoices(seed, E.buildCfg('season', 0, [], perks()).relicPack);
  mount(`<div class="screen">
    <div class="top"><h2 class="sp">STARTING RELIC</h2></div>
    <p class="dim" style="font-size:18px">${line}</p>
    ${choices.map(id => `<button class="btn" data-r="${id}">${E.RELICS[id].name}<small>${E.RELICS[id].desc}</small></button>`).join('')}
  </div>`);
  $$('[data-r]').forEach(b => b.onclick = () => {
    snd('buy');
    run = E.startRun({ key: 'custom', team, relic: b.dataset.r }, seed, pendingTeam, Object.assign({}, pendingMode, { perks: perks() }));
    collectRoster(); saveRun(); backupRun(); afterStart();
  });
}

/* ---------- trade desk ---------- */
function tradeDeskHTML(opp) {
  if (run.mode !== 'trade' && !(run.trades || []).some(o => !o.done)) return '';
  const offers = (run.trades || []).map((o, i) => {
    const mine = E.playerAt(run, o.slot);
    if (o.done || !mine || mine.id !== o.give) return '';
    const T = E.TEAMS[o.team];
    return `<div class="px trade"><div class="row"><span class="tsw" style="background:${T.colors[0]};border-color:${T.colors[1]}"></span><h3 class="sp">${T.city.toUpperCase()} ${T.nick.toUpperCase()} CALL</h3></div>
      <div class="tlabel r">YOU GIVE</div>${playerRow(mine, o.slot < 9 ? posLabel(mine, o.slot) : ROLE[o.slot - 9])}
      <div class="tlabel g">YOU GET${o.gold ? ' + $' + o.gold : ''}</div>${playerRow(o.get, o.slot < 9 ? (o.get.pos || E.POS[o.slot]) : ROLE[o.slot - 9])}
      <div class="grid2"><button class="btn" data-tno="${i}">PASS</button><button class="btn go" data-tyes="${i}">ACCEPT</button></div></div>`;
  }).join('');
  if (run.mode !== 'trade') return offers ? `<div class="sec" id="tradehead"><h2>TRADE OFFER</h2><span class="dim" style="font-size:18px">GONE AFTER THE NEXT GAME</span></div>${offers}` : '';
  const used = run.oppTraded === run.stage;
  return `<div class="sec" id="tradehead"><h2>TRADE DESK</h2></div>
    ${offers || '<p class="dim" style="font-size:18px">No calls right now. More come after every game.</p>'}
    <div class="px"><h3>POACH FROM THE ${opp.nick.toUpperCase()}</h3><p class="dim" style="font-size:18px;margin:4px 0 8px">Trade with your next opponent. Their best guy plays for you, and your guy plays for them. One deal per game.</p>
    <button class="btn ${used ? '' : 'gold'}" id="poach" ${used ? 'disabled' : ''}>${used ? 'DEAL DONE THIS ROUND' : 'MAKE AN OFFER'}</button></div>`;
}
function poachFlow() {
  const opp = E.oppFor(run);
  const theirs = opp.lineup.map((p, i) => ({ p, idx: i, pos: E.POS[i] })).concat(opp.pitchers.map((p, i) => ({ p, idx: 9 + i, pos: ROLE[i] })));
  const m = modal(`<h2>WHO DO YOU WANT?</h2><p class="dim">From the ${opp.name}:</p><div style="display:flex;flex-direction:column;gap:5px">${theirs.map(x => `<div data-th="${x.idx}" style="cursor:pointer">${playerRow(x.p, x.pos)}</div>`).join('')}</div><button class="btn warn" id="x">CANCEL</button>`);
  $('#x', m).onclick = () => { snd('click'); closeModal(m); };
  $$('[data-th]', m).forEach(b => b.onclick = () => { snd('click'); closeModal(m); poachPickMine(+b.dataset.th); });
}
function poachPickMine(theirIdx) {
  const slots = theirIdx < 9 ? [0, 1, 2, 3, 4, 5, 6, 7, 8] : [9, 10, 11];
  let sweet = 0;
  const m = modal('');
  const render = () => {
    const rows = slots.map(s => { const v = E.oppTradeVerdict(run, theirIdx, s, sweet); return `<div data-mine="${s}" style="cursor:pointer;position:relative">${playerRow(E.playerAt(run, s), s < 9 ? E.POS[s] : ROLE[s - 9])}<span class="verdict ${v.ok ? 'g' : 'r'}">${v.ok ? 'THEY ACCEPT' : 'NEED $' + v.gap + ' MORE'}</span></div>`; }).join('');
    const target = E.oppTradeVerdict(run, theirIdx, slots[0], 0).theirs;
    m.querySelector('.box').innerHTML = `<h2>WHO GOES BACK?</h2>${playerRow(target, 'GET')}
      <div class="row"><span class="sp" style="font-size:18px">Cash sweetener: <span class="y">$${sweet}</span> (you have $${run.gold})</span><button class="btn sm" id="sm">-</button><button class="btn sm" id="sp">+</button></div>
      <div style="display:flex;flex-direction:column;gap:5px">${rows}</div><button class="btn warn" id="x">CANCEL</button>`;
    $('#sm', m).onclick = () => { sweet = Math.max(0, sweet - 1); render(); };
    $('#sp', m).onclick = () => { sweet = Math.min(run.gold, sweet + 1); render(); };
    $('#x', m).onclick = () => { snd('click'); closeModal(m); };
    $$('[data-mine]', m).forEach(b => b.onclick = () => {
      const s = +b.dataset.mine, v = E.oppTradeVerdict(run, theirIdx, s, sweet);
      if (!v.ok) { snd('bad'); return; }
      const got = E.doOppTrade(run, theirIdx, s, sweet);
      if (got) { snd('buy'); collect(got); saveRun(); closeModal(m); screenClub(); }
    });
  };
  render();
}

/* ---------- draft ---------- */
function newDraft() {
  if (!pendingTeam) pendingTeam = meta.lastTeam || 'BOS';
  draft = E.newDraft(pendingMode.seed != null ? pendingMode.seed : (Math.random() * 2 ** 31) | 0);
  screenDraft();
}
function avg(arr, k) { return Math.round(arr.reduce((a, p) => a + p[k], 0) / arr.length); }
function screenDraft() {
  mount(`<div class="screen">
    <div class="top"><h2 class="sp">PICK A STARTING ROSTER</h2><button class="btn sm" id="back">BACK</button></div>
    <p class="dim">${E.teamName(pendingTeam)}: pick a starting roster. Every one is beatable and every one is flawed.</p>
    ${draft.map((o, i) => {
      const t = o.team; const best = t.lineup.slice().sort((a, b) => E.ovr(b) - E.ovr(a)).slice(0, 3);
      return `<div class="px"><div class="row"><h2 class="sp">${o.name}</h2><span class="chip">${E.RELICS[o.relic].name}</span></div>
      <p class="dim" style="margin:6px 0">${o.desc}</p>
      <div class="stats" style="font-size:19px;margin-bottom:6px"><span>CON <b>${SC(avg(t.lineup, 'con'))}</b></span><span>POW <b>${SC(avg(t.lineup, 'pow'))}</b></span><span>EYE <b>${SC(avg(t.lineup, 'eye'))}</b></span><span>SPD <b>${SC(avg(t.lineup, 'spd'))}</b></span><span>DEF <b>${SC(avg(t.lineup, 'def'))}</b></span><span>SP <b>${SC(t.pitchers[0].stf)}</b></span></div>
      <h3 style="margin-top:4px">TOP HITTERS</h3>
      <div style="display:flex;flex-direction:column;gap:5px">${best.map(p => playerRow(p, p.fpos || E.POS[t.lineup.indexOf(p)])).join('')}</div>
      <h3 style="margin-top:8px">PITCHING STAFF</h3>
      <div style="display:flex;flex-direction:column;gap:5px">${t.pitchers.map((p, j) => playerRow(p, ROLE[j])).join('')}</div>
      <button class="btn go" style="width:100%;margin-top:10px" data-pick="${i}">TAKE THIS ROSTER</button></div>`;
    }).join('')}
    <button class="btn" id="again">SHOW ME THREE MORE</button>
  </div>`);
  $$('[data-pick]').forEach(b => b.onclick = () => {
    snd('buy');
    const pm = pendingMode, seed = pm.seed != null ? pm.seed : (Math.random() * 2 ** 31) | 0;
    run = E.startRun(draft[+b.dataset.pick], seed, pendingTeam, Object.assign({}, pm, { perks: perks() }));
    if (pm.mode === 'daily') { meta.daily[pm.dateKey] = { done: false }; saveMeta(); }
    collectRoster(); saveRun(); backupRun(); afterStart();
  });
  const ag = $('#again'); if (pendingMode.seed != null) ag.remove(); else ag.onclick = () => { snd('click'); newDraft(); };
  $('#back').onclick = () => { snd('click'); pendingMode.seed != null ? screenModes() : screenTeams(); };
  tips([['draft', 'Each roster has a style and a starting <span class="y">relic</span>. Relics are permanent team-wide buffs. Don\'t like these three? Reroll for free.', '.px']]);
}

/* ---------- clubhouse ---------- */
let sel = null;
let lineMode = 'order';
let psel = null;
function moraleHTML() {
  const club = run.lineup.concat(run.pitchers), tm = E.teamMorale(club);
  const m = E.MOODS.find(x => tm >= x.min);
  const note = tm >= 70 ? 'Hot clubhouse: +1 CLUTCH every game.' : tm <= 30 ? 'Toxic clubhouse: -1 CLUTCH every game.' : '70+ earns an extra CLUTCH. 30 or below costs one.';
  return `<div class="px" id="moralebox"><div class="row"><h3 class="sp">CLUBHOUSE MOOD</h3><span class="mood ${m.cls}">${m.name}</span><span class="gold">${tm}</span></div>
    <div class="bar mbar" style="margin:6px 0"><i style="width:${tm}%"></i></div>
    <p class="hint">${note} Wins, big hits and strikeouts lift players. Losses, slumps, bunting your sluggers and yanking a pitcher early drag them down. LOCKED IN hitters bank an Inspiration die (d4, FIRED UP: d6). FRUSTRATED and SLUMPING players take -1 or -2.</p></div>`;
}
function stopHTML() {
  const mapBtn = run.map ? `<button class="btn sm" id="mapbtn">SEASON MAP</button>` : '';
  if (!E.stopPending(run)) return run.map ? `<div class="row" style="justify-content:flex-end">${mapBtn}</div>` : '';
  const st = run.map[run.stage].stops;
  return `<div class="px hl" id="stopbox"><div class="row"><h3 class="sp y">OFF DAY: PICK ONE</h3>${mapBtn}</div>
    <div class="grid2">${st.map(k => `<button class="btn gold" data-stop="${k}">${E.STOPS[k].name}<small>${E.STOPS[k].desc}</small></button>`).join('')}</div></div>`;
}
async function takeStopUI(id) {
  const r = E.takeStop(run, id); if (!r) return;
  run.stopsVisited = Array.from(new Set((run.stopsVisited || []).concat(id)));
  snd('buy'); saveRun();
  if (r.event) return screenEvent();
  if (r.dealer) {
    await new Promise(res => { const m = modal(`<h2>TRICK DEALER</h2><p class="dim">Pick one. You can carry ${E.TRICK_MAX}.</p>${r.dealer.map((k, i) => `<button class="btn" data-dl="${i}">${itemBadge(E.TRICKS[k].tier)}${E.TRICKS[k].name}<small>${E.TRICKS[k].desc}</small></button>`).join('')}<button class="btn warn" id="x">NO THANKS</button>`, mm => {
      $$('[data-dl]', mm).forEach(b => b.onclick = () => { if (!E.takeDealer(run, +b.dataset.dl)) { snd('bad'); return; } snd('buy'); closeModal(mm); res(); });
      $('#x', mm).onclick = () => { run.dealer = null; closeModal(mm); res(); };
    }); });
  } else if (r.bets) {
    await new Promise(res => { modal(`<h2>THE BOOKIE</h2><p class="dim">One bet on your next game. You can't go below $0.</p>${r.bets.map((k, i) => `<button class="btn" data-bt="${i}">${E.BETS[k].name}<small>${E.BETS[k].desc}</small></button>`).join('')}<button class="btn warn" id="x">WALK AWAY</button>`, mm => {
      $$('[data-bt]', mm).forEach(b => b.onclick = () => { E.placeBet(run, +b.dataset.bt); snd('buy'); closeModal(mm); res(); });
      $('#x', mm).onclick = () => { run.bets = null; closeModal(mm); res(); };
    }); });
  } else if (r.text) {
    await new Promise(res => modal(`<h2>${E.STOPS[id].name}</h2><p style="font-size:20px;line-height:1.4">${r.text}</p><button class="btn go" id="x">BACK TO THE CLUBHOUSE</button>`, mm => { $('#x', mm).onclick = () => { closeModal(mm); res(); }; }));
  }
  achRoster(); saveRun(); refreshClub();
}
function showMap() {
  const M = run.map, endless = run.mode === 'gauntlet';
  const from = endless ? Math.max(0, run.stage - 2) : 0, to = endless ? Math.min(M.length, run.stage + 8) : M.length;
  const rows = [];
  for (let st = from; st < to; st++) {
    const done = st < run.stage, cur = st === run.stage, h = run.history.find(x => x.stage === st);
    const label = endless ? 'GAUNTLET ' + (st + 1) : E.stageLabel(run, st);
    const boss = endless ? st % 5 === 4 : st >= 8;
    const stops = M[st].stops.map(k => `<span class="stopchip ${done || (cur && run.stopTaken === st) ? (run.lastStop === k && cur ? 't' : 'lockd') : ''}">${E.STOPS[k].name}</span>`).join('');
    rows.push(`<div class="mrow ${cur ? 'cur' : ''} ${done ? 'done' : ''}">${stops ? `<div class="mstops">${stops}</div>` : ''}<div class="row"><span class="sp">${label}${boss ? ' <span class="r">BOSS</span>' : ''}${M[st].elite ? ' <span class="y">ELITE?</span>' : ''}</span>${h ? `<span class="${h.won ? 'g' : 'r'}">${h.won ? 'W' : 'L'} ${h.us}-${h.them}${h.elite ? ' ELITE' : ''}</span>` : cur ? '<span class="y">NEXT</span>' : ''}</div></div>`);
  }
  const m = modal(`<h2>SEASON MAP</h2><p class="dim" style="font-size:18px">Before each game: pick one off-day stop. <span class="y">ELITE?</span> games can be played as an Elite: tougher, but +$5, an extra relic and XP.</p><div class="map">${rows.join('')}</div><button class="btn go" id="x">CLOSE</button>`);
  $('#x', m).onclick = () => { snd('click'); closeModal(m); };
  const c = m.querySelector('.mrow.cur'); if (c) c.scrollIntoView({ block: 'center' });
}
function tricksHTML() {
  const T = run.tricks || [];
  return `<div class="sec" id="trickhead"><h2>DICE TRICKS ${T.length}/${E.TRICK_MAX}</h2><span class="dim" style="font-size:18px">ONE USE EACH, DURING A GAME</span></div>
    <div class="px">${T.length ? T.map(k => `<div style="margin-bottom:6px">${itemBadge(E.TRICKS[k].tier)}<span class="chip t">${E.TRICKS[k].name}</span><span class="dim" style="font-size:18px"> ${E.TRICKS[k].side === 'bat' ? 'AT BAT' : 'ON THE MOUND'}: ${E.TRICKS[k].desc}</span></div>`).join('') : '<span class="dim">None yet. Buy them in the shop or visit the Trick Dealer.</span>'}</div>`;
}
function levelHTML() {
  const club = E.clubOf(run).filter(p => (p.ap || 0) + (p.dp || 0) > 0);
  if (!club.length) return '';
  return `<div class="px hl" id="lvlbox"><div class="row"><h3 class="sp y">LEVEL UP!</h3><button class="btn sm gold" id="lvlauto">AUTO</button></div>
    <p class="hint">Tap a player to spend points: +1 to a score, or a bigger die.</p>
    <div style="display:flex;flex-direction:column;gap:5px">${club.map(p => playerRow(p, 'LV' + p.lvl, { attr: `data-lv="${p.id}"` })).join('')}</div></div>`;
}
function spendModal(p) {
  const render = m => {
    const bat = p.kind === 'bat';
    const stats = bat ? [['con', 'CON', 'swing'], ['pow', 'POW', 'damage'], ['eye', 'EYE', 'walks'], ['spd', 'SPD', 'steals, legs'], ['def', 'DEF', 'glove']] : [['stf', 'STF', 'stuff'], ['ctl', 'CTL', 'control'], ['sta', 'STA', '+2 stamina']];
    const dice = bat ? [['pd', 'POWER DIE'], ['sd', 'SPEED DIE']] : [['md', 'MOVEMENT DIE']];
    const mod = r => E.modOf(r);
    m.querySelector('.box').innerHTML = `<h2>${p.name}</h2>${playerRow(p, 'LV' + p.lvl)}
      ${p.ap ? `<h3>ABILITY POINTS: ${p.ap}</h3><div class="grid2">${stats.map(([k, n, w]) => k === 'sta' ? `<button class="btn" data-sp="sta">STA ${p.sta} &rarr; ${p.sta + 2}<small>${w}</small></button>` : `<button class="btn" data-sp="${k}" ${SC(p[k]) >= 20 ? 'disabled' : ''}>${n} ${SC(p[k])} &rarr; ${Math.min(20, SC(p[k]) + 1)}<small>${w}: ${sgn(mod(p[k]))}${mod(p[k] + 10) !== mod(p[k]) ? ` &rarr; <span class="g">${sgn(mod(p[k] + 10))}</span>` : ''}</small></button>`).join('')}</div>` : ''}
      ${p.dp ? `<h3>DIE UPGRADES: ${p.dp}</h3><div class="grid2">${dice.map(([k, n]) => `<button class="btn gold" data-sp="${k}" ${p[k] >= E.DIE_MAX ? 'disabled' : ''}>${n}<small>${dn(p[k])} &rarr; ${dn(p[k] + 1)}</small></button>`).join('')}</div>` : ''}
      <button class="btn go" id="x">DONE</button>`;
    $$('[data-sp]', m).forEach(b => b.onclick = () => { if (E.spendPoint(p, b.dataset.sp)) { snd('buy'); saveRun(); if (['pd', 'sd', 'md'].includes(b.dataset.sp)) unlock('die_up'); achRoster(); } else snd('bad'); if (!((p.ap || 0) + (p.dp || 0))) { closeModal(m); refreshClub(); return; } render(m); });
    $('#x', m).onclick = () => { snd('click'); closeModal(m); refreshClub(); };
  };
  modal('', render);
}
function refreshClub() { const y = $('.screen').scrollTop; screenClub(); $('.screen').scrollTop = y; }
function teamRating() {
  return { bat: Math.round(run.lineup.reduce((a, p) => a + E.ovr(p), 0) / 9), sp: E.ovr(run.pitchers[0]) };
}
function screenClub() {
  if (run.event) return screenEvent();
  if (run._bak !== run.stage) { run._bak = run.stage; backupRun(); }
  saveRun(true);
  const opp = E.oppFor(run);
  const modeChips = (run.mode === 'gauntlet' ? '<span class="chip m">GAUNTLET</span>' : run.mode === 'seeded' ? `<span class="chip m">CODE: ${(run.code || '').toUpperCase()}</span>` + (run.dmods || []).map(k => `<span class="chip m">${E.DAILY_MODS[k].name}</span>`).join('') : run.mode === 'daily' ? '<span class="chip m">DAILY</span>' + (run.dmods || []).map(k => `<span class="chip m">${E.DAILY_MODS[k].name}</span>`).join('') : run.pressure ? `<span class="chip m">PRESSURE ${run.pressure}</span>` : '');
  const my = teamRating();
  const theirBat = Math.round(opp.lineup.reduce((a, p) => a + E.ovr(p), 0) / 9), theirSp = E.ovr(opp.pitchers[0]);
  const cmp = (a, b) => `<span class="${a > b ? 'g' : a < b ? 'r' : ''}">${a}</span> <span class="dim">vs</span> ${b}`;
  const rewards = run.rewards ? `<div class="sec"><h2>VICTORY! PICK ONE FREE</h2></div><div class="cards" id="rewards">${run.rewards.map((r, i) => itemCard(r, i, 'rw', true)).join('')}</div>` : '';
  mount(`<div class="screen">
    <div class="top"><h2 class="sp">${E.TEAMS[run.team].nick.toUpperCase()}</h2>${strikesHTML()}<span class="gold">$${run.gold}</span><button class="btn sm" id="set">MENU</button></div>
    <div class="px hl" id="oppcard">
      ${modeChips || run.mgr || run.wager ? `<div>${modeChips}${run.mgr ? `<span class="chip t">${E.MANAGERS[run.mgr].name}</span>` : ''}${run.wager ? `<span class="chip q">BET: ${E.BETS[run.wager].name}</span>` : ''}</div>` : ''}
      <div class="row"><h3 class="sp">${opp.label}${run.stage < 8 || run.mode === 'gauntlet' ? ' &middot; ' + opp.where : ''}</h3><span class="dim">${run.wins}W ${run.losses}L</span></div>
      <div class="row" style="margin:6px 0"><div class="sp"><div class="y" style="font-size:23px">${opp.name}</div></div><span style="width:22px;height:22px;background:${opp.colors[0]};border:3px solid ${opp.colors[1]};display:block"></span></div>
      <div class="stats" style="font-size:19px;margin-bottom:6px"><span>BATS ${cmp(my.bat, theirBat)}</span><span>ARM ${cmp(my.sp, theirSp)}</span></div>
      <div>${opp.quirks.map(q => `<span class="chip q">${E.QUIRKS[q].name}</span>`).join('') || '<span class="dim">No special tricks.</span>'}</div>
      <div class="dim" style="font-size:18px">${opp.quirks.map(q => E.QUIRKS[q].desc).join(' ')}</div>
      ${opp.bossLv >= 3 ? bossPanel(opp.bossId, opp.pitchers[0], opp.bossLv) : skillChip(opp)}
    </div>
    ${stopHTML()}
    ${rewards}
    ${tradeDeskHTML(opp)}
    <div class="sec" id="shophead"><h2>SHOP</h2><button class="btn sm" id="reroll">REROLL $${2 + run.rerolls}</button></div>
    <div class="cards">${run.shop.map((r, i) => itemCard(r, i, 'shop', false)).join('')}</div>
    <div class="sec" id="playhead"><h2>PLAYBOOK</h2><span class="dim" style="font-size:18px">BUY NEW SIGNS IN THE SHOP</span></div>
    <div class="px"><span class="chip t">STEAL</span>${Object.keys(E.PLAYS).map(k => { const have = E.hasPlay(run, k); return `<span class="chip ${have ? 't' : 'lockd'}">${have ? '' : 'LOCKED '}${E.PLAYS[k].name}</span>`; }).join('')}</div>
    ${tricksHTML()}
    <div class="sec" id="relichead"><h2>RELICS ${run.relics.length}/${E.relicSlots(run)}</h2><span class="dim" style="font-size:18px">${E.relicSlots(run) < 5 ? '+1 SLOT EVERY 3 WINS' : 'MAX SLOTS'}</span></div>
    <div class="px">${run.relics.map(id => `<div style="margin-bottom:6px">${itemBadge(E.RELICS[id].tier)}<span class="chip">${E.RELICS[id].name}</span><span class="dim" style="font-size:18px"> ${E.RELICS[id].desc}</span></div>`).join('')}</div>
    ${moraleHTML()}
    ${levelHTML()}
    <button class="btn gold auto" id="auto">AUTO LINEUP<small>best order, positions and pitching roles</small></button>
    <div class="sec" id="lineuphead"><h2>LINEUP</h2><div class="seg"><button class="${lineMode === 'order' ? 'on' : ''}" data-lm="order">ORDER</button><button class="${lineMode === 'pos' ? 'on' : ''}" data-lm="pos">POSITIONS</button></div></div>
    <p class="hint">${lineMode === 'order' ? 'Tap two hitters to swap their spots in the batting order. Dropping a top-4 bat to 6th or lower hurts his morale.' : 'Tap two hitters to swap where they play in the field. Out of position (orange) costs DEF: a lot at C and SS.'}</p>
    <div style="display:flex;flex-direction:column;gap:5px">${run.lineup.map((p, i) => playerRow(p, posLabel(p, i), { cls: sel === i ? 'sel' : '', attr: `data-ln="${i}"` })).join('')}</div>
    <div class="sec" id="benchhead"><h2>BENCH ${(run.bench || []).length}/${E.BENCH_MAX}</h2><span class="dim" style="font-size:18px">TAP ONE TO START HIM</span></div>
    <p class="hint">Bench bats pinch-hit in big spots. Lefty vs righty gives the hitter +1, so carry one of each. Sign more in the shop.</p>
    <div style="display:flex;flex-direction:column;gap:5px">${(run.bench || []).map((p, i) => playerRow(p, 'BN', { attr: `data-bn="${i}"` })).join('') || '<p class="dim">Nobody on the bench.</p>'}</div>
    <div class="sec" id="pithead"><h2>PITCHERS</h2><span class="dim" style="font-size:18px">TAP TWO TO SWAP ROLES</span></div>
    <p class="hint">SP starts and goes deepest. RP comes in first when he tires. CL closes it out. A starter sent to the bullpen sulks a little.</p>
    <div style="display:flex;flex-direction:column;gap:5px">${run.pitchers.map((p, i) => playerRow(p, ROLE[i], { cls: psel === i ? 'sel' : '', attr: `data-pp="${i}"` })).join('')}</div>
    <div class="sticky">${E.stopPending(run) ? `<button class="btn warn" style="width:100%" id="gostop">PICK YOUR OFF DAY FIRST</button>` : run.map && run.map[run.stage] && run.map[run.stage].elite ? `<div class="grid2"><button class="btn go" id="play">PLAY BALL<small>${opp.label}</small></button><button class="btn gold" id="elite">ELITE GAME<small>tougher, +$5, extra relic</small></button></div>` : `<button class="btn go" style="width:100%" id="play">PLAY BALL: ${opp.label}</button>`}</div>
  </div>`);
  $('#set').onclick = () => { snd('click'); showSettings(); };
  achRoster();
  $('#reroll').onclick = () => { if (E.rerollShop(run)) { snd('buy'); saveRun(); screenClub(); } else snd('bad'); };
  $$('[data-rw]').forEach(b => b.onclick = () => claim(+b.dataset.rw));
  $$('[data-shop]').forEach(b => b.onclick = () => buy(+b.dataset.shop));
  $$('[data-hold]').forEach(b => b.onclick = () => { if (E.toggleHold(run, +b.dataset.hold)) { snd('click'); if (run.shop[+b.dataset.hold].held) unlock('hold'); saveRun(); refreshClub(); } else { snd('bad'); modal(`<h2>HOLDS FULL</h2><p>You can hold ${E.HOLD_MAX} items. Release one first.</p><button class="btn go" id="x">OK</button>`, m => { $('#x', m).onclick = () => closeModal(m); }); } });
  $$('[data-ln]').forEach(b => b.onclick = () => {
    const i = +b.dataset.ln; snd('click');
    if (sel == null) sel = i; else { if (sel !== i) { if (lineMode === 'order') E.swapOrder(run, sel, i); else E.swapPositions(run, sel, i); saveRun(); } sel = null; }
    const y = $('.screen').scrollTop; screenClub(); $('.screen').scrollTop = y;
  });
  $$('[data-bn]').forEach(b => b.onclick = () => {
    const bi = +b.dataset.bn, bp = run.bench[bi]; snd('click');
    const m = modal(`<h2>START ${bp.name.toUpperCase()}</h2><p class="dim">Who sits?</p><div style="display:flex;flex-direction:column;gap:5px">${run.lineup.map((q, i) => playerRow(q, posLabel(q, i), { attr: `data-sw="${i}"` })).join('')}</div><button class="btn warn" id="x">CANCEL</button>`);
    $$('[data-sw]', m).forEach(x => x.onclick = () => { E.swapBench(run, bi, +x.dataset.sw); snd('buy'); closeModal(m); saveRun(); const y = $('.screen').scrollTop; screenClub(); $('.screen').scrollTop = y; });
    $('#x', m).onclick = () => { snd('click'); closeModal(m); };
  });
  const pl = $('#play'); if (pl) pl.onclick = () => { snd('click'); run.eliteAt = null; startGame(); };
  const el = $('#elite'); if (el) el.onclick = () => { snd('click'); run.eliteAt = run.stage; startGame(); };
  const gs = $('#gostop'); if (gs) gs.onclick = () => { snd('bad'); $('#stopbox').scrollIntoView({ block: 'center' }); };
  $$('[data-stop]').forEach(b => b.onclick = () => takeStopUI(b.dataset.stop));
  const mp = $('#mapbtn'); if (mp) mp.onclick = () => { snd('click'); showMap(); };
  $$('[data-lv]').forEach(b => b.onclick = () => { snd('click'); const p = E.clubOf(run).find(x => x.id === b.dataset.lv); if (p) spendModal(p); });
  const la = $('#lvlauto'); if (la) la.onclick = () => { snd('buy'); E.clubOf(run).forEach(E.autoSpend); saveRun(); refreshClub(); };
  $('#auto').onclick = () => {
    snd('buy');
    const snap = JSON.parse(JSON.stringify({ lineup: run.lineup, pitchers: run.pitchers }));
    const r = E.autoLineup(run); sel = null; psel = null; saveRun();
    const y = $('.screen').scrollTop; screenClub(); $('.screen').scrollTop = y;
    const changes = r.moved + r.posChanged + r.pitChanged;
    const m = modal(`<h2>AUTO LINEUP</h2>
      <p style="font-size:19px;line-height:1.4">${changes ? `Batting order: <span class="y">${r.moved}</span> moved. Field: <span class="y">${r.posChanged}</span> new positions (team DEF ${r.def}). Pitching: <span class="y">${r.pitChanged}</span> role changes.` : 'Your lineup was already optimal. Nothing changed.'}</p>
      ${r.demoted.length ? `<p class="r" style="font-size:18px">Not happy about dropping in the order: ${r.demoted.join(', ')}.</p>` : ''}
      <div class="grid2"><button class="btn" id="undo">UNDO</button><button class="btn go" id="x">LOOKS GOOD</button></div>`);
    $('#x', m).onclick = () => { snd('click'); closeModal(m); };
    $('#undo', m).onclick = () => { snd('click'); run.lineup = snap.lineup; run.pitchers = snap.pitchers; saveRun(); closeModal(m); const yy = $('.screen').scrollTop; screenClub(); $('.screen').scrollTop = yy; };
  };
  $$('[data-pp]').forEach(b => b.onclick = () => {
    const i = +b.dataset.pp; snd('click');
    if (psel == null) psel = i; else { if (psel !== i) { E.swapPitchers(run, psel, i); saveRun(); } psel = null; }
    const y = $('.screen').scrollTop; screenClub(); $('.screen').scrollTop = y;
  });
  $$('[data-lm]').forEach(b => b.onclick = () => { lineMode = b.dataset.lm; sel = null; snd('click'); const y = $('.screen').scrollTop; screenClub(); $('.screen').scrollTop = y; });
  $$('[data-tyes]').forEach(b => b.onclick = () => { if (E.acceptOffer(run, +b.dataset.tyes)) { snd('buy'); collectRoster(); saveRun(); const y = $('.screen').scrollTop; screenClub(); $('.screen').scrollTop = y; } });
  $$('[data-tno]').forEach(b => b.onclick = () => { run.trades[+b.dataset.tno].done = true; snd('click'); saveRun(); const y = $('.screen').scrollTop; screenClub(); $('.screen').scrollTop = y; });
  const pb = $('#poach'); if (pb) pb.onclick = () => { snd('click'); poachFlow(); };
  const T = [];
  if ($('#lvlbox')) T.push(['levelup', 'Your players <span class="y">leveled up</span>. Each point is +1 to a score, or every 3rd level a bigger die. <span class="y">AUTO</span> spends them for you.', '#lvlbox']);
  if (run.rewards) T.push(['reward', 'You won, so you get a <span class="y">free pick</span>. Players replace someone on your roster. Training boosts one guy for good.', '#rewards']);
  if (run.mode === 'trade') T.push(['trade', 'Trade Desk: GMs call with offers after every game. You can also poach a player from your <span class="y">next opponent</span>. You get better and they get worse.', '#tradehead']);
  T.push(['playbook', 'You can always steal. Everything else in your <span class="y">PLAYBOOK</span> (bunts, take, nibble, walks, infield in) shows up in the shop as cards. Relic slots grow too: one more every 3 wins.', '#playhead']);
  T.push(['morale', 'Players have <span class="y">morale</span>. Fired-up players hit and pitch better, slumping ones worse. Win games, give pep talks, and don\'t demote your stars.', '#moralebox']);
  T.push(['club_opp', 'Scouting report on your next opponent. <span class="g">Green</span> means you have the edge. <span class="r">Red chips</span> are their tricks. Plan around them.', '#oppcard']);
  T.push(['club_shop', 'Gold buys <span class="y">relics</span>, <span class="y">free agents</span> and <span class="y">training</span>. You earn more every game, more for wins. Reroll if nothing fits. Can\'t afford something? <span class="y">HOLD</span> it: it stays in the shop, but costs $1 more every game you wait.', '#shophead']);
  T.push(['club_lineup', 'Your lineup. Tap two players to swap them. Top of the order bats most, so stack your best hitters up there.', '#lineuphead']);
  T.push(['club_play', 'When you\'re set, play ball. Your progress saves after every at-bat.', '#play']);
  tips(T);
}
function skillChip(opp) {
  const B = E.BOSSES[opp.bossId]; if (!B) return '';
  const lv = opp.bossLv || 1, why = opp.rival ? 'RIVALRY GAME' : lv === 2 ? 'ELITE' : 'REGULAR SEASON';
  return `<div class="skill"><span class="bosstag sm">SKILL LV ${lv}</span> <span class="y">${B.name}</span> <span class="dim">${why}</span><div class="dim" style="font-size:18px">${E.bossRules(opp.bossId, lv).join(' ')} Grows every playoff round.</div></div>`;
}
function bossPanel(id, ace, lv) {
  const B = E.BOSSES[id]; lv = lv || 6;
  return `<div class="boss" id="bosspanel"><div class="row"><span class="bosstag">BOSS LV ${lv}</span><h2 class="sp">${B.name}</h2></div>
    <p class="bossline">${B.tag}</p>
    ${ace ? `<div class="row" style="margin:6px 0"><img class="pt" src="${portrait(ace, '#1a1c2c')}" alt=""><div class="sp"><div class="bossace">${tierBadge(ace)}${ace.name}</div><div class="stats"><span>STF <b>${SC(ace.stf)}</b></span><span>CTL <b>${SC(ace.ctl)}</b></span><span>STA <b>${ace.sta}</b></span><span class="c">MOVE ${dn(ace.md)}</span></div></div></div>` : ''}
    <ul class="rules">${E.bossRules(id, lv).map(r => `<li>${r}</li>`).join('')}</ul></div>`;
}
function itemCard(it, i, kind, free) {
  const attr = kind === 'rw' ? `data-rw="${i}"` : `data-shop="${i}"`;
  const price = free ? '<span class="g">FREE</span>' : `<span class="price">$${it.price}</span>`;
  const afford = free || run.gold >= it.price;
  let body = '';
  if (it.t === 'relic') { const r = E.RELICS[it.id]; body = `<div class="nm ${r.curse ? 'r' : 'y'}">${itemBadge(r.tier)}${r.name}</div><div class="d">${r.desc}</div>`; }
  else if (it.t === 'train') { const t = E.TRAINING[it.id]; body = `<div class="nm c">${t.name}</div><div class="d">${t.desc}</div>`; }
  else if (it.t === 'gold') { body = `<div class="nm y">CASH $${it.amt}</div><div class="d">Pocket the money.</div>`; }
  else if (it.t === 'trick') { const t = E.TRICKS[it.id]; body = `<div class="nm g">${itemBadge(t.tier)}${t.name}</div><div class="kind">DICE TRICK &middot; ${t.side === 'bat' ? 'AT BAT' : 'ON THE MOUND'}</div><div class="d">${t.desc}</div>`; }
  else if (it.t === 'play') { const pl = E.PLAYS[it.id]; body = `<div class="nm g">${pl.name}</div><div class="kind">PLAYBOOK CARD</div><div class="d">${pl.desc}</div>`; }
  else { const p = it.p; body = `<div class="row" style="gap:6px"><img class="pt" src="${portrait(p)}" alt=""><div class="info" style="min-width:0"><div class="nm">${p.name}</div><div class="kind">${tierBadge(p)}${p.kind === 'bat' ? (p.pos || '') + ' HITTER' : p.kind.toUpperCase()} <span class="y">${E.ovr(p)}</span></div></div></div>${statsHTML(p)}<div>${traitChip(p)}</div>`; }
  const tcls = it.p ? 'tier-' + tierOf(it.p) : it.t === 'relic' ? 'tier-' + E.RELICS[it.id].tier : it.t === 'trick' ? 'tier-' + E.TRICKS[it.id].tier : '';
  const hold = kind === 'shop' && !it.sold ? `<button class="btn sm hold ${it.held ? 'on' : ''}" data-hold="${i}">${it.held ? 'HELD' : 'HOLD'}<small>${it.held ? (it.heldFor ? 'held ' + it.heldFor + ' game' + (it.heldFor > 1 ? 's' : '') + ', ' : '') + '+$1 a game' : 'save for later'}</small></button>` : '';
  return `<div class="card ${tcls} ${free ? 'pick' : ''} ${it.sold ? 'sold' : ''} ${it.held ? 'held' : ''}"><div style="flex:1;display:flex;flex-direction:column;gap:5px">${body}</div><button class="btn sm ${afford ? (free ? 'gold' : '') : ''}" ${afford ? '' : 'disabled'} ${attr}>${free ? 'TAKE IT' : (it.sold ? 'SOLD' : 'BUY ' + price)}</button>${hold}</div>`;
}
async function placeItem(it) {
  // returns true if applied
  if (it.t === 'relic') {
    let rep = null;
    if (run.relics.length >= E.relicSlots(run)) { rep = await chooseRelic(it.id); if (rep == null) return false; }
    E.addRelic(run, it.id, rep); return true;
  }
  if (it.t === 'gold') { run.gold += it.amt; return true; }
  if (it.t === 'trick') { if (E.addTrick(run, it.id)) return true; snd('bad'); modal(`<h2>POCKETS FULL</h2><p>You can carry ${E.TRICK_MAX} dice tricks. Use one first.</p><button class="btn go" id="x">OK</button>`, m => { $('#x', m).onclick = () => closeModal(m); }); return false; }
  if (it.t === 'play') { if (!run.plays) return true; if (!run.plays.includes(it.id)) run.plays.push(it.id); return true; }
  if (it.t === 'bat' || it.t === 'pit') {
    const slot = await chooseSlot({ player: it.p }); if (slot == null) return false;
    E.placePlayer(run, it.p, slot); collect(it.p); return true;
  }
  if (it.t === 'train') {
    const slot = await chooseSlot({ train: it.id }); if (slot == null) return false;
    const ok = E.applyTraining(run, it.id, slot);
    if (ok && E.TRAINING[it.id].die) unlock('die_up');
    if (!ok) { snd('bad'); modal(`<h2>CAN'T DO IT</h2><p>${E.playerAt(run, slot).name} is already maxed out there. Pick someone else.</p><button class="btn go" id="x">OK</button>`, m => { $('#x', m).onclick = () => closeModal(m); }); }
    return ok;
  }
  return false;
}
async function buy(i) {
  const it = run.shop[i]; if (!it || it.sold) return;
  if (run.gold < it.price) { snd('bad'); return; }
  if (await placeItem(it)) { run.gold -= it.price; it.sold = true; snd('buy'); if (it.p) unlock('sign'); if ((it.heldFor || 0) >= 3) unlock('layaway3'); saveRun(); const y = $('.screen').scrollTop; screenClub(); $('.screen').scrollTop = y; }
}
async function claim(i) {
  const it = run.rewards[i]; if (!it) return;
  if (await placeItem(it)) { run.rewards = null; snd('buy'); saveRun(); screenClub(); }
}
function chooseSlot(o) {
  return new Promise(res => {
    const p = o.player, tr = o.train ? E.TRAINING[o.train] : null;
    const kind = p ? (p.kind === 'bat' ? 'bat' : 'pit') : tr.kind;
    const bn = run.bench || [], open = p && bn.length < E.BENCH_MAX ? [12 + bn.length] : [];
    const slots = kind === 'bat' ? [0, 1, 2, 3, 4, 5, 6, 7, 8].concat(bn.map((_, i) => 12 + i), open) : kind === 'any' ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].concat(bn.map((_, i) => 12 + i)) : [9, 10, 11];
    const head = p ? `<h3>REPLACE WHO?</h3>${playerRow(p, 'NEW', { cls: 'sel' })}` : `<h3>${tr.name.toUpperCase()}: WHO TRAINS?</h3><p class="dim">${tr.desc}</p>`;
    const m = modal(`<h2>${p ? 'SIGN' : 'TRAIN'}</h2>${head}<div style="display:flex;flex-direction:column;gap:5px">${slots.map(s => { const q = E.playerAt(run, s); if (!q) return `<button class="btn" data-s="${s}">EMPTY BENCH SPOT<small>add him to the bench</small></button>`; return playerRow(q, s < 9 ? posLabel(q, s) : s < 12 ? ROLE[s - 9] : 'BN', { attr: `data-s="${s}"` }); }).join('')}</div><button class="btn warn" id="x">CANCEL</button>`);
    $$('[data-s]', m).forEach(b => b.onclick = () => { closeModal(m); res(+b.dataset.s); });
    $('#x', m).onclick = () => { snd('click'); closeModal(m); res(null); };
  });
}
function chooseRelic(newId) {
  return new Promise(res => {
    const m = modal(`<h2>RELICS FULL</h2><p class="dim">Swap out one for <span class="y">${E.RELICS[newId].name}</span>:</p>${run.relics.map((id, i) => `<button class="btn" data-r="${i}">${E.RELICS[id].name}<small>${E.RELICS[id].desc}</small></button>`).join('')}<button class="btn warn" id="x">CANCEL</button>`);
    $$('[data-r]', m).forEach(b => b.onclick = () => { closeModal(m); res(+b.dataset.r); });
    $('#x', m).onclick = () => { closeModal(m); res(null); };
  });
}

/* ---------- game ---------- */
function resume() { if (run.G) screenGame(); else if (run.done) screenEnd(); else screenClub(); }
function startGame() {
  run.G = E.newGame(run); saveRun(); screenGame();
}
function boardHTML(G) {
  const n = Math.max(G.len, G.inn);
  const cols = []; for (let i = Math.max(1, n - 8); i <= Math.max(n, 6); i++) cols.push(i);
  const row = (side, name) => `<tr><td>${name}</td>${cols.map(i => { const v = G.line[side][i - 1]; const cur = G.inn === i && ((G.half === 'top') === (side === 'opp')) && !G.over; return `<td class="${cur ? 'cur' : ''}">${v == null ? '' : v}</td>`; }).join('')}<td class="tot">${G.score[side]}</td></tr>`;
  return `<table><tr class="dim"><th></th>${cols.map(i => `<th>${i}</th>`).join('')}<th class="tot">R</th></tr>${row('opp', G.oppAbbr || 'OPP')}${row('us', G.usAbbr || 'YOU')}</table>`;
}
function screenGame() {
  const G = run.G; lastRoll = null;
  mount(`<div class="screen game" id="gs">
    <div class="top"><h3 class="sp gtitle">${G.oppLabel}: ${G.oppName}</h3>${strikesHTML()}<button class="btn sm" id="set">MENU</button></div>
    <div class="board" id="board"></div>
    <div class="fieldbox" id="fb"><div class="fieldwrap" id="fw"><canvas id="field" width="160" height="100"></canvas><div class="hud"><span id="hud-inn"></span><span class="outs" id="hud-outs"></span></div><div id="banner"></div></div></div>
    <div class="match"><div class="px" id="m-bat"></div><div class="px" id="m-pit"></div></div>
    <div class="log" id="log"></div>
    <div id="panel"></div>
  </div>`);
  fitField();
  $('#set').onclick = () => { snd('click'); showSettings(true); };
  Field.mount(); Field.setColors(G.oppColors, G.usColors);
  updateBoard(G); Field.setState(G);
  const intro = (G.bossLv || 0) >= 3 && !G.bossIntro ? new Promise(res => {
    G.bossIntro = true; saveRun();
    snd('hr');
    const m = modal(`<div class="center"><span class="bosstag">BOSS</span></div><div class="center big">${E.BOSSES[G.bossId].name}</div>
      <p class="center" style="font-size:20px">The ${G.oppName} ${E.BOSSES[G.bossId].tag.toLowerCase().replace(/^they /, '')}</p>
      ${bossPanel(G.bossId, G.t.opp.pitchers[0], G.bossLv)}
      ${G.bossId === 'signs' ? '<p class="dim" style="font-size:18px">Mix up your calls. Watch the red READ tags on every button.</p>' : ''}
      <button class="btn go" id="x">PLAY BALL</button>`, mm => { $('#x', mm).onclick = () => { snd('click'); closeModal(mm); res(); }; });
  }) : Promise.resolve();
  intro.then(() => tips([['game_field', 'The sim plays itself. In the <span class="y">TOP</span> of each inning they bat. In the <span class="y">BOTTOM</span> you bat. Every game picks up in the 7th, scoreless: three innings to win it. Under the field: who\'s up, who\'s pitching, and the pitcher\'s <span class="g">gas</span> bar.', '#fw']])).then(() => loop());
}
/* the field takes whatever height is left so the whole game screen fits without scrolling */
let fieldRO = null;
function fitField() {
  const fb = $('#fb'), fw = $('#fw'); if (!fb || !fw) return;
  const size = () => { const r = fb.getBoundingClientRect(); const w = Math.max(120, Math.min(r.width, r.height * 1.6)); fw.style.width = w + 'px'; fw.style.height = (w / 1.6) + 'px'; };
  size();
  if (fieldRO) fieldRO.disconnect();
  if (window.ResizeObserver) { fieldRO = new ResizeObserver(size); fieldRO.observe(fb); } else window.addEventListener('resize', size);
}
function updateBoard(G) {
  $('#board').innerHTML = boardHTML(G);
  $('#hud-inn').textContent = (G.half === 'top' ? 'TOP ' : 'BOT ') + G.inn;
  $('#hud-outs').innerHTML = [0, 1, 2].map(i => `<i class="${i < G.outs ? 'o' : ''}"></i>`).join('');
}
function updateMatch(G, pa) {
  const gasMax = Math.max(1, pa.pitcher.sta + (pa.pitcher.trait === 'workhorse' ? 4 : 0));
  const gasPct = Math.max(0, Math.min(100, Math.round(100 * pa.gas / gasMax)));
  const bat = pa.batter, pit = pa.pitcher;
  const bs = bat.con !== undefined ? `<div class="stats"><span>C <b>${SC(bat.con)}</b></span><span>P <b>${SC(bat.pow)}</b></span><span>E <b>${SC(bat.eye)}</b></span><span class="c">${dn(bat.pd)}</span></div>` : '';
  const bm = pa.side === 'us' ? moodChip(bat) : '';
  $('#m-bat').innerHTML = `<div class="lbl">AT BAT${bm}</div><div class="nm ${pa.side === 'us' ? 'g' : ''}">${bat.tier ? tierBadge(bat) : ''}${bat.name} <span class="hand">${E.handOf(bat)}H</span></div>${bs}`;
  const pm = pa.side === 'opp' ? moodChip(pit) : '';
  $('#m-pit').innerHTML = `<div class="lbl">PITCHING${pm}</div><div class="nm ${pa.side === 'opp' ? 'g' : ''}">${pit.tier ? tierBadge(pit) : ''}${pit.name} <span class="hand">${E.handOf(pit)}H</span></div><div class="stats"><span>STF <b>${SC(pit.stf)}</b></span><span>CTL <b>${SC(pit.ctl)}</b></span><span class="c">${dn(pit.md)}</span></div><div class="gas ${pa.gas <= 0 ? 'low' : ''}"><i style="width:${gasPct}%"></i></div>`;
}
function setLog(t) { const l = $('#log'); if (l) l.textContent = t || ''; }
function situation(G) {
  const names = ['1st', '2nd', '3rd'];
  const on = G.bases.map((r, i) => (r ? names[i] : null)).filter(Boolean);
  const diff = G.score.us - G.score.opp;
  return `${G.outs} out${G.outs === 1 ? '' : 's'}, ${on.length ? 'runners: ' + on.join(' ') : 'bases empty'}. ${diff === 0 ? 'Tied' : diff > 0 ? 'Up ' + diff : 'Down ' + (-diff)}.`;
}
function quietPanel(text) {
  $('#panel').innerHTML = `<div class="panel quiet">${lastRoll ? `<div class="rollp last"><div class="dim" style="font-size:16px">YOUR LAST CALL: ${(lastRoll.batter && lastRoll.batter.name) || ''}</div>${rollHTML(lastRoll)}</div>` : ''}<div class="row"><span class="dim sp">${text || 'PLAYING...'}</span><button class="btn sm ${settings.speed !== 'normal' ? 'on' : ''}" id="ff">${settings.speed.toUpperCase()}</button></div></div>`;
  $('#ff').onclick = () => { nextSpeed(); snd('click'); const f = $('#ff'); f.className = 'btn sm' + (settings.speed !== 'normal' ? ' on' : ''); f.textContent = settings.speed.toUpperCase(); };
}
/* plain-language odds: on base, homer, strikeout, with the change vs NORMAL colored good/bad for you */
function oddsBlock(o, base, bat, isBase) {
  const rows = [[bat ? 'On base' : 'They reach', o.H + o.BB, base.H + base.BB, true], [bat ? 'Homer' : 'They homer', o.HR, base.HR, true], ['Strikeout', o.K, base.K, false]];
  return '<span class="ob">' + rows.map(([lab, v, bv, upGoodForBatter]) => {
    const d = Math.round(v * 100) - Math.round(bv * 100);
    const good = (d > 0) === (bat ? upGoodForBatter : !upGoodForBatter);
    const delta = isBase || !d ? '' : `<em class="${good ? 'up' : 'dn'}">${d > 0 ? '+' : ''}${d}</em>`;
    return `<span class="or"><span>${lab}</span><b>${pct(v)}%${delta}</b></span>`;
  }).join('') + '</span>';
}

function askDecision(G, pa) {
  return new Promise(res => {
    let clutch = false;
    const bat = pa.side === 'us';
    const apprs = bat ? E.APPR_BAT : E.APPR_PIT;
    let infield = false, insp = false, trick = null, guess = null;
    const mix = pa.mix || E.mixOf(pa.pitcher);
    let pitch = bat ? null : E.bestPitch(mix);
    const myTricks = (G.tricks || []).map((k, i) => ({ k, i })).filter(x => E.TRICKS[x.k].side === (bat ? 'bat' : 'pit'));
    const iDie = bat && !G.insp[pa.batter.id] ? E.inspDie(pa.batter) : 0;
    const render = () => {
      const keys = Object.keys(apprs).filter(k => (k !== 'patient' && k !== 'nibble') || E.hasPlay(G, k));
      const needs = {}; keys.forEach(k => { needs[k] = E.abNeeds(E.abSpec(G, pa.side, { appr: k, clutch, infield, insp, trick })); });
      const S = E.abSpec(G, pa.side, { appr: 'normal', clutch, infield, insp });
      const nextP = !bat && pa.canPull ? G.t.us.pitchers[G.t.us.pi + 1] : null;
      const tired = !bat && pa.gas <= 0;
      const known = bat ? pa.mixKnown : true;
      const prow = E.PITCH_KEYS.map(k => { const on = bat ? guess === k : pitch === k, weak = mix[k] < E.WEAK_PITCH; return `<button class="btn sm ${on ? 'on' : ''} ${!bat && weak ? 'weakp' : ''}" data-pk="${k}">${E.PITCHES[k].short}<small>${known ? mix[k] + '%' : '?'}${!bat && weak ? ' WEAK' : ''}</small></button>`; }).join('');
      const pline = `<div class="pline"><span class="plab">${bat ? 'SIT ON' : 'THROW'}</span>${bat ? `<button class="btn sm ${!guess ? 'on' : ''}" data-pk="">NONE<small>no guess</small></button>` : ''}${prow}</div><div class="phint">${bat ? (known ? E.mixStyle(pa.pitcher) + (mix.tells && mix.tells.length ? ' &middot; <span class="y">' + mix.tells.join('. ') + '</span>' : '') + '. Right: ADV. Wrong: -2.' : 'Mix unknown until you see him twice. Right: ADV. Wrong: -2.') : 'They guess off your mix. A WEAK pitch (under ' + E.WEAK_PITCH + '%) is -1 Stuff.'}</div>`;
      let h = `<div class="panel ${pa.big ? 'bigspot' : ''}">${pa.big ? '<div class="bigtag">BIG SPOT</div>' : ''}<div class="row"><h3 class="sp">${bat ? 'YOU ARE UP: ' + pa.batter.name : 'ON THE MOUND: ' + pa.pitcher.name}</h3>${pa.canClutch ? `<button class="btn sm ${clutch ? 'on' : ''}" id="cl">CLUTCH x${G.clutch}</button>` : '<span class="dim">NO CLUTCH</span>'}</div>
      <div class="situ">${situation(G)}${tired ? ' <span class="r">ARM IS WINDED!</span>' : ''}</div>
      <div class="dline"><span>${bat ? 'Roll this or better for a hit:' : 'They need this or better:'}</span>${S.notes.length ? ' <span class="r">' + S.notes.join(' ') + '</span>' : ''}${iDie ? ` <button class="btn sm ${insp ? 'on' : ''}" id="insp">INSPIRE +d${iDie}</button>` : ''}</div>

      ${pline}
      <div class="grid2 appr">${keys.map(k => { const rd = G.bossId === 'signs' ? E.readsOf(G, bat ? 'bat' : 'pit', k) : 0; return `<button class="btn ${k === 'normal' && !rd ? 'go' : ''} ${rd >= 3 ? 'warn' : ''}" data-a="${k}">${apprs[k].name}${rd && !clutch ? `<span class="read">READ ${rd}</span>` : ''}${bigNeed(needs[k], needs.normal, bat, k === 'normal')}<small class="dh">${apprs[k].tag}</small></button>`; }).join('')}</div>`;
      const sp = [];
      if (bat) {
        if (pa.canSteal) { const sn = E.stealNeed(G); sp.push(`<button class="btn" data-x="steal">STEAL ${sn.third ? '3RD' : '2ND'}<small>need ${sn.need}+</small></button>`); }
        if (pa.canSigns) sp.push(`<button class="btn gold" data-x="signs">CHANGE SIGNS<small>wipe every READ, once</small></button>`);
        if (pa.canBunt) sp.push(`<button class="btn" data-x="bunt">BUNT<small>need ${E.buntNeed(G).need}+</small></button>`);
        if (pa.canPinch) sp.push(`<button class="btn" data-x="pinch">PINCH HIT<small>${G.t.us.bench.length} on the bench</small></button>`);
      } else {
        if (pa.canIBB) sp.push(`<button class="btn" data-x="ibb">WALK HIM<small>intentional</small></button>`);
        if (pa.canInfield) sp.push(`<button class="btn ${infield ? 'on' : ''}" data-x="inf">INFIELD IN<small>${infield ? 'ON: holds runner, +hits' : 'cut off the run'}</small></button>`);
        if (pa.canSigns) sp.push(`<button class="btn gold" data-x="signs">CHANGE SIGNS<small>wipe every READ, once</small></button>`);
        if (nextP) sp.push(`<button class="btn ${tired ? 'warn' : ''}" data-x="pull">BRING IN ${nextP.name.split(' ').slice(-1)[0].slice(0, 8).toUpperCase()}<small>pull ${pa.pitcher.name.split(' ').slice(-1)[0]} &middot; STF ${SC(nextP.stf)} CTL ${SC(nextP.ctl)} ${dn(nextP.md)}</small></button>`);
      }
      if (myTricks.length) sp.push(...Array.from(new Set(myTricks.map(x => x.k))).map(k => `<button class="btn ${trick === k ? 'on' : ''} trickb" data-tr="${k}">${E.TRICKS[k].name.toUpperCase()}<small>${E.TRICKS[k].act ? 'use now' : trick === k ? 'ARMED' : 'arm for this at-bat'}</small></button>`));
      if (sp.length) h = h.replace('<div class="grid2 appr">', `<div class="specials">${sp.join('')}</div><div class="grid2 appr">`);
      h += '</div>';
      $('#panel').innerHTML = h;
      const cl = $('#cl'); if (cl) cl.onclick = () => { clutch = !clutch; snd('click'); render(); };
      const ib = $('#insp'); if (ib) ib.onclick = () => { insp = !insp; snd('click'); render(); };
      $$('[data-a]').forEach(b => b.onclick = () => { snd('click'); res(bat ? { type: 'swing', appr: b.dataset.a, clutch, insp, trick, guess, offer: true, chosen: true } : { type: 'pitch', appr: b.dataset.a, clutch, infield, trick, pitch, chosen: true }); });
      $$('[data-pk]').forEach(b => b.onclick = () => { snd('click'); const k = b.dataset.pk || null; if (bat) guess = guess === k ? null : k; else pitch = k; render(); });
      $$('[data-tr]').forEach(b => b.onclick = () => { const k = b.dataset.tr; snd('click'); if (E.TRICKS[k].act) { res({ type: 'trick', id: k, chosen: true }); return; } trick = trick === k ? null : k; render(); });
      $$('[data-x]').forEach(b => b.onclick = () => {
        const x = b.dataset.x; snd('click');
        if (x === 'inf') { infield = !infield; render(); return; }
        if (x === 'pinch') {
          const ph = E.handOf(pa.pitcher);
          const m = modal(`<h2>PINCH HIT</h2><p class="dim">For ${pa.batter.name} (${E.handOf(pa.batter)}H) vs ${pa.pitcher.name} (${ph}H). +1 means lefty vs righty. He's done for the game.</p><div style="display:flex;flex-direction:column;gap:5px">${G.t.us.bench.map((q, i) => playerRow(q, E.handOf(q) !== ph ? '+1' : 'BN', { attr: `data-ph="${i}"` })).join('')}</div><button class="btn warn" id="x">CANCEL</button>`);
          $$('[data-ph]', m).forEach(y => y.onclick = () => { snd('click'); closeModal(m); res({ type: 'pinch', idx: +y.dataset.ph, chosen: true }); });
          $('#x', m).onclick = () => { snd('click'); closeModal(m); };
          return;
        }
        res({ type: x, clutch, chosen: true });
      });
    };
    render();

    const T = [];
    if (bat) {
      T.push(['bat', 'Your call, skipper. The big number on each button is what the d20 needs for a hit: <span class="c">15+</span> means roll 15 or better. Arrows show the change from NORMAL: <span class="g">green helps you</span>.', '#panel']);
      if (pa.canSteal) T.push(['steal', 'Runner on? <span class="y">STEAL</span> shows what the runner needs on a d20 plus his Speed die. <span class="y">BUNT</span> trades an out to move runners up.', '[data-x="steal"]']);
    } else {
      T.push(['pitch', 'Now you\'re pitching. <span class="y">ATTACK</span> gets strikeouts but serves up homers. <span class="y">NIBBLE</span> avoids damage but walks guys.', '#panel']);
      if (pa.gas <= 0 && pa.canPull) T.push(['tired', 'Your pitcher is <span class="r">gassed</span>. Tired arms get crushed. <span class="y">PULL</span> brings in a fresh reliever. You only have two.', '[data-x="pull"]']);
    }
    if (G.bossId === 'signs') T.push(['boss', 'Boss rules: every call you repeat gets <span class="r">READ</span>. The tag and the odds on each button show it. Switch it up, save CLUTCH for big spots, and burn <span class="y">CHANGE SIGNS</span> when they have you figured out.', '#panel']);
    T.push(['dice', 'The big number on each button is what the d20 needs to come up for a hit. Lower is better for you at the plate.', '.dline']);
    T.push([bat ? 'sit' : 'throw', bat ? '<span class="y">SIT ON</span> a pitch: guess right and you roll with ADVANTAGE, guess wrong and it\'s -2. Watch for tells: tired arms throw more fastballs.' : 'Pick the pitch. Their hitter guesses off your mix, so the pitch he throws most is the one they sit on. WEAK pitches are -1 Stuff.', '.pline']);
    if (pa.canPinch) T.push(['pinch', '<span class="y">PINCH HIT</span> swaps in a bench bat for the rest of the game. Lefty vs righty is +1 to the swing.', '[data-x="pinch"]']);
    if (iDie) T.push(['insp', 'This hitter is hot. <span class="y">INSPIRE</span> adds a d' + iDie + ' to his swing, once a game.', '#insp']);
    if (pa.canClutch) T.push(['clutch', '<span class="y">CLUTCH</span> gives ADVANTAGE: roll two d20s, keep the best. You get 3 a game. Tap it to arm it, then pick your play.', '#cl']);
    tips(T);
  });
}

/* ---------- dice readouts ---------- */
function bigNeed(n, base, bat, isNormal) {
  if (n.fixed) return `<span class="bnum">${n.hit <= 20 ? 'SURE HIT' : n.k ? 'SURE K' : 'WEAK'}</span>`;
  const v = Math.min(20, n.hit), d = isNormal ? 0 : n.hit - base.hit;
  const good = bat ? d < 0 : d > 0;
  const adv = n.adv ? '<em class="up">ADV</em>' : n.dis ? '<em class="dn">DIS</em>' : '';
  return `<span class="bnum">${v}+${d ? `<em class="${good ? 'up' : 'dn'}">${d > 0 ? '&uarr;' : '&darr;'}</em>` : ''}${adv}</span>`;
}
function needBlock(n, bat, isNormal, base) {
  if (n.fixed) return `<span class="ob need"><span class="or"><span>d20 LOCKED AT</span><b>${n.fixed}</b></span><span class="or"><span>RESULT</span><b>${n.hit <= 20 ? 'CONTACT' : n.k ? 'STRIKEOUT' : 'WEAK'}</b></span><span class="or"><span>${dn(n.pdie)}${n.dmg ? sgn(n.dmg) : ''} vs ${dn(n.mdie)}</span><b>HR ${n.hrAt}+</b></span></span>`;
  const ch = (v, bv, lowerIsGood) => (isNormal || v === bv ? '' : `<em class="${(v < bv) === lowerIsGood ? 'up' : 'dn'}">${v < bv ? '&darr;' : '&uarr;'}</em>`);
  const tag = n.adv ? ' <span class="g">ADV</span>' : n.dis ? ' <span class="r">DIS</span>' : '';
  const ins = n.insp ? ` <span class="g">+d${n.insp}</span>` : '';
  return `<span class="ob need">
    <span class="or"><span>${bat ? 'HIT ON' : 'THEY HIT ON'}${tag}${ins}</span><b>${n.hit}+${ch(n.hit, base.hit, bat)}</b></span>
    <span class="or"><span>STRIKEOUT ON</span><b>${n.k === 1 ? '1' : '&le;' + n.k}${ch(n.k, base.k, bat)}</b></span>
    <span class="or"><span>${dn(n.pdie)}${n.pAdv ? ' ADV' : ''}${n.dmg ? sgn(n.dmg) : ''} vs ${dn(n.mdie)}</span><b>HR ${n.hrAt}+</b></span>
    ${n.critAt < 20 ? `<span class="or"><span>CRIT ON</span><b>${n.critAt}+</b></span>` : ''}
    ${n.ctl !== base.ctl ? `<span class="or"><span>PITCHER NEEDS</span><b>${n.ctl}+${ch(n.ctl, base.ctl, !bat)}</b></span>` : ''}
  </span>`;
}
function advTag(a, d) { return a > 0 && !d ? ' <span class="g">ADV</span>' : d > 0 && !a ? ' <span class="r">DIS</span>' : ''; }
function diceLine(S) {
  const n = E.abNeeds(S);
  return `<span>d20 rolls. Walk if the pitcher misses <span class="y">${n.ctl}+</span> twice.</span>${S.notes.length ? ' <span class="r">' + S.notes.join(' ') + '</span>' : ''}`;
}
const d20s = r => (r.rolls.length > 1 ? r.rolls.map(x => `<i class="${x === r.n ? 'kept' : 'drop'}">${x}</i>`).join('') : `<i class="${r.n === 20 ? 'nat20' : r.n === 1 ? 'nat1' : 'kept'}">${r.n}</i>`);
const OUTNAME = { K: 'STRIKEOUT', WO: 'WEAK CONTACT: OUT', HO: 'HARD-HIT OUT', '1B': 'SINGLE', '2B': 'DOUBLE', '3B': 'TRIPLE', HR: 'HOME RUN', BB: 'WALK' };
const face = (n, cls, kind) => `<span class="bd ${kind || 'd20'} ${cls || ''}">${n}</span>`;
function d20face(r, extra) {
  // advantage/disadvantage: the kept die big, the other one small and faded
  const keep = r.n, cls = r.fixed ? 'fixed' : keep >= 20 || extra === 'crit' ? 'nat20' : keep === 1 ? 'nat1' : '';
  const other = r.rolls && r.rolls.length > 1 ? r.rolls.find((x, i) => i !== r.rolls.indexOf(keep)) : null;
  return face(keep, cls) + (other != null ? face(other, 'drop') : '');
}
const rrow = (cap, dice, need, cls) => `<div class="rcap">${cap}</div><div class="rr ${cls || ''}">${dice}<span class="rvs">vs</span><span class="bneed">${need}</span></div>`;
function rollHTML(ev) {
  const R = ev.roll; if (!R) return '';
  const good = ok => `<div class="rverd ${ok ? 'g' : 'r'}">`;
  if (R.kind === 'pickoff') return rrow('PICKOFF', face(R.d, R.d === 20 ? 'nat20' : R.d === 1 ? 'nat1' : ''), R.need + '+') + good(R.ok) + (R.ok ? 'GOT HIM' : 'SAFE') + '</div>';
  if (R.kind === 'steal') return rrow('STEAL', face(R.d, R.d === 20 ? 'nat20' : R.d === 1 ? 'nat1' : '') + '<span class="rop">+</span>' + face(R.e, '', 'dn'), Math.min(20, Math.max(2, R.dc - R.mod)) + '+') + good(R.ok) + (R.ok ? 'SAFE!' : 'OUT') + '</div>';
  if (R.kind === 'check') return rrow(R.cap, face(R.d, R.d === 20 ? 'nat20' : R.d === 1 ? 'nat1' : '') + (R.e != null ? '<span class="rop">+</span>' + face(R.e, '', 'dn') : ''), Math.min(20, Math.max(2, R.need)) + '+') + good(R.ok) + R.verd + '</div>';
  if (R.kind === 'bunt') return rrow('BUNT', face(R.d, R.d === 20 ? 'nat20' : R.d === 1 ? 'nat1' : ''), Math.max(2, R.dc - R.mod) + '+') + good(R.ok) + (R.ok ? 'BUNT DOWN' : 'MISSED IT') + '</div>';
  const L = [], ctlNeed = Math.max(2, Math.min(20, R.dc - R.ctlMod));
  if (R.pitch && E.PITCHES[R.pitch]) { const us = ev.side === 'us', hit = R.guess === R.pitch; L.push(`<div class="pitchl ${R.guess ? (hit === us ? 'g' : 'r') : ''}">${E.PITCHES[R.pitch].name}${R.guess ? (hit ? (us ? ' &middot; YOU SAT ON IT' : ' &middot; HE SAT ON IT') : (us ? ' &middot; FOOLED' : ' &middot; FOOLED HIM')) : ''}</div>`); }
  const hitGood = ['1B', '2B', '3B', 'HR', 'BB'].includes(R.code) === (ev.side === 'us');
  if (R.code === 'BB') {
    L.push(rrow('PITCHER CONTROL', R.ctl.map(x => face(x.d.n, x.d.n === 1 ? 'nat1' : '')).join(''), ctlNeed + '+'));
  } else if (R.swing) {
    const need = Math.min(Math.max(2, Math.min(20, R.ac - R.swingMod)), R.critAt || 20);
    L.push(rrow(R.ctl.length > 1 ? 'SWING (after a ball)' : 'SWING', d20face(R.swing, R.crit ? 'crit' : '') + (R.insp ? '<span class="rop">+</span>' + face(R.insp, 'insp', 'dn') : ''), need + '+', R.crit ? 'crit' : R.swing.n === 1 ? 'fail' : ''));
  }
  if (R.pow) {
    const pw = R.pow.map(x => face(x.n, R.crit ? 'nat20' : '', 'dn')).join('<span class="rop">+</span>');
    const m = R.dmgMod ? `<span class="rmod">${sgn(R.dmgMod)}</span>` : '';
    L.push(`<div class="rcap">POWER vs MOVEMENT</div><div class="rr">${pw}${m}<span class="rop">&minus;</span>${face(R.mov, 'mv', 'dn')}<span class="rvs">=</span><span class="bneed">${R.dmg}</span></div>`);
  }
  const word = R.legs === 'stretch' ? 'HUSTLE DOUBLE' : OUTNAME[R.code] || '';
  L.push(`<div class="rverd ${hitGood ? 'g' : 'r'} ${R.crit ? 'critw' : ''}">${R.crit ? 'CRIT! ' : R.swing && R.swing.n === 1 ? 'NAT 1! ' : ''}${word}</div>`);
  return L.join('');
}
function rollShort(ev) {
  const R = ev.roll; if (!R || R.kind) return '';
  if (R.code === 'BB') return 'Control: two balls.';
  return `d20 ${R.swing.n}, needed ${Math.min(Math.max(2, Math.min(20, R.ac - R.swingMod)), R.critAt || 20)}+` + (R.pow ? `, damage ${R.dmg}` : '');
}
async function showRoll(ev, sp) {
  const panel = $('#panel'); if (!panel || !ev.roll) return;
  if (sp.dice) {
    panel.innerHTML = `<div class="panel rollp"><div class="tumble"><span id="tdie">20</span></div><div class="dim">${ev.roll.kind ? ev.roll.kind.toUpperCase() : 'ROLLING...'}</div></div>`;
    rattle(3);
    const td = $('#tdie'), t0 = Date.now(); let k = 0;
    while (Date.now() - t0 < sp.dice) { td.textContent = 1 + Math.floor(Math.random() * 20); if (++k % 3 === 0) rattle(1); await sleep(45); }
  }
  lastRoll = ev;
  panel.innerHTML = `<div class="panel rollp">${rollHTML(ev)}</div>`;
  const R = ev.roll;
  if (R && R.crit) { snd('crit'); buzz(40); } else if (R && R.swing && R.swing.n === 1) { snd('nat1'); buzz([20, 40, 20]); }
}
let lastRoll = null;

const BANNER = {
  K: ['STRIKEOUT!', 'k'], BB: ['WALK', 'bb'], '1B': ['SINGLE!', 'hit'], '2B': ['DOUBLE!', 'hit'], '3B': ['TRIPLE!', 'hit'], HR: ['HOME RUN!', 'hr'],
  GO: ['GROUND OUT', 'out'], FO: ['FLY OUT', 'out'], SAC: ['SAC BUNT', 'out'], FC: ['BUNT FAIL', 'out'],
};
async function animate(G, ev, auto) {
  const sp = speedFor(auto), fast = sp.anim < 0.5;
  let label = null, good = true, sound = 'out';
  if (ev.type === 'signs') { label = 'NEW SIGNS'; good = true; sound = 'steal'; }
  else if (ev.type === 'trick') { label = 'TRICK!'; good = !ev.roll || ev.roll.ok; sound = 'steal'; }
  else if (ev.type === 'steal') { label = ev.res === 'safe' ? 'SAFE!' : 'OUT!'; good = ev.res === 'safe'; sound = ev.res === 'safe' ? 'steal' : 'bad'; }
  else if (ev.type === 'moment' || ev.type === 'stretch' || ev.type === 'pinch') { label = ev.label; good = ev.good !== false; sound = good ? 'steal' : 'bad'; if (ev.runs) sound = 'hit'; }
  else if (ev.type === 'pa' || ev.type === 'bunt') {
    const b = BANNER[ev.code]; if (b) { label = b[0]; sound = b[1]; }
    if (ev.code === 'GO' && ev.outs === 2) label = 'DOUBLE PLAY';
    if (ev.code === 'FO' && ev.runs) label = 'SAC FLY';
    const hitish = ['1B', '2B', '3B', 'HR', 'BB'].includes(ev.code);
    good = (ev.side === 'us') === hitish;
    if (ev.type === 'bunt') good = ev.side === 'us';
    if (ev.runs && ev.side === 'us') good = true;
  }
  if (ev.roll && !auto && !ev.shown) await showRoll(ev, sp);
  setLog(ev.text + (auto && ev.roll ? '  [' + rollShort(ev) + ']' : ''));
  if (label) {
    const bn = $('#banner'); bn.textContent = label; bn.style.color = good ? '#a7f070' : '#ef7d57';
    if (ev.code === 'HR') bn.style.color = good ? '#ffcd75' : '#b13e53';
    if (ev.slam) { bn.textContent = 'GRAND SLAM!'; bn.style.color = good ? '#ffcd75' : '#b13e53'; }
    bn.className = ''; void bn.offsetWidth; bn.className = 'show' + (ev.slam ? ' slam' : fast ? ' fast' : '');
  }
  if (ev.type !== 'pull') snd(sound);
  if (ev.code === 'HR' && ev.side === 'us') buzz(ev.slam ? [80, 50, 80, 50, 200] : [60, 40, 120]);
  if (ev.code === 'HR') { const fw = $('#fw'); fw.classList.remove('shake', 'bigshake'); void fw.offsetWidth; fw.classList.add(ev.slam ? 'bigshake' : 'shake'); setTimeout(() => snd(ev.slam ? 'slam' : 'hr'), 250); }
  await Field.play(ev, ev.slam ? Math.max(sp.anim, 0.9) : sp.anim, G);
  if (ev.slam) await sleep(900);
  if (ev.type === 'pull') await sleep(sp.pull);
  updateBoard(G);
  await sleep(ev.runs || ev.code === 'HR' ? sp.postRun : sp.post);
  if (ev.roll && !auto) {
    // hold the readout; a tap on it moves on early
    const pn = $('#panel'), rp = pn && pn.querySelector('.rollp');
    if (rp) { rp.insertAdjacentHTML('beforeend', '<div class="dim tapon">TAP TO CONTINUE</div>'); }
    await new Promise(res => { const t = setTimeout(res, sp.read); if (pn) pn.onclick = () => { clearTimeout(t); res(); }; });
    if (pn) pn.onclick = null;
    const tg = pn && pn.querySelector('.tapon'); if (tg) tg.remove();
  }
}

/* ---------- moments, re-rolls, stretching ---------- */
function askMoment(G, pa) {
  return new Promise(res => {
    const M = E.MOMENTS[pa.moment], o = E.momentOpts(pa.moment);
    snd('steal'); buzz(30);
    $('#panel').innerHTML = `<div class="panel moment"><div class="bigtag">${M.title}</div><p class="mtext">${E.momentText(G, pa, pa.moment)}</p><div class="grid2">${o.map((x, i) => `<button class="btn ${i === 0 ? 'gold' : ''}" data-mo="${i}">${x.name}<small>${x.tag}</small></button>`).join('')}</div></div>`;
    $$('[data-mo]').forEach(b => b.onclick = () => { snd('click'); unlock('moment'); res(+b.dataset.mo); });
  });
}
function askReroll(G, ev) {
  return new Promise(async res => {
    await showRoll(ev, speedFor(false));
    const rp = $('#panel .rollp'); if (!rp) return res(false);
    rp.insertAdjacentHTML('beforeend', `<div class="grid2 rrb"><button class="btn gold" id="rr">RE-ROLL<small>1 CLUTCH (${G.clutch} left)</small></button><button class="btn" id="tk">TAKE IT<small>it's an out</small></button></div>`);
    $('#rr').onclick = () => { snd('click'); res(true); };
    $('#tk').onclick = () => { snd('click'); res(false); };
  });
}
function askStretch(G, si) {
  return new Promise(res => {
    $('#panel').innerHTML = `<div class="panel"><div class="row"><h3 class="sp">STRETCH IT?</h3></div><div class="situ">${si.p.name} rounds the bag. Go for ${si.to}?</div><div class="grid2"><button class="btn gold" id="sgo">SEND HIM<span class="bnum">${Math.min(20, Math.max(2, si.need))}+</span><small>d20 + ${si.die}. Miss: out.</small></button><button class="btn" id="sno">HOLD<small>take the base</small></button></div></div>`;
    $('#sgo').onclick = () => { snd('click'); res(true); };
    $('#sno').onclick = () => { snd('click'); res(false); };
  });
}
async function loop() {
  const G = run.G;
  while (!G.over) {
    if (quitGame) return;
    const pa = E.nextPA(G, settings.mode);
    let ev, chosen = false;
    if (pa.auto) { ev = pa.auto; }
    else {
      updateMatch(G, pa); Field.setMatch(pa);
      if (pa.moment) {
        const idx = await askMoment(G, pa);
        const mev = E.resolveMoment(G, pa, pa.moment, idx);
        if (mev) { saveRun(true); await animate(G, mev, false); achEvent(G, mev); }
        continue;
      }
      let act;
      if (pa.decision) { setLog('Your call, skipper.'); act = await askDecision(G, pa); chosen = !!act.chosen; }
      else { quietPanel(pa.side === 'us' ? 'YOU BAT' : 'THEY BAT'); if (pa.autoPull) act = { type: 'pull' }; else act = { type: pa.side === 'us' ? 'swing' : 'pitch', appr: 'normal' }; const pre = speedFor(true).pre; if (pre) await sleep(pre); }
      quietPanel();
      ev = E.resolve(G, pa, act);
      if (!ev) continue;
      if (ev.type === 'offer') {
        const again = await askReroll(G, ev);
        ev = E.settle(G, ev, again);
        if (again) { ev.shown = false; unlock('reroll'); }
      }
    }
    saveRun(true);
    await animate(G, ev, !chosen);
    achEvent(G, ev);
    if (!G.over && settings.mode !== 'auto' && (chosen || ev.outsNow === 2)) {
      const si = E.stretchInfo(G, ev);
      if (si && si.need <= 19 && await askStretch(G, si)) {
        const sev = E.stretch(G, ev);
        if (sev) { saveRun(true); await animate(G, sev, false); achEvent(G, sev); if (sev.good) unlock('stretch'); }
      }
    }
  }
  await gameOver(G);
}
async function gameOver(G) {
  const won = G.winner === 'us';
  snd(won ? 'win' : 'lose'); if (won) buzz(G.walkoff ? [80, 60, 80, 60, 160] : 100);
  await sleep(300);
  const info = E.finishGame(run, G);
  if (run.done) {
    meta.runs++; meta.bestWins = Math.max(meta.bestWins, run.wins);
    run.fansEarned = E.fansFor(run); meta.fans += run.fansEarned;
    if (meta.best >= 9 || run.stage >= 8) { if (!meta.fo.includes('gauntlet')) { meta.fo.push('gauntlet'); run.gauntletUnlocked = true; } }
    if (run.mode === 'season') {
      meta.best = Math.max(meta.best, Math.min(12, run.stage + (run.champion ? 0 : 1)));
      if (run.champion) { meta.titles++; awardTrophy(); if ((run.pressure || 0) >= meta.pressure && meta.pressure < 8) { meta.pressure = (run.pressure || 0) + 1; run.unlocked = meta.pressure; } }
    } else if (run.mode === 'daily') { meta.daily[run.dateKey] = { done: true, wins: run.wins, losses: run.losses, champ: run.champion }; if (run.champion) { meta.titles++; awardTrophy(); } }
    else if (run.mode === 'gauntlet') { run.newBest = run.wins > meta.gauntletBest; meta.gauntletBest = Math.max(meta.gauntletBest, run.wins); }
    else { meta.best = Math.max(meta.best, Math.min(12, run.stage + (run.champion ? 0 : 1))); if (run.champion) { meta.titles++; awardTrophy(); } }
    saveMeta();
  } else backupRun();
  achGame(G, won);
  if (run.done) logRun();
  saveRun();
  cloudPush(true);
  if (run.done && run.mode === 'daily') { (async () => { if (!meta.lbName) await askName(); if (meta.lbName && await postDaily()) saveRun(); })(); }
  if (info.bet && info.bet.won) unlock('high_roller');
  if (!won && !run.done) await tips([['loss', 'That\'s a <span class="r">strike</span>. Three losses and you\'re fired. Spend your gold, shore up the weak spots.', '.strikes']]);
  const m = modal(`<div class="center"><div class="big">${won ? (G.walkoff ? 'WALK-OFF!' : 'VICTORY') : 'DEFEAT'}</div></div>
    <div class="center gold" style="font-size:14px">${G.score.us} - ${G.score.opp}</div>
    <p class="center dim">${won ? 'W' : 'L'} vs ${G.oppName}. +$${info.gold} gold${run.relics.includes('piggy') && won ? ' (piggy bank!)' : ''}.</p>
    ${!won && !run.done ? `<p class="center r">STRIKE ${run.losses} of ${E.maxLosses(run)}</p>` : ''}
    ${info.elite && won ? `<p class="center y" style="font-size:19px">ELITE WIN: +$5, +1 XP for everyone, an extra relic to pick.</p>` : ''}
    ${info.bet ? `<p class="center ${info.bet.won ? 'g' : 'r'}" style="font-size:19px">BET ${info.bet.name}: ${info.bet.won ? 'WON +$' + info.bet.amt : 'LOST -$' + (-info.bet.amt)}</p>` : ''}
    ${info.ups && info.ups.length && !run.done ? `<p class="center y" style="font-size:19px">LEVEL UP: ${info.ups.map(x => x.name + ' (LV ' + x.lvl + ')').join(', ')}</p>` : ''}
    <button class="btn go" id="x">${run.done ? 'SEE RESULTS' : 'TO THE CLUBHOUSE'}</button>`, m => { $('#x', m).onclick = () => { snd('click'); closeModal(m); run.done ? screenEnd() : screenClub(); }; });
}

/* ---------- achievements ----------
   tier: easy (shown), hard (shown), secret (??? until earned). Saved forever in meta.ach. */
const ACH = [
  // easy
  { id: 'first_win',  t: 'easy',   name: 'Opening Day',      desc: 'Win a game.' },
  { id: 'first_hr',   t: 'easy',   name: 'Going Yard',       desc: 'Hit a home run.' },
  { id: 'nat20',      t: 'easy',   name: 'Natural 20',       desc: 'Roll a natural 20 on a swing.' },
  { id: 'steal',      t: 'easy',   name: 'Swipe',            desc: 'Steal a base.' },
  { id: 'punchout',   t: 'easy',   name: 'Punchout',         desc: 'Strike out a hitter on a pitch you called.' },
  { id: 'level_up',   t: 'easy',   name: 'Growth Spurt',     desc: 'Level up a player.' },
  { id: 'die_up',     t: 'easy',   name: 'Bigger Dice',      desc: 'Make any die one size bigger.' },
  { id: 'sign',       t: 'easy',   name: 'Free Agent',       desc: 'Sign a player from the shop.' },
  { id: 'hold',       t: 'easy',   name: 'Layaway',          desc: 'Hold an item in the shop.' },
  { id: 'moment',     t: 'easy',   name: 'Read The Room',    desc: 'Make a call in a game moment.' },
  { id: 'reroll',     t: 'easy',   name: 'Do-Over',          desc: 'Re-roll an out with CLUTCH.' },
  { id: 'stretch',    t: 'medium', name: 'Hustle',           desc: 'Stretch a hit for an extra base.' },
  { id: 'inspire',    t: 'easy',   name: 'Inspired',         desc: 'Spend Inspiration on a swing.' },
  { id: 'clutch_hit', t: 'easy',   name: 'Clutch Gene',      desc: 'Get a hit with CLUTCH armed.' },
  { id: 'relics3',    t: 'easy',   name: 'Lucky Charms',     desc: 'Carry 3 relics at once.' },
  { id: 'code',       t: 'easy',   name: 'Secret Handshake', desc: 'Start a code game.' },
  { id: 'shutout',    t: 'easy',   name: 'Zeroes',           desc: 'Win a game without allowing a run.' },
  // hard
  { id: 'walkoff',    t: 'hard',   name: 'Walk-Off',         desc: 'Win a game in your last at-bat.' },
  { id: 'comeback',   t: 'hard',   name: 'Rally Time',       desc: 'Win a game after trailing by 3 or more.' },
  { id: 'slam',       t: 'hard',   name: 'Grand Slam',       desc: 'Hit a grand slam.' },
  { id: 'fireworks',  t: 'hard',   name: 'Fireworks Night',  desc: 'Hit 3 home runs in one game.' },
  { id: 'cycle',      t: 'hard',   name: 'Hit for the Cycle', desc: 'One player hits a single, double, triple and homer in one game.' },
  { id: 'track',      t: 'hard',   name: 'Track Meet',       desc: 'Steal 3 bases in one game.' },
  { id: 'twod8',      t: 'hard',   name: '2d8 Club',         desc: 'Grow a player\'s die all the way to 2d8.' },
  { id: 'lvl10',      t: 'hard',   name: 'Grizzled Vet',     desc: 'Get a player to level 10.' },
  { id: 'legends4',   t: 'hard',   name: 'Hall of Fame Row', desc: 'Start 4 Legendary hitters at once.' },
  { id: 'champ',      t: 'hard',   name: 'World Champions',  desc: 'Win the World Series.' },
  { id: 'unbeaten',   t: 'hard',   name: 'Unbeaten',         desc: 'Win the World Series without losing a game.' },
  { id: 'pressure4',  t: 'hard',   name: 'Under Pressure',   desc: 'Win a title at Pressure 4 or higher.' },
  { id: 'pressure8',  t: 'hard',   name: 'Diamond Hands',    desc: 'Win a title at Pressure 8.' },
  { id: 'gauntlet10', t: 'hard',   name: 'Gauntlet Runner',  desc: 'Win 10 games in one Gauntlet.' },
  { id: 'dynasty',    t: 'hard',   name: 'Dynasty',          desc: 'Win 5 titles.' },
  { id: 'codebreak',  t: 'hard',   name: 'Code Breaker',     desc: 'Win titles with 3 different codes.' },
  { id: 'elite',      t: 'easy',   name: 'Big Game',         desc: 'Win an Elite game.' },
  { id: 'high_roller', t: 'easy',  name: 'High Roller',      desc: 'Win a bet from the Bookie.' },
  { id: 'trickster',  t: 'hard',   name: 'Trickster',        desc: 'Use 10 dice tricks in one run.' },
  { id: 'slayer',     t: 'hard',   name: 'Boss Slayer',      desc: 'Beat 6 different boss skills in one run.' },
  { id: 'full_pockets', t: 'easy', name: 'Full Pockets',     desc: 'Carry 3 dice tricks at once.' },
  { id: 'bad_blood',  t: 'hard',   name: 'Bad Blood',        desc: 'Win 4 rivalry games in one season.' },
  { id: 'seen_all',   t: 'hard',   name: 'Seen It All',      desc: 'Beat all 8 boss skills, across every run.' },
  { id: 'tourist',    t: 'hard',   name: 'Tourist',          desc: 'Visit all 6 off-day stops in one run.' },
  { id: 'cursed2',    t: 'secret', name: 'Hexed',            desc: 'Carry 2 cursed relics at once.' },
  { id: 'rigged',     t: 'secret', name: 'Rigged',           desc: 'Homer off a Weighted Die.' },
  // secret
  { id: 'crit_fail',  t: 'secret', name: 'Critical Fail',    desc: 'Strike out on a natural 1.' },
  { id: 'crit_hr',    t: 'secret', name: 'Critical Hit',     desc: 'Turn a natural 20 into a home run.' },
  { id: 'hustle',     t: 'secret', name: 'Hustle Double',    desc: 'Stretch a single into a double with the Speed die.' },
  { id: 'drag_bunt',  t: 'secret', name: 'Drag Bunt',        desc: 'Beat out a bunt for a hit.' },
  { id: 'free_run',   t: 'secret', name: 'Free Run',         desc: 'Draw a bases-loaded walk.' },
  { id: 'storybook',  t: 'secret', name: 'Storybook',        desc: 'Win on a walk-off with Inspiration.' },
  { id: 'gassed_k',   t: 'secret', name: 'Running on Fumes', desc: 'Get a strikeout with a Winded pitcher.' },
  { id: 'layaway3',   t: 'secret', name: 'Paid in Full',     desc: 'Buy something you held for 3 games or more.' },
  { id: 'so_close',   t: 'secret', name: 'So Close',         desc: 'Lose the World Series.' },
  { id: 'underdog',   t: 'secret', name: 'Underdog',         desc: 'Beat a team whose hitters are rated 10+ higher than yours.' },
];
const ACH_BY = Object.fromEntries(ACH.map(a => [a.id, a]));
function unlocksOf(id) {
  const out = [];
  Object.values(E.MANAGERS).forEach(m => { if (m.ach === id) out.push('Manager ' + m.name); });
  Object.values(E.RELICS).forEach(r => { if (r.ach === id) out.push('Relic ' + r.name); });
  Object.values(E.TRICKS).forEach(t => { if (t.ach === id) out.push('Trick ' + t.name); });
  return out;
}
const hasAch = id => !!(meta.ach && meta.ach[id]);
let achQ = Promise.resolve();
function unlock(id) {
  if (!ACH_BY[id] || hasAch(id)) return;
  meta.ach = meta.ach || {}; meta.ach[id] = Date.now(); saveMeta(); E.setUnlocked(Object.keys(meta.ach));
  const a = ACH_BY[id];
  achQ = achQ.then(() => new Promise(res => {
    const t = document.createElement('div'); t.className = 'achtoast ' + a.t;
    const un = unlocksOf(a.id);
    t.innerHTML = `<div class="ak">${a.t === 'secret' ? 'SECRET ACHIEVEMENT' : 'ACHIEVEMENT'}</div><div class="an">${a.name}</div><div class="ad">${a.desc}</div>${un.length ? `<div class="au">UNLOCKED: ${un.join(', ')}</div>` : ''}`;
    document.body.appendChild(t); snd('steal');
    setTimeout(() => { t.classList.add('out'); setTimeout(() => { t.remove(); res(); }, 350); }, 2600);
  }));
}
/* every at-bat, steal and bunt */
function recEvent(G, ev) {
  if (!run || !ev) return;
  const R = run.rec || (run.rec = { ps: {}, crits: 0, best: null, ks: 0 });
  if (ev.type === 'trick') run.tricksUsed = (run.tricksUsed || 0) + 1;
  if (ev.type === 'pa' && ev.trick) run.tricksUsed = (run.tricksUsed || 0) + 1;
  if ((run.tricksUsed || 0) >= 10) unlock('trickster');
  if (ev.type !== 'pa') return;
  if (ev.side === 'us' && ev.batter) {
    const p = R.ps[ev.batter.id] || (R.ps[ev.batter.id] = { name: ev.batter.name, h: 0, hr: 0, rbi: 0, crit: 0 });
    if (['1B', '2B', '3B', 'HR'].includes(ev.code)) p.h++;
    if (ev.code === 'HR') p.hr++;
    p.rbi += ev.runs || 0;
    if (ev.roll && ev.roll.crit) { p.crit++; R.crits++; }
    if (ev.roll && ev.roll.dmg != null && ['1B', '2B', '3B', 'HR'].includes(ev.code) && (!R.best || ev.roll.dmg > R.best.dmg)) R.best = { dmg: ev.roll.dmg, name: ev.batter.name, code: ev.code, opp: G.oppName };
  } else if (ev.side === 'opp' && ev.code === 'K') R.ks++;
}
function achEvent(G, ev) {
  recEvent(G, ev);
  if (!ev || ev.side !== 'us' && ev.type !== 'pa') return;
  const A = G.ach || (G.ach = { hits: {}, hr: 0, steals: 0, down: 0 });
  A.down = Math.max(A.down, G.score.opp - G.score.us);
  const R = ev.roll;
  if (ev.type === 'steal' && ev.res === 'safe') { unlock('steal'); if (++A.steals >= 3) unlock('track'); }
  if (ev.type === 'bunt' && ev.code === '1B') unlock('drag_bunt');
  if (ev.type !== 'pa') return;
  if (ev.side === 'us') {
    const hit = ['1B', '2B', '3B', 'HR'].includes(ev.code);
    if (ev.code === 'HR' && ev.trick === 'weighted') unlock('rigged');
    if (ev.code === 'HR') { unlock('first_hr'); if (++A.hr >= 3) unlock('fireworks'); }
    if (ev.slam) unlock('slam');
    if (R && R.crit) unlock('nat20');
    if (R && R.crit && ev.code === 'HR') unlock('crit_hr');
    if (R && R.code === 'K' && R.swing && R.swing.n === 1) unlock('crit_fail');
    if (R && R.legs === 'stretch') unlock('hustle');
    if (ev.insp) unlock('inspire');
    if (ev.clutch && hit) unlock('clutch_hit');
    if (ev.code === 'BB' && ev.runs) unlock('free_run');
    if (hit && ev.batter) { const h = A.hits[ev.batter.id] || (A.hits[ev.batter.id] = {}); h[ev.code] = 1; if (h['1B'] && h['2B'] && h['3B'] && h.HR) unlock('cycle'); }
    if (ev.walkoff) { unlock('walkoff'); if (ev.insp) unlock('storybook'); }
  } else if (ev.code === 'K') {
    if (ev.chosen) unlock('punchout');
    if (R && R.notes && R.notes.includes('Winded')) unlock('gassed_k');
  }
}
/* the clubhouse: roster-wide checks */
function achRoster() {
  if (!run) return;
  run.relics.forEach(k => collMark('relic', k)); (run.tricks || []).forEach(k => collMark('trick', k)); if (run.mgr) collMark('mgr', run.mgr);
  const club = run.lineup.concat(run.pitchers);
  if (run.relics.length >= 3) unlock('relics3');
  if ((run.tricks || []).length >= 3) unlock('full_pockets');
  if (run.relics.filter(k => E.RELICS[k] && E.RELICS[k].curse).length >= 2) unlock('cursed2');
  if ((run.stopsVisited || []).length >= 6) unlock('tourist');
  if (run.mode === 'seeded') unlock('code');
  if (run.lineup.filter(p => p.tier === 'L').length >= 4) unlock('legends4');
  if (club.some(p => (p.lvl || 1) >= 2)) unlock('level_up');
  if (club.some(p => (p.lvl || 1) >= 10)) unlock('lvl10');
  if (club.some(p => Math.max(p.pd || 0, p.sd || 0, p.md || 0) >= E.DIE_MAX)) unlock('twod8');
}
/* after every game */
function achGame(G, won) {
  if (G.bossId) collMark('boss', G.bossId);
  const A = G.ach || { down: 0 };
  const lastH = run.history[run.history.length - 1];
  if (won && G.elite) unlock('elite');
  if (won && G.bossId) {
    run.bossWins = Array.from(new Set((run.bossWins || []).concat(G.bossId))); if (run.bossWins.length >= 6) unlock('slayer');
    meta.bossBeat = Array.from(new Set((meta.bossBeat || []).concat(G.bossId))); saveMeta(); if (Object.keys(E.BOSSES).every(b => meta.bossBeat.includes(b))) unlock('seen_all');
  }
  if (run.history.filter(h => h.rival && h.won).length >= 4) unlock('bad_blood');
  if (won) {
    unlock('first_win');
    if (G.score.opp === 0) unlock('shutout');
    if (A.down >= 3) unlock('comeback');
    const avg = L => L.reduce((a, p) => a + E.ovr(p), 0) / L.length;
    if (avg(G.t.opp.lineup) - avg(G.t.us.lineup) >= 10) unlock('underdog');
  }
  if (run.done) {
    const last = run.history[run.history.length - 1];
    if (run.champion) {
      unlock('champ');
      if (run.losses === 0) unlock('unbeaten');
      if (run.mode === 'season' && (run.pressure || 0) >= 4) unlock('pressure4');
      if (run.mode === 'season' && (run.pressure || 0) >= 8) unlock('pressure8');
      if (run.mode === 'seeded' && run.code) { meta.codeTitles = Array.from(new Set((meta.codeTitles || []).concat(run.code))); saveMeta(); if (meta.codeTitles.length >= 3) unlock('codebreak'); }
    } else if (run.mode !== 'gauntlet' && last && last.stage === 11 && !last.won) unlock('so_close');
    if (meta.titles >= 5) unlock('dynasty');
    if (run.mode === 'gauntlet' && run.wins >= 10) unlock('gauntlet10');
  }
  achRoster();
}
function screenAch() {
  const got = ACH.filter(a => hasAch(a.id)).length;
  const sec = (t, title) => `<div class="sec"><h2>${title}</h2><span class="dim" style="font-size:18px">${ACH.filter(a => a.t === t && hasAch(a.id)).length}/${ACH.filter(a => a.t === t).length}</span></div>
    <div class="achs">${ACH.filter(a => a.t === t).map(a => { const h = hasAch(a.id), hide = t === 'secret' && !h, un = unlocksOf(a.id); return `<div class="ach ${h ? 'got' : ''} ${t}"><div class="an">${hide ? '???' : a.name}</div><div class="ad">${hide ? 'Secret. Keep playing.' : a.desc}</div>${un.length ? `<div class="au">${hide ? 'Unlocks something' : 'Unlocks ' + un.join(', ')}</div>` : ''}${h ? `<div class="aw">${new Date(meta.ach[a.id]).toLocaleDateString()}</div>` : ''}</div>`; }).join('')}</div>`;
  mount(`<div class="screen">
    <div class="top"><h2 class="sp">ACHIEVEMENTS</h2><button class="btn sm" id="back">BACK</button></div>
    <div class="px"><div class="row"><span class="sp y" style="font-size:22px">${got} of ${ACH.length} unlocked</span></div><div class="bar mbar" style="margin-top:6px"><i style="width:${Math.round(100 * got / ACH.length)}%"></i></div></div>
    ${sec('easy', 'ROOKIE')}${sec('hard', 'ALL-STAR')}${sec('secret', 'SECRET')}
  </div>`);
  $('#back').onclick = () => { snd('click'); screenTitle(); };
}

/* ---------- collection: everything in the game, found or not ---------- */
function collMark(kind, id) { if (!id) return; meta.coll = meta.coll || {}; const k = meta.coll[kind] || (meta.coll[kind] = {}); if (!k[id]) { k[id] = Date.now(); saveMeta(); } }
const seen = (kind, id) => !!(meta.coll && meta.coll[kind] && meta.coll[kind][id]);
function screenCollection() {
  const gate = ach => { if (!ach || hasAch(ach)) return null; const a = ACH_BY[ach]; return a ? (a.t === 'secret' ? 'Unlock: a secret achievement' : 'Unlock: ' + a.name + ' (' + a.desc.replace(/\.$/, '') + ')') : 'Locked'; };
  const card = (kind, id, name, desc, ach, extra) => {
    const lock = gate(ach), got = seen(kind, id);
    return `<div class="ach ${got ? 'got' : ''} ${lock ? 'lockd' : ''}"><div class="an">${lock && ACH_BY[ach] && ACH_BY[ach].t === 'secret' ? '???' : name}${extra || ''}</div><div class="ad">${lock && ACH_BY[ach] && ACH_BY[ach].t === 'secret' ? 'Keep playing.' : desc}</div><div class="aw">${lock ? lock : got ? 'FOUND' : 'NOT FOUND YET'}</div></div>`;
  };
  const sec = (title, kind, ids, render) => { const n = ids.filter(id => seen(kind, id)).length; return `<div class="sec"><h2>${title}</h2><span class="dim" style="font-size:18px">${n}/${ids.length}</span></div><div class="achs">${ids.map(render).join('')}</div>`; };
  const R = E.RELICS, T = E.TRICKS, M = E.MANAGERS, B = E.BOSSES;
  mount(`<div class="screen">
    <div class="top"><h2 class="sp">COLLECTION</h2><button class="btn sm" id="back">BACK</button></div>
    <p class="dim">Everything in Hit Points. Found means it showed up on your team or you faced it.</p>
    ${sec('MANAGERS', 'mgr', Object.keys(M), k => card('mgr', k, M[k].name, M[k].desc, M[k].ach))}
    ${sec('RELICS', 'relic', Object.keys(R).sort((a, b) => 'CURL'.indexOf(R[a].tier) - 'CURL'.indexOf(R[b].tier)), k => card('relic', k, R[k].name, R[k].desc, R[k].ach, ' ' + itemBadge(R[k].tier) + (R[k].curse ? ' <span class="r">CURSED</span>' : '')))}
    ${sec('DICE TRICKS', 'trick', Object.keys(T).sort((a, b) => 'CURL'.indexOf(T[a].tier) - 'CURL'.indexOf(T[b].tier)), k => card('trick', k, T[k].name, T[k].desc, T[k].ach, ' ' + itemBadge(T[k].tier)))}
    ${sec('BOSS SKILLS', 'boss', Object.keys(B), k => card('boss', k, B[k].name, B[k].tag + ' Teams: ' + Object.keys(E.TEAM_BOSS).filter(t => E.TEAM_BOSS[t] === k).join(', ') + '.', null))}
  </div>`);
  $('#back').onclick = () => { snd('click'); screenTitle(); };
}

/* ---------- run history ---------- */
function logRun() {
  if (!run || run.logged) return; run.logged = true;
  const mvp = mvpOf(), last = run.history[run.history.length - 1] || {};
  meta.log = [{ at: Date.now(), mode: run.mode, team: run.team, mgr: run.mgr || null, w: run.wins, l: run.losses, champ: !!run.champion, stage: run.stage, pressure: run.pressure || 0, code: run.code || null,
    mvp: mvp ? mvp.name : null, end: run.champion ? null : (last.opp ? `${last.won ? 'W' : 'L'} ${last.us}-${last.them} vs ${last.opp}` : null), crits: (run.rec && run.rec.crits) || 0 }].concat(meta.log || []).slice(0, 60);
  saveMeta();
}
function screenHistory() {
  const L = meta.log || [];
  const games = L.reduce((a, r) => a + r.w + r.l, 0), wins = L.reduce((a, r) => a + r.w, 0);
  const mgrs = {}; L.forEach(r => { if (r.mgr) mgrs[r.mgr] = (mgrs[r.mgr] || 0) + 1; });
  const fav = Object.keys(mgrs).sort((a, b) => mgrs[b] - mgrs[a])[0];
  const modeName = k => (E.MODES[k] || { name: k }).name;
  mount(`<div class="screen">
    <div class="top"><h2 class="sp">RUN HISTORY</h2><button class="btn sm" id="back">BACK</button></div>
    <div class="px" style="font-size:21px;line-height:1.6">
      RUNS <span class="y">${meta.runs || L.length}</span> &middot; TITLES <span class="y">${meta.titles || 0}</span><br>
      GAMES <span class="y">${wins}-${games - wins}</span>${games ? ` <span class="dim">(${Math.round(100 * wins / games)}%)</span>` : ''}<br>
      ${fav ? `FAVORITE MANAGER <span class="y">${E.MANAGERS[fav].name}</span><br>` : ''}
      BEST GAUNTLET <span class="y">${meta.gauntletBest || 0}</span>
    </div>
    ${L.length ? L.map(r => `<div class="px hist ${r.champ ? 'champ' : ''}"><div class="row"><span class="sp y">${r.champ ? 'CHAMPIONS' : modeName(r.mode)}</span><span class="dim">${new Date(r.at).toLocaleDateString()}</span></div>
      <div>${E.teamName(r.team)} &middot; <span class="${r.champ ? 'g' : ''}">${r.w}-${r.l}</span>${r.mode === 'season' && r.pressure ? ' &middot; Pressure ' + r.pressure : ''}${r.code ? ' &middot; CODE ' + r.code.toUpperCase() : ''}</div>
      <div class="dim">${r.mgr ? E.MANAGERS[r.mgr].name + ' &middot; ' : ''}${r.mvp ? 'MVP ' + r.mvp : ''}${r.crits ? ' &middot; ' + r.crits + ' crits' : ''}</div>
      ${r.end ? `<div class="r" style="font-size:18px">Ended: ${r.end}</div>` : ''}</div>`).join('') : '<p class="dim">No finished runs yet.</p>'}
  </div>`);
  $('#back').onclick = () => { snd('click'); screenTitle(); };
}

/* ---------- daily leaderboard ---------- */
function ensurePid() { if (!meta.pid) { meta.pid = newCloudCode() + newCloudCode(); saveMeta(); } return meta.pid; }
async function postDaily() {
  if (!run || run.mode !== 'daily' || run.dailyPosted || !meta.lbName) return false;
  try {
    const r = await fetch('/api/hp/daily', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ day: run.dateKey, pid: ensurePid(), name: meta.lbName, wins: run.wins, losses: run.losses, champ: !!run.champion, team: run.team }) });
    if (!r.ok) return false;
    run.dailyPosted = true; return true;
  } catch (e) { return false; }
}
function askName() {
  return new Promise(res => {
    const m = modal(`<h2>DAILY LEADERBOARD</h2><p style="font-size:20px">Put your name on today's board?</p><input id="lbn" class="cin" maxlength="14" placeholder="NAME" value="${meta.lbName || ''}"><p class="dim" style="font-size:17px">Letters, numbers, spaces. 14 max. Everyone can see it.</p><div class="grid2"><button class="btn" id="no">NO THANKS</button><button class="btn go" id="yes">POST IT</button></div>`);
    $('#no', m).onclick = () => { closeModal(m); res(false); };
    $('#yes', m).onclick = () => { const n = ($('#lbn', m).value || '').trim().replace(/[^A-Za-z0-9 ._-]/g, '').slice(0, 14); if (!n) return; meta.lbName = n; saveMeta(); closeModal(m); res(true); };
  });
}
async function screenLeaderboard(day) {
  day = day || todayKey();
  mount(`<div class="screen"><div class="top"><h2 class="sp">DAILY BOARD</h2><button class="btn sm" id="back">BACK</button></div><p class="dim">Today's Daily Game. Same team, same twists for everyone. Best records first.</p><div id="lb" class="px">Loading...</div></div>`);
  $('#back').onclick = () => { snd('click'); screenTitle(); };
  try {
    const r = await fetch('/api/hp/daily?day=' + encodeURIComponent(day));
    if (!r.ok) throw new Error();
    const rows = (await r.json()).rows || [];
    const me = meta.lbName;
    const lb = $('#lb'); if (!lb) return; // left the screen while it loaded
    lb.innerHTML = rows.length ? `<table class="lbt"><tr class="dim"><th>#</th><th>NAME</th><th>W-L</th><th></th></tr>${rows.map((x, i) => `<tr class="${x.name === me ? 'y' : ''}"><td>${i + 1}</td><td>${x.name.replace(/[<>&]/g, '')}</td><td>${x.wins}-${x.losses}</td><td>${x.champ ? '<span class="g">CHAMP</span>' : ''}</td></tr>`).join('')}</table>` : '<p class="dim">Nobody has finished today\'s Daily Game yet. Be first.</p>';
  } catch (e) { const lb = $('#lb'); if (lb) lb.innerHTML = '<p class="r">Could not load the board. Are you online?</p>'; }
}

/* ---------- trophy case ---------- */
let trophyCache = null;
function trophyIcon() {
  if (trophyCache) return trophyCache;
  const cv = document.createElement('canvas'); cv.width = 16; cv.height = 18;
  const x = cv.getContext('2d'), R = (c, a, b, w, h) => { x.fillStyle = c; x.fillRect(a, b, w, h); };
  R('#b8860b', 2, 1, 12, 1); R('#ffcd75', 3, 2, 10, 6); R('#fff3c4', 4, 3, 2, 4); R('#b8860b', 1, 2, 2, 4); R('#b8860b', 13, 2, 2, 4);
  R('#ffcd75', 4, 8, 8, 1); R('#ffcd75', 5, 9, 6, 1); R('#e0a840', 7, 10, 2, 3); R('#ffcd75', 5, 13, 6, 1);
  R('#5d275d', 4, 14, 8, 3); R('#ffcd75', 6, 15, 4, 1);
  return (trophyCache = cv.toDataURL());
}
function awardTrophy() {
  const best = run.lineup.concat(run.pitchers).reduce((a, p) => (E.ovr(p) > E.ovr(a) ? p : a));
  const ws = run.history[run.history.length - 1] || {};
  meta.trophies.push({ at: Date.now(), team: run.team, mode: run.mode, code: run.code || null, pressure: run.pressure || 0, wins: run.wins, losses: run.losses, mvp: best.name, opp: ws.opp || '', score: ws.us != null ? ws.us + '-' + ws.them : '' });
  run.trophy = true;
}
function trophyCard(t) {
  if (t.legacy) return `<div class="trophy"><img src="${trophyIcon()}" alt=""><div><div class="y">CHAMPIONS</div><div class="dim">Won before the Trophy Case opened.</div></div></div>`;
  const T = E.TEAMS[t.team] || { city: '', nick: '' }, d = new Date(t.at);
  const mode = t.mode === 'seeded' ? 'CODE ' + (t.code || '').toUpperCase() : (E.MODES[t.mode] ? E.MODES[t.mode].name : 'SEASON') + (t.pressure ? ' · PRESSURE ' + t.pressure : '');
  return `<div class="trophy"><img src="${trophyIcon()}" alt=""><div><div class="y">${T.city} ${T.nick}</div><div>${mode}</div>
    <div class="dim">${t.wins}-${t.losses} · beat the ${t.opp}${t.score ? ' ' + t.score : ''} · MVP ${t.mvp}</div><div class="dim">${d.toLocaleDateString()}</div></div></div>`;
}
function screenTrophies() {
  mount(`<div class="screen">
    <div class="top"><h2 class="sp">TROPHY CASE</h2><button class="btn sm" id="back">BACK</button></div>
    ${meta.trophies.length ? meta.trophies.slice().reverse().map(trophyCard).join('') : `<div class="px center"><img class="trophybig" src="${trophyIcon()}" alt=""><p style="font-size:20px;margin-top:8px">Empty, for now. Win a World Series to put a trophy here. It stays forever.</p></div>`}
  </div>`);
  $('#back').onclick = () => { snd('click'); screenTitle(); };
}

/* ---------- end ---------- */
function screenEnd() {
  const champ = run.champion;
  mount(`<div class="screen title">
    ${run.trophy ? `<img class="trophybig shine" src="${trophyIcon()}" alt="World Series trophy"><p class="y" style="font-size:20px">Added to your Trophy Case.</p>` : `<img class="ballbig" src="${ballIcon()}" alt="">`}
    <div class="big">${run.mode === 'gauntlet' ? 'GAUNTLET OVER' : champ ? 'CHAMPIONS!' : 'SEASON OVER'}</div>
    <p class="${champ || run.newBest ? 'g' : 'r'}" style="font-size:23px;line-height:1.4">${run.mode === 'gauntlet' ? 'The ' + E.TEAMS[run.team].nick + ' won ' + run.wins + ' straight-up games.' + (run.newBest ? ' NEW BEST!' : ' Best: ' + meta.gauntletBest + '.') : champ ? 'The ' + E.teamName(run.team) + ' win the World Series. Absolute ballclub.' : (run.stage < 8 ? 'The ' + E.TEAMS[run.team].nick + ' got you fired in game ' + (run.stage + 1) + '.' : 'The ' + E.TEAMS[run.team].nick + ' are out in the ' + E.stageLabel(run, Math.min(run.stage, 11)) + '.')}</p>
    ${run.fansEarned ? `<p class="gold" style="font-size:14px">+${run.fansEarned} FANS</p><p class="dim" style="font-size:18px">Spend them in the Front Office. You have ${meta.fans}.</p>` : ''}
    ${run.unlocked ? `<p class="y" style="font-size:23px">PRESSURE ${run.unlocked} UNLOCKED</p>` : ''}
    ${run.gauntletUnlocked ? '<p class="y" style="font-size:23px">GAUNTLET UNLOCKED</p>' : ''}
    ${run.mode === 'daily' ? '<p class="dim" style="font-size:20px">A new Daily Game drops tomorrow.</p><button class="btn gold" id="lbend">SEE TODAY\'S BOARD</button>' : ''}
    <div class="px" style="width:100%;text-align:left;line-height:1.7;font-size:22px">
      RECORD <span class="y">${run.wins}-${run.losses}</span><br>
      HOME RUNS <span class="y">${run.stats.hr}</span><br>
      RUNS SCORED <span class="y">${run.stats.runs}</span><br>
      STEALS <span class="y">${run.stats.steals}</span><br>
      ${run.stats.slams ? `GRAND SLAMS <span class="y">${run.stats.slams}</span><br>` : ''}
      RELICS <span class="y">${run.relics.map(id => E.RELICS[id].name).join(', ')}</span><br>
      BEST PLAYER <span class="y">${(() => { const b = run.lineup.concat(run.pitchers).reduce((a, p) => (E.ovr(p) > E.ovr(a) ? p : a)); return b.name + ' (' + E.TIERS[tierOf(b)].name + ')'; })()}</span>
    </div>
    ${recapHTML()}
    <button class="btn gold" id="share">SHARE THIS RUN</button>
    <button class="btn go" id="again">NEW RUN</button><button class="btn" id="home">TITLE SCREEN</button>
  </div>`);
  store.del('ddice.run');
  $('#again').onclick = () => { snd('click'); screenModes(); };
  $('#home').onclick = () => { snd('click'); screenTitle(); };
  const lbe = $('#lbend'); if (lbe) lbe.onclick = () => { snd('click'); screenLeaderboard(run.dateKey); };
  $('#share').onclick = async () => {
    snd('click'); const text = recapText();
    try { if (navigator.share) { await navigator.share({ text }); return; } } catch (e) { return; }
    try { await navigator.clipboard.writeText(text); $('#share').textContent = 'COPIED!'; } catch (e) { modal(`<h2>SHARE</h2><textarea style="width:100%;height:160px">${text}</textarea><button class="btn go" id="x">OK</button>`, m => { $('#x', m).onclick = () => closeModal(m); }); }
  };
}
function mvpOf() {
  const ps = Object.values((run.rec && run.rec.ps) || {});
  return ps.length ? ps.reduce((a, p) => (p.h + 2 * p.hr + p.rbi + p.crit > a.h + 2 * a.hr + a.rbi + a.crit ? p : a)) : null;
}
function recapHTML() {
  const R = run.rec || {}, mvp = mvpOf();
  return `<div class="px recap" style="width:100%;text-align:left;font-size:21px;line-height:1.6">
    <h3 class="y">RUN RECAP</h3>
    ${run.mgr ? `MANAGER <span class="y">${E.MANAGERS[run.mgr].name}</span><br>` : ''}
    ${mvp ? `MVP <span class="y">${mvp.name}</span> <span class="dim">${mvp.h} H, ${mvp.hr} HR, ${mvp.rbi} RBI${mvp.crit ? ', ' + mvp.crit + ' crits' : ''}</span><br>` : ''}
    ${R.best ? `BIGGEST HIT <span class="y">${R.best.name}</span> <span class="dim">${R.best.dmg} damage (${({ '1B': 'single', '2B': 'double', '3B': 'triple', HR: 'home run' })[R.best.code]}) vs ${R.best.opp}</span><br>` : ''}
    CRITS <span class="y">${R.crits || 0}</span> &middot; STRIKEOUTS <span class="y">${R.ks || 0}</span><br>
    ${run.tricksUsed ? `TRICKS USED <span class="y">${run.tricksUsed}</span><br>` : ''}
    ${run.code ? `REPLAY CODE <span class="y">${run.code.toUpperCase()}</span>` : ''}
  </div>`;
}
function recapText() {
  const R = run.rec || {}, mvp = mvpOf(), t = E.teamName(run.team);
  return [`HIT POINTS: ${t} went ${run.wins}-${run.losses}${run.champion ? ' and WON THE WORLD SERIES' : ''}.`,
    run.mgr ? 'Manager: ' + E.MANAGERS[run.mgr].name : '',
    mvp ? `MVP: ${mvp.name} (${mvp.h} H, ${mvp.hr} HR)` : '',
    R.best ? `Biggest hit: ${R.best.name}, ${R.best.dmg} damage` : '',
    `Crits: ${R.crits || 0}`,
    run.code ? `Play my code: ${run.code.toUpperCase()}` : '',
    'mathemagic.net/dice'].filter(Boolean).join('\n');
}

/* ---------- boot ---------- */
window.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('gesturestart', e => e.preventDefault());
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !window.__NO_SW) { navigator.serviceWorker.register('/dice/sw.js', { scope: '/dice/' }).catch(() => {}); }
const saved = store.get('ddice.run', null);
if (saved && saved.G) { run = E.normalizeRun(saved); screenTitle(); } else screenTitle();
window.__pt = { E, get run() { return run; }, screenTitle };
})();
