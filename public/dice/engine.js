/* PINE TAR - game engine. Pure logic, no DOM. Works in browser (window.Engine) and Node (module.exports). */
(function (root) {
'use strict';

/* ---------- rng (serializable: state lives in holder.rs) ---------- */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
function rf(h) {
  h.rs = (h.rs + 0x6D2B79F5) | 0;
  let t = h.rs;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const ri = (h, a, b) => a + Math.floor(rf(h) * (b - a + 1));
const pick = (h, arr) => arr[Math.floor(rf(h) * arr.length)];
const chance = (h, p) => rf(h) < p;
const norm = (h, m, s) => { let u = 0; for (let i = 0; i < 4; i++) u += rf(h); return m + (u - 2) * 1.73 * s; };
function sample(h, arr, n) {
  const a = arr.slice(), out = [];
  while (out.length < n && a.length) out.push(a.splice(Math.floor(rf(h) * a.length), 1)[0]);
  return out;
}
/* ---------- dice ----------
   Ratings live under the hood (50 = average); players see 5E-style scores (10 + (rating - 50) / 10, max 20) and modifiers.
   Die ladder: d4 > d6 > d8 > d10 > d12 > 2d8 (index 0-5). */
const DIE = [4, 6, 8, 10, 12, 16];
const DIE_NAME = ['d4', 'd6', 'd8', 'd10', 'd12', '2d8'];
const DIE_MAX = 5;
const scoreOf = r => Math.max(1, Math.min(20, Math.floor(10 + (r - 50) / 10)));
const modOf = r => Math.floor((scoreOf(r) - 10) / 2);
const profOf = lvl => 2 + Math.floor(((lvl || 1) - 1) / 4);
const BASE_AC = 16, BASE_DC = 7, WHIFF = 12, HR_AT = 5, DBL_AT = 3, TRIPLE_SPD = 7, STRETCH_SPD = 5;
function d20Fixed(n) { const a = [0]; for (let k = 1; k <= 20; k++) a.push(k === n ? 1 : 0); return a; }
function d20Pmf(adv, dis) {
  const a = [0];
  for (let k = 1; k <= 20; k++) a.push(adv && !dis ? (k * k - (k - 1) * (k - 1)) / 400 : dis && !adv ? ((21 - k) * (21 - k) - (20 - k) * (20 - k)) / 400 : 1 / 20);
  return a;
}
function dieBase(ix) { // pmf as {value: p}
  const m = {};
  if (ix >= 5) { for (let a = 1; a <= 8; a++) for (let b = 1; b <= 8; b++) m[a + b] = (m[a + b] || 0) + 1 / 64; return m; }
  const n = DIE[ix]; for (let i = 1; i <= n; i++) m[i] = 1 / n; return m;
}
function pmfMax(a) { const ks = Object.keys(a).map(Number).sort((x, y) => x - y), m = {}; let c = 0; const cdf = {}; ks.forEach(k => { c += a[k]; cdf[k] = c; }); let prev = 0; ks.forEach(k => { m[k] = cdf[k] * cdf[k] - prev * prev; prev = cdf[k]; }); return m; }
function pmfConv(a, b, sign) { const m = {}; for (const x in a) for (const y in b) { const k = +x + (sign || 1) * +y; m[k] = (m[k] || 0) + a[x] * b[y]; } return m; }
function powerPmf(ix, adv, reroll1) {
  let m = dieBase(ix);
  if (reroll1 && m[1]) { const p1 = m[1], base = dieBase(ix); m = Object.assign({}, m); delete m[1]; for (const k in base) m[k] = (m[k] || 0) + p1 * base[k]; }
  return adv ? pmfMax(m) : m;
}
function rollDie(h, ix) { return ix >= 5 ? ri(h, 1, 8) + ri(h, 1, 8) : ri(h, 1, DIE[ix]); }
function rollD20(h, adv, dis) {
  const a = ri(h, 1, 20);
  if (adv === dis) return { n: a, rolls: [a] };
  const b = ri(h, 1, 20);
  return { n: adv ? Math.max(a, b) : Math.min(a, b), rolls: [a, b], adv: !!adv, dis: !!dis };
}
function rollPower(h, ix, adv, reroll1) {
  const one = () => { let v = rollDie(h, ix); if (reroll1 && v === 1) v = rollDie(h, ix); return v; };
  if (!adv) { const v = one(); return { n: v, rolls: [v] }; }
  const a = one(), b = one(); return { n: Math.max(a, b), rolls: [a, b], adv: true };
}
const tierDie = t => ({ C: 0, U: 1, R: 2, L: 3 })[t || 'C'] || 0;
/* ---------- pitch mix + handedness ----------
   Every pitcher throws a FASTBALL, a BREAKING ball and a CHANGEUP in his own mix. Hitters can
   sit on one: guess right for ADVANTAGE, guess wrong and the swing is -2. Both come from the
   player's look number, so every existing player already has them. */
const PITCHES = { fb: { name: 'FASTBALL', short: 'FB' }, brk: { name: 'BREAKING', short: 'BRK' }, off: { name: 'CHANGEUP', short: 'CH' } };
const PITCH_KEYS = ['fb', 'brk', 'off'];
const MIX_STYLE = [{ fb: 60, brk: 25, off: 15, style: 'POWER ARM' }, { fb: 30, brk: 50, off: 20, style: 'SPIN DOCTOR' }, { fb: 35, brk: 20, off: 45, style: 'CRAFTY' }];
const WEAK_PITCH = 20;
function mixOf(p) {
  const L = (p && p.look) || 7;
  const st = MIX_STYLE[p && p.trait === 'fireball' ? 0 : p && p.trait === 'sinker' ? 2 : L % 3];
  const j = (Math.floor(L / 3) % 11) - 5, k = Math.floor(L / 33) % 2 ? 'brk' : 'off';
  const m = { fb: st.fb, brk: st.brk, off: st.off }; m.fb += j; m[k] -= j;
  return m;
}
const mixStyle = p => MIX_STYLE[p && p.trait === 'fireball' ? 0 : p && p.trait === 'sinker' ? 2 : ((p && p.look) || 7) % 3].style;
const bestPitch = m => PITCH_KEYS.reduce((a, k) => (m[k] > m[a] ? k : a), 'fb');
/* the mix right now, with situational tells: a winded arm leans on the heater, with two outs he goes to his best pitch */
function mixNow(G, key, p) {
  const m = mixOf(p), tells = [];
  if (gasOf(G, key, p) < 0) { m.fb += 20; tells.push('Winded: leans on the heater'); }
  if (G.outs === 2) { const b = bestPitch(m); m[b] += 10; tells.push('Two outs: goes to his best pitch'); }
  const tot = m.fb + m.brk + m.off;
  PITCH_KEYS.forEach(k => { m[k] = Math.round(100 * m[k] / tot); });
  m.tells = tells;
  return m;
}
function wPitch(h, m) { let r = rf(h) * (m.fb + m.brk + m.off); for (const k of PITCH_KEYS) { r -= m[k]; if (r < 0) return k; } return 'fb'; }
/* you know an enemy pitcher's mix after seeing him twice, or with scouting */
function mixKnown(G, p) {
  if (!p) return false;
  if (G.t.us.pitchers.some(x => x.id === p.id)) return true;
  return (G.seen && G.seen[p.id] >= 2) || G.t.us.relics.includes('scouting') || !!G.film || !!(G.mx && G.mx.tip && G.mx.tip[p.id]);
}
const handOf = p => (p && p.hand) || (((p && p.look) || 7) % 10 < 3 ? 'L' : 'R');

function giveDice(p) {
  if (p.lvl == null) p.lvl = 1;
  if (p.xp == null) p.xp = 0;
  if (p.kind === 'bat') {
    if (p.pd == null) p.pd = tierDie(p.tier);
    if (p.sd == null) p.sd = Math.max(0, Math.min(DIE_MAX, tierDie(p.tier) + (p.spd >= 62 ? 1 : 0) - (p.spd < 42 ? 1 : 0)));
  } else if (p.md == null) p.md = tierDie(p.tier);
  return p;
}
/* levels: XP from games played, wins and big moments */
const xpNeed = lvl => 3 + 2 * lvl;
function gainXP(p, n) {
  giveDice(p); const ups = [];
  p.xp += n;
  while (p.lvl < 20 && p.xp >= xpNeed(p.lvl)) {
    p.xp -= xpNeed(p.lvl); p.lvl++;
    if (p.lvl % 3 === 0) p.dp = (p.dp || 0) + 1; else p.ap = (p.ap || 0) + 1;
    ups.push(p.lvl);
  }
  return ups;
}
const BAT_STATS = ['con', 'pow', 'eye', 'spd', 'def'], PIT_STATS = ['stf', 'ctl', 'sta'];
const DIE_KEYS = { bat: ['pd', 'sd'], pit: ['md'] };
function spendPoint(p, what) {
  giveDice(p);
  if (what === 'pd' || what === 'sd' || what === 'md') {
    if (!(p.dp > 0) || p[what] >= DIE_MAX) return false;
    p[what]++; p.dp--; return true;
  }
  if (!(p.ap > 0)) return false;
  if (what === 'sta') { if (p.sta >= 40) return false; p.sta += 2; }
  else { if (p[what] == null || scoreOf(p[what]) >= 20) return false; p[what] = Math.min(150, p[what] + 10); }
  p.ap--; return true;
}
/* best use of points, for AUTO */
function autoSpend(p) {
  giveDice(p);
  const bat = p.kind === 'bat';
  while (p.dp > 0) { const k = bat ? (p.pd <= p.sd || p.sd >= DIE_MAX ? 'pd' : 'sd') : 'md'; if (!spendPoint(p, k)) break; }
  while (p.ap > 0) {
    const opts = bat ? ['con', 'pow', 'eye'] : ['stf', 'ctl'];
    // push the stat closest to its next modifier step
    const open = opts.filter(s => scoreOf(p[s]) < 20);
    const k = open.find(s => scoreOf(p[s]) % 2 === 1) || open.sort((a, b) => p[a] - p[b])[0];
    if (!k || !spendPoint(p, k)) break;
  }
}
const hashSeed = (a, b) => ((a * 2654435761) ^ (b * 40503 + 977)) | 0;

/* ---------- data ---------- */
let TAKEN = null; // Set of names already on the team being generated
let POOL = null;  // names a code game wants to surface in shops and rewards
let POOL_TIER = null; // when set, only names of the tier being generated, and always used if one exists
function poolPick(h, kind, tier) {
  if (!POOL || !POOL.length) return null;
  const c = POOL.filter(n => { const w = PDB.WHO[n]; return w && w.kind === kind && !(TAKEN && TAKEN.has(n)) && (!POOL_TIER || w.tier === tier); });
  if (!c.length || (!POOL_TIER && !chance(h, 0.6))) return null;
  const n = pick(h, c); if (TAKEN) TAKEN.add(n);
  return { name: n, tier: PDB.WHO[n].tier };
}
const PDB = (typeof module !== 'undefined' && module.exports) ? require('./players.js') : root.PT_PLAYERS;
const TIERS = PDB.TIERS;
/* weighted rarity roll. lift 0..1 shifts odds toward the good stuff */
function rollTier(h, lift, legendX) {
  lift = clamp(lift || 0, 0, 1);
  const w = { C: Math.max(8, 58 - 44 * lift), U: 28 + 6 * lift, R: 11 + 22 * lift, L: (3 + 9 * lift) * (legendX || 1) };
  let r = rf(h) * (w.C + w.U + w.R + w.L);
  for (const t of ['L', 'R', 'U', 'C']) { if ((r -= w[t]) < 0) return t; }
  return 'C';
}
function pickName(h, kind, tier) {
  const list = PDB.DB[kind === 'bat' ? 'bat' : 'pit'][tier || 'C'];
  let n = pick(h, list);
  for (let i = 0; TAKEN && TAKEN.has(n) && i < 12; i++) n = pick(h, list);
  if (TAKEN) TAKEN.add(n);
  return n;
}
const POS = ['C','1B','2B','3B','SS','LF','CF','RF','DH'];

const BAT_TRAITS = {
  clutch:  { name: 'Clutch',    desc: 'Advantage on the swing with a runner in scoring position' },
  slugger: { name: 'Slugger',   desc: 'Rerolls 1s on the Power die' },
  burner:  { name: 'Burner',    desc: 'Speed die +1 size, takes extra bases' },
  eagle:   { name: 'Eagle Eye', desc: '+2 Eye: pitchers need 2 more on Control' },
  contact: { name: 'Bat Ctrl',  desc: `Strikes out only on a miss by ${WHIFF + 1}+` },
};
const PIT_TRAITS = {
  fireball:  { name: 'Fireball',  desc: `Batters strike out on a miss by ${WHIFF - 2}+` },
  sinker:    { name: 'Sinker',    desc: 'Movement die +1 size, more double plays' },
  workhorse: { name: 'Workhorse', desc: '+4 stamina' },
  closer:    { name: 'Closer',    desc: '+2 Stuff in the 9th inning' },
};

const RELICS = {
  pine_tar:    { name: 'Pine Tar',        price: 5, desc: '+1 to every swing roll.',                         fx: (m, r) => { if (r === 'bat') m.swing += 1; } },
  radar_gun:   { name: 'Radar Gun',       price: 5, desc: 'Your pitchers: +1 Stuff.',                           fx: (m, r) => { if (r === 'pit') m.ac += 1; } },
  corked_bat:  { name: 'Corked Bat',      price: 6, desc: `Power die +1 size. Strike out on a miss by ${WHIFF - 2}+.`,  fx: (m, r) => { if (r === 'bat') { m.pdie += 1; m.whiff -= 2; } } },
  eye_black:   { name: 'Eye Black',       price: 5, desc: '+2 Eye: enemy pitchers need 2 more on Control.',  fx: (m, r) => { if (r === 'bat') m.eyeR += 2; } },
  gold_glove:  { name: 'Golden Glove',    price: 6, desc: 'Every enemy hit loses 1 damage.',                 fx: (m, r) => { if (r === 'pit') m.dmgRed += 1; } },
  steal_signs: { name: 'Steal Signs',     price: 5, desc: '+3 to steal and bunt rolls.',                     fx: (m, r) => { if (r === 'bat') m.stealR += 3; } },
  rally_cap:   { name: 'Rally Cap',       price: 6, desc: '+1 swing and +1 damage while trailing.',          fx: (m, r, x) => { if (r === 'bat' && x.trail) { m.swing += 1; m.dmg += 1; } } },
  seeds:       { name: 'Sunflower Seeds', price: 6, desc: '+2 CLUTCH charges every game.' },
  piggy:       { name: 'Piggy Bank',      price: 5, desc: '+3 gold after every win.' },
  bullpen_cart:{ name: 'Bullpen Cart',    price: 6, desc: 'Relievers: +1 Stuff, +4 stamina.',                   fx: (m, r, x) => { if (r === 'pit' && x.pitcher.kind === 'rp') m.ac += 1; } },
  launch:      { name: 'Launch Angle',    price: 6, desc: 'Power die +1 size, -1 to every swing.',           fx: (m, r) => { if (r === 'bat') { m.pdie += 1; m.swing -= 1; } } },
  mulligan:    { name: 'Mulligan Glove',  price: 7, desc: 'Once a game, re-roll an out with a runner in scoring position.' },
  stretch:     { name: '7th Inn. Stretch',price: 7, desc: '+1 swing, +1 damage, +1 Eye in the 8th and later.', fx: (m, r, x) => { if (r === 'bat' && x.inn >= 8) { m.swing += 1; m.dmg += 1; m.eyeR += 1; } } },
  cleats:      { name: 'Spiked Cleats',   price: 5, desc: 'Speed die +1 size for every runner.',             fx: (m, r) => { if (r === 'bat') { m.sdie += 1; m.spd += 10; } } },
  scouting:    { name: 'Scouting Report', price: 6, desc: 'Enemy pitchers: -1 Stuff.',                          fx: (m, r) => { if (r === 'bat') m.oppAc -= 1; } },
  stereo:      { name: 'Clubhouse Stereo', price: 5, desc: 'Nobody sulks: morale can\'t drop below STEADY (40).' },
  hypeman:     { name: 'Hype Man',        price: 5, desc: 'Wins give everyone +12 morale instead of +5.' },
  veteran:     { name: 'Veteran Leader',  price: 6, desc: 'All morale losses are cut in half.' },
  rosin:       { name: 'Rosin Bag',       price: 5, desc: 'Your pitchers: +2 on Control rolls.',             fx: (m, r) => { if (r === 'pit') m.ctlR += 2; } },
  // combo pieces: crit, small ball, power
  loaded_dice: { name: 'Loaded Dice',     price: 6, ach: 'die_up',    desc: 'Your hitters reroll 1s on the Power die.',          fx: (m, r) => { if (r === 'bat') m.reroll1 = true; } },
  snake_eyes:  { name: 'Snake Eyes',      price: 6, ach: 'nat20',     desc: 'Your hitters crit on a natural 19 or 20.',          fx: (m, r) => { if (r === 'bat') m.crit -= 1; } },
  moonshot:    { name: 'Moonshot',        price: 6, ach: 'crit_hr',   desc: 'Your crits add +3 damage.',                         fx: (m, r) => { if (r === 'bat') m.critDmg += 3; } },
  even_steven: { name: 'Even Steven',     price: 5,                   desc: '+2 to every even swing roll.',                      fx: (m, r) => { if (r === 'bat') m.even += 2; } },
  hot_hand:    { name: 'Hot Hand',        price: 6, ach: 'clutch_hit', desc: 'Every hit this inning: +1 swing for the hitters after it (max +3).', fx: (m, r, x) => { if (r === 'bat') m.swing += Math.min(3, x.hot || 0); } },
  two_out:     { name: 'Two-Out Rally',   price: 5, ach: 'walkoff',   desc: '+2 swing with two outs.',                           fx: (m, r, x) => { if (r === 'bat' && x.outs === 2) m.swing += 2; } },
  big_game:    { name: 'Big Game Hunter', price: 6, ach: 'comeback',  desc: 'Against Elites and bosses: +2 swing, +1 Stuff.',    fx: (m, r, x) => { if (x.big) { if (r === 'bat') m.swing += 2; else m.ac += 1; } } },
  ace_hole:    { name: 'Ace in the Hole', price: 6, ach: 'punchout',  desc: 'Your pitchers roll Control with advantage.',        fx: (m, r) => { if (r === 'pit') m.ctlAdv = true; } },
  pockets:     { name: 'Weighted Pockets', price: 5, ach: 'inspire',  desc: 'Start every game with a random dice trick.' },
  // cursed: a big upside with a real cost
  glass_cannon:{ name: 'Glass Cannon',    price: 4, curse: true, ach: 'first_hr', desc: 'CURSED. Power die +2 sizes. Your pitchers: -2 Stuff.', fx: (m, r) => { if (r === 'bat') m.pdie += 2; else m.ac -= 2; } },
  black_cat:   { name: 'Black Cat',       price: 4, curse: true, ach: 'crit_fail', desc: 'CURSED. Crit on 18-20, but a 1, 2 or 3 is always a strikeout.', fx: (m, r) => { if (r === 'bat') { m.crit -= 2; m.autoK = Math.max(m.autoK, 3); } } },
  greedy_owner:{ name: 'Greedy Owner',    price: 3, curse: true, ach: 'hold', desc: 'CURSED. +$4 after every win. Shop prices +1.' },
};
/* achievement-gated content: the UI tells the engine what this player has unlocked */
let UNLOCKED = null;
function setUnlocked(list) { UNLOCKED = list ? list.slice() : null; }
const gateOk = (ach, run) => !ach || !UNLOCKED || (run && (run.mode === 'daily' || run.mode === 'seeded')) || UNLOCKED.includes(ach);
const relicOk = (k, run) => gateOk(RELICS[k].ach, run);

const QUIRKS = {
  ace:      { name: 'Ace Starter',    desc: 'Starting pitcher +2 Stuff.',               fx: (m, r, x) => { if (r === 'pit' && x.pitcher.kind === 'sp') m.ac += 2; } },
  sluggers: { name: 'Sluggers',       desc: 'Power die +1 size.',                    fx: (m, r) => { if (r === 'bat') m.pdie += 1; } },
  speed:    { name: 'Speed Demons',   desc: 'Speed die +1 size, take extra bases.',  fx: (m, r) => { if (r === 'bat') { m.sdie += 1; m.spd += 15; } } },
  lockdown: { name: 'Lockdown Pen',   desc: 'Relievers +2 Stuff.',                      fx: (m, r, x) => { if (r === 'pit' && x.pitcher.kind === 'rp') m.ac += 2; } },
  tight_d:  { name: 'Tight Defense',  desc: 'Your hits lose 1 damage.',              fx: (m, r) => { if (r === 'pit') m.dmgRed += 1; } },
  contact:  { name: 'Contact Club',   desc: `+1 swing, strike out only on a miss by ${WHIFF + 1}+.`, fx: (m, r) => { if (r === 'bat') { m.swing += 1; m.whiff += 1; } } },
  hot:      { name: 'Hot Streak',     desc: '+1 swing, +1 Eye.',                     fx: (m, r) => { if (r === 'bat') { m.swing += 1; m.eyeR += 1; } } },
  clutchy:  { name: 'Ice Veins',      desc: '+2 swing with runners in scoring position.', fx: (m, r, x) => { if (r === 'bat' && x.risp) m.swing += 2; } },
};

const TRAINING = {
  cage:    { name: 'Batting Cage',    desc: '+1 CON to a hitter',  kind: 'bat', stat: 'con', amt: 10 },
  weights: { name: 'Weight Room',     desc: '+1 POW to a hitter',  kind: 'bat', stat: 'pow', amt: 10 },
  film:    { name: 'Film Study',      desc: '+1 EYE to a hitter',  kind: 'bat', stat: 'eye', amt: 10 },
  sprints: { name: 'Sprint Drills',   desc: '+1 SPD to a hitter',  kind: 'bat', stat: 'spd', amt: 10 },
  glove:   { name: 'Glove Work',      desc: '+1 DEF to a hitter',  kind: 'bat', stat: 'def', amt: 10 },
  heat:    { name: 'Bullpen Session', desc: '+1 STF to a pitcher', kind: 'pit', stat: 'stf', amt: 10 },
  command: { name: 'Command Drills',  desc: '+1 CTL to a pitcher', kind: 'pit', stat: 'ctl', amt: 10 },
  cond:    { name: 'Conditioning',    desc: '+3 STA to a pitcher', kind: 'pit', stat: 'sta', amt: 3 },
  pep:     { name: 'Pep Talk',        desc: '+30 morale to any player', kind: 'any', stat: 'mor', amt: 30 },
  pcoach:  { name: 'Power Coach',     desc: 'Power die +1 size for a hitter', kind: 'bat', die: 'pd', cost: 6 },
  scoach:  { name: 'Speed Coach',     desc: 'Speed die +1 size for a hitter', kind: 'bat', die: 'sd', cost: 5 },
  lab:     { name: 'Pitch Lab',       desc: 'Movement die +1 size for a pitcher', kind: 'pit', die: 'md', cost: 6 },
};

const ARCH = {
  small: { name: 'SMALL BALL',    desc: 'Contact, speed and patience. Manufacture runs.', bias: { con: 8, eye: 6, spd: 10, pow: -10 }, pit: 0,  relic: 'steal_signs' },
  slug:  { name: 'THE SLUGGERS',  desc: 'Big power, big whiffs. Live by the long ball.',  bias: { pow: 14, con: -4, eye: -4, spd: -6 }, pit: 0,  relic: 'corked_bat' },
  duel:  { name: 'PITCHING DUEL', desc: 'Ace arm, deep pen, glove-first bats.',           bias: { con: -4, pow: -2, def: 6 },           pit: 11, relic: 'radar_gun' },
};

/* Real cities and leagues, nicknames swapped for synonyms, real team colors [primary, secondary]. */
const TEAMS = {
  BAL: { city: 'Baltimore',     nick: 'Orange Birds',  lg: 'AL', div: 'East',    colors: ['#DF4601', '#1a1c2c'] },
  BOS: { city: 'Boston',        nick: 'Crimson Hose',  lg: 'AL', div: 'East',    colors: ['#BD3039', '#0C2340'] },
  NYY: { city: 'New York',      nick: 'Pinstripes',    lg: 'AL', div: 'East',    colors: ['#0C2340', '#C4CED3'] },
  TB:  { city: 'Tampa Bay',     nick: 'Sunbeams',      lg: 'AL', div: 'East',    colors: ['#092C5C', '#8FBCE6'] },
  TOR: { city: 'Toronto',       nick: 'Bluebirds',     lg: 'AL', div: 'East',    colors: ['#134A8E', '#E8291C'] },
  CWS: { city: 'Chicago',       nick: 'Pale Hose',     lg: 'AL', div: 'Central', colors: ['#27251F', '#C4CED4'] },
  CLE: { city: 'Cleveland',     nick: 'Sentinels',     lg: 'AL', div: 'Central', colors: ['#00385D', '#E50022'] },
  DET: { city: 'Detroit',       nick: 'Big Cats',      lg: 'AL', div: 'Central', colors: ['#0C2340', '#FA4616'] },
  KC:  { city: 'Kansas City',   nick: 'Monarchs',      lg: 'AL', div: 'Central', colors: ['#004687', '#BD9B60'] },
  MIN: { city: 'Minnesota',     nick: 'Doubles',       lg: 'AL', div: 'Central', colors: ['#002B5C', '#D31145'] },
  HOU: { city: 'Houston',       nick: 'Rocketeers',    lg: 'AL', div: 'West',    colors: ['#002D62', '#EB6E1F'] },
  LAA: { city: 'Anaheim',       nick: 'Halos',         lg: 'AL', div: 'West',    colors: ['#BA0021', '#003263'] },
  ATH: { city: 'Sacramento',    nick: 'Elephants',     lg: 'AL', div: 'West',    colors: ['#003831', '#EFB21E'] },
  SEA: { city: 'Seattle',       nick: 'Sailors',       lg: 'AL', div: 'West',    colors: ['#0C2C56', '#005C5C'] },
  TEX: { city: 'Texas',         nick: 'Lawmen',        lg: 'AL', div: 'West',    colors: ['#003278', '#C0111F'] },
  ATL: { city: 'Atlanta',       nick: 'Warriors',      lg: 'NL', div: 'East',    colors: ['#CE1141', '#13274F'] },
  MIA: { city: 'Miami',         nick: 'Swordfish',     lg: 'NL', div: 'East',    colors: ['#00A3E0', '#EF3340'] },
  NYM: { city: 'New York',      nick: 'Metros',        lg: 'NL', div: 'East',    colors: ['#002D72', '#FF5910'] },
  PHI: { city: 'Philadelphia',  nick: 'Liberty',       lg: 'NL', div: 'East',    colors: ['#E81828', '#002D72'] },
  WSH: { city: 'Washington',    nick: 'Senators',      lg: 'NL', div: 'East',    colors: ['#AB0003', '#14225A'] },
  CHC: { city: 'Chicago',       nick: 'Bear Cubs',     lg: 'NL', div: 'Central', colors: ['#0E3386', '#CC3433'] },
  CIN: { city: 'Cincinnati',    nick: 'Redlegs',       lg: 'NL', div: 'Central', colors: ['#C6011F', '#1a1c2c'] },
  MIL: { city: 'Milwaukee',     nick: 'Brewmasters',   lg: 'NL', div: 'Central', colors: ['#12284B', '#FFC52F'] },
  PIT: { city: 'Pittsburgh',    nick: 'Buccos',        lg: 'NL', div: 'Central', colors: ['#27251F', '#FDB827'] },
  STL: { city: 'St. Louis',     nick: 'Redbirds',      lg: 'NL', div: 'Central', colors: ['#C41E3A', '#0C2340'] },
  ARI: { city: 'Arizona',       nick: 'Rattlers',      lg: 'NL', div: 'West',    colors: ['#A71930', '#E3D4AD'] },
  COL: { city: 'Colorado',      nick: 'Peaks',         lg: 'NL', div: 'West',    colors: ['#33006F', '#C4CED4'] },
  LAD: { city: 'Los Angeles',   nick: 'Blue Crew',     lg: 'NL', div: 'West',    colors: ['#005A9C', '#EF3E42'] },
  SD:  { city: 'San Diego',     nick: 'Friars',        lg: 'NL', div: 'West',    colors: ['#2F241D', '#FFC425'] },
  SF:  { city: 'San Francisco', nick: 'Titans',        lg: 'NL', div: 'West',    colors: ['#FD5A1E', '#27251F'] },
};
const LEAGUES = { AL: 'American League', NL: 'National League' };
const teamName = k => TEAMS[k].city + ' ' + TEAMS[k].nick;
function stageLabel(run, st) {
  const lg = TEAMS[run.team] ? TEAMS[run.team].lg : 'AL';
  return ['GAME 1', 'GAME 2', 'GAME 3', 'GAME 4', 'GAME 5', 'GAME 6', 'GAME 7', 'GAME 8', 'WILD CARD', lg + 'DS', lg + 'CS', 'WORLD SERIES'][st];
}
const STAGE_LABELS = ['GAME 1', 'GAME 2', 'GAME 3', 'GAME 4', 'GAME 5', 'GAME 6', 'GAME 7', 'GAME 8', 'WILD CARD', 'DIVISION SERIES', 'LEAGUE CHAMPIONSHIP', 'WORLD SERIES'];
/* 8 league games (division rivals first), 3 league playoff rounds, World Series vs the other league */
function makeSchedule(h, us) {
  const me = TEAMS[us];
  const keys = Object.keys(TEAMS).filter(k => k !== us);
  const rivals = keys.filter(k => TEAMS[k].lg === me.lg && TEAMS[k].div === me.div);
  const league = keys.filter(k => TEAMS[k].lg === me.lg && TEAMS[k].div !== me.div);
  const other = keys.filter(k => TEAMS[k].lg !== me.lg);
  const reg = sample(h, rivals, 4).concat(sample(h, league, 4));
  const po = sample(h, league.concat(rivals), 3);
  return reg.concat(po, [pick(h, other)]);
}
const TOTAL_STAGES = 12;
/* Relic packs: 0 is the starter pool, the rest unlock in the Front Office. */
const RELIC_PACK = { veteran: 1, seeds: 1, piggy: 1, bullpen_cart: 1, rosin: 1, scouting: 1, launch: 2, mulligan: 2, stretch: 2 };
const relicPack = id => RELIC_PACK[id] || 0;
/* Playbook: tactics you earn during a run. You start with NORMAL/CONTACT/POWER and NORMAL/ATTACK. */
const PLAYS = {
  bunt:    { name: 'BUNT SIGN',    side: 'bat', desc: 'Unlocks the sacrifice BUNT.' },
  patient: { name: 'TAKE SIGN',    side: 'bat', desc: 'Unlocks PATIENT at bat: work the count, draw walks.' },
  nibble:  { name: 'NIBBLE',       side: 'pit', desc: 'Unlocks NIBBLE on the mound: pitch around hitters.' },
  ibb:     { name: 'FOUR WIDE',    side: 'pit', desc: 'Unlocks the intentional walk.' },
  infield: { name: 'INFIELD IN',   side: 'pit', desc: 'Unlocks INFIELD IN to cut off runs at the plate.' },
};
/* STEAL is basic baseball: always available. Everything in PLAYS is earned during a run. */
const hasPlay = (run, id) => id === 'steal' || !run.plays || run.plays.includes(id);
/* Front Office: permanent unlocks bought with Fans earned from every run. */
const FRONT_OFFICE = [
  { id: 'daily',     name: 'Daily Game',          desc: 'Unlock the Daily Game mode.', cost: 40, mode: true },
  { id: 'draft',     name: 'Draft Day',           desc: 'Unlock Draft Day: build your roster pick by pick.', cost: 80, mode: true },
  { id: 'franchise', name: 'Franchise Legends',   desc: 'Unlock Franchise Legends: start with your city\'s all-time greats.', cost: 100, mode: true },
  { id: 'trade',     name: 'Trade Desk',          desc: 'Unlock Trade Desk: trade offers and poaching.', cost: 100, mode: true },
  { id: 'gauntlet',  name: 'Gauntlet',            desc: 'Unlock endless Gauntlet. Also unlocks free when you reach the playoffs.', cost: 150, mode: true },
  { id: 'relics1',   name: 'Clubhouse Classics',  desc: '5 new relics join the pool: Sunflower Seeds, Piggy Bank, Bullpen Cart, Rosin Bag, Scouting Report.', cost: 60 },
  { id: 'relics2',   name: 'Superstitions',       desc: '3 big relics join the pool: Launch Angle, Mulligan Glove, 7th Inning Stretch.', cost: 120, req: 'relics1' },
  { id: 'booster',   name: 'Booster Club',        desc: 'Start every run with +$3.', cost: 50 },
  { id: 'playbook',  name: 'Spring Training',     desc: 'Start every run with the BUNT and TAKE signs.', cost: 60 },
  { id: 'bigshop',   name: 'Bigger Shop',         desc: 'One more player for sale in every shop.', cost: 90 },
  { id: 'bullpen',   name: 'Bullpen Coach',       desc: 'Your relievers get +4 STUFF.', cost: 80 },
  { id: 'academy',   name: 'Clutch Academy',      desc: '+1 CLUTCH every game.', cost: 110 },
  { id: 'scouts',    name: 'Scouting Department', desc: 'Rare and Legendary players show up more often.', cost: 120 },
  { id: 'trophy',    name: 'Trophy Case',         desc: '+1 relic slot from the start.', cost: 140 },
];
/* Fans earned at the end of a run */
function fansFor(run) {
  if (run.mode === 'gauntlet') return 8 * run.wins + 5;
  return 10 * run.wins + 3 * Math.min(run.stage, 12) + (run.champion ? 60 : 0) + 5;
}
/* World Series boss. Its gimmick punishes predictable managing. */
/* Every team has a BOSS SKILL. It's small in the regular season, bigger in rivalry and
   Elite games, and grows every playoff round. Level 1 to 6. */
const signsCap = L => Math.min(4, 1 + Math.floor(L / 2));
const half = L => Math.ceil(L / 2);
const BOSSES = {
  signs:    { name: 'THE SIGN STEALERS', tag: 'They read every call you make.',
    rules: L => [`They read your calls. Each READ: -1 to your swing, or +1 to theirs. Up to ${signsCap(L)} READS per call${signsCap(L) >= 3 ? '; at 3, disadvantage' : ''}.`, 'Call something different and the others cool off. CLUTCH can\'t be read. CHANGE SIGNS wipes every READ, once a game.'] },
  shift:    { name: 'THE SHIFT', tag: 'They shift on every hitter.',
    rules: L => ['Weak contact against them is a ground ball. Double plays everywhere.', L >= 3 ? `Every ball you hit loses ${L >= 6 ? 2 : 1} damage.` : null, 'They leave the bunt open: your bunts get +5.'] },
  heat:     { name: 'THE FLAMETHROWERS', tag: 'They throw nothing but gas.',
    rules: L => [`You strike out on a miss by ${WHIFF - (L >= 3 ? 2 : 1)}+, not ${WHIFF}+.`, L >= 2 ? `Every strikeout they get: their pitcher +1 Stuff, up to +${Math.floor(L / 2)}.` : null] },
  charms:   { name: 'THE LUCKY CHARMS', tag: 'They never seem to make an out.',
    rules: L => ['Their hitters crit on a natural 19 or 20.', L >= 3 ? 'Once an inning, they re-roll an at-bat that ends in an out.' : null] },
  aces:     { name: 'THE ACES', tag: 'Their whole staff is nasty.',
    rules: L => [`Their pitchers: +${half(L)} Stuff.`] },
  mashers:  { name: 'THE MASHERS', tag: 'They hit everything hard.',
    rules: L => [L <= 2 ? 'Their hits do +1 damage.' : `Their Power dice: +${L >= 6 ? 2 : 1} size${L >= 6 ? 's' : ''}.`] },
  grinders: { name: 'THE GRINDERS', tag: 'They foul off everything.',
    rules: L => [`Your pitchers need ${half(L)} more on Control against them. Walks pile up.`] },
  comeback: { name: 'THE COMEBACK KIDS', tag: 'They are never out of it.',
    rules: L => [`When they're behind: +${half(L)} to their swing.`] },
};
const TEAM_BOSS = {
  HOU: 'signs', BOS: 'signs', NYY: 'signs', LAD: 'signs',
  TB: 'shift', ATH: 'shift', MIL: 'shift', CLE: 'shift',
  NYM: 'heat', SEA: 'heat', CIN: 'heat', DET: 'heat',
  CHC: 'charms', SF: 'charms', KC: 'charms', PIT: 'charms',
  ATL: 'aces', PHI: 'aces', ARI: 'aces', MIN: 'aces',
  TOR: 'mashers', COL: 'mashers', TEX: 'mashers', BAL: 'mashers',
  STL: 'grinders', SD: 'grinders', CWS: 'grinders',
  MIA: 'comeback', LAA: 'comeback', WSH: 'comeback',
};
const LEVEL_NAME = ['', 'REGULAR SEASON', 'RIVALRY', 'WILD CARD', 'DIVISION SERIES', 'LEAGUE CHAMPIONSHIP', 'WORLD SERIES'];
function bossRules(id, L) { const B = BOSSES[id]; return B ? B.rules(L).filter(Boolean).concat(L >= 3 ? ['Their ace is a Legendary arm.'] : []) : []; }
function bossLevel(run, st, key, elite) {
  const me = TEAMS[run.team], T = TEAMS[key], rival = !!(me && T && me.lg === T.lg && me.div === T.div);
  if (isEndless(run)) return Math.min(6, 1 + Math.floor(st / 8) + (st % 5 === 4 ? 2 : 0) + (rival || elite ? 1 : 0));
  if (st >= 8) return st - 5;
  return rival || elite ? 2 : 1;
}

/* dice tricks: one-use items. Carry up to 3. */
const TRICKS = {
  weighted: { name: 'Weighted Die', side: 'bat', price: 5, desc: 'Your next swing d20 comes up 15.' },
  penny:    { name: 'Lucky Penny',  side: 'bat', price: 4, desc: 'If this at-bat ends in an out, roll it again.' },
  cork:     { name: 'Cork Job',     side: 'bat', price: 4, desc: 'Power die +2 sizes for one swing.' },
  horn:     { name: 'Rally Horn',   side: 'bat', price: 4, act: true, desc: '+2 swing for every hitter, rest of this inning.' },
  film:     { name: 'Game Film',    side: 'bat', price: 4, act: true, ach: 'steal', desc: 'Their pitchers: -2 Stuff for the rest of the game.' },
  spitball: { name: 'Spitball',     side: 'pit', price: 4, desc: 'Their hitter swings with disadvantage and -2.' },
  pickoff:  { name: 'Hidden Ball',  side: 'pit', price: 4, act: true, ach: 'punchout', desc: 'Try to pick off their lead runner: d20 needs 8+.' },
  ice:      { name: 'Ice Bucket',   side: 'pit', price: 3, act: true, desc: 'Your pitcher gets 4 stamina back.' },
};
const TRICK_MAX = 3;

/* ---------- item rarity ----------
   Relics and tricks come Common, Uncommon, Rare or Legendary. Rare items can't show up until
   game 3 of a season and Legendary until game 7; after that the odds keep climbing. */
const TIER_ORDER = ['C', 'U', 'R', 'L'];
const RELIC_TIER = {
  pine_tar: 'C', radar_gun: 'C', eye_black: 'C', rosin: 'C', cleats: 'C', piggy: 'C', stereo: 'C', hypeman: 'C', steal_signs: 'C',
  corked_bat: 'U', gold_glove: 'U', rally_cap: 'U', bullpen_cart: 'U', scouting: 'U', veteran: 'U', even_steven: 'U', two_out: 'U', seeds: 'U', pockets: 'U', greedy_owner: 'U',
  launch: 'R', stretch: 'R', mulligan: 'R', loaded_dice: 'R', hot_hand: 'R', ace_hole: 'R', big_game: 'R', glass_cannon: 'R', black_cat: 'R',
  snake_eyes: 'L', moonshot: 'L',
};
const TRICK_TIER = { ice: 'C', horn: 'C', penny: 'C', spitball: 'U', cork: 'U', film: 'U', pickoff: 'R', weighted: 'R' };
const RELIC_PRICE = { C: 4, U: 5, R: 7, L: 9 }, TRICK_PRICE = { C: 3, U: 4, R: 5, L: 6 };
Object.keys(RELICS).forEach(k => { const t = RELIC_TIER[k] || 'U'; RELICS[k].tier = t; RELICS[k].price = RELIC_PRICE[t] - (RELICS[k].curse ? 1 : 0); });
Object.keys(TRICKS).forEach(k => { const t = TRICK_TIER[k] || 'C'; TRICKS[k].tier = t; TRICKS[k].price = TRICK_PRICE[t]; });
/* the highest rarity that can drop at this point in the run */
function itemCap(run, bump) {
  const st = run.stage || 0;
  const i = isEndless(run) ? (st < 3 ? 1 : st < 8 ? 2 : 3) : (st < 2 ? 1 : st < 6 ? 2 : 3);
  return Math.min(3, i + (bump || 0));
}
/* pick one id from a pool: roll a rarity (better odds deeper in the run), capped, then step down until something fits */
function pickItem(h, run, ids, tierOf, bump) {
  if (!ids.length) return null;
  const lift = isEndless(run) ? Math.min(1, (run.stage || 0) / 30) : Math.min(1, (run.stage || 0) / 14);
  let t = Math.min(TIER_ORDER.indexOf(rollTier(h, lift + (bump ? 0.15 : 0))), itemCap(run, bump));
  for (; t >= 0; t--) { const c = ids.filter(k => tierOf(k) === TIER_ORDER[t]); if (c.length) return pick(h, c); }
  const low = ids.filter(k => TIER_ORDER.indexOf(tierOf(k)) <= itemCap(run, bump));
  return low.length ? pick(h, low) : null;
}
const relicTier = k => RELICS[k].tier, trickTier = k => TRICKS[k].tier;
function pickItems(h, run, ids, tierOf, n, bump) { const pool = ids.slice(), out = []; while (out.length < n && pool.length) { const id = pickItem(h, run, pool, tierOf, bump); if (!id) break; out.push(id); pool.splice(pool.indexOf(id), 1); } return out; }
const trickOk = (k, run) => gateOk(TRICKS[k].ach, run);
function addTrick(run, id) { run.tricks = run.tricks || []; if (run.tricks.length >= TRICK_MAX) return false; run.tricks.push(id); return true; }

/* managers: pick one at the start of a run. Some unlock through achievements. */
const MANAGERS = {
  grinder:   { name: 'THE GRINDER',     desc: '+1 CLUTCH every game.' },
  gambler:   { name: 'THE GAMBLER',     desc: 'A free Lucky Penny every game. Start with $0.' },
  basher:    { name: 'THE BASHER',      ach: 'first_hr', desc: `Every hitter's Power die +1 size. Strike out on a miss by ${WHIFF - 1}+.` },
  magician:  { name: 'THE MAGICIAN',    ach: 'nat20',    desc: 'Your hitters crit on 19-20. Start with a Weighted Die.' },
  shrink:    { name: 'THE SHRINK',      ach: 'inspire',  desc: 'Everyone starts every game at least LOCKED IN: Inspiration for days.' },
  scout:     { name: 'THE SCOUT',       ach: 'sign',     desc: 'Shops show 2 more players, with more Rares and Legends.' },
  professor: { name: 'THE PROFESSOR',   ach: 'punchout', desc: 'Your pitchers roll Control with advantage. Your hitters: +1 Eye.' },
  heir:      { name: 'THE OWNER\'S KID', ach: 'champ',  desc: 'Start with $15 and a cursed relic.' },
};
const mgrOk = (k, run) => gateOk(MANAGERS[k].ach, run);
function mgrFx(m, role, mgr) {
  if (mgr === 'basher' && role === 'bat') { m.pdie += 1; m.whiff -= 1; }
  if (mgr === 'magician' && role === 'bat') m.crit -= 1;
  if (mgr === 'professor') { if (role === 'pit') m.ctlAdv = true; else m.eyeR += 1; }
}
function setManager(run, id) {
  if (!MANAGERS[id]) return false;
  run.mgr = id;
  if (id === 'gambler') run.gold = 0;
  if (id === 'magician') addTrick(run, 'weighted');
  if (id === 'heir') { run.gold += 12; const c = Object.keys(RELICS).filter(k => RELICS[k].curse && !run.relics.includes(k)); if (c.length) run.relics.push(pick(run, c)); }
  if (id === 'scout') run.shop = makeShop(run);
  return true;
}

/* the season map: an off-day stop between games, and some games can be played as an Elite */
const STOPS = {
  shop:   { name: 'BIG SHOP',      desc: 'Two extra items, everything 25% off.' },
  rest:   { name: 'OFF DAY',       desc: 'Everyone +20 morale.' },
  camp:   { name: 'TRAINING CAMP', desc: 'Everyone gains 2 XP.' },
  event:  { name: 'MYSTERY',       desc: 'Something happens in the clubhouse.' },
  dealer: { name: 'TRICK DEALER',  desc: 'Take 1 of 3 dice tricks, free.' },
  bookie: { name: 'THE BOOKIE',    desc: 'Bet on your next game.' },
};
const STOP_W = { shop: 3, rest: 2, camp: 3, event: 1, dealer: 2, bookie: 2 };
function weightedPick(h, W, n) {
  const pool = Object.keys(W), out = [];
  while (out.length < n && pool.length) {
    const tot = pool.reduce((a, k) => a + W[k], 0); let r = rf(h) * tot, i = 0;
    for (; i < pool.length - 1; i++) { r -= W[pool[i]]; if (r < 0) break; }
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}
function makeMap(run) {
  const h = { rs: hashSeed(run.seed, 919) }, endless = isEndless(run), n = endless ? 80 : TOTAL_STAGES, map = [];
  for (let st = 0; st < n; st++) {
    const stops = st === 0 ? [] : weightedPick(h, STOP_W, st % 3 === 0 ? 3 : 2);
    const boss = endless ? st % 10 === 9 : st >= 8;
    map.push({ stops, elite: !boss && st >= 1 && chance(h, 0.55) });
  }
  return map;
}
const stopPending = run => !!(run.map && run.map[run.stage] && run.map[run.stage].stops.length && run.stopTaken !== run.stage && !run.done);
function takeStop(run, id) {
  if (!stopPending(run) || !run.map[run.stage].stops.includes(id)) return null;
  run.stopTaken = run.stage; run.lastStop = id;
  const out = { id, text: '' };
  const club = clubOf(run);
  if (id === 'shop') { run.shop = makeShop(run, { bonus: 2, sale: true }); out.text = 'The shop restocks: two extra items, 25% off.'; }
  if (id === 'rest') { club.forEach(p => bumpMor(p, 20, run.relics)); out.text = 'A day at the beach. Everyone +20 morale.'; }
  if (id === 'camp') { out.ups = []; club.forEach(p => { if (gainXP(p, 2).length) out.ups.push(p.name + ' (LV ' + p.lvl + ')'); }); out.text = 'Two-a-days. Everyone +2 XP.' + (out.ups.length ? ' Level up: ' + out.ups.join(', ') + '.' : ''); }
  if (id === 'event') { run.event = { id: pick(run, Object.keys(EVENTS)) }; out.event = true; }
  if (id === 'dealer') { run.dealer = pickItems(run, run, Object.keys(TRICKS).filter(k => trickOk(k, run)), trickTier, 3); out.dealer = run.dealer; }
  if (id === 'bookie') { run.bets = sample(run, Object.keys(BETS), 3); out.bets = run.bets; }
  return out;
}
function takeDealer(run, i) { const id = run.dealer && run.dealer[i]; run.dealer = null; if (!id) return false; return addTrick(run, id); }

/* wagers from the bookie, settled after the next game */
const BETS = {
  blowout: { name: 'BLOWOUT',       desc: 'Win by 3 or more: +$9. Anything else: -$4.', win: 9, lose: 4, ok: (G, won) => won && G.score.us - G.score.opp >= 3 },
  zeroes:  { name: 'ZEROES',        desc: 'Allow 0 runs: +$10. Otherwise: -$3.',       win: 10, lose: 3, ok: G => G.score.opp === 0 },
  longball:{ name: 'LONG BALL',     desc: 'Hit 2+ homers: +$8. Otherwise: -$3.',        win: 8, lose: 3, ok: G => (G.stats.hr || 0) >= 2 },
  sure:    { name: 'SURE THING',    desc: 'Win: +$5. Lose: -$5.',                       win: 5, lose: 5, ok: (G, won) => won },
  snake:   { name: 'SNAKE CHARMER', desc: 'Roll a natural 20 at the plate: +$7. Otherwise: -$3.', win: 7, lose: 3, ok: G => (G.stats.crits || 0) >= 1 },
};
function placeBet(run, i) { const id = run.bets && run.bets[i]; run.bets = null; if (!id) return false; run.wager = id; return true; }

const READ_CAP = 4;
const readsOf = (G, kind, ap) => Math.min(G.bossId === 'signs' ? signsCap(G.bossLv || 6) : READ_CAP, (G.reads && G.reads[kind] && G.reads[kind][ap]) || 0);
const MODES = {
  season:   { name: 'SEASON',   desc: '12 games: 8 in your league, then 4 playoff rounds. Climb the Pressure ladder.' },
  daily:    { name: 'DAILY GAME', desc: 'Same city, rosters and twists for everyone today. One shot.' },
  gauntlet: { name: 'GAUNTLET', desc: 'Endless. Every game is harder. How many can you win before 3 losses?' },
  draft:    { name: 'DRAFT DAY', desc: 'Build your roster one pick at a time: 12 rounds, every position, pick 1 of 4. Then play a Season.' },
  franchise:{ name: 'FRANCHISE LEGENDS', desc: 'Start with your city\'s all-time greats. A little past their prime. Then play a Season.' },
  seeded:   { name: 'CODE GAME', desc: 'Type a code. Same code, same game, for anyone you share it with.' },
  trade:    { name: 'TRADE DESK', desc: 'A Season where GMs call you between games, and you can poach players off your next opponent.' },
};
const SEASON_LIKE = ['season', 'daily', 'draft', 'franchise', 'trade', 'seeded'];
/* Pre-built code games. Any other code still works: it seeds a normal season everyone can replay. */
const SEEDS = {
  jooz: {
    title: 'TEAM JOOZ',
    desc: '31 Jewish big leaguers, slightly bent. You start with 12. The other 19, Sandy Koufox included, turn up in your shops and free picks.',
    team: 'LAD', relic: 'rally_cap',
    lineup: [['Mike Liebertal', 'C'], ['Hank Greenburg', '1B'], ['Ian Kinslar', '2B'], ['Kevin Youkilus', '3B'], ['Alex Bregmann', 'SS'], ['Ryan Braune', 'LF'], ['Harrison Baider', 'CF'], ['Shawn Greene', 'RF'], ['Joc Pedersen', 'DH']],
    pitchers: ['Max Freid', 'Dean Kremmer', 'Steve Stoan'],
    pool: ['Sandy Koufox', 'Ike Davish', 'Zack Geloff', 'Gabe Kaplar', 'Kevin Pillarr', 'Rowdy Tellas', 'Hunter Bishopp', 'Alex Dickersen', 'Sam Fould', 'Dalton Guthry', 'Ryan Lavarnwey', 'Matt Mervys', 'Al Rosenn', 'Garrett Stubbz', 'Jake Fishmann', 'Rob Kaminski', 'Jared Schuster', 'Jacob Steinmitz', 'Rob Stocke'],
  },
  canada: {
    title: 'TRUE NORTH', team: 'TOR', relic: 'eye_black', dmods: [],
    desc: 'The best Canadians to play in the bigs, eh. Freddie Freedman and a young Vlad Guerrera Jr. are out there somewhere.',
    lineup: [['Russell Martinn', 'C'], ['Joey Vottle', '1B'], ['Brett Lawry', '2B'], ['Corey Koskey', '3B'], ['Abraham Torro', 'SS'], ['Jason Baye', 'LF'], ["Tyler O'Neil", 'CF'], ['Larry Walkar', 'RF'], ['Justin Morneu', 'DH']],
    pitchers: ['Fergie Jenkens', 'Eric Ganye', 'Ryan Dempstar'],
    pool: ['Freddie Freedman', 'Vlad Guerrera Jr.', 'Josh Naylar', 'Bo Naylar', 'Matt Stairz', 'Jeff Franciss', 'James Paxtonn', 'Cal Quantrel', 'John Axfurd', 'Nick Pivettah', 'Rich Hardin', 'Paul Quantril'],
  },
  japan: {
    title: 'SAMURAI SQUAD', team: 'SEA', relic: 'steal_signs', dmods: ['speedway'],
    desc: 'Japan\'s best in MLB, playing small ball on fast legs (+12 SPD for everyone). Shohei Ohtoni is out there. So is Roki Sasakki.',
    lineup: [['Kenji Jojima', 'C'], ['Masataka Yoshido', '1B'], ['Tadahito Iguchy', '2B'], ['Akinori Iwamora', '3B'], ['Kazuo Matsuey', 'SS'], ['Kosuke Fukudomi', 'LF'], ['Seiya Suzuky', 'CF'], ['Ichiro Suzaki', 'RF'], ['Hideki Matsuy', 'DH']],
    pitchers: ['Hideo Nomoh', 'Kazuhiro Sasakee', 'Koji Uehera'],
    pool: ['Shohei Ohtoni', 'Yu Darvesh', 'Masahiro Tanaki', 'Kodai Senka', 'Yoshi Yamamota', 'Shota Imanoga', 'Daisuke Matsuzawa', 'Hiroki Kuroder', 'Roki Sasakki', 'So Taguchy', 'Munetaka Murakame'],
  },
  moneyball: {
    title: 'MONEYBALL', team: 'ATH', relic: 'eye_black', dmods: ['smallmkt'],
    desc: 'The 2002 Elephants: no budget, all on-base. You start with $0 and earn +2 extra per win. Walks are cheap. Use them.',
    lineup: [['Ramon Hernanz', 'C'], ['Scott Hattenberg', '1B'], ['Mark Elliss', '2B'], ['Eric Chavezz', '3B'], ['Miguel Tejadah', 'SS'], ['Terrence Longg', 'LF'], ['Chris Singletin', 'CF'], ['Jermaine Dey', 'RF'], ['David Justis', 'DH']],
    pitchers: ['Barry Zitto', 'Billy Koche', 'Chad Bradferd'],
    pool: ['Tim Hudsen', 'Mark Mulderr', 'Ray Durhamm', 'Jeremy Giambee', 'Mike Magnant', 'Jim Mecirr', 'Carlos Penya', 'Ted Lilley', 'Cory Lidel'],
  },
  idiots: {
    title: 'THE IDIOTS', team: 'BOS', relic: 'rally_cap', dmods: [],
    desc: 'The 2004 Crimson Hose. Down 3-0 and nobody believed. They hit better when they\'re behind. Pedro Martinex and Dave Robertz are out there.',
    lineup: [['Jason Varitech', 'C'], ['Kevin Millarr', '1B'], ['Mark Bellhorne', '2B'], ['Bill Muller', '3B'], ['Orlando Cabrero', 'SS'], ['Manny Ramires', 'LF'], ['Johnny Daemon', 'CF'], ['Trot Nixxon', 'RF'], ['David Ortez', 'DH']],
    pitchers: ['Curt Schilly', 'Keith Foulk', 'Mike Timlinn'],
    pool: ['Pedro Martinex', 'Tim Wakefeld', 'Derek Loew', 'Bronson Arroya', 'Dave Robertz', 'Doug Mientkewicz', 'Gabe Kaplar', 'Pokey Reece', 'Alan Embrey'],
  },
  flix: {
    title: 'SILVER SCREEN ALL-STARS', team: 'CLE', relic: 'rally_cap', dmods: ['juiced'],
    desc: '20 legends of baseball movies. Juiced balls (homers on 1 less damage), like a Hollywood ending. Entering this code also unlocks all 20 into every future game.',
    lineup: [['Dottie Hinsen', 'C'], ['Crash Davys', '1B'], ['Kelly Leek', '2B'], ['Roger Dornn', '3B'], ['Leon Cartter', 'SS'], ['Pedro Cerranno', 'LF'], ['Willie Mays Hays', 'CF'], ['Roy Hobbz', 'RF'], ['Jimmy Duggan', 'DH']],
    pitchers: ['Billy Chappel', 'Nuke LaLoosch', 'Wild Thing Vaughnn'],
    pool: ['Benny the Jet', 'Jake Tayler', 'Ham Portter', 'Moonlight Grahamm', 'Henry Rowengardner', 'Amanda Wurlitzer', 'Steve Nebraskah', 'Bingo Longg'],
  },
  nlb: {
    title: 'NEGRO LEAGUES LEGENDS', team: 'KC', relic: 'cleats', dmods: ['speedway'],
    desc: 'The Kansas City Monarchs and the greats of the Negro Leagues, finally getting their due. Fast and fearless (Speed die +1 size). Josh Gibsun, Satchel Paage and Oscar Charlstone are out there.',
    lineup: [['Biz Mackie', 'C'], ['Buck Leonardo', '1B'], ['Newt Allan', '2B'], ['Judy Johnsen', '3B'], ['Willie Welles', 'SS'], ['Turkey Stearns', 'LF'], ['Cool Papa Belle', 'CF'], ['Martin Dihego', 'RF'], ['Mule Suttle', 'DH']],
    pitchers: ['Bullet Rogann', 'Hilton Smyth', 'Ray Browne'],
    pool: ['Josh Gibsun', 'Satchel Paage', 'Oscar Charlstone', 'Pop Loyd', 'Smokey Joe Willams', 'Ray Dandrige', 'Monte Irvine', 'Larry Dobie', 'Jackie Robinsen', 'Leon Daye'],
  },
  murderers: {
    title: "MURDERERS' ROW", team: 'NYY', relic: 'launch', dmods: ['bandbox'],
    desc: "The 1927 Pinstripes, maybe the best lineup ever assembled. Every park is a bandbox (Power die +1 size). Herb Pennok is still out there.",
    lineup: [['Pat Collinz', 'C'], ['Lou Gerig', '1B'], ['Tony Lazzari', '2B'], ['Joe Dugann', '3B'], ['Mark Koenigg', 'SS'], ['Bob Meusell', 'LF'], ['Earle Combes', 'CF'], ['Babe Ruthe', 'RF'], ['Ben Paschall', 'DH']],
    pitchers: ['Waite Hoit', 'Urban Shoker', 'Wilcy Moor'],
    pool: ['Herb Pennok', 'Dutch Reuther', 'George Pipgrass', 'Benny Bengo', 'Mike Gazela', 'Cedric Durrst', 'Myles Tomas'],
  },
  bigred: {
    title: 'THE BIG RED MACHINE', team: 'CIN', relic: 'pine_tar', dmods: [],
    desc: 'The 1975-76 Cincinnati machine: Benchley, Rosey, Morgen, Pereza. The lineup carries a thin rotation. Find arms.',
    lineup: [['Johnny Benchley', 'C'], ['Tony Pereza', '1B'], ['Joe Morgen', '2B'], ['Pete Rosey', '3B'], ['Dave Concepcian', 'SS'], ['George Fostor', 'LF'], ['Cesar Geronimoh', 'CF'], ['Ken Griffly Sr.', 'RF'], ['Dan Driesen', 'DH']],
    pitchers: ['Don Gulett', 'Pedro Borbonn', 'Rawly Eastwik'],
    pool: ['Gary Nolen', 'Jack Billingam', 'Fred Normann', 'Pat Zachary', 'Doug Flinn', 'Merv Rettenmond'],
  },
  amazins: {
    title: "THE AMAZIN' 62s", team: 'NYM', relic: 'rally_cap', dmods: ['smallmkt'],
    desc: 'The 1962 Metros went 40-120. Small Market: start broke, earn your way. Can you do what they could not? Hard mode.',
    lineup: [['Choo Choo Colman', 'C'], ['Marv Thronebury', '1B'], ['Charlie Neale', '2B'], ['Felix Mantila', '3B'], ['Elio Chacone', 'SS'], ['Frank Tomas', 'LF'], ['Richie Ashburnn', 'CF'], ['Jim Hickmann', 'RF'], ['Gil Hodgez', 'DH']],
    pitchers: ['Roger Craigg', 'Al Jacksen', 'Craig Andersen'],
    pool: ['Jay Hooke', 'Don Zimmerr', 'Hobie Landreth', 'Rod Kanel', 'Ed Kranpool', 'Bob Millar'],
  },
  billygoat: {
    title: 'CURSE BREAKERS', team: 'CHC', relic: 'mulligan', dmods: [],
    desc: '108 years, one goat, one rain delay. The 2016 Bear Cubs. Mulligan Glove included, because you will need a second chance.',
    lineup: [['Willson Contreraz', 'C'], ['Anthony Rizzoh', '1B'], ['Javy Baes', '2B'], ['Kris Brynt', '3B'], ['Addison Russel', 'SS'], ['Ben Zobrest', 'LF'], ['Dexter Fowlar', 'CF'], ['Jason Heywood', 'RF'], ['Kyle Schwarbar', 'DH']],
    pitchers: ['Jon Lestor', 'Kyle Hendrix', 'Aroldis Chapmen'],
    pool: ['Jake Arieta', 'John Lackie', 'David Rosse', 'Miguel Monterro', 'Hector Rondan', 'Mike Montgomerie'],
  },
  aagpbl: {
    title: 'A LEAGUE OF THEIR OWN', team: 'MIL', relic: 'steal_signs', dmods: ['speedway'],
    desc: 'The All-American Girls league and the women who broke in. Run everything (Speed die +1 size). Jackie Mitchel, who struck out Ruth and Gehrig, is still out there.',
    lineup: [['Pepper Pair', 'C'], ['Dottie Kamenshik', '1B'], ['Sophie Kuris', '2B'], ['Betty Fosse', '3B'], ['Dottie Schroder', 'SS'], ['Doris Samms', 'LF'], ['Joanne Weavor', 'CF'], ['Connie Morgann', 'RF'], ['Toni Stonne', 'DH']],
    pitchers: ['Jean Fautt', 'Connie Wisnewski', 'Maybelle Blaire'],
    pool: ['Peanut Johnsonn', 'Jackie Mitchel', 'Mary Pratte', 'Lois Florrich', 'Ila Bordars', 'Kelsie Whitmor'],
  },
  brothers: {
    title: 'BAND OF BROTHERS', team: 'SF', relic: 'veteran', dmods: [],
    desc: 'Family business: DiMadgios, Arons, Alus, Ripkins, Neikros, Perris, Molinos, Deens and Uptonns. Collect the set.',
    lineup: [['Bengie Molino', 'C'], ['Tommie Aron', '1B'], ['Bret Boonee', '2B'], ['Aaron Boon', '3B'], ['Cal Ripkin Jr.', 'SS'], ['Felipe Alu', 'LF'], ['Joe DiMadgio', 'CF'], ['Hank Aron', 'RF'], ['Matty Alu', 'DH']],
    pitchers: ['Gaylord Perri', 'Phil Neikro', 'Joe Neikro'],
    pool: ['Jim Perri', 'Dom DiMadgio', 'Vince DiMadgio', 'Billy Ripkin', 'Jesus Alu', 'Yadier Molena', 'Jose Molino', 'Paul Deen', 'Dizzy Deen', 'B.J. Uptonn', 'Justin Uptonn'],
  },
};
const normCode = c => String(c || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20);
function codeSeed(code) { let h = 2166136261; for (const ch of normCode(code)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h | 0; }
function codeInfo(code) {
  const c = normCode(code); if (!c) return null;
  const seed = codeSeed(c), known = SEEDS[c];
  const team = known ? known.team : Object.keys(TEAMS)[Math.abs(hashSeed(seed, 5)) % Object.keys(TEAMS).length];
  return { code: c, seed, team, known: known || null };
}
function makeSeedTeam(code) {
  const info = codeInfo(code); if (!info || !info.known) return null;
  const K = info.known, h = { rs: hashSeed(info.seed, 4243) };
  const who = n => PDB.WHO[n] || { kind: 'bat', tier: 'C' };
  const age = t => TIERS[t].boost * 0.45;
  const lineup = K.lineup.map(([n, pos]) => setPos(genBatter(h, 45 - age(who(n).tier), null, 0.3, who(n).tier, n), pos));
  const pitchers = K.pitchers.map((n, i) => genPitcher(h, (i === 0 ? 47 : 45) - age(who(n).tier), i === 0 ? 'sp' : 'rp', 0.3, who(n).tier, n));
  return { lineup, pitchers, relic: K.relic, pool: K.pool.slice(), positions: K.lineup.map(x => x[1]), dmods: (K.dmods || []).slice() };
}
const PRESSURE = [
  { name: 'ROOKIE',     desc: 'The standard season.' },
  { name: 'PRESSURE 1', desc: 'Opponents +3 across the board.' },
  { name: 'PRESSURE 2', desc: 'Start with $0.' },
  { name: 'PRESSURE 3', desc: 'Shop prices +1.' },
  { name: 'PRESSURE 4', desc: 'Every opponent brings an extra trick.' },
  { name: 'PRESSURE 5', desc: 'Only 2 CLUTCH charges per game.' },
  { name: 'PRESSURE 6', desc: 'Free picks offer 2 choices, not 3.' },
  { name: 'PRESSURE 7', desc: 'Only 2 losses allowed.' },
  { name: 'PRESSURE 8', desc: 'The World Series opponent is stacked.' },
];
const DAILY_MODS = {
  juiced:   { name: 'Juiced Balls',        desc: 'Home runs on 1 less damage for everyone.' },
  deadarms: { name: 'Dead Arms',           desc: 'Every pitcher -4 stamina.' },
  bandbox:  { name: 'Bandbox Parks',       desc: 'Power die +1 size for every hitter.' },
  smallmkt: { name: 'Small Market',        desc: 'Start with $0, +2 gold per win.' },
  quick:    { name: 'Rain-Shortened',      desc: 'Games start in the 8th: just 2 innings.' },
  deep:     { name: 'Deep Pockets',        desc: 'Start with $12, shop prices +1.' },
  oldtimers:{ name: 'Old-Timers Day',      desc: 'Legends show up 3x as often.' },
  speedway: { name: 'Speedway',            desc: 'Speed die +1 size for every runner.' },
  aces:     { name: 'Year of the Pitcher', desc: '+1 Stuff for every pitcher.' },
};
function buildCfg(mode, pressure, dmods, perks) {
  const P = mode === 'season' ? (pressure || 0) : 0;
  const c = { oppBoost: 0, startGold: 3, priceUp: 0, extraQuirk: 0, clutch: 3, rewardN: 3, maxLosses: 3, wsBoost: 0,
    hr: 1, sta: 0, pow: 0, spd: 0, stf: 0, gameLen: GAME_LEN, startInn: START_INN, winGold: 0, legendX: 1,
    relicPack: 0, shopBonus: 0, rpStf: 0, slotBonus: 0, scoutLift: 0, startPlays: [] };
  // daily runs are the same for everyone: no perks, full relic pool, full playbook
  const pk = mode === 'daily' || mode === 'seeded' ? null : (perks || []);
  if (!pk) { c.relicPack = 2; c.startPlays = Object.keys(PLAYS); }
  else {
    if (pk.includes('relics1')) c.relicPack = 1;
    if (pk.includes('relics2')) c.relicPack = 2;
    if (pk.includes('booster')) c.startGold += 3;
    if (pk.includes('playbook')) c.startPlays.push('bunt', 'patient');
    if (pk.includes('bigshop')) c.shopBonus = 1;
    if (pk.includes('bullpen')) c.rpStf = 4;
    if (pk.includes('academy')) c.clutch += 1;
    if (pk.includes('scouts')) c.scoutLift = 0.15;
    if (pk.includes('trophy')) c.slotBonus = 1;
  }
  if (P >= 1) c.oppBoost += 3;
  if (P >= 2) c.startGold = Math.max(0, c.startGold - 3);
  if (P >= 3) c.priceUp += 1;
  if (P >= 4) c.extraQuirk += 1;
  if (P >= 5) c.clutch -= 1;
  if (P >= 6) c.rewardN = 2;
  if (P >= 7) c.maxLosses = 2;
  if (P >= 8) c.wsBoost = 6;
  (dmods || []).forEach(m => {
    if (m === 'juiced') c.hrT = (c.hrT || 0) - 1;
    if (m === 'deadarms') c.sta -= 4;
    if (m === 'bandbox') c.pdie = (c.pdie || 0) + 1;
    if (m === 'smallmkt') { c.startGold = 0; c.winGold += 2; }
    if (m === 'quick') c.startInn = 8;
    if (m === 'deep') { c.startGold = 12; c.priceUp += 1; }
    if (m === 'oldtimers') c.legendX = 3;
    if (m === 'speedway') { c.spd += 12; c.sdie = (c.sdie || 0) + 1; }
    if (m === 'aces') c.ac = (c.ac || 0) + 1;
  });
  return c;
}
function dailyInfo(dateKey) {
  const n = parseInt(String(dateKey).replace(/\D/g, ''), 10) || 1;
  const h = { rs: hashSeed(n, 31337) };
  const keys = Object.keys(TEAMS);
  return { seed: hashSeed(n, 99), team: pick(h, keys), dmods: sample(h, Object.keys(DAILY_MODS), 2), dateKey };
}
const cfgOf = run => run.cfg || buildCfg('season', 0, []);
const isEndless = run => run.mode === 'gauntlet';
const MAX_LOSSES = 3;
/* Every game picks up in the top of the 7th, scoreless through 6: three innings to win it. */
const GAME_LEN = 9;
const START_INN = 7;

/* ---------- morale ----------
   Every player on your club has morale 0-100 (starts 50). Mood shifts their ratings.
   Big games, big swings and your decisions move it. */
const MOODS = [
  { min: 80, name: 'FIRED UP',   mod: 4,  cls: 'mf' },
  { min: 60, name: 'LOCKED IN',  mod: 2,  cls: 'ml' },
  { min: 40, name: 'STEADY',     mod: 0,  cls: 'ms' },
  { min: 20, name: 'FRUSTRATED', mod: -3, cls: 'mr' },
  { min: -1, name: 'SLUMPING',   mod: -6, cls: 'mz' },
];
const morOf = p => (p && p.mor != null ? p.mor : 50);
const moodOf = p => MOODS.find(m => morOf(p) >= m.min);
function bumpMor(p, d, relics) {
  if (!p || !d) return;
  relics = relics || [];
  if (d < 0 && relics.includes('veteran')) d = Math.round(d / 2);
  let v = Math.max(0, Math.min(100, morOf(p) + d));
  if (relics.includes('stereo')) v = Math.max(40, v);
  p.mor = v;
}
function teamMorale(players) { return Math.round(players.reduce((a, p) => a + morOf(p), 0) / players.length); }
/* Inspiration: a LOCKED IN hitter banks a d4 each game, FIRED UP banks a d6. Spend it on one swing. */
function inspDie(p) { const m = morOf(p); return m >= 80 ? 6 : m >= 60 ? 4 : 0; }
/* positions: every hitter has a natural spot (pos) and the spot he's playing (fpos) */
const POS_W = [['C', 12], ['1B', 11], ['2B', 11], ['3B', 11], ['SS', 11], ['LF', 11], ['CF', 11], ['RF', 11], ['DH', 11]];
function rollPos(h) { let r = rf(h) * 100; for (const [p, w] of POS_W) { if ((r -= w) < 0) return p; } return 'DH'; }
function outOfPos(p) {
  const f = p.fpos || p.pos; if (!f || f === 'DH' || !p.pos || p.pos === f) return 0;
  if (p.pos === 'DH') return 12;
  return f === 'C' || f === 'SS' ? 15 : 8;
}
function teamDef(lineup) {
  const f = lineup.filter((p, i) => (p.fpos || p.pos || POS[i]) !== 'DH');
  return f.reduce((a, p) => a + p.def - outOfPos(p), 0) / Math.max(1, f.length);
}

/* ---------- players ---------- */
const newId = h => 'p' + Math.floor(rf(h) * 1e9).toString(36);
function traitChance(traitP, tier) {
  const t = TIERS[tier].trait;
  if (traitP == null) return t;
  if (traitP === 0) return tier === 'L' ? 1 : 0;
  return Math.max(traitP, t);
}
const setPos = (p, pos) => { p.pos = p.fpos = pos; return p; };
function genBatter(h, q, bias, traitP, tier, fixedName) {
  bias = bias || {}; tier = tier || 'C';
  if (!fixedName) { const pp = poolPick(h, 'bat', tier); if (pp) { fixedName = pp.name; tier = pp.tier; } }
  const bq = q + TIERS[tier].boost;
  const g = k => clamp(Math.round(norm(h, bq + (bias[k] || 0), 8)), 20, 99);
  const p = { id: newId(h), kind: 'bat', tier, name: fixedName || pickName(h, 'bat', tier), con: g('con'), pow: g('pow'), eye: g('eye'), spd: g('spd'), def: g('def'), trait: null, look: ri(h, 1, 999999), pos: rollPos(h), mor: 50 };
  p.fpos = p.pos;
  if (chance(h, traitChance(traitP, tier))) p.trait = pick(h, Object.keys(BAT_TRAITS));
  return giveDice(p);
}
function genPitcher(h, q, kind, traitP, tier, fixedName) {
  tier = tier || 'C';
  if (!fixedName) { const pp = poolPick(h, 'pit', tier); if (pp) { fixedName = pp.name; tier = pp.tier; } }
  const bq = q + TIERS[tier].boost;
  const g = (m) => clamp(Math.round(norm(h, m, 8)), 20, 99);
  const p = { id: newId(h), kind, tier, name: fixedName || pickName(h, 'pit', tier), stf: g(bq), ctl: g(bq), sta: (kind === 'sp' ? ri(h, 13, 19) : ri(h, 5, 8)) + (tier === 'L' ? 2 : tier === 'R' ? 1 : 0), trait: null, look: ri(h, 1, 999999) };
  if (chance(h, traitChance(traitP, tier))) {
    const keys = Object.keys(PIT_TRAITS).filter(k => k !== 'closer' || kind === 'rp');
    p.trait = pick(h, keys);
  }
  return giveDice(p);
}
const ovr = p => p.kind === 'bat'
  ? Math.round((p.con * 1.3 + p.pow * 1.1 + p.eye * 0.8 + p.spd * 0.4 + p.def * 0.4) / 4 + 3 * ((p.pd || 0) - tierDie(p.tier)) + ((p.sd || 0) - 1) + 2 * ((p.lvl || 1) - 1))
  : Math.round((p.stf * 1.6 + p.ctl * 1.1 + Math.min(99, p.sta * 3.5) * 0.3) / 3 + 3 * ((p.md || 0) - tierDie(p.tier)) + 2 * ((p.lvl || 1) - 1));
const TIER_PREMIUM = { C: 0, U: 1, R: 2, L: 4 };
const playerPrice = (p, stage) => clamp(Math.round(4 + (ovr(p) - (stage == null ? 50 : 47 + Math.min(stage, 14) * 1.9 + Math.max(0, stage - 14))) / 3) + (TIER_PREMIUM[p.tier || 'C'] || 0), 3, 14);

/* ---------- run (the roguelite layer) ---------- */
function makeStartTeam(h, key) {
  const a = ARCH[key];
  TAKEN = new Set();
  const uSlots = sample(h, [0, 1, 2, 3, 4, 5, 6, 7, 8], 2);
  const lineup = POS.map((_, i) => setPos(genBatter(h, 49, a.bias, 0.2, uSlots.includes(i) ? 'U' : 'C'), POS[i]));
  const pitchers = [genPitcher(h, 51 + a.pit, 'sp', 0.4, 'U'), genPitcher(h, 50 + a.pit, 'rp', 0.3), genPitcher(h, 48 + a.pit, 'rp', 0.3)];
  TAKEN = null;
  return { lineup, pitchers };
}
function newDraft(seed) {
  const h = { rs: seed | 0 };
  return Object.keys(ARCH).map(k => ({ key: k, name: ARCH[k].name, desc: ARCH[k].desc, relic: ARCH[k].relic, team: makeStartTeam(h, k) }));
}
function startRun(opt, seed, teamKey, o) {
  o = o || {};
  if (!TEAMS[teamKey]) teamKey = 'BOS';
  const mode = o.mode || 'season', pressure = o.pressure || 0, dmods = o.dmods || [];
  const cfg = buildCfg(mode, pressure, dmods, o.perks);
  const sig = { small: 'bunt', slug: 'patient', duel: 'nibble' }[opt.key];
  const run = {
    v: 3, mode, pressure, dmods, dateKey: o.dateKey || null, cfg, code: o.code || null, namePool: o.namePool || null, clutchBonus: 0, lossBonus: 0, nextQuirk: 0, event: null, lastEventStage: -9,
    seed: seed | 0, rs: hashSeed(seed, 7), arch: opt.key, team: teamKey, schedule: null, stage: 0, wins: 0, losses: 0, gold: cfg.startGold,
    lineup: opt.team.lineup, pitchers: opt.team.pitchers, relics: [opt.relic],
    plays: Array.from(new Set(cfg.startPlays.concat(sig ? [sig] : []))),
    phase: 'club', shop: null, rewards: null, rerolls: 0, done: false, champion: false, history: [], G: null,
    stats: { hr: 0, runs: 0, steals: 0 },
  };
  run.schedule = makeSchedule(run, teamKey);
  run.map = makeMap(run); run.stopTaken = -1; run.tricks = []; run.mgr = null; run.rec = { ps: {}, crits: 0, best: null, ks: 0 };
  { const hb = { rs: hashSeed(seed, 31) }; TAKEN = rosterNames(run); run.bench = [genBatter(hb, 44, null, 0.2, 'C')]; TAKEN = null; }
  run.shop = makeShop(run);
  if (mode === 'trade') run.trades = makeTradeOffers(run);
  return run;
}
/* ---------- franchise legends ---------- */
function makeFranchiseTeam(seed, teamKey) {
  const h = { rs: hashSeed(seed, 4242) }, F = PDB.FR[teamKey] || PDB.FR.BOS;
  const age = t => TIERS[t].boost * 0.45; // past their prime: legends start strong, not broken
  const hit = sample(h, F.bat, 9), pit = sample(h, F.pit, 3);
  const lineup = hit.map((x, i) => setPos(genBatter(h, 45 - age(x.tier), null, 0.3, x.tier, x.name), POS[i]));
  const sp = pit.reduce((a, x) => (TIERS[x.tier].boost > TIERS[a.tier].boost ? x : a), pit[0]);
  const rest = pit.filter(x => x !== sp);
  const pitchers = [genPitcher(h, 47 - age(sp.tier), 'sp', 0.3, sp.tier, sp.name)].concat(rest.map(x => genPitcher(h, 45 - age(x.tier), 'rp', 0.3, x.tier, x.name)));
  return { lineup, pitchers };
}
function relicChoices(seed, pack) { return sample({ rs: hashSeed(seed, 31) }, Object.keys(RELICS).filter(k => k !== 'piggy' && !RELICS[k].curse && relicOk(k) && relicPack(k) <= (pack || 0) && 'CU'.includes(RELICS[k].tier)), 3); }

/* ---------- draft day ---------- */
const DRAFT_SLOTS = POS.concat(['SP', 'RP', 'RP']);
function draftRound(seed, round, takenNames) {
  const h = { rs: hashSeed(seed, 9000 + round) };
  TAKEN = new Set(takenNames || []);
  const slot = DRAFT_SLOTS[round], out = [];
  for (let i = 0; i < 4; i++) {
    const t = rollTier(h, 0.1);
    out.push(slot === 'SP' || slot === 'RP' ? genPitcher(h, slot === 'SP' ? 46 : 44, slot.toLowerCase(), 0.3, t) : setPos(genBatter(h, 44, null, 0.3, t), slot));
  }
  TAKEN = null;
  return { slot, options: out };
}

/* ---------- trade desk ---------- */
let TAGGED = null;
function taggedNames() { if (!TAGGED) { TAGGED = new Set(); Object.values(PDB.FR).forEach(F => F.bat.concat(F.pit).forEach(x => TAGGED.add(x.name))); } return TAGGED; }
function makeTradeTeam(seed, teamKey) {
  const h = { rs: hashSeed(seed, 7777) }, F = PDB.FR[teamKey] || PDB.FR.BOS;
  const tiers = sample(h, ['R', 'U', 'U', 'C', 'C', 'C', 'C', 'C', 'C', 'C', 'C', 'C'], 12); // shuffled: 9 hitters + 3 arms
  TAKEN = new Set();
  const tagged = taggedNames();
  const named = (kind, tier) => {
    const c = F[kind].filter(x => x.tier === tier && !TAKEN.has(x.name));
    if (c.length) { const x = pick(h, c); TAKEN.add(x.name); return x.name; }
    // franchise ran out at this tier: use a journeyman who isn't tied to another club
    const g = PDB.DB[kind][tier].filter(n => !tagged.has(n) && !TAKEN.has(n));
    if (!g.length) return null;
    const n = pick(h, g); TAKEN.add(n); return n;
  };
  const lineup = POS.map((pos, i) => setPos(genBatter(h, 47, null, 0.25, tiers[i], named('bat', tiers[i])), pos));
  const pitchers = [0, 1, 2].map(j => { const t = tiers[9 + j]; return genPitcher(h, j === 0 ? 48 : 46, j === 0 ? 'sp' : 'rp', 0.3, t, named('pit', t)); });
  TAKEN = null;
  return { lineup, pitchers };
}
const TV = { C: 0, U: 2, R: 4, L: 8 };
const tradeValue = p => ovr(p) + TV[p.tier || 'C'];
function makeTradeOffers(run, n, hh) {
  const h = hh || run, offers = [];
  const teams = Object.keys(TEAMS).filter(k => k !== run.team && k !== run.schedule[run.stage]);
  const used = new Set();
  TAKEN = rosterNames(run);
  for (let i = 0; i < (n || 2); i++) {
    const isBat = chance(h, 0.7), arr = isBat ? run.lineup : run.pitchers;
    let idx = ri(h, 0, arr.length - 1); if (used.has(isBat + ':' + idx)) idx = (idx + 1) % arr.length; used.add(isBat + ':' + idx);
    const mine = arr[idx], delta = ri(h, -3, 6), tier = rollTier(h, 0.3);
    const q = tradeValue(mine) + delta - TV[tier] - TIERS[tier].boost;
    const p = isBat ? genBatter(h, q, null, 0.4, tier) : genPitcher(h, q, mine.kind === 'sp' ? 'sp' : 'rp', 0.4, tier);
    offers.push({ team: pick(h, teams), slot: isBat ? idx : 9 + idx, give: mine.id, get: p, gold: delta < 0 ? ri(h, 2, 4) : 0, done: false });
  }
  TAKEN = null;
  return offers;
}
function acceptOffer(run, i) {
  const o = run.trades && run.trades[i]; if (!o || o.done) return false;
  const cur = playerAt(run, o.slot); if (!cur || cur.id !== o.give) { o.done = true; return false; }
  placePlayer(run, o.get, o.slot); run.gold += o.gold; o.done = true;
  return true;
}
function oppTradeVerdict(run, theirIdx, mySlot, sweet) {
  const opp = oppFor(run), theirs = theirIdx < 9 ? opp.lineup[theirIdx] : opp.pitchers[theirIdx - 9], mine = playerAt(run, mySlot);
  if (!theirs || !mine || (theirIdx < 9) !== (mySlot < 9)) return { ok: false, gap: 99, theirs, mine };
  const give = tradeValue(mine) + (sweet || 0) * 0.8, want = tradeValue(theirs) + 2;
  return { ok: give >= want, gap: Math.max(0, Math.ceil((want - give) / 0.8)), theirs, mine };
}
function doOppTrade(run, theirIdx, mySlot, sweet) {
  if (run.oppTraded === run.stage || run.gold < (sweet || 0)) return false;
  const v = oppTradeVerdict(run, theirIdx, mySlot, sweet); if (!v.ok) return false;
  run.gold -= sweet || 0;
  const incoming = Object.assign({}, v.theirs, { id: newId(run) });
  run.oppSwaps = run.oppSwaps || {};
  (run.oppSwaps[run.stage] = run.oppSwaps[run.stage] || []).push({ idx: theirIdx, p: Object.assign({}, v.mine) });
  placePlayer(run, incoming, mySlot);
  run.oppTraded = run.stage;
  return incoming;
}

function stageQuality(stage) { return 46 + Math.min(stage, 14) * 1.9 + Math.max(0, stage - 14) * 1.0; }
function oppFor(run) {
  const st = run.stage, cfg = cfgOf(run), endless = isEndless(run);
  const h = { rs: hashSeed(run.seed, 100 + st) };
  const boss = endless ? (st % 5 === 4) : st >= 8;
  let S = endless ? 44 + st * 2.0 + (boss ? 3 : 0) : 49 + st * 3.0 + (boss ? 1 : 0) + (st === 11 ? 2 + cfg.wsBoost : 0);
  S += cfg.oppBoost - 1; // tiers add ~3 on average; boss skills carry the rest
  let key = run.schedule[st];
  if (!key) { const keys = Object.keys(TEAMS).filter(k => k !== run.team); key = keys[Math.abs(hashSeed(run.seed, 777 + st)) % keys.length]; }
  const T = TEAMS[key];
  let nq = endless ? Math.min(4, Math.floor(st / 4) + (boss ? 1 : 0)) : boss ? (st === 11 ? 2 : 1) : (st >= 4 ? 1 : (chance(h, 0.5) ? 1 : 0));
  nq = Math.min(5, nq + cfg.extraQuirk + (run.nextQuirk || 0));
  const lift = endless ? Math.min(1, st / 30) : st / 24;
  TAKEN = new Set();
  if (run.mode === 'trade' && PDB.FR[key]) { const F = PDB.FR[key]; POOL = F.bat.concat(F.pit).map(x => x.name); POOL_TIER = true; }
  const bossId = TEAM_BOSS[key] || 'aces';
  const elite = run.eliteAt === st && !boss;
  const bossLv = bossLevel(run, st, key, elite), bigBoss = bossLv >= 3;
  if (elite) { S += 5; nq = Math.min(5, nq + 1); }
  const lineup = POS.map((_, i) => setPos(genBatter(h, S, null, 0, rollTier(h, lift)), POS[i]));
  const pitchers = [genPitcher(h, S + (bigBoss ? -14 : 3), 'sp', 0, bigBoss ? 'L' : rollTier(h, lift)), genPitcher(h, S, 'rp', 0, rollTier(h, lift)), genPitcher(h, S - 2, 'rp', 0, rollTier(h, lift))];
  TAKEN = null; POOL = null; POOL_TIER = null;
  const quirks = sample(h, Object.keys(QUIRKS), nq);
  const oLvl = 1 + Math.floor(endless ? st * 0.25 : st * 0.3);
  const oDie = endless ? Math.floor(st / 6) : st >= 10 ? 2 : st >= 4 ? 1 : 0;
  lineup.concat(pitchers).forEach(p => { giveDice(p); p.lvl = Math.max(p.lvl || 1, oLvl); if (p.kind === 'bat') p.pd = Math.max(p.pd, Math.min(4, p.pd + oDie)); else p.md = Math.max(p.md, Math.min(4, p.md + oDie)); });
  ((run.oppSwaps && run.oppSwaps[st]) || []).forEach(sw => { if (sw.idx < 9) lineup[sw.idx] = sw.p; else pitchers[sw.idx - 9] = sw.p; });
  const T2 = TEAMS[run.team];
  const label = (endless ? 'GAUNTLET ' + (st + 1) + (boss ? ' BOSS' : '') : stageLabel(run, st)) + (elite ? ' ELITE' : '');
  const where = endless ? (T.lg + ' ' + T.div.toUpperCase()) : st < 8 ? (T.div === T2.div && T.lg === T2.lg ? T.lg + ' ' + T.div.toUpperCase() : LEAGUES[T.lg].toUpperCase()) : stageLabel(run, st);
  return { stage: st, key, label, where, name: teamName(key), city: T.city, nick: T.nick, abbr: key, colors: T.colors, S, quirks, lineup, pitchers, boss, bossId, bossLv, rival: bossLv === 2 && !elite && st < 8, elite };
}

/* ---------- events between games ---------- */
const EVENTS = {
  scout:   { title: 'A SCOUT CALLS', text: 'A guy in a windbreaker swears he found a kid who can really play. He wants $5 for the tip.' },
  poker:   { title: 'CLUBHOUSE POKER', text: 'The bullpen guys have a card game going. Buy in for $4. Winner takes $9.' },
  mentor:  { title: 'GRIZZLED VETERAN', text: 'A 41-year-old bench coach offers to work with your weakest hitter. Or he\'ll sell you his memoir rights.' },
  hammy:   { title: 'TWEAKED HAMSTRING', text: 'Your fastest hitter felt something pop running out a grounder.' },
  fans:    { title: 'FAN APPRECIATION NIGHT', text: 'The crowd is electric. The owner is in a good mood.' },
  trade:   { title: 'TRADE DEADLINE CALL', text: 'A GM on line two wants your worst hitter. He won\'t say who you\'d get back.' },
  rain:    { title: 'RAIN DELAY', text: 'Three hours of tarp. You can work the pitchers in the cage or work the autograph line.' },
  gum:     { title: 'MYSTERY BUBBLE GUM', text: 'A pack of gum in the dugout has a weird glow. Chewing it feels like a bad idea.' },
  socks:   { title: 'LUCKY SOCKS', text: 'A fan offers you a pair of socks that haven\'t been washed since 2004. Supposedly lucky. $7.' },
  dogs:    { title: 'DOLLAR DOG NIGHT', text: 'The whole lineup wants to hit the concourse before the game.' },
  craps:   { title: 'DICE IN THE TUNNEL', text: 'The bullpen has a game going in the tunnel. $3 to roll a d20. 11 or better pays $8.' },
  oracle:  { title: 'THE FORTUNE TELLER', text: 'A woman with a crystal ball sets up by the batting cage. She says she sees a big hit in your future. $4 a reading.' },
  batguy:  { title: 'THE BAT GUY', text: 'A guy is selling hand-turned maple bats out of his van. "These have pop," he says. $6.' },
  film2:   { title: 'FILM ROOM', text: 'The video coordinator found something in their tendencies. Or you could just let the guys go home early.' },
  heat:    { title: 'HEAT WAVE', text: 'It\'s 104 degrees on the field. The pitchers are melting.' },
  walkon:  { title: 'WALK-ON TRYOUT', text: 'A kid jumped the fence and is begging for a tryout. He is very, very fast.' },
  box:     { title: 'DO NOT OPEN', text: 'There\'s a box in the clubhouse. It says DO NOT OPEN in red marker. It is humming.' },
  salt:    { title: 'THE SALT CIRCLE', text: 'Your catcher wants to pour a ring of salt around the dugout. He says it keeps the slumps out.' },
  agent:   { title: 'SUPER AGENT', text: 'An agent in sunglasses says his client wants a "show of respect." $4 should cover it.' },
  dice:    { title: 'LUCKY DICE', text: 'You find a pair of dice on the bus floor. They\'re warm.' },
};
function eventChoices(run) {
  const e = run.event; if (!e) return [];
  const g = run.gold;
  switch (e.id) {
    case 'scout':  return [{ label: 'PAY $5', desc: 'Sign a Rare or Legendary prospect', ok: g >= 5 }, { label: 'HANG UP', desc: 'Nothing happens', ok: true }];
    case 'poker':  return [{ label: 'BUY IN $4', desc: '50%: win $9. 50%: lose it', ok: g >= 4 }, { label: 'GO TO BED', desc: 'Nothing happens', ok: true }];
    case 'mentor': return [{ label: 'TAKE THE LESSONS', desc: 'Weakest hitter: +1 CON, +1 EYE', ok: true }, { label: 'BUY THE MEMOIR', desc: '+$4', ok: true }];
    case 'hammy':  return [{ label: 'PLAY THROUGH IT', desc: 'Fastest hitter: -1 SPD for good', ok: true }, { label: 'PAY THE TRAINER', desc: '-$3, no harm done', ok: g >= 3 }];
    case 'fans':   return [{ label: 'PASS THE HAT', desc: '+$5', ok: true }, { label: 'FEED OFF IT', desc: '+1 CLUTCH every game, rest of the run', ok: true }];
    case 'trade':  return [{ label: 'MAKE THE DEAL', desc: 'Worst hitter for a mystery player', ok: true }, { label: 'HANG UP', desc: 'Nothing happens', ok: true }];
    case 'rain':   return [{ label: 'CAGE WORK', desc: '+1 STF to every pitcher', ok: true }, { label: 'SIGN AUTOGRAPHS', desc: '+$3', ok: true }];
    case 'gum':    return [{ label: 'CHEW IT', desc: 'Random relic. Next opponent gets an extra trick', ok: true }, { label: 'TOSS IT', desc: 'Nothing happens', ok: true }];
    case 'socks':  return [{ label: 'BUY THE SOCKS $7', desc: '+1 loss allowed this run', ok: g >= 7 }, { label: 'NO THANKS', desc: 'Nothing happens', ok: true }];
    case 'craps':  return [{ label: 'ROLL IT $3', desc: 'd20: 11+ wins $8', ok: g >= 3 }, { label: 'WALK AWAY', desc: 'Nothing happens', ok: true }];
    case 'oracle': return [{ label: 'PAY $4', desc: 'A free dice trick and +1 CON for one hitter', ok: g >= 4 }, { label: 'NO THANKS', desc: 'Nothing happens', ok: true }];
    case 'batguy': return [{ label: 'BUY ONE $6', desc: 'A random hitter: Power die +1 size', ok: g >= 6 }, { label: 'PASS', desc: 'Nothing happens', ok: true }];
    case 'film2':  return [{ label: 'WATCH THE FILM', desc: 'Everyone gains 2 XP', ok: true }, { label: 'SEND THEM HOME', desc: '+10 morale for everyone', ok: true }];
    case 'heat':   return [{ label: 'ICE BATHS $3', desc: 'Pitchers +15 morale', ok: g >= 3 }, { label: 'TOUGH IT OUT', desc: 'Every pitcher -1 STA for good, +$3', ok: true }];
    case 'walkon': return [{ label: 'GIVE HIM A SHOT', desc: 'A fast rookie: Speed die d10', ok: true }, { label: 'CALL SECURITY', desc: 'Nothing happens', ok: true }];
    case 'box':    return [{ label: 'OPEN IT', desc: 'Something cursed, and $6', ok: true }, { label: 'LEAVE IT', desc: 'Nothing happens', ok: true }];
    case 'salt':   return [{ label: 'LET HIM', desc: 'Everyone +12 morale', ok: true }, { label: 'NO SALT', desc: 'Your catcher sulks, +$2', ok: true }];
    case 'agent':  return [{ label: 'PAY $4', desc: 'Your best hitter +15 morale', ok: g >= 4 }, { label: 'REFUSE', desc: 'Your best hitter -20 morale', ok: true }];
    case 'dice':   return [{ label: 'KEEP THEM', desc: 'A free Weighted Die trick', ok: true }, { label: 'ROLL THEM', desc: 'd20, then pocket half of it in dollars', ok: true }];
    case 'dogs':   return [{ label: 'LET THEM EAT', desc: 'Every hitter +1 POW, -1 SPD', ok: true }, { label: 'SALAD BAR', desc: 'Every hitter +1 EYE', ok: true }];
  }
  return [];
}
function maybeEvent(run) {
  if (run.done || run.stage - run.lastEventStage < 2 || run.stage < 1) return;
  const h = run;
  if (!chance(h, 0.45)) return;
  run.event = { id: pick(h, Object.keys(EVENTS)) };
  run.lastEventStage = run.stage;
}
const worst = arr => arr.reduce((a, p) => (ovr(p) < ovr(a) ? p : a), arr[0]);
function resolveEvent(run, idx) {
  const e = run.event; if (!e) return null;
  const ch = eventChoices(run)[idx]; if (!ch || !ch.ok) return null;
  const h = run; let text = '', give = null;
  const lu = run.lineup;
  if (['craps', 'oracle', 'batguy', 'film2', 'heat', 'walkon', 'box', 'salt', 'agent', 'dice'].includes(e.id)) return resolveEvent2(run, e, idx, h, lu);
  switch (e.id) {
    case 'scout':
      if (idx === 0) {
        run.gold -= 5; TAKEN = rosterNames(run);
        const tier = chance(h, 0.2) ? 'L' : 'R', q = stageQuality(run.stage) - 2;
        const p = chance(h, 0.6) ? genBatter(h, q, null, 0.6, tier) : genPitcher(h, q, chance(h, 0.5) ? 'sp' : 'rp', 0.6, tier);
        TAKEN = null; give = { t: p.kind === 'bat' ? 'bat' : 'pit', p };
        text = 'The kid is legit: ' + p.name + ' (' + TIERS[tier].name + ').';
      } else text = 'You hang up. Probably fine.';
      break;
    case 'poker':
      if (idx === 0) { run.gold -= 4; if (chance(h, 0.5)) { run.gold += 9; text = 'Full house. You rake in $9.'; } else text = 'The backup catcher had aces. You\'re out $4.'; }
      else text = 'Smart. Early night.';
      break;
    case 'mentor':
      if (idx === 0) { const p = worst(lu); p.con = Math.min(150, p.con + 10); p.eye = Math.min(150, p.eye + 10); text = p.name + ' looks like a new hitter. +1 CON, +1 EYE.'; }
      else { run.gold += 4; text = 'The memoir is terrible. +$4.'; }
      break;
    case 'hammy': {
      const p = lu.reduce((a, q) => (q.spd > a.spd ? q : a), lu[0]);
      if (idx === 0) { p.spd = Math.max(20, p.spd - 10); bumpMor(p, 8, run.relics); text = p.name + ' plays through it. -1 SPD, but he loves you for it (+8 morale).'; }
      else { run.gold -= 3; text = 'The trainer works a miracle. ' + p.name + ' is fine.'; }
      break;
    }
    case 'fans':
      if (idx === 0) { run.gold += 5; text = 'The hat comes back heavy. +$5.'; }
      else { run.clutchBonus = (run.clutchBonus || 0) + 1; run.lineup.concat(run.pitchers).forEach(p => bumpMor(p, 10, run.relics)); text = 'The dugout is buzzing. +1 CLUTCH every game, +10 morale for everyone.'; }
      break;
    case 'trade':
      if (idx === 0) {
        const old = worst(lu), slot = lu.indexOf(old);
        TAKEN = rosterNames(run);
        const r = rf(h), tier = r < 0.3 ? 'C' : r < 0.7 ? 'U' : r < 0.94 ? 'R' : 'L';
        const p = genBatter(h, stageQuality(run.stage), null, 0.4, tier); TAKEN = null;
        lu[slot] = p; text = old.name + ' is gone. Say hello to ' + p.name + ' (' + TIERS[tier].name + ').';
        e.gotPlayer = p;
      } else text = 'You hang up. Loyalty.';
      break;
    case 'rain':
      if (idx === 0) { run.pitchers.forEach(p => { p.stf = Math.min(150, p.stf + 10); }); text = 'Bullpen sessions in the cage. +1 STF to every pitcher.'; }
      else { run.gold += 3; text = 'Sharpies out. +$3.'; }
      break;
    case 'gum':
      if (idx === 0) {
        const pool = Object.keys(RELICS).filter(k => !run.relics.includes(k) && relicOk(k, run) && relicPack(k) <= (cfgOf(run).relicPack || 0));
        run.nextQuirk = 1;
        if (pool.length) { const id = pickItem(h, run, pool, relicTier); give = { t: 'relic', id }; text = 'You feel... different. Found: ' + RELICS[id].name + '. The next team heard about it, though.'; }
        else { run.gold += 4; text = 'Nothing happens, except $4 falls out of the wrapper.'; }
      } else text = 'Into the trash it goes.';
      break;
    case 'socks':
      if (idx === 0) { run.gold -= 7; run.lossBonus = (run.lossBonus || 0) + 1; text = 'They smell like victory. You can lose one more game.'; }
      else text = 'Your nose thanks you.';
      break;
    case 'dogs':
      if (idx === 0) { lu.forEach(p => { p.pow = Math.min(150, p.pow + 10); p.spd = Math.max(20, p.spd - 10); bumpMor(p, 6, run.relics); }); text = 'Thirty-six hot dogs later: +1 POW, -1 SPD, +6 morale.'; }
      else { lu.forEach(p => { p.eye = Math.min(150, p.eye + 10); }); text = 'Clean living. +1 EYE.'; }
      break;
  }
  run.event = null;
  return { text, give };
}
function resolveEvent2(run, e, idx, h, lu) {
  let text = '', give = null;
  const club = lu.concat(run.pitchers), best = lu.reduce((a, p) => (ovr(p) > ovr(a) ? p : a), lu[0]);
  const trick = () => pickItem(h, run, Object.keys(TRICKS).filter(k => trickOk(k, run)), trickTier);
  switch (e.id) {
    case 'craps':
      if (idx === 0) { run.gold -= 3; const d = ri(h, 1, 20); if (d >= 11) { run.gold += 8; text = 'You roll a ' + d + '. The tunnel erupts. +$8.'; } else text = 'You roll a ' + d + '. The setup man takes your $3.'; }
      else text = 'Smart. The house always wins.';
      break;
    case 'oracle':
      if (idx === 0) { run.gold -= 4; const p = pick(h, lu); p.con = Math.min(150, p.con + 10); give = { t: 'trick', id: trick() }; text = 'She saw ' + p.name + ' hitting one out. +1 CON. She also slips you a trick.'; }
      else text = 'She calls you a skeptic. Fair.';
      break;
    case 'batguy':
      if (idx === 0) { run.gold -= 6; const c = lu.filter(p => (p.pd || 0) < DIE_MAX); const p = c.length ? pick(h, c) : lu[0]; giveDice(p); if (p.pd < DIE_MAX) p.pd++; text = p.name + ' loves the new lumber. Power die is now a ' + DIE_NAME[p.pd] + '.'; }
      else text = 'He drives off into the sunset.';
      break;
    case 'film2':
      if (idx === 0) { const ups = []; club.forEach(p => { if (gainXP(p, 2).length) ups.push(p.name); }); text = 'Two hours of tape. Everyone +2 XP.' + (ups.length ? ' Level up: ' + ups.join(', ') + '.' : ''); }
      else { club.forEach(p => bumpMor(p, 10, run.relics)); text = 'Early night. Everyone +10 morale.'; }
      break;
    case 'heat':
      if (idx === 0) { run.gold -= 3; run.pitchers.forEach(p => bumpMor(p, 15, run.relics)); text = 'Ice baths all around. Pitchers +15 morale.'; }
      else { run.pitchers.forEach(p => { p.sta = Math.max(3, p.sta - 1); }); run.gold += 3; text = 'They sweat it out. Every pitcher -1 STA. You save $3 on ice.'; }
      break;
    case 'walkon':
      if (idx === 0) { TAKEN = rosterNames(run); const p = genBatter(h, stageQuality(run.stage) - 4, { spd: 25 }, 0.3, 'C'); TAKEN = null; p.sd = 3; give = { t: 'bat', p }; text = p.name + ' runs a 6.2 sixty. Speed die: d10.'; }
      else text = 'Security walks him out. He waves on his way.';
      break;
    case 'box':
      if (idx === 0) { run.gold += 6; const c = Object.keys(RELICS).filter(k => RELICS[k].curse && !run.relics.includes(k)); if (c.length) { const id = pick(h, c); give = { t: 'relic', id }; text = 'Inside: $6 and ' + RELICS[id].name + '. It is still humming.'; } else text = 'Inside: $6. Lucky.'; }
      else text = 'Some boxes should stay closed.';
      break;
    case 'salt':
      if (idx === 0) { club.forEach(p => bumpMor(p, 12, run.relics)); text = 'Salt everywhere. Nobody slips into a slump. Everyone +12 morale.'; }
      else { const c = lu.find(p => (p.fpos || p.pos) === 'C') || lu[0]; bumpMor(c, -12, run.relics); run.gold += 2; text = c.name + ' is not happy about it. You sell the salt for $2.'; }
      break;
    case 'agent':
      if (idx === 0) { run.gold -= 4; bumpMor(best, 15, run.relics); text = best.name + ' feels respected. +15 morale.'; }
      else { bumpMor(best, -20, run.relics); text = best.name + ' heard about it. -20 morale.'; }
      break;
    case 'dice':
      if (idx === 0) { give = { t: 'trick', id: 'weighted' }; text = 'They always seem to land on 15.'; }
      else { const d = ri(h, 1, 20), g = Math.floor(d / 2); run.gold += g; text = 'You roll a ' + d + '. +$' + g + '.'; }
      break;
  }
  run.event = null;
  return { text, give };
}

function makeTraining(h, n) { return sample(h, Object.keys(TRAINING), n); }
function rosterNames(run) { return new Set(clubOf(run).map(p => p.name)); }
/* Hold a shop item you can't afford yet. It survives rerolls and new shops, but costs $1 more every game you hold it. */
const HOLD_MAX = 2;
function toggleHold(run, i) {
  const it = run.shop && run.shop[i]; if (!it || it.sold) return false;
  if (it.held) { it.held = false; return true; }
  if (run.shop.filter(x => x.held && !x.sold).length >= HOLD_MAX) return false;
  it.held = true; it.heldFor = it.heldFor || 0; return true;
}
function heldItems(run) {
  return (run.shop || []).filter(x => x.held && !x.sold && !(x.t === 'relic' && run.relics.includes(x.id)) && !(x.t === 'play' && run.plays && run.plays.includes(x.id)));
}
function makeShop(run, xo) {
  const keep = heldItems(run);
  return keep.concat(makeShopFresh(run, keep, xo || {}));
}
function makeShopFresh(run, keep, xo) {
  const h = run;
  TAKEN = rosterNames(run); POOL = run.namePool || null;
  (keep || []).forEach(x => { if (x.p) TAKEN.add(x.p.name); });
  const q = stageQuality(run.stage);
  const owned = new Set(run.relics.concat((keep || []).filter(x => x.t === 'relic').map(x => x.id)));
  const relicPool = Object.keys(RELICS).filter(k => !owned.has(k) && relicOk(k, run) && relicPack(k) <= (cfgOf(run).relicPack || 0));
  const items = [];
  const cfg = cfgOf(run), up = cfg.priceUp, lift = Math.min(1, run.stage / 16), lx = cfg.legendX;
  const lift2 = Math.min(1, lift + (cfg.scoutLift || 0) + (run.mgr === 'scout' ? 0.2 : 0));
  // the shop starts small and grows: 1 relic, 1 player, 1 training early; more as the season goes
  const scout = run.mgr === 'scout';
  const nRelic = run.stage >= 6 ? 2 : 1, nPlayer = 1 + (run.stage >= 3 ? 1 : 0) + (cfg.shopBonus || 0) + (scout ? 2 : 0) + (xo.bonus ? 1 : 0), nTrain = run.stage >= 4 ? 2 : 1;
  const nTrick = 1 + (xo.bonus ? 1 : 0);
  pickItems(h, run, relicPool, relicTier, nRelic).forEach(id => items.push({ t: 'relic', id, price: RELICS[id].price + up }));
  for (let i = 0; i < nPlayer; i++) {
    // alternate hitters and arms so the shop always has pitching in rotation
    const wantArm = nPlayer === 1 ? run.stage % 2 === 1 : i % 2 === 1;
    const p2 = !wantArm ? genBatter(h, q, null, 0.4, rollTier(h, lift2, lx)) : genPitcher(h, q, chance(h, 0.45) ? 'sp' : 'rp', 0.5, rollTier(h, lift2, lx));
    items.push({ t: p2.kind === 'bat' ? 'bat' : 'pit', p: p2, price: playerPrice(p2, run.stage) + up });
  }
  const lockedPlays = Object.keys(PLAYS).filter(k => run.plays && !run.plays.includes(k) && !(keep || []).some(x => x.t === 'play' && x.id === k));
  if (lockedPlays.length) { const id = pick(h, lockedPlays); items.push({ t: 'play', id, price: 4 + up }); }
  makeTraining(h, nTrain).forEach(id => items.push({ t: 'train', id, price: (TRAINING[id].cost || 3) + up }));
  pickItems(h, run, Object.keys(TRICKS).filter(k => trickOk(k, run)), trickTier, nTrick).forEach(id => items.push({ t: 'trick', id, price: TRICKS[id].price + up }));
  const greedy = run.relics.includes('greedy_owner') ? 1 : 0;
  items.forEach(it => { it.price += greedy; if (xo.sale) it.price = Math.max(1, Math.ceil(it.price * 0.75)); });
  TAKEN = null; POOL = null;
  return items;
}
function makeRewards(run) {
  const h = run;
  TAKEN = rosterNames(run); POOL = run.namePool || null;
  const q = stageQuality(run.stage) + 2;
  const cfg = cfgOf(run), lift = Math.min(1, 0.25 + run.stage / 14), lx = cfg.legendX;
  const owned = new Set(run.relics);
  const pool = Object.keys(RELICS).filter(k => !owned.has(k) && relicOk(k, run) && relicPack(k) <= (cfg.relicPack || 0));
  const out = [];
  if (pool.length) out.push({ t: 'relic', id: pickItem(h, run, pool, relicTier) });
  if (chance(h, 0.5)) { const b = genBatter(h, q, null, 0.55, rollTier(h, lift, lx)); out.push({ t: 'bat', p: b }); }
  else { const pa = genPitcher(h, q, chance(h, 0.4) ? 'sp' : 'rp', 0.6, rollTier(h, lift, lx)); out.push({ t: 'pit', p: pa }); }
  const pp = genPitcher(h, q, chance(h, 0.4) ? 'sp' : 'rp', 0.6, rollTier(h, lift, lx));
  const mix = [{ t: 'pit', p: pp }, { t: 'train', id: pick(h, Object.keys(TRAINING)), free: true }, { t: 'gold', amt: 6 }, { t: 'trick', id: pickItem(h, run, Object.keys(TRICKS).filter(k => trickOk(k, run)), trickTier) }];
  const lockedPlays = Object.keys(PLAYS).filter(k => run.plays && !run.plays.includes(k));
  if (lockedPlays.length) { mix.push({ t: 'play', id: pick(h, lockedPlays) }); mix.push({ t: 'play', id: pick(h, lockedPlays) }); }
  out.push(pick(h, mix));
  TAKEN = null; POOL = null;
  const res = out.slice(0, cfg.rewardN);
  if (run.eliteWon) { const extra = Object.keys(RELICS).filter(k => !owned.has(k) && !res.some(x => x.id === k) && relicOk(k, run) && !RELICS[k].curse && relicPack(k) <= (cfg.relicPack || 0)); if (extra.length) res.push({ t: 'relic', id: pickItem(h, run, extra, relicTier, 1) }); }
  return res;
}
function rerollShop(run) {
  const cost = 2 + run.rerolls;
  if (run.gold < cost) return false;
  run.gold -= cost; run.rerolls++;
  run.shop = makeShop(run);
  return true;
}
/* slot index: 0-8 lineup, 9-11 pitchers, 12-13 bench */
const BENCH_MAX = 2;
const clubOf = run => run.lineup.concat(run.pitchers, run.bench || []);
function playerAt(run, slot) { return slot < 9 ? run.lineup[slot] : slot < 12 ? run.pitchers[slot - 9] : (run.bench || [])[slot - 12]; }
/* bench <-> lineup: the bench bat takes the starter's spot and position */
function swapBench(run, bi, li) {
  const b = (run.bench || [])[bi], s = run.lineup[li]; if (!b || !s) return false;
  b.fpos = s.fpos || s.pos; run.lineup[li] = b; run.bench[bi] = s; return true;
}
function placePlayer(run, p, slot) {
  if (p.kind === 'bat' && slot < 9) { const old = run.lineup[slot]; p.fpos = (old && (old.fpos || old.pos)) || POS[slot]; if (!p.pos) p.pos = p.fpos; if (p.mor == null) p.mor = 50; run.lineup[slot] = p; }
  else if (p.kind === 'bat' && slot >= 12 && slot < 12 + BENCH_MAX) { run.bench = run.bench || []; if (p.mor == null) p.mor = 50; run.bench[Math.min(slot - 12, run.bench.length)] = p; }
  else if (p.kind !== 'bat' && slot >= 9 && slot < 12) run.pitchers[slot - 9] = p;
  else return false;
  return true;
}
function applyTraining(run, trId, slot) {
  const tr = TRAINING[trId]; const p = playerAt(run, slot);
  if (!p || (tr.kind !== 'any' && (tr.kind === 'bat') !== (p.kind === 'bat'))) return false;
  if (tr.stat === 'mor') { bumpMor(p, tr.amt, run.relics); return true; }
  if (tr.die) { giveDice(p); if (p[tr.die] >= DIE_MAX) return false; p[tr.die]++; return true; }
  p[tr.stat] = Math.min(tr.stat === 'sta' ? 40 : 150, p[tr.stat] + tr.amt);
  return true;
}
/* batting order changes: dropping a top-4 hitter to 6th or lower stings, promotions lift */
function swapOrder(run, i, j) {
  const L = run.lineup, a = L[i], b = L[j];
  const feel = (p, from, to) => { if (from <= 3 && to >= 5) bumpMor(p, -6, run.relics); else if (from >= 5 && to <= 3) bumpMor(p, 4, run.relics); };
  feel(a, i, j); feel(b, j, i);
  L[i] = b; L[j] = a;
}
/* ---------- auto lineup ----------
   Pitchers: best durable arm starts, best stuff closes. Field: exact best defensive assignment.
   Order: leadoff OBP+speed, 2 contact, 3 best bat, 4 power, then by overall. Uses current mood. */
const POS_WEIGHT = { C: 1.3, SS: 1.3, '2B': 1.1, CF: 1.1, '3B': 1.0, LF: 0.9, RF: 0.9, '1B': 0.8 };
function posPenalty(p, pos) { if (pos === 'DH' || p.pos === pos) return 0; if (p.pos === 'DH') return 12; return pos === 'C' || pos === 'SS' ? 15 : 8; }
function bestFielding(lineup) {
  // DP over (position index, set of players used): exact optimum, 9 x 512 states
  const P = POS, n = 9, memo = new Map();
  const val = (p, pos) => (pos === 'DH' ? 0 : POS_WEIGHT[pos] * (p.def - posPenalty(p, pos)));
  const go = (k, mask) => {
    if (k === n) return { v: 0, a: [] };
    const key = k * 512 + mask; if (memo.has(key)) return memo.get(key);
    let best = { v: -Infinity, a: null };
    for (let i = 0; i < n; i++) if (!(mask & (1 << i))) {
      const r = go(k + 1, mask | (1 << i)), v = val(lineup[i], P[k]) + r.v;
      if (v > best.v) best = { v, a: [i].concat(r.a) };
    }
    memo.set(key, best); return best;
  };
  return go(0, 0).a; // a[k] = lineup index playing POS[k]
}
function autoLineup(run) {
  const before = { order: run.lineup.map(p => p.id), fpos: run.lineup.map(p => p.fpos), pit: run.pitchers.map(p => p.id) };
  const md = p => moodOf(p).mod;
  // pitchers
  const P = run.pitchers.slice();
  const spScore = p => p.stf * 1.4 + p.ctl * 1.1 + (p.sta + (p.trait === 'workhorse' ? 4 : 0)) * 3 + md(p) * 2;
  const sp = P.reduce((a, p) => (spScore(p) > spScore(a) ? p : a));
  const rest = P.filter(p => p !== sp);
  const clScore = p => p.stf * 1.5 + p.ctl * 0.6 + (p.trait === 'closer' ? 15 : 0) + (p.trait === 'fireball' ? 5 : 0) + md(p) * 2;
  const cl = rest.reduce((a, p) => (clScore(p) > clScore(a) ? p : a));
  const rp = rest.find(p => p !== cl);
  const oldSp = run.pitchers[0];
  run.pitchers = [sp, rp, cl];
  if (oldSp !== sp) { bumpMor(oldSp, -4, run.relics); bumpMor(sp, 4, run.relics); }
  // field positions
  const L = run.lineup, asg = bestFielding(L);
  asg.forEach((li, k) => { L[li].fpos = POS[k]; });
  // batting order
  const bat = p => p.con * 1.2 + p.pow * 1.1 + p.eye * 0.9 + p.spd * 0.2 + md(p) * 3;
  const pool = L.slice().sort((a, b) => bat(b) - bat(a));
  const take = (cands, f) => { const x = cands.reduce((a, p) => (f(p) > f(a) ? p : a)); pool.splice(pool.indexOf(x), 1); return x; };
  const top = () => pool.slice(0, Math.min(pool.length, 5));
  const o1 = take(top(), p => p.eye + p.con + p.spd * 0.8 + md(p) * 2);
  const o3 = take(top(), bat);
  const o4 = take(top(), p => p.pow * 1.4 + p.con * 0.5 + md(p) * 2);
  const o2 = take(top(), p => p.con + p.eye * 0.7 + md(p) * 2);
  const o5 = take(top(), p => p.pow + p.con * 0.6);
  const order = [o1, o2, o3, o4, o5].concat(pool.sort((a, b) => bat(b) - bat(a)));
  // same morale rules as moving them by hand
  order.forEach((p, to) => { const from = before.order.indexOf(p.id); if (from <= 3 && to >= 5) bumpMor(p, -6, run.relics); else if (from >= 5 && to <= 3) bumpMor(p, 4, run.relics); });
  run.lineup = order;
  return {
    before,
    moved: order.filter((p, i) => before.order[i] !== p.id).length,
    posChanged: order.filter(p => before.fpos[before.order.indexOf(p.id)] !== p.fpos).length,
    pitChanged: run.pitchers.filter((p, i) => before.pit[i] !== p.id).length,
    demoted: order.filter((p, to) => before.order.indexOf(p.id) <= 3 && to >= 5).map(p => p.name),
    def: Math.round(teamDef(order)),
  };
}
function swapPitchers(run, i, j) {
  const P = run.pitchers;
  if (i === 0 && j !== 0) bumpMor(P[0], -4, run.relics); // demoted from the rotation
  if (j === 0 && i !== 0) bumpMor(P[j], -4, run.relics);
  if (i === 0 || j === 0) { const promoted = i === 0 ? P[j] : P[i]; bumpMor(promoted, 4, run.relics); }
  const t = P[i]; P[i] = P[j]; P[j] = t;
}
function swapPositions(run, i, j) {
  const L = run.lineup, a = L[i], b = L[j];
  const t = a.fpos || a.pos || POS[i]; a.fpos = b.fpos || b.pos || POS[j]; b.fpos = t;
}
/* fill in anything older saves lack */
function normalizeRun(run) {
  if (run) (run.lineup || []).concat(run.pitchers || []).forEach(giveDice);
  if (run && !run.map) { run.map = makeMap(run); run.stopTaken = run.stage; }
  if (run && !run.tricks) run.tricks = [];
  if (run && !run.rec) run.rec = { ps: {}, crits: 0, best: null, ks: 0 };
  if (!run) return run;
  if (run.cfg) { run.cfg.gameLen = GAME_LEN; if (!run.cfg.startInn) run.cfg.startInn = START_INN; }
  run.lineup.forEach((p, i) => { if (!p.pos) p.pos = POS[i]; if (!p.fpos) p.fpos = p.pos; if (p.mor == null) p.mor = 50; });
  run.pitchers.forEach(p => { if (p.mor == null) p.mor = 50; });
  if (run.G) { if (run.G.len < GAME_LEN) run.G.len = GAME_LEN; }
  return run;
}
function relicSlots(run) { return Math.min(5, 2 + Math.floor(run.wins / 3) + (cfgOf(run).slotBonus || 0)); }
function addRelic(run, id, replaceIdx) {
  if (run.relics.length < relicSlots(run)) run.relics.push(id);
  else if (replaceIdx != null && replaceIdx >= 0) run.relics[replaceIdx] = id;
  else return false;
  return true;
}

/* ---------- game ---------- */
function newGame(run) {
  const opp = oppFor(run);
  const G = {
    rs: hashSeed(run.seed, 5000 + run.stage * 17 + run.wins * 3 + run.losses),
    stage: run.stage, oppName: opp.name, oppNick: opp.nick, oppAbbr: opp.abbr, oppColors: opp.colors, oppLabel: opp.label, boss: opp.boss,
    usAbbr: run.team, usColors: TEAMS[run.team].colors,
    plays: run.plays ? run.plays.slice() : null, rpStf: cfgOf(run).rpStf || 0,
    bossId: opp.bossId || null, bossLv: opp.bossLv || 1, rival: !!opp.rival, reads: { bat: {}, pit: {} }, signsUsed: false, bossIntro: false,
    elite: !!opp.elite, mgr: run.mgr || null, tricks: (run.tricks || []).slice(), hot: { us: 0, opp: 0 }, wager: run.wager || null,
    inn: cfgOf(run).startInn || START_INN, half: 'top', outs: 0, bases: [null, null, null], score: { us: 0, opp: 0 },
    line: { us: Array((cfgOf(run).startInn || START_INN) - 1).fill(0), opp: Array((cfgOf(run).startInn || START_INN) - 1).fill(0) },
    len: GAME_LEN, over: false, winner: null, walkoff: false,
    gm: { sta: cfgOf(run).sta, spd: cfgOf(run).spd, pdie: cfgOf(run).pdie || 0, sdie: cfgOf(run).sdie || 0, ac: cfgOf(run).ac || 0, hrT: cfgOf(run).hrT || 0 },
    insp: {},
    clutch: Math.max(0, cfgOf(run).clutch + (run.clutchBonus || 0) + (run.relics.includes('seeds') ? 2 : 0) + (teamMorale(run.lineup.concat(run.pitchers)) >= 70 ? 1 : 0) - (teamMorale(run.lineup.concat(run.pitchers)) <= 30 ? 1 : 0)), used: {},
    log: [], pa: 0,
    t: {
      us:  { lineup: run.lineup.map(p => Object.assign({}, p)), pitchers: run.pitchers.map(p => Object.assign({}, p)), bench: (run.bench || []).map(p => Object.assign({}, p)), pi: 0, idx: 0, bf: {}, relics: run.relics.slice(), quirks: [] },
      opp: { lineup: opp.lineup, pitchers: opp.pitchers, pi: 0, idx: 0, bf: {}, relics: [], quirks: opp.quirks },
    },
    stats: { hr: 0, runs: 0, steals: 0, k: 0, crits: 0 },
    xp: {},
  };
  run.nextQuirk = 0;
  if (run.mgr === 'grinder') G.clutch += 1;
  run.tricksAtStart = (run.tricks || []).filter(x => x === 'penny').length;
  if (run.mgr === 'gambler') { G.tricks.push('penny'); G.freePenny = true; }
  if (run.relics.includes('pockets') && G.tricks.length < TRICK_MAX) G.tricks.push(pickItem({ rs: hashSeed(G.rs, 77) }, run, Object.keys(TRICKS).filter(k => trickOk(k, run)), trickTier));
  if (run.mgr === 'shrink') G.t.us.lineup.concat(G.t.us.pitchers).forEach(p => { p.mor = Math.max(morOf(p), 60); });
  // six innings already happened: starters are tired, and the order is somewhere mid-lineup
  const hp = { rs: hashSeed(G.rs, 61) };
  ['us', 'opp'].forEach(k => {
    const t = G.t[k], sp = t.pitchers[0];
    t.bf[sp.id] = Math.max(0, sp.sta + (sp.trait === 'workhorse' ? 4 : 0) - ri(hp, 2, 6));
    t.idx = ri(hp, 0, 8);
  });
  // about three games in four, one strange thing happens
  { const hm = { rs: hashSeed(G.rs, 99) }; G.seen = {}; G.mx = { tip: {}, oppCtl: 0, usCtl: 0 }; G.momentAt = chance(hm, 0.75) ? ri(hm, 2, 9) : -1; G.momentRs = hashSeed(G.rs, 98); }
  startHalf(G);
  return G;
}
const other = s => (s === 'us' ? 'opp' : 'us');
const curPitcher = (G, key) => G.t[key].pitchers[G.t[key].pi];
function gasOf(G, key, p) {
  const t = G.t[key];
  let st = p.sta + (p.trait === 'workhorse' ? 4 : 0) + (p.kind === 'rp' && t.relics.includes('bullpen_cart') ? 4 : 0) + ((G.gm && G.gm.sta) || 0);
  return st - (t.bf[p.id] || 0);
}
function teamMods(G, key, role, x) {
  const m = { spd: 0, def: 0, swing: 0, ac: 0, oppAc: 0, ctlR: 0, eyeR: 0, dmg: 0, dmgRed: 0, pdie: 0, mdie: 0, sdie: 0, stealR: 0, whiff: 0, crit: 0, critDmg: 0, even: 0, autoK: 1, reroll1: false, ctlAdv: false };
  const t = G.t[key];
  for (const id of t.relics) { const r = RELICS[id]; if (r && r.fx) r.fx(m, role, x); }
  for (const q of t.quirks) QUIRKS[q].fx(m, role, x);
  if (key === 'us' && G.mgr) mgrFx(m, role, G.mgr);
  if (key === 'us' && role === 'pit' && G.rpStf && x.pitcher && x.pitcher.kind === 'rp') m.ac += 1;
  const gm = G.gm;
  if (gm) { if (role === 'bat') { m.spd += gm.spd || 0; m.pdie += gm.pdie || 0; m.sdie += gm.sdie || 0; } else m.ac += gm.ac || 0; }
  return m;
}

const APPR_BAT = {
  normal:  { name: 'NORMAL',  hint: 'Balanced', dice: 'straight up', tag: 'straight up' },
  contact: { name: 'CONTACT', hint: 'Fewer K, sac flies', dice: '+2 swing, Power die -1', tag: 'safer, less pop' },
  power:   { name: 'POWER',   hint: 'More HR, more K', dice: 'Power die ADV, -2 swing', tag: 'more pop, more K\'s' },
  patient: { name: 'PATIENT', hint: 'Work a walk', dice: 'pitcher -2 Control, -1 swing', tag: 'draws walks' },
};
const APPR_PIT = {
  normal: { name: 'NORMAL', hint: 'Balanced', dice: 'straight up', tag: 'straight up' },
  attack: { name: 'ATTACK', hint: 'More K, more HR', dice: '+2 Stuff, Move die -1', tag: 'more K\'s, more pop' },
  nibble: { name: 'NIBBLE', hint: 'Walks, soft contact', dice: 'Move die +1, -2 Control', tag: 'less pop, more walks' },
};

function ctxFor(G, side, o) {
  const oth = other(side);
  const bt = G.t[side], ft = G.t[oth];
  const b = bt.lineup[bt.idx % 9], p = ft.pitchers[ft.pi];
  const risp = !!(G.bases[1] || G.bases[2]);
  const big = !!(G.elite || (G.bossLv || 0) >= 3), hot = (G.hot && G.hot[side]) || 0;
  const bx = { inn: G.inn, risp, batter: b, pitcher: p, trail: G.score[side] < G.score[oth], outs: G.outs, hot, big };
  const fx = { inn: G.inn, risp, batter: b, pitcher: p, trail: G.score[oth] < G.score[side], outs: G.outs, hot: 0, big };
  return { oth, bt, ft, b, p, risp, bm: teamMods(G, side, 'bat', bx), fm: teamMods(G, oth, 'pit', fx) };
}
/* Everything that goes into one at-bat, as dice. */
function abSpec(G, side, o) {
  o = o || {};
  const c = ctxFor(G, side, o);
  const { b, p, bm, fm } = c;
  const S = {
    swing: modOf(b.con) + profOf(b.lvl) + bm.swing,
    ac: BASE_AC + modOf(p.stf) + profOf(p.lvl) + fm.ac + bm.oppAc,
    ctl: modOf(p.ctl) + fm.ctlR,
    dc: BASE_DC + modOf(b.eye) + bm.eyeR,
    dmg: modOf(b.pow) + bm.dmg - Math.max(0, modOf(teamDef(c.ft.lineup) + fm.def)) - fm.dmgRed,
    pdie: (b.pd || 0) + bm.pdie, mdie: (p.md || 0) + fm.mdie,
    sdie: Math.min(DIE_MAX, (b.sd || 0) + bm.sdie + (b.trait === 'burner' ? 1 : 0)),
    whiff: WHIFF + bm.whiff, hrAt: HR_AT + ((G.gm && G.gm.hrT) || 0),
    sA: 0, sD: 0, cA: 0, cD: 0, pAdv: false, reroll1: b.trait === 'slugger', insp: 0,
    sinker: p.trait === 'sinker', risp: c.risp, b, p, bm, fm, notes: [],
    critAt: Math.max(17, 20 + bm.crit), critDmg: bm.critDmg, even: bm.even, autoK: bm.autoK, fixed: 0,
  };
  if (bm.reroll1) S.reroll1 = true;
  if (fm.ctlAdv) S.cA++;
  if (S.even) S.notes.push('+' + S.even + ' on evens');
  // bosses
  const L = G.bossLv || 1, BS = G.bossId;
  if (BS === 'shift' && side === 'us') { S.sinker = true; if (L >= 3) S.dmg -= L >= 6 ? 2 : 1; }
  if (BS === 'heat' && side === 'us') { S.whiff -= L >= 3 ? 2 : 1; S.ac += Math.min(Math.floor(L / 2), G.bossK || 0); }
  if (BS === 'charms' && side === 'opp') S.critAt = Math.min(S.critAt, 19);
  if (BS === 'aces' && side === 'us') S.ac += half(L);
  if (BS === 'mashers' && side === 'opp') { if (L <= 2) S.dmg += 1; else S.pdie += L >= 6 ? 2 : 1; }
  if (BS === 'grinders' && side === 'opp') S.dc += half(L);
  if (BS === 'comeback' && side === 'opp' && G.score.opp < G.score.us) S.swing += half(L);
  // tricks and lingering effects
  if (side === 'us' && G.film) S.ac -= 2;
  if (side === 'us' && G.horn === G.inn + G.half) S.swing += 2;
  if (o.trick === 'weighted' && side === 'us') { S.fixed = 15; S.notes.push('Weighted Die'); }
  // guess the pitch
  if (o.pitch) {
    if (o.guess) { if (o.guess === o.pitch) { S.sA++; S.notes.push('Sat on it'); } else S.swing -= 2; }
    if (mixOf(p)[o.pitch] < WEAK_PITCH) S.ac -= 1;
  }
  // platoon: lefty vs righty
  if (handOf(b) !== handOf(p)) S.swing += 1;
  // one-off moments
  if (G.mx) {
    if (side === 'us') { S.swing += (G.mx.tip && G.mx.tip[p.id]) || 0; S.ctl += G.mx.oppCtl || 0; }
    else S.ctl += G.mx.usCtl || 0;
  }
  if (o.trick === 'cork' && side === 'us') S.pdie += 2;
  if (o.trick === 'spitball' && side === 'opp') { S.sD++; S.swing -= 2; }
  if (b.trait === 'clutch' && c.risp) { S.sA++; S.notes.push('Clutch'); }
  if (b.trait === 'eagle') S.dc += 2;
  if (b.trait === 'contact') S.whiff += 1;
  if (p.trait === 'fireball') S.whiff -= 2;
  if (p.trait === 'sinker') S.mdie += 1;
  if (p.trait === 'closer' && G.inn >= 9) S.ac += 2;
  // morale: the cold ones press
  if (side === 'us') { const md = moodOf(b).mod; if (md < 0) S.swing += md <= -6 ? -2 : -1; }
  else { const md = moodOf(p).mod; if (md < 0) S.ac += md <= -6 ? -2 : -1; }
  // fatigue: past empty, the pitcher is Winded
  const gas = gasOf(G, c.oth, p);
  S.gas = gas;
  if (gas < 0) { const w = Math.min(3, Math.floor((1 - gas) / 2)); S.ctl -= w; S.ac -= w; S.notes.push('Winded'); }
  if (o.clutch) { if (side === 'us') S.sA++; else S.sD++; }
  const ap = o.appr || 'normal';
  if (side === 'us') {
    if (ap === 'contact') { S.swing += 2; S.pdie -= 1; }
    if (ap === 'power')   { S.pAdv = true; S.swing -= 2; }
    if (ap === 'patient') { S.ctl -= 2; S.swing -= 1; }
    if (o.insp) S.insp = inspDie(b);
  } else {
    if (ap === 'attack') { S.ac += 2; S.mdie -= 1; }
    if (ap === 'nibble') { S.mdie += 1; S.ctl -= 2; }
    if (o.infield) S.dmg += 1;
  }
  if (G.bossId === 'signs' && !o.clutch) {
    const r = readsOf(G, side === 'us' ? 'bat' : 'pit', ap);
    if (side === 'us') { S.swing -= r; if (r >= 3) S.sD++; } else { S.swing += r; if (r >= 3) S.sA++; }
  }
  // dice can't shrink below d4 or grow past 2d8: the rest becomes flat damage
  if (S.pdie < 0) { S.dmg += S.pdie; S.pdie = 0; } if (S.pdie > DIE_MAX) { S.dmg += S.pdie - DIE_MAX; S.pdie = DIE_MAX; }
  if (S.mdie < 0) { S.dmg -= S.mdie; S.mdie = 0; } if (S.mdie > DIE_MAX) { S.dmg -= S.mdie - DIE_MAX; S.mdie = DIE_MAX; }
  S.whiff = Math.max(4, S.whiff);
  return S;
}
/* what each roll needs on the die (the d20 face), for the buttons */
function abNeeds(S) {
  if (S.fixed) return { hit: S.fixed + S.swing >= S.ac ? 1 : 21, k: S.fixed + S.swing <= S.ac - S.whiff ? 20 : 0, fixed: S.fixed, ctl: clamp(S.dc - S.ctl, 2, 20), adv: false, dis: false, pAdv: S.pAdv, insp: S.insp, pdie: S.pdie, mdie: S.mdie, dmg: S.dmg + 1, hrAt: S.hrAt, critAt: S.critAt };
  return {
    critAt: S.critAt,
    hit: Math.min(clamp(S.ac - S.swing, 2, 20), S.critAt), // a hit on this or better (a crit always connects)
    k: Math.min(clamp(Math.max(S.autoK || 1, S.ac - S.whiff - S.swing), 1, 19), S.critAt - 1),    // strikeout on this or lower (a 1 always whiffs)
    ctl: clamp(S.dc - S.ctl, 2, 20),              // pitcher throws a strike on this or better
    adv: S.sA > 0 && !S.sD, dis: S.sD > 0 && !S.sA, pAdv: S.pAdv, insp: S.insp,
    pdie: S.pdie, mdie: S.mdie, dmg: S.dmg + 1, hrAt: S.hrAt,
  };
}
function stealNeed(G) { const s = stealSpec(G); return s ? { need: clamp(s.dc - s.mod, 2, 20), die: DIE_NAME[s.sd], third: s.i === 1 } : null; }
function buntNeed(G) { const s = buntSpec(G); return { need: clamp(s.dc - s.mod, 2, 20) }; }
const advOf = (a, d) => [a > 0 && d === 0, d > 0 && a === 0];
/* damage after a hit -> how far it goes. Beating the swing target is always at least a single. */
function hitFromDamage(D, S) { return D >= S.hrAt ? 'HR' : D >= DBL_AT ? '2B' : '1B'; }
/* exact outcome distribution: the odds on the buttons are the real odds */
function abDist(S) {
  const out = { BB: 0, K: 0, WO: 0, HO: 0, '1B': 0, '2B': 0, '3B': 0, HR: 0 };
  const [ca, cd] = advOf(S.cA, S.cD), cp = d20Pmf(ca, cd);
  let miss = 0; for (let k = 1; k <= 20; k++) if (k === 1 || (k !== 20 && k + S.ctl < S.dc)) miss += cp[k];
  const pBB = miss * miss; out.BB = pBB;
  const [sa, sd] = advOf(S.sA, S.sD), sp = S.fixed ? d20Fixed(S.fixed) : d20Pmf(sa, sd);
  const P = powerPmf(S.pdie, S.pAdv, S.reroll1), P2 = pmfConv(P, P), M = dieBase(S.mdie);
  const dN = pmfConv(P, M, -1), dC = pmfConv(P2, M, -1);
  const spd = dieBase(S.sdie); let pTri = 0, pStr = 0; for (const k in spd) { if (+k >= TRIPLE_SPD) pTri += spd[k]; if (+k >= STRETCH_SPD) pStr += spd[k]; }
  const ins = S.insp ? dieBase(S.insp === 6 ? 1 : 0) : { 0: 1 };
  const addHit = (dist, w, x) => { for (const k in dist) { const h = hitFromDamage(+k + S.dmg + 1 + (x || 0), S), q = w * dist[k]; if (h === '2B') { out['3B'] += q * pTri; out['2B'] += q * (1 - pTri); } else if (h === '1B' && +k + S.dmg + 1 + (x || 0) === DBL_AT - 1) { out['2B'] += q * pStr; out['1B'] += q * (1 - pStr); } else out[h] += q; } };
  for (let k = 1; k <= 20; k++) for (const i in ins) {
    const w = (1 - pBB) * sp[k] * ins[i], tot = k + S.swing + +i + (k % 2 === 0 ? S.even || 0 : 0);
    if (!w) continue;
    if (k >= S.critAt) addHit(dC, w, S.critDmg);
    else if (k <= (S.autoK || 1) || tot <= S.ac - S.whiff) out.K += w;
    else if (tot >= S.ac) addHit(dN, w);
    else out.WO += w;
  }
  return out;
}
function probs(G, side, o) {
  const S = abSpec(G, side, o), d = abDist(S);
  const pHit = d['1B'] + d['2B'] + d['3B'] + d.HR;
  return { S, dist: d, K: d.K, BB: d.BB, pHit, pHR: d.HR, pK: d.K, pBB: d.BB, sinker: S.sinker, b: S.b, p: S.p, risp: S.risp, gas: S.gas };
}
/* roll it for real, keeping every die for the box score */
function rollAB(G, S) {
  const R = { critAt: S.critAt, ctl: [], dc: S.dc, ctlMod: S.ctl, ac: S.ac, swingMod: S.swing, whiff: S.whiff, dmgMod: S.dmg + 1, pdie: S.pdie, mdie: S.mdie, sdie: S.sdie, hrAt: S.hrAt, notes: S.notes.slice() };
  const [ca, cd] = advOf(S.cA, S.cD);
  let misses = 0;
  for (let i = 0; i < 2; i++) {
    const r = rollD20(G, ca, cd), ok = r.n !== 1 && (r.n === 20 || r.n + S.ctl >= S.dc);
    R.ctl.push({ d: r, ok }); if (ok) break; misses++;
  }
  if (misses >= 2) { R.code = 'BB'; return R; }
  const [sa, sd] = advOf(S.sA, S.sD);
  const sw = S.fixed ? { n: S.fixed, rolls: [S.fixed], fixed: true } : rollD20(G, sa, sd); R.swing = sw;
  R.insp = S.insp ? rollDie(G, S.insp === 6 ? 1 : 0) : 0; R.inspDie = S.insp;
  const tot = sw.n + S.swing + R.insp + (sw.n % 2 === 0 ? S.even || 0 : 0); R.total = tot;
  const crit = sw.n >= S.critAt; R.crit = crit;
  if (!crit && (sw.n <= (S.autoK || 1) || tot <= S.ac - S.whiff)) { R.code = 'K'; return R; }
  if (!crit && tot < S.ac) { R.code = 'WO'; return R; }
  const pw = rollPower(G, S.pdie, S.pAdv, S.reroll1); R.pow = [pw];
  if (crit) R.pow.push(rollPower(G, S.pdie, S.pAdv, S.reroll1));
  R.mov = rollDie(G, S.mdie);
  R.dmg = R.pow.reduce((a, x) => a + x.n, 0) - R.mov + S.dmg + 1 + (crit ? S.critDmg || 0 : 0);
  let h = hitFromDamage(R.dmg, S);
  if (h === '2B') { R.spd = rollDie(G, S.sdie); if (R.spd >= TRIPLE_SPD) { h = '3B'; R.legs = 'triple'; } }
  else if (h === '1B' && R.dmg === DBL_AT - 1) { R.spd = rollDie(G, S.sdie); if (R.spd >= STRETCH_SPD) { h = '2B'; R.legs = 'stretch'; } }
  R.code = h;
  return R;
}
function codeOf(G, R, S) {
  if (R.code === 'WO') return chance(G, S.sinker ? 0.7 : 0.55) ? 'GO' : 'FO';
  if (R.code === 'HO') return chance(G, 0.5) ? 'GO' : 'FO';
  return R.code;
}
const isOut = c => c === 'K' || c === 'GO' || c === 'FO';

function spdOf(r, bm) { return clamp((r.p.spd + bm.spd + (r.p.trait === 'burner' ? 12 : 0) - 50) / 300, -0.15, 0.25); }

/* apply an outcome to the bases. Returns {runs, outs, moves, nb} */
function applyOutcome(G, code, b, bm, o) {
  const R = G.bases, outs0 = G.outs;
  const nb = [null, null, null], moves = [];
  let runs = 0, outs = 0;
  const sp = r => spdOf(r, bm);
  const score = (r, from) => { runs++; moves.push({ p: r.p, from, to: 4 }); };
  const mv = (r, from, to) => moves.push({ p: r.p, from, to });
  const out = (r, from, at) => { outs++; moves.push({ p: r.p, from, to: -1, at }); };
  const me = { p: b };
  const [r1, r2, r3] = R;
  switch (code) {
    case 'K': out(me, 0, 0); nb[0] = r1 || null; nb[1] = r2 || null; nb[2] = r3 || null; break;
    case 'BB': {
      if (r1 && r2 && r3) score(r3, 3);
      if (r1 && r2) { nb[2] = r2; mv(r2, 2, 3); } else if (r2) nb[1] = r2;
      if (r3 && !(r1 && r2)) nb[2] = r3;
      if (r1) { nb[1] = r1; mv(r1, 1, 2); }
      nb[0] = me; mv(me, 0, 1); break;
    }
    case '1B': {
      if (r3) score(r3, 3);
      if (r2) { if (chance(G, 0.55 + sp(r2))) score(r2, 2); else { nb[2] = r2; mv(r2, 2, 3); } }
      if (r1) { if (!nb[2] && chance(G, 0.22 + sp(r1))) { nb[2] = r1; mv(r1, 1, 3); } else { nb[1] = r1; mv(r1, 1, 2); } }
      nb[0] = me; mv(me, 0, 1); break;
    }
    case '2B': {
      if (r3) score(r3, 3);
      if (r2) score(r2, 2);
      if (r1) { if (chance(G, 0.40 + sp(r1))) score(r1, 1); else { nb[2] = r1; mv(r1, 1, 3); } }
      nb[1] = me; mv(me, 0, 2); break;
    }
    case '3B': {
      [r3, r2, r1].forEach((r, i) => { if (r) score(r, 3 - i); });
      nb[2] = me; mv(me, 0, 3); break;
    }
    case 'HR': {
      [r3, r2, r1].forEach((r, i) => { if (r) score(r, 3 - i); });
      score(me, 0); break;
    }
    case 'GO': {
      out(me, 0, 1);
      let dp = false;
      if (r1 && outs0 < 2) {
        const dpP = clamp(0.40 + (o.dpBonus || 0) - sp(me) * 0.9, 0.1, 0.65);
        if (chance(G, dpP)) { dp = true; out(r1, 1, 2); }
      }
      if (dp) {
        if (r3) { if (outs0 === 0 && chance(G, 0.7)) score(r3, 3); else nb[2] = r3; }
        if (r2) { nb[2] = nb[2] || r2; if (nb[2] === r2) mv(r2, 2, 3); else nb[1] = r2; }
        break;
      }
      // no double play: forced runners advance
      if (r1) { nb[1] = r1; mv(r1, 1, 2); if (r2) { nb[2] = r2; mv(r2, 2, 3); if (r3) { if (outs0 < 2) score(r3, 3); else nb[2] = nb[2]; } } }
      if (r3 && !(r1 && r2)) {
        if (outs0 < 2) {
          const ps = o.infieldIn ? 0.18 : 0.62;
          if (chance(G, ps)) score(r3, 3);
          else if (o.infieldIn && chance(G, 0.35)) out(r3, 3, 4);
          else nb[2] = r3;
        } else nb[2] = r3;
      }
      if (r2 && !r1 && !nb[2]) {
        if (outs0 < 2 && chance(G, 0.45 + sp(r2))) { nb[2] = r2; mv(r2, 2, 3); } else nb[1] = r2;
      } else if (r2 && !r1 && nb[2]) nb[1] = r2;
      break;
    }
    case 'FO': {
      out(me, 0, 0);
      if (r3) { if (outs0 < 2 && chance(G, 0.5 + (o.sacBonus || 0))) score(r3, 3); else nb[2] = r3; }
      if (r2) { if (!nb[2] && outs0 < 2 && chance(G, 0.18 + sp(r2))) { nb[2] = r2; mv(r2, 2, 3); } else nb[1] = r2; }
      if (r1) nb[0] = r1;
      break;
    }
  }
  // fix: runner on first after FO should stay on first (index 0)
  if (code === 'FO' && r1) { /* nb[0] already r1 */ }
  // inning-ending out by the batter: no runs
  if (outs0 + outs >= 3 && (code === 'K' || code === 'FO' || (code === 'GO'))) runs = 0;
  return { runs, outs, moves, nb };
}

function pushLine(G, side, runs) {
  const i = G.inn - 1;
  G.line[side][i] = (G.line[side][i] || 0) + runs;
}

function startHalf(G) {
  const side = G.half === 'top' ? 'opp' : 'us';
  if (G.line[side][G.inn - 1] == null) G.line[side][G.inn - 1] = 0;
  G.outs = 0; G.bases = [null, null, null];
  if (G.inn > G.len) { // ghost runner
    const t = G.t[side];
    G.bases[1] = { p: t.lineup[(t.idx + 8) % 9] };
  }
}
function endHalf(G) {
  G.bases = [null, null, null]; G.outs = 0; G.hot = { us: 0, opp: 0 };
  if (G.half === 'top') {
    G.half = 'bot';
    if (G.inn >= G.len && G.score.us > G.score.opp) { G.over = true; G.winner = 'us'; G.line.us[G.inn - 1] = 'X'; return; }
  } else {
    if (G.inn >= G.len && G.score.us !== G.score.opp) { G.over = true; G.winner = G.score.us > G.score.opp ? 'us' : 'opp'; return; }
    G.inn++; G.half = 'top';
  }
  startHalf(G);
}

/* opponent bullpen AI */
function oppAI(G) {
  const t = G.t.opp;
  const p = t.pitchers[t.pi];
  if (t.pi < t.pitchers.length - 1) {
    const gas = gasOf(G, 'opp', p);
    if (gas <= 0 || (p.kind === 'sp' && G.inn >= 8 && gas <= 2)) {
      t.pi++;
      return { type: 'pull', text: 'The ' + (G.oppNick || G.oppName) + ' bring in ' + t.pitchers[t.pi].name + '.', again: true, side: 'us', runs: 0, outs: 0, score: { us: G.score.us, opp: G.score.opp }, basesNow: G.bases.slice(), outsNow: G.outs };
    }
  }
  return null;
}

/* ---------- PA lifecycle ---------- */
function mode(G) { return G.mode || 'key'; }
function nextPA(G, settingsMode) {
  const side = G.half === 'top' ? 'opp' : 'us';
  const bt = G.t[side];
  const b = bt.lineup[bt.idx % 9];
  const pit = curPitcher(G, other(side));
  const pa = { side, batter: b, pitcher: pit, gas: gasOf(G, other(side), pit), bases: G.bases.slice(), outs: G.outs, decision: false };
  if (side === 'us') {
    const ai = oppAI(G);
    if (ai) { pa.auto = ai; return pa; }
    const pitcher2 = curPitcher(G, 'opp'); pa.pitcher = pitcher2; pa.gas = gasOf(G, 'opp', pitcher2);
    const runners = !!(G.bases[0] || G.bases[1] || G.bases[2]), risp = !!(G.bases[1] || G.bases[2]);
    const close = Math.abs(G.score.us - G.score.opp) <= 2;
    pa.decision = settingsMode === 'full' || (settingsMode === 'key' && close && (risp || (G.inn >= 9 && runners)));
    pa.big = close && risp && G.inn >= 9;
    pa.mix = mixNow(G, 'opp', pitcher2); pa.mixKnown = mixKnown(G, pitcher2);
    pa.canPinch = (G.t.us.bench || []).length > 0;
    pa.canSteal = stealTarget(G) >= 0 && hasPlay(G, 'steal');
    pa.canBunt = (G.bases[0] || G.bases[1]) && !G.bases[2] && G.outs < 2 && hasPlay(G, 'bunt');
    pa.canClutch = G.clutch > 0;
    if (G.bossId === 'signs' && (G.bossLv || 0) >= 3 && settingsMode !== 'auto') pa.decision = true;
    pa.canSigns = G.bossId === 'signs' && !G.signsUsed && Object.values(G.reads.bat).concat(Object.values(G.reads.pit)).some(v => v > 0);
  } else {
    const runners = !!(G.bases[0] || G.bases[1] || G.bases[2]);
    const tired = pa.gas <= 0, risp = !!(G.bases[1] || G.bases[2]);
    const close = Math.abs(G.score.us - G.score.opp) <= 2;
    pa.canPull = G.t.us.pi < G.t.us.pitchers.length - 1;
    // a tired arm asks once when he runs out of gas and once more if he's badly winded, not every batter
    G.tiredAsk = G.tiredAsk || {};
    const tk = pit.id + (pa.gas <= -3 ? ':2' : ':1');
    const tiredAsk = tired && pa.canPull && !G.tiredAsk[tk];
    pa.decision = settingsMode === 'full' || (settingsMode === 'key' && ((close && (risp || (G.inn >= 9 && runners))) || tiredAsk));
    if (settingsMode === 'key' && tiredAsk) G.tiredAsk[tk] = true;
    if (settingsMode === 'key' && tired && pa.canPull && pa.gas < -4 && !pa.decision) pa.autoPull = true;
    pa.big = close && risp && G.inn >= 9;
    pa.mix = mixNow(G, 'us', pit);
    pa.canIBB = !G.bases[0] && (G.bases[1] || G.bases[2]) && hasPlay(G, 'ibb');
    pa.canInfield = !!G.bases[2] && G.outs < 2 && hasPlay(G, 'infield');
    pa.canClutch = G.clutch > 0;
    if (settingsMode === 'auto' && tired && pa.canPull && pa.gas < -2) pa.autoPull = true;
    if (G.bossId === 'signs' && (G.bossLv || 0) >= 3 && settingsMode !== 'auto') pa.decision = true;
    pa.canSigns = G.bossId === 'signs' && !G.signsUsed && Object.values(G.reads.bat).concat(Object.values(G.reads.pit)).some(v => v > 0);
  }
  if (settingsMode !== 'auto' && G.momentAt >= 0 && !G.momentDone && G.pa >= G.momentAt) {
    const ok = Object.keys(MOMENTS).filter(k => MOMENTS[k].ok(G, pa));
    if (ok.length) pa.moment = G.momentId && ok.includes(G.momentId) ? G.momentId : (G.momentId = pick({ rs: G.momentRs }, ok));
  }
  return pa;
}

/* ---------- one-off moments: a strange two-way choice, about once a game ---------- */
const MOMENTS = {
  tipping: { title: 'TIPPING PITCHES?', ok: (G, pa) => pa.side === 'us' && !(G.mx.tip && G.mx.tip[pa.pitcher.id]),
    text: pa => `Your first-base coach swears ${pa.pitcher.name} is tipping his pitches.`,
    opts: ['TRUST HIM|d20 9+: see his mix, +1 swing vs him all game. Miss: -1.', 'IGNORE IT|nothing changes'] },
  ump: { title: 'TIGHT ZONE', ok: (G, pa) => !G.mx.oppCtl && !G.mx.usCtl,
    text: () => 'The ump is squeezing everybody tonight.',
    opts: ['ARGUE IT|d20 11+: their pitchers -1 Control all game. Miss: yours -1.', 'LET IT GO|nothing changes'] },
  steal_home: { title: 'STEAL HOME?', ok: (G, pa) => pa.side === 'us' && !!G.bases[2] && G.outs < 2 && !G.bases[1],
    text: (pa, G) => `Their pitcher isn't even looking at ${G.bases[2].p.name} on third.`,
    opts: ['SEND HIM|d20 + Speed die: safe = a run. Miss: out at the plate.', 'HOLD HIM|play it straight'] },
  mound: { title: 'MOUND VISIT', ok: (G, pa) => pa.side === 'opp' && pa.gas <= 4 && G.clutch > 0,
    text: pa => `Your catcher wants to go talk to ${pa.pitcher.name}.`,
    opts: ['GO TALK|+4 stamina for him. Costs 1 CLUTCH.', 'STAY PUT|he takes it as trust: +8 morale'] },
  heckler: { title: 'HECKLER', ok: () => true,
    text: (pa, G) => `A fan behind your dugout is riding ${(pa.side === 'us' ? pa.batter : pa.pitcher).name} hard.`,
    opts: ['FIRE BACK|d20 8+: +8 morale and +1 CLUTCH. Miss: -8 morale.', 'TUNE HIM OUT|-3 morale'] },
  rally: { title: 'RALLY TIME', ok: (G, pa) => pa.side === 'us' && G.score.us < G.score.opp && G.score.opp - G.score.us <= 3 && G.clutch > 0 && G.horn !== G.inn + G.half,
    text: () => 'The crowd is on its feet, begging for a rally.',
    opts: ['RALLY CAPS|+2 swing for everyone this inning. Costs 1 CLUTCH.', 'SAVE IT|keep the CLUTCH'] },
};
function momentOpts(id) { return MOMENTS[id].opts.map(s => { const [name, tag] = s.split('|'); return { name, tag }; }); }
function momentText(G, pa, id) { return MOMENTS[id].text(pa, G); }
function checkEv(G, cap, d, need, ok, verd, e) { return { kind: 'check', cap, d: d.n, need, ok, verd, e }; }
function resolveMoment(G, pa, id, idx) {
  G.momentDone = true;
  const M = MOMENTS[id]; if (!M) return null;
  const b = pa.batter, p = pa.pitcher, side = pa.side;
  const ev = { type: 'moment', again: true, runs: 0, outs: 0, moves: [], text: '', label: M.title, good: true };
  const mine = side === 'us' ? b : p, R = G.t.us.relics;
  const myMine = (side === 'us' ? G.t.us.lineup : G.t.us.pitchers).find(x => x.id === mine.id) || mine;
  if (idx === 1) {
    if (id === 'mound') { bumpMor(myMine, 8, R); ev.text = p.name + ' waves the catcher off. He likes that you trust him.'; }
    else if (id === 'heckler') { bumpMor(myMine, -3, R); ev.text = myMine.name + ' pretends not to hear it. He hears it.'; ev.good = false; }
    else if (id === 'steal_home') ev.text = 'You hold the runner. Play it straight.';
    else if (id === 'rally') ev.text = 'You save the CLUTCH for later.';
    else ev.text = 'You let it go.';
    ev.label = null;
    return finishPA(G, side, ev, b, p, false);
  }
  if (id === 'tipping') {
    const d = rollD20(G, false, false), ok = d.n >= 9;
    G.mx.tip[p.id] = ok ? 1 : -1;
    ev.roll = checkEv(G, 'TIPPING?', d, 9, ok, ok ? 'HE IS!' : 'HE ISN\'T');
    ev.text = ok ? 'He IS tipping. You can read his mix, and +1 swing against him.' : 'Wrong read. Your hitters are guessing at ghosts: -1 swing vs him.';
    ev.good = ok;
  }
  if (id === 'ump') {
    const d = rollD20(G, false, false), ok = d.n >= 11;
    if (ok) G.mx.oppCtl = -1; else G.mx.usCtl = -1;
    ev.roll = checkEv(G, 'ARGUE', d, 11, ok, ok ? 'HE BUDGES' : 'HE DIGS IN');
    ev.text = ok ? 'The zone opens up for you. Their pitchers -1 Control.' : 'Now he has it out for you. Your pitchers -1 Control.';
    ev.good = ok;
  }
  if (id === 'steal_home') {
    const r = G.bases[2], c = ctxFor(G, 'us', {});
    const sd = Math.min(DIE_MAX, (r.p.sd || 0) + c.bm.sdie), mod = modOf(r.p.spd + c.bm.spd) + c.bm.stealR, dc = 16;
    const d = rollD20(G, false, false), x = rollDie(G, sd), ok = d.n === 20 || (d.n !== 1 && d.n + mod + x >= dc);
    ev.roll = checkEv(G, 'STEAL HOME', d, dc - mod, ok, ok ? 'SAFE!' : 'OUT AT HOME', x);
    G.bases[2] = null;
    if (ok) { ev.runs = 1; ev.moves.push({ p: r.p, from: 3, to: 4 }); ev.text = r.p.name + ' STEALS HOME!'; G.stats.steals++; G.stats.home = (G.stats.home || 0) + 1; }
    else { ev.outs = 1; ev.moves.push({ p: r.p, from: 3, to: -1, at: 4 }); ev.text = r.p.name + ' is tagged out at the plate.'; ev.good = false; }
  }
  if (id === 'mound') { G.clutch--; const t = G.t.us; t.bf[p.id] = Math.max(0, (t.bf[p.id] || 0) - 4); ev.text = 'A quick talk on the mound. ' + p.name + ' gets 4 stamina back.'; }
  if (id === 'heckler') {
    const d = rollD20(G, false, false), ok = d.n >= 8;
    ev.roll = checkEv(G, 'FIRE BACK', d, 8, ok, ok ? 'CROWD LOVES IT' : 'IT BACKFIRES');
    if (ok) { bumpMor(myMine, 8, R); G.clutch++; ev.text = myMine.name + ' fires back. The crowd loves it: +1 CLUTCH.'; }
    else { bumpMor(myMine, -8, R); ev.text = 'The heckler wins that round. ' + myMine.name + ' is rattled.'; ev.good = false; }
  }
  if (id === 'rally') { G.clutch--; G.horn = G.inn + G.half; ev.text = 'RALLY CAPS! +2 swing for everyone this inning.'; }
  return finishPA(G, side, ev, b, p, false);
}

/* ---------- push your luck: stretch a hit for one more base ---------- */
function stretchInfo(G, ev) {
  if (!ev || ev.type !== 'pa' || ev.side !== 'us' || G.over || ev.halfEnded || G.half !== 'bot') return null;
  const i = ev.code === '1B' ? 0 : ev.code === '2B' ? 1 : -1; if (i < 0) return null;
  const r = G.bases[i]; if (!r || r.p.id !== ev.batter.id || G.bases[i + 1]) return null;
  const c = ctxFor(G, 'us', {});
  const sd = Math.min(DIE_MAX, (r.p.sd || 0) + c.bm.sdie + (r.p.trait === 'burner' ? 1 : 0));
  const mod = modOf(r.p.spd + c.bm.spd), dc = 13 + (i === 1 ? 2 : 0) + Math.max(0, modOf(teamDef(G.t.opp.lineup) + c.fm.def));
  return { i, sd, mod, dc, need: dc - mod, die: DIE_NAME[sd], to: i === 0 ? '2ND' : '3RD', p: r.p };
}
function stretch(G, ev0) {
  const s = stretchInfo(G, ev0); if (!s) return null;
  const r = G.bases[s.i], b = r.p, p = curPitcher(G, 'opp');
  const d = rollD20(G, false, false), x = rollDie(G, s.sd), ok = d.n === 20 || (d.n !== 1 && d.n + s.mod + x >= s.dc);
  const ev = { type: 'stretch', again: true, runs: 0, outs: 0, moves: [], label: ok ? 'SAFE!' : 'OUT!', good: ok };
  ev.roll = { kind: 'check', cap: 'STRETCH IT', d: d.n, need: s.need, ok, verd: ok ? 'SAFE AT ' + s.to : 'THROWN OUT', e: x };
  G.bases[s.i] = null;
  if (ok) { G.bases[s.i + 1] = r; ev.moves.push({ p: b, from: s.i + 1, to: s.i + 2 }); ev.text = b.name + ' takes the extra base. Safe at ' + (s.i === 0 ? 'second!' : 'third!'); G.stats.stretch = (G.stats.stretch || 0) + 1; bumpMor(b, 3, G.t.us.relics); }
  else { ev.outs = 1; ev.moves.push({ p: b, from: s.i + 1, to: -1, at: s.i + 2 }); ev.text = b.name + ' gets greedy and is thrown out.'; }
  return finishPA(G, 'us', ev, b, p, false);
}

function stealTarget(G) {
  // returns index (0 or 1) of lead runner that can steal, or -1
  if (G.bases[1] && !G.bases[2]) return 1;
  if (G.bases[0] && !G.bases[1]) return 0;
  return -1;
}
/* steal: d20 + Speed + Speed die vs DC 12 + catcher's arm (+2 for third) */
function stealSpec(G) {
  const i = stealTarget(G); if (i < 0) return null;
  const c = ctxFor(G, 'us', {}), r = G.bases[i];
  const sd = Math.min(DIE_MAX, (r.p.sd || 0) + c.bm.sdie + (r.p.trait === 'burner' ? 1 : 0));
  return { i, r, mod: modOf(r.p.spd + c.bm.spd) + c.bm.stealR, sd, dc: 12 + Math.max(0, modOf(teamDef(G.t.opp.lineup) + c.fm.def)) + (i === 1 ? 2 : 0) };
}
function checkProb(mod, dc, extraIx) {
  const ex = extraIx == null ? { 0: 1 } : dieBase(extraIx); let p = 0;
  for (let k = 1; k <= 20; k++) for (const e in ex) if (k === 20 || (k !== 1 && k + mod + +e >= dc)) p += ex[e] / 20;
  return p;
}
function stealProb(G) { const s = stealSpec(G); return s ? checkProb(s.mod, s.dc, s.sd) : 0; }
/* bunt: d20 + Contact vs DC 8 */
function buntSpec(G) { const c = ctxFor(G, 'us', {}); return { mod: modOf(c.b.con) + c.bm.stealR, dc: 8 }; }
function buntProb(G) { const s = buntSpec(G); return checkProb(s.mod, s.dc); }

function finishPA(G, side, ev, b, p, consumed) {
  ev.side = side; ev.batter = b; ev.pitcher = p;
  if (consumed) { G.t[side].idx++; const pk = other(side); G.t[pk].bf[p.id] = (G.t[pk].bf[p.id] || 0) + 1; G.pa++; if (side === 'us') { G.seen = G.seen || {}; G.seen[p.id] = (G.seen[p.id] || 0) + 1; } }
  if (ev.runs) {
    G.score[side] += ev.runs; pushLine(G, side, ev.runs);
    if (side === 'us') G.stats.runs += ev.runs;
  }
  G.outs += ev.outs || 0;
  ev.score = { us: G.score.us, opp: G.score.opp };
  // walk-off
  if (side === 'us' && G.half === 'bot' && G.inn >= G.len && G.score.us > G.score.opp) {
    G.over = true; G.winner = 'us'; G.walkoff = true; ev.halfEnded = false; ev.gameOver = true; ev.walkoff = true;
    ev.outsNow = G.outs; ev.basesNow = G.bases.slice();
    return ev;
  }
  if (G.outs >= 3) { ev.halfEnded = true; endHalf(G); ev.gameOver = G.over; ev.outsNow = 3; }
  else { ev.outsNow = G.outs; }
  ev.basesNow = G.bases.slice();
  ev.inn = G.inn; ev.half = G.half;
  if (G.log.length > 50) G.log.shift();
  G.log.push(ev.text);
  return ev;
}

function describe(code, b, side, extra) {
  const n = b.name;
  switch (code) {
    case 'K': return n + ' strikes out.';
    case 'BB': return n + ' draws a walk.';
    case '1B': return n + ' singles.';
    case '2B': return n + ' doubles!';
    case '3B': return n + ' triples!!';
    case 'HR': return n + ' goes DEEP! Home run!';
    case 'GO': return n + ' grounds out.';
    case 'FO': return n + ' flies out.';
  }
  return '';
}

/* resolve: act = {type:'swing'|'pitch', appr, clutch, infield} | {type:'steal'} | {type:'bunt'} | {type:'ibb'} | {type:'pull'} */
function resolve(G, pa, act) {
  if (pa.auto) return pa.auto;
  const side = pa.side;
  const b = pa.batter, p = pa.pitcher;
  act = act || { type: side === 'us' ? 'swing' : 'pitch', appr: 'normal' };
  if (act.clutch) { if (G.clutch <= 0) act.clutch = false; }
  const o = { appr: act.appr || 'normal', clutch: !!act.clutch, infield: !!act.infield, insp: !!act.insp };

  if (act.type === 'pull' || pa.autoPull) {
    const t = G.t.us;
    if (t.pi < t.pitchers.length - 1) {
      const gone = t.pitchers[t.pi], early = gasOf(G, 'us', gone) > 3;
      if (early) bumpMor(gone, -8, t.relics);
      t.pi++;
      const ev = { type: 'pull', again: true, text: 'Pitching change: ' + t.pitchers[t.pi].name + ' takes the mound.' + (early ? ' ' + gone.name + ' storms off. He had more in the tank.' : ''), runs: 0, outs: 0, side, batter: b, pitcher: t.pitchers[t.pi], score: { us: G.score.us, opp: G.score.opp }, basesNow: G.bases.slice(), outsNow: G.outs };
      return ev;
    }
  }

  if (act.type === 'signs' && G.bossId === 'signs' && !G.signsUsed) {
    G.signsUsed = true; G.reads = { bat: {}, pit: {} };
    const text = 'You change every sign. Their dugout is lost again.';
    G.log.push(text);
    return { type: 'signs', again: true, text, runs: 0, outs: 0, moves: [], side, batter: b, pitcher: p, score: { us: G.score.us, opp: G.score.opp }, basesNow: G.bases.slice(), outsNow: G.outs };
  }

  if (act.type === 'steal' && side === 'us') {
    const i = stealTarget(G);
    if (i >= 0) {
      const sp = stealSpec(G);
      const r = G.bases[i];
      const d = rollD20(G, false, false), e = rollDie(G, sp.sd);
      const ok = d.n === 20 || (d.n !== 1 && d.n + sp.mod + e >= sp.dc);
      const ev = { type: 'steal', again: true, runs: 0, outs: 0, moves: [], text: '', roll: { kind: 'steal', d: d.n, mod: sp.mod, die: DIE_NAME[sp.sd], e, dc: sp.dc, ok } };
      if (ok) {
        G.bases[i] = null; G.bases[i + 1] = r;
        ev.moves.push({ p: r.p, from: i + 1, to: i + 2 });
        ev.text = r.p.name + ' steals ' + (i === 0 ? 'second!' : 'third!');
        G.stats.steals++;
        ev.res = 'safe';
      } else {
        G.bases[i] = null;
        ev.moves.push({ p: r.p, from: i + 1, to: -1, at: i + 2 });
        ev.text = r.p.name + ' is caught stealing!';
        ev.outs = 1; ev.res = 'out';
        G.outs += 1;
      }
      ev.side = side; ev.batter = b; ev.pitcher = p; ev.score = { us: G.score.us, opp: G.score.opp };
      if (G.outs >= 3) { ev.halfEnded = true; endHalf(G); ev.gameOver = G.over; ev.outsNow = 3; ev.outs = 0; ev.moves = ev.moves; }
      else ev.outsNow = G.outs;
      ev.basesNow = G.bases.slice(); ev.inn = G.inn; ev.half = G.half;
      G.log.push(ev.text);
      return ev;
    }
  }

  if (act.type === 'clutchOnly') return null;

  if (act.type === 'pinch' && side === 'us') {
    const t = G.t.us, bp = (t.bench || [])[act.idx]; if (!bp) return null;
    const slot = t.idx % 9, out = t.lineup[slot];
    bp.fpos = out.fpos || out.pos; t.lineup[slot] = bp; t.bench.splice(act.idx, 1);
    G.pinched = (G.pinched || []).concat(out.id);
    const ev = { type: 'pinch', again: true, runs: 0, outs: 0, moves: [], text: bp.name + ' pinch-hits for ' + out.name + '.', label: 'PINCH HITTER', good: true };
    return finishPA(G, side, ev, bp, p, false);
  }

  // action tricks: they happen now, then the at-bat continues
  if (act.type === 'trick' && G.tricks && G.tricks.includes(act.id) && TRICKS[act.id] && TRICKS[act.id].act) {
    const id = act.id, T = TRICKS[id];
    G.tricks.splice(G.tricks.indexOf(id), 1); G.tricksUsed = (G.tricksUsed || 0) + 1;
    const ev = { type: 'trick', again: true, runs: 0, outs: 0, moves: [], side, batter: b, pitcher: p, text: '' };
    if (id === 'horn') { G.horn = G.inn + G.half; ev.text = 'RALLY HORN! The dugout loses it. +2 swing for everyone this inning.'; }
    if (id === 'film') { G.film = true; ev.text = 'GAME FILM: you know what he throws. Their pitchers -2 Stuff for the rest of the game.'; }
    if (id === 'ice') { const t = G.t.us, pp = t.pitchers[t.pi]; t.bf[pp.id] = Math.max(0, (t.bf[pp.id] || 0) - 4); ev.text = 'ICE BUCKET: ' + pp.name + ' gets 4 stamina back.'; }
    if (id === 'pickoff') {
      const i = G.bases[2] ? 2 : G.bases[1] ? 1 : G.bases[0] ? 0 : -1;
      if (i < 0) { ev.text = 'Nobody to pick off. The hidden ball trick goes to waste.'; }
      else {
        const d = rollD20(G, false, false), ok = d.n >= 8, r = G.bases[i];
        ev.roll = { kind: 'pickoff', d: d.n, need: 8, ok };
        if (ok) { G.bases[i] = null; ev.moves.push({ p: r.p, from: i + 1, to: -1, at: i + 1 }); ev.outs = 1; G.outs++; ev.text = 'HIDDEN BALL TRICK! ' + r.p.name + ' is tagged out.'; }
        else ev.text = r.p.name + ' sees it coming. No pickoff.';
      }
    }
    ev.score = { us: G.score.us, opp: G.score.opp };
    if (G.outs >= 3) { ev.halfEnded = true; endHalf(G); ev.gameOver = G.over; ev.outsNow = 3; }
    else ev.outsNow = G.outs;
    ev.basesNow = G.bases.slice(); ev.inn = G.inn; ev.half = G.half;
    G.log.push(ev.text);
    return ev;
  }

  if (act.type === 'bunt' && side === 'us') {
    const c = ctxFor(G, 'us', o);
    const bm = c.bm;
    const bs = buntSpec(G); if (G.bossId === 'shift') bs.mod += 5;
    const ev = { type: 'bunt', runs: 0, outs: 0, moves: [], ball: 'bunt' };
    const [r1, r2] = G.bases;
    const nb = [null, null, null];
    const d = rollD20(G, false, false), ok = d.n === 20 || (d.n !== 1 && d.n + bs.mod >= bs.dc);
    const sdx = Math.min(DIE_MAX, (b.sd || 0) + bm.sdie), spdRoll = rollDie(G, sdx);
    ev.roll = { kind: 'bunt', d: d.n, mod: bs.mod, dc: bs.dc, ok, die: DIE_NAME[sdx], e: spdRoll };
    if (ok && spdRoll >= 7) {
      ev.code = '1B'; ev.text = b.name + ' beats out a bunt single!'; bumpMor(b, 3, G.t.us.relics);
      if (r2) { nb[2] = r2; ev.moves.push({ p: r2.p, from: 2, to: 3 }); }
      if (r1) { nb[1] = r1; ev.moves.push({ p: r1.p, from: 1, to: 2 }); }
      nb[0] = { p: b }; ev.moves.push({ p: b, from: 0, to: 1 });
    } else if (ok) {
      ev.code = 'SAC'; ev.text = b.name + ' lays down the sacrifice. He wanted to swing.'; bumpMor(b, -4, G.t.us.relics);
      ev.outs = 1; ev.moves.push({ p: b, from: 0, to: -1, at: 1 });
      if (r2) { nb[2] = r2; ev.moves.push({ p: r2.p, from: 2, to: 3 }); }
      if (r1) { nb[1] = r1; ev.moves.push({ p: r1.p, from: 1, to: 2 }); }
    } else if (chance(G, 0.5)) {
      ev.code = 'FO'; ev.text = b.name + ' pops up the bunt.'; ev.outs = 1;
      ev.moves.push({ p: b, from: 0, to: -1, at: 0 });
      nb[0] = r1; nb[1] = r2;
    } else {
      ev.code = 'FC'; ev.text = 'Bunt gone wrong - lead runner is out!'; ev.outs = 1;
      if (r2) { ev.moves.push({ p: r2.p, from: 2, to: -1, at: 3 }); if (r1) { nb[1] = r1; ev.moves.push({ p: r1.p, from: 1, to: 2 }); } }
      else if (r1) { ev.moves.push({ p: r1.p, from: 1, to: -1, at: 2 }); }
      nb[0] = { p: b }; ev.moves.push({ p: b, from: 0, to: 1 });
    }
    G.bases = nb;
    return finishPA(G, 'us', ev, b, p, true);
  }

  if (act.type === 'ibb' && side === 'opp') {
    const c = ctxFor(G, 'opp', {});
    const r = applyOutcome(G, 'BB', b, c.bm, {});
    G.bases = r.nb;
    const ev = { type: 'pa', code: 'BB', text: b.name + ' is intentionally walked.' + (bumpMor(p, -1, G.t.us.relics), ''), runs: r.runs, outs: 0, moves: r.moves, ball: 'bb' };
    return finishPA(G, 'opp', ev, b, p, true);
  }

  // normal PA
  if (act.clutch) G.clutch--;
  if (side === 'us' && o.insp) { if (G.insp[b.id] || !inspDie(b)) o.insp = false; else G.insp[b.id] = true; }
  if (act.trick && G.tricks && G.tricks.includes(act.trick) && TRICKS[act.trick] && !TRICKS[act.trick].act && TRICKS[act.trick].side === (side === 'us' ? 'bat' : 'pit')) { o.trick = act.trick; G.tricks.splice(G.tricks.indexOf(act.trick), 1); G.tricksUsed = (G.tricksUsed || 0) + 1; }
  // the pitch: they throw from their mix, you sit on one (or not). Their hitters guess half the time.
  if (side === 'us') { o.pitch = wPitch(G, mixNow(G, 'opp', p)); o.guess = PITCHES[act.guess] ? act.guess : null; }
  else { o.pitch = PITCHES[act.pitch] ? act.pitch : wPitch(G, mixNow(G, 'us', p)); o.guess = chance(G, 0.5) ? wPitch(G, mixNow(G, 'us', p)) : null; }
  const S = abSpec(G, side, o), pr = { risp: S.risp, sinker: S.sinker };
  const dst = abDist(S);
  let R = rollAB(G, S);
  R.pitch = o.pitch; R.guess = o.guess;
  let code = codeOf(G, R, S);
  let mull = false;
  if (side === 'us' && isOut(code) && pr.risp && G.t.us.relics.includes('mulligan') && !G.used.mulligan) {
    G.used.mulligan = true; mull = true; R = rollAB(G, S); R.pitch = o.pitch; R.guess = o.guess; code = codeOf(G, R, S);
  }
  const pend = { side, b, p, act, o, S, pr, dst, R, code, mull };
  // push your luck: an out on your own call can be re-rolled for a CLUTCH charge
  if (side === 'us' && act.offer && isOut(code) && G.clutch > 0 && !(o.trick === 'penny')) {
    return { type: 'offer', side, batter: b, pitcher: p, code, roll: R, chosen: true, pend };
  }
  return finishSwing(G, pend);
}
/* the player answered the re-roll offer */
function settle(G, offer, reroll) {
  const P = offer.pend;
  if (reroll && G.clutch > 0) { G.clutch--; P.R = rollAB(G, P.S); P.R.pitch = P.o.pitch; P.R.guess = P.o.guess; P.code = codeOf(G, P.R, P.S); P.rerolled = true; }
  else P.kept = true;
  return finishSwing(G, P);
}
function finishSwing(G, P) {
  const { side, b, p, act, o, S, pr, dst } = P;
  let { R, code, mull } = P;
  let penny = false, charm = false;
  if (side === 'us' && o.trick === 'penny' && isOut(code)) { penny = true; R = rollAB(G, S); code = codeOf(G, R, S); }
  if (side === 'opp' && G.bossId === 'charms' && (G.bossLv || 1) >= 3 && isOut(code) && G.charmHalf !== G.inn + G.half) { G.charmHalf = G.inn + G.half; charm = true; R = rollAB(G, S); code = codeOf(G, R, S); }
  if (side === 'us' && G.bossId === 'heat' && (G.bossLv || 1) >= 2 && code === 'K') G.bossK = (G.bossK || 0) + 1;
  if (['1B', '2B', '3B', 'HR'].includes(code)) { G.hot = G.hot || { us: 0, opp: 0 }; G.hot[side] = (G.hot[side] || 0) + 1; }
  const c = ctxFor(G, side, o);
  const aoo = side === 'us'
    ? { sacBonus: o.appr === 'contact' ? 0.22 : 0 }
    : { infieldIn: o.infield, dpBonus: pr.sinker ? 0.2 : 0 };
  const r = applyOutcome(G, code, b, c.bm, aoo);
  G.bases = r.nb;
  if (code === 'HR' && side === 'us') G.stats.hr++;
  if (R.crit && side === 'us') G.stats.crits = (G.stats.crits || 0) + 1;
  // XP for big moments, banked on the game copy and paid out after the game
  if (side === 'us' && (code === 'HR' || R.crit)) G.xp[b.id] = (G.xp[b.id] || 0) + 1;
  if (side === 'opp' && code === 'K') G.xp[p.id] = (G.xp[p.id] || 0) + 0.5;
  const slam = code === 'HR' && r.runs === 4;
  if (slam && side === 'us') { G.stats.slams = (G.stats.slams || 0) + 1; bumpMor(b, 6, G.t.us.relics); }
  { const R = G.t.us.relics;
    if (side === 'us') bumpMor(b, code === 'HR' ? 8 : code === '2B' || code === '3B' ? 4 : code === '1B' || code === 'BB' ? 2 : code === 'K' ? -3 : (code === 'GO' && r.outs === 2) ? -5 : 0, R);
    else bumpMor(p, code === 'K' ? 2 : code === 'HR' ? -6 : code === 'BB' ? -1 : -2 * r.runs, R); }
  if (code === 'K' && side === 'opp') G.stats.k++;
  let text = describe(code, b, side);
  if (r.runs) text += ' ' + r.runs + (r.runs > 1 ? ' runs score!' : ' run scores!');
  if (code === 'GO' && r.outs === 2) text = b.name + ' grounds into a double play.';
  if (code === 'GO' && r.moves.some(m => m.to === -1 && m.at === 4)) text += ' Cut down at the plate!';
  if (code === 'FO' && r.runs && r.outs === 1) text = b.name + ' hits a sacrifice fly. Run scores!';
  if (slam) text = b.name + ' hits a GRAND SLAM! Four runs score!';
  if (R.crit && code !== 'BB') text = 'NAT 20! ' + text;
  if (R.code === 'HO') text = b.name + (code === 'GO' ? ' smokes one right at the shortstop.' : ' lines out hard.');
  if (mull) text = 'MULLIGAN! ' + text;
  if (penny) text = 'LUCKY PENNY! ' + text;
  if (charm) text = 'Lucky Charms: they get a do-over. ' + text;
  const ball = code === 'K' ? 'k' : code === 'BB' ? 'bb' : code === 'HR' ? 'hr' : code === 'GO' ? 'go' : code === 'FO' ? 'fo' : code === '1B' ? 'single' : code === '2B' ? 'double' : 'triple';
  let read = 0;
  if (G.bossId === 'signs' && act.chosen && !o.clutch) {
    const kind = side === 'us' ? 'bat' : 'pit', R = G.reads[kind];
    Object.keys(side === 'us' ? APPR_BAT : APPR_PIT).forEach(a => { if (a !== o.appr && R[a]) R[a] = Math.max(0, R[a] - 1); });
    R[o.appr] = Math.min(signsCap(G.bossLv || 6), (R[o.appr] || 0) + 1);
    read = R[o.appr];
    const nm = (side === 'us' ? APPR_BAT : APPR_PIT)[o.appr].name;
    if (read >= 2) text += ' They\'re reading ' + nm + ' (' + read + ').';
  }
  if (P.rerolled) text = 'RE-ROLL! ' + text;
  const ev = { type: 'pa', code, text, runs: r.runs, outs: r.outs, moves: r.moves, ball, slam, mulligan: mull, clutch: o.clutch, appr: o.appr, read, roll: R, insp: !!o.insp, chosen: !!act.chosen, trick: o.trick || null, rerolled: !!P.rerolled, shown: !!P.kept,
    prob: { K: dst.K, BB: dst.BB, H: dst['1B'] + dst['2B'] + dst['3B'] + dst.HR, HR: dst.HR } };
  return finishPA(G, side, ev, b, p, true);
}

/* odds preview for UI */
function preview(G, side, o) {
  const pr = probs(G, side, o);
  return { K: pr.K, BB: pr.BB, H: pr.pHit, HR: pr.pHR };
}

/* ---------- game -> run bookkeeping ---------- */
function finishGame(run, G) {
  const won = G.winner === 'us';
  // carry in-game morale back to the roster, then the result hits everyone
  const byId = {}; G.t.us.lineup.concat(G.t.us.pitchers).forEach(p => { byId[p.id] = p; });
  const club = clubOf(run);
  club.forEach(p => { if (byId[p.id]) p.mor = morOf(byId[p.id]); });
  const margin = G.score.us - G.score.opp;
  const res = won ? (run.relics.includes('hypeman') ? 12 : 5) + (G.walkoff ? 4 : 0) : (margin <= -5 ? -10 : -6);
  club.forEach(p => { bumpMor(p, res, run.relics); p.mor = Math.round(morOf(p) + (50 - morOf(p)) * 0.25); });
  const used = new Set(Object.keys(G.t.us.bf)); G.t.us.lineup.forEach(p => used.add(p.id)); (G.pinched || []).forEach(id => used.add(id));
  const ups = [];
  club.forEach(p => { if (!used.has(p.id)) return; const l = gainXP(p, 1 + (won ? 1 : 0) + Math.floor((G.xp && G.xp[p.id]) || 0)); if (l.length) ups.push({ name: p.name, lvl: p.lvl }); });
  run.history.push({ stage: run.stage, opp: G.oppName, us: G.score.us, them: G.score.opp, won, elite: !!G.elite, boss: G.bossId || null, lv: G.bossLv || 1, rival: !!G.rival });
  run.tricks = (G.tricks || []).slice();
  if (G.freePenny) { const c0 = (run.tricksAtStart || 0) + 1, c1 = run.tricks.filter(x => x === 'penny').length; if (c1 >= c0) run.tricks.splice(run.tricks.indexOf('penny'), 1); }
  run.tricks = run.tricks.slice(0, TRICK_MAX);
  run.stats.hr += G.stats.hr; run.stats.runs += G.stats.runs; run.stats.steals += G.stats.steals; run.stats.slams = (run.stats.slams || 0) + (G.stats.slams || 0);
  run.G = null;
  let gold = 0;
  if (won) {
    run.wins++;
    gold = 4 + Math.min(4, Math.floor(run.stage / 3)) + (run.relics.includes('piggy') ? 3 : 0) + cfgOf(run).winGold;
  } else { run.losses++; gold = 2; }
  run.gold += gold;
  if (won && G.elite) { gold += 5; club.forEach(p => gainXP(p, 1)); }
  if (won && run.relics.includes('greedy_owner')) gold += 4;
  let bet = null;
  if (run.wager && BETS[run.wager]) { const B = BETS[run.wager], hit = B.ok(G, won); bet = { id: run.wager, name: B.name, won: hit, amt: hit ? B.win : -B.lose }; run.gold = Math.max(0, run.gold + bet.amt); run.wager = null; }
  run.gold += won && G.elite ? 5 : 0; run.gold += won && run.relics.includes('greedy_owner') ? 4 : 0;
  run.eliteWon = won && G.elite; run.eliteAt = null;
  const info = { won, gold, ups, bet, elite: !!G.elite };
  if (!won && run.losses >= maxLosses(run)) { run.done = true; run.phase = 'over'; return info; }
  run.stage++;
  if (!isEndless(run) && run.stage >= TOTAL_STAGES) { run.done = true; run.champion = true; run.phase = 'over'; return info; }
  run.phase = 'club'; run.rerolls = 0;
  run.rewards = won ? makeRewards(run) : null; run.eliteWon = false;
  heldItems(run).forEach(x => { x.price += 1; x.heldFor = (x.heldFor || 0) + 1; });
  run.shop = makeShop(run);
  if (run.mode === 'trade') run.trades = makeTradeOffers(run);
  else {
    // every so often another club calls with one offer; it's gone after the next game
    const ht = { rs: hashSeed(run.seed, 9100 + run.stage) };
    run.trades = run.stage >= 1 && chance(ht, 0.3) ? makeTradeOffers(run, 1, ht) : null;
  }
  if (!run.map) maybeEvent(run);
  return info;
}
function maxLosses(run) { return cfgOf(run).maxLosses + (run.lossBonus || 0); }
function totalStages(run) { return isEndless(run) ? Infinity : TOTAL_STAGES; }
function allPlayers() {
  const out = [];
  ['bat', 'pit'].forEach(k => ['L', 'R', 'U', 'C'].forEach(t => PDB.DB[k][t].forEach(n => out.push({ name: n, kind: k, tier: t }))));
  return out;
}

const api = {
  makeTradeTeam, swapPitchers, autoLineup, bestFielding, unlockFlix: PDB.unlockFlix, FLIX_LIST: PDB.FLIX_LIST,
  MOODS, moodOf, morOf, teamMorale, outOfPos, teamDef, swapOrder, swapPositions, normalizeRun,
  SEEDS, codeInfo, makeSeedTeam, normCode,
  PLAYS, FRONT_OFFICE, fansFor, relicSlots, relicPack, hasPlay,
  BOSSES, READ_CAP, readsOf, TEAM_BOSS, bossRules, LEVEL_NAME, SEASON_LIKE, makeFranchiseTeam, relicChoices, DRAFT_SLOTS, draftRound, tradeValue, acceptOffer, oppTradeVerdict, doOppTrade,
  TEAMS, LEAGUES, teamName, stageLabel, TIERS, MODES, PRESSURE, DAILY_MODS, EVENTS, buildCfg, dailyInfo, eventChoices, resolveEvent, maxLosses, totalStages, allPlayers, rollTier,
  RELICS, QUIRKS, TRAINING, ARCH, BAT_TRAITS, PIT_TRAITS, APPR_BAT, APPR_PIT, POS, STAGE_LABELS, TOTAL_STAGES, MAX_LOSSES, GAME_LEN,
  newDraft, startRun, oppFor, makeShop, makeRewards, rerollShop, placePlayer, applyTraining, addRelic, playerAt, finishGame,
  PITCHES, PITCH_KEYS, WEAK_PITCH, mixOf, mixNow, mixKnown, mixStyle, bestPitch, handOf, MOMENTS, momentOpts, momentText, resolveMoment, stretchInfo, stretch, settle, clubOf, swapBench, BENCH_MAX,
  newGame, nextPA, resolve, preview, stealProb, buntProb, curPitcher, gasOf, ovr, playerPrice,
  abNeeds, stealNeed, buntNeed, toggleHold, HOLD_MAX,
  TRICKS, TRICK_MAX, addTrick, trickOk, MANAGERS, mgrOk, setManager, STOPS, stopPending, takeStop, takeDealer, BETS, placeBet, setUnlocked, relicOk,
  DIE, DIE_NAME, DIE_MAX, scoreOf, modOf, profOf, abSpec, abDist, rollAB, giveDice, gainXP, xpNeed, spendPoint, autoSpend, inspDie, BAT_STATS, PIT_STATS, BASE_AC, BASE_DC, WHIFF, HR_AT, DBL_AT, TRIPLE_SPD, STRETCH_SPD,
  rf, ri, pick, chance, hashSeed,
};
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Engine = api;
})(typeof window !== 'undefined' ? window : globalThis);
