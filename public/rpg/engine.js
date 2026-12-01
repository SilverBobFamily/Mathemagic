/* DELVE engine - no DOM. UI calls these and renders G.log / G.state. */
(function(root){
var Dd = (typeof require!=='undefined' && typeof D==='undefined') ? require('./data.js') : D;
var R = { rng: Math.random };
function d(n,s){ var t=0; for(var i=0;i<n;i++) t+=1+Math.floor(R.rng()*s); return t; }
function d20(){ return 1+Math.floor(R.rng()*20); }
function pick(a){ return a[Math.floor(R.rng()*a.length)]; }
function sgn(n){ return n>=0?'+'+n:''+n; }

/* ---------- hero ---------- */
function newHero(name, race, cls){
  var c = Dd.CLASSES[cls], arr=[15,14,13,12,10,8], ab={};
  for (var i=0;i<6;i++) ab[c.array[i]] = arr[i];
  var rb = Dd.RACES[race].bonus; for (var k in rb) ab[k]+=rb[k];
  var h = { name:name, race:race, cls:cls, lvl:1, xp:0, abil:ab,
    gear:{weapon:c.start.weapon, armor:c.start.armor, off:c.start.off, trinket:null},
    slots:[0,0,0], feat:{}, hdLeft:1, hp:0 };
  h.slots = Dd.SLOTS(cls,1).slice();
  refreshFeats(h);
  h.hp = maxHp(h);
  return h;
}
function m(h,a){ return Dd.mod(h.abil[a]); }
function gear(h,slot){ return h.gear[slot] ? Dd.GEAR[h.gear[slot]] : null; }
function maxHp(h){
  var c=Dd.CLASSES[h.cls], con=m(h,'CON'), hp=c.hd+con, avg=Math.floor(c.hd/2)+1;
  for (var l=2;l<=h.lvl;l++) hp += avg+con;
  hp += 4 + 2*h.lvl; // heroic vigor: tuned for solo play
  if (h.race==='dwarf') hp += 2*h.lvl;
  var t=gear(h,'trinket'); if (t&&t.hpb) hp+=t.hpb;
  return Math.max(hp, h.lvl);
}
function hasFeat(h,id){ var f=Dd.CLASSES[h.cls].feats; for (var i=0;i<f.length;i++) if (f[i].id===id && h.lvl>=f[i].lvl) return true; return false; }
function refreshFeats(h){ // once-per-rest feats
  h.feat = {}; ['secondwind','actionsurge','turn'].forEach(function(f){ if (hasFeat(h,f)) h.feat[f]=1; });
}
function ac(h,cb){
  var a=gear(h,'armor'), o=gear(h,'off'), t=gear(h,'trinket'), dx=m(h,'DEX');
  var v = a.ac + (a.dex===null||a.dex===undefined ? dx : Math.min(dx,a.dex)) + (a.bonus||0);
  if (o&&o.ac) v+=o.ac; if (t&&t.acb) v+=t.acb;
  if (cb && cb.ac5) v+=5; if (cb && cb.dodge) v+=0;
  return v;
}
function wmod(h,w){ var s=m(h,'STR'),dx=m(h,'DEX'); return w.ab==='F'?Math.max(s,dx):w.ab==='S'?s:w.ab==='D'?dx:m(h,Dd.CLASSES[h.cls].primary); }
function atkBonus(h){ var w=gear(h,'weapon'); return Dd.prof(h.lvl)+wmod(h,w)+(w.bonus||0); }
function spellMod(h){ return m(h,Dd.CLASSES[h.cls].primary); }
function spellDC(h){ var w=gear(h,'weapon'),o=gear(h,'off'); return 8+Dd.prof(h.lvl)+spellMod(h)+((w&&w.spell)||0)+((o&&o.spell)||0); }
function spellAtk(h){ return spellDC(h)-8; }
function initBonus(h){ var t=gear(h,'trinket'); return m(h,'DEX')+((t&&t.init)||0); }
function stat(h){ return {hp:maxHp(h), ac:ac(h), atk:atkBonus(h), dc:spellDC(h), prof:Dd.prof(h.lvl)}; }

/* ---------- state ---------- */
var G = { s:null, c:null, log:[] };
function fresh(hero){
  return { hero:hero, gold:60, inv:{potion:2}, bag:[], floor:0, maxFloor:0, room:0, route:null, kills:0, deaths:0, bestFloor:0, won:false };
}
function save(){ try{ localStorage.setItem('delve-save-v1', JSON.stringify(G.s)); }catch(e){} }
function load(){ try{ var j=localStorage.getItem('delve-save-v1'); if(j){ G.s=JSON.parse(j); return true; } }catch(e){} return false; }
function wipe(){ try{ localStorage.removeItem('delve-save-v1'); }catch(e){} G.s=null; G.c=null; }
function say(t){ G.log.push(t); if (G.log.length>60) G.log.shift(); }

/* ---------- progression ---------- */
function addXp(n){
  var h=G.s.hero, msgs=[]; if (h.lvl>=Dd.MAXLVL) return msgs;
  h.xp+=n;
  while (h.lvl<Dd.MAXLVL && h.xp>=Dd.XP[h.lvl]){
    h.lvl++; var old=h.hp, mx=maxHp(h);
    var c=Dd.CLASSES[h.cls], gain=Math.floor(c.hd/2)+1+m(h,'CON')+2+(h.race==='dwarf'?2:0);
    h.hp=Math.min(mx,h.hp+Math.max(1,gain));
    h.hdLeft=Math.min(h.lvl,h.hdLeft+1);
    var sl=Dd.SLOTS(h.cls,h.lvl); for(var i=0;i<3;i++) h.slots[i]=Math.max(h.slots[i],0)+Math.max(0,sl[i]-Dd.SLOTS(h.cls,h.lvl-1)[i]);
    var line='LEVEL UP! You are level '+h.lvl+'. Max HP '+mx+'.';
    c.feats.forEach(function(f){ if (f.lvl===h.lvl){ line+=' New: '+f.name+'.'; if (f.id==='secondwind'||f.id==='actionsurge'||f.id==='turn') h.feat[f.id]=1; } });
    if (h.lvl===5 || h.lvl===9) line+=' Proficiency up.';
    if (h.cls==='wizard'||h.cls==='cleric') Dd.SPELLLIST[h.cls].forEach(function(s){ if (s[1]===h.lvl) line+=' Learned '+Dd.SPELLS[s[0]].name+'!'; });
    msgs.push(line);
  }
  return msgs;
}
function xpToNext(h){ return h.lvl>=Dd.MAXLVL ? 0 : Dd.XP[h.lvl]-h.xp; }
function knownSpells(h){ return (Dd.SPELLLIST[h.cls]||[]).filter(function(s){ return h.lvl>=s[1]; }).map(function(s){ return s[0]; }); }

/* ---------- gear / bag ---------- */
function equip(id){
  var h=G.s.hero, g=Dd.GEAR[id], i=G.s.bag.indexOf(id); if (i<0) return false;
  if (g.slot==='off' && h.cls==='rogue' && false) return false;
  var old=h.gear[g.slot]; h.gear[g.slot]=id; G.s.bag.splice(i,1);
  if (old) G.s.bag.push(old);
  var mx=maxHp(h); if (h.hp>mx) h.hp=mx; save(); return true;
}
function unequip(slot){
  var h=G.s.hero; if (!h.gear[slot] || slot==='armor' || slot==='weapon') return false;
  G.s.bag.push(h.gear[slot]); h.gear[slot]=null;
  var mx=maxHp(h); if (h.hp>mx) h.hp=mx; save(); return true;
}
function sellVal(id){ return Math.max(1,Math.floor(Dd.GEAR[id].cost/2)); }
function sell(id){ var i=G.s.bag.indexOf(id); if (i<0) return false; G.s.bag.splice(i,1); G.s.gold+=sellVal(id); save(); return true; }
function buyGear(id){ var c=Dd.GEAR[id].cost; if (G.s.gold<c) return false; G.s.gold-=c; G.s.bag.push(id); save(); return true; }
function buyItem(id){ var c=Dd.ITEMS[id].cost; if (G.s.gold<c) return false; G.s.gold-=c; G.s.inv[id]=(G.s.inv[id]||0)+1; save(); return true; }
function shopStock(){ // merchant stock grows with hero level
  var lv=G.s.hero.lvl, out=[];
  for (var k in Dd.GEAR) if (Dd.minLvl(k)<=lv) out.push(k);
  return out.sort(function(a,b){ return Dd.GEAR[a].cost-Dd.GEAR[b].cost; });
}
function itemStock(){ var lv=G.s.hero.lvl; return Object.keys(Dd.ITEMS).filter(function(k){ return Dd.ITEMS[k].lvl<=lv; }); }
function shopNext(){ // next hero level that adds anything to the shop, or 0
  var lv=G.s.hero.lvl, best=0;
  function chk(l){ if (l>lv && l<99 && (!best||l<best)) best=l; }
  for (var k in Dd.GEAR) chk(Dd.minLvl(k));
  for (var t in Dd.ITEMS) chk(Dd.ITEMS[t].lvl);
  return best;
}
function canWear(h,id){ return true; }
function innCost(){ return 10*G.s.hero.lvl; }
function longRest(free){
  var h=G.s.hero;
  if (!free){ if (G.s.gold<innCost()) return false; G.s.gold-=innCost(); }
  h.hp=maxHp(h); h.hdLeft=h.lvl; h.slots=Dd.SLOTS(h.cls,h.lvl).slice(); refreshFeats(h); save(); return true;
}
function shortRest(){ // dungeon rest room: spend up to 2 hit dice
  var h=G.s.hero, c=Dd.CLASSES[h.cls], healed=0, n=0;
  while (n<2 && h.hdLeft>0 && h.hp<maxHp(h)){ var r=d(1,c.hd)+m(h,'CON'); r=Math.max(1,r); h.hp=Math.min(maxHp(h),h.hp+r); healed+=r; h.hdLeft--; n++; }
  refreshFeats(h);
  var sl=Dd.SLOTS(h.cls,h.lvl); for (var i=0;i<3;i++) if (h.slots[i]<sl[i]){ h.slots[i]++; break; }
  save(); return healed;
}

/* ---------- dungeon flow ---------- */
function floorInfo(){ return Dd.FLOORS[Math.min(G.s.floor,Dd.FLOORS.length-1)]; }
function enterFloor(n){
  var s=G.s; s.floor=n; s.room=0; s.maxFloor=Math.max(s.maxFloor,n);
  s.bestFloor=Math.max(s.bestFloor,n); s.route=genDoors(); G.log=[]; save();
}
function genDoors(){
  var s=G.s, f=floorInfo(), last=s.room>=f.rooms-1;
  if (last) return [{type:'boss'}];
  var types=['fight','fight','fight','event','treasure','rest','shop','elite','trap'];
  var out=[]; while(out.length<3){ var t=pick(types); if (!out.some(function(o){return o.type===t;}) || (t==='fight'&&out.length<2&&!out.some(function(o){return o.type==='fight'&&o.dup;}))){ out.push({type:t,dup:out.some(function(o){return o.type===t;})}); } }
  if (s.room===0) out[0]={type:'fight'}; // never open on a free rest
  return out;
}
var DOOR = { fight:{ico:'⚔',n:'Scratching sounds'}, elite:{ico:'☠',n:'Heavy breathing (elite)'}, event:{ico:'?',n:'A strange glow'},
  treasure:{ico:'$',n:'Glint of gold'}, rest:{ico:'z',n:'A quiet alcove'}, shop:{ico:'¤',n:'A lantern and a bell'}, trap:{ico:'!',n:'Suspicious floor tiles'}, boss:{ico:'♛',n:'The boss door'} };

function pickMonsters(elite){
  var s=G.s, f=floorInfo(), pool=f.pool, prog=s.room/Math.max(1,f.rooms-1), out=[];
  var hi=Math.min(pool.length-1, Math.floor(prog*(pool.length-1)+(elite?1.5:0.9)));
  var idx=Math.max(0, Math.min(hi, Math.floor(R.rng()*(hi+1))));
  var key=pool[elite?hi:idx]; out.push(key);
  var xp=Dd.MON[key].xp;
  if (!elite && xp<=200 && R.rng()<0.35) out.push(pool[Math.max(0,idx-(R.rng()<0.5?1:0))]);
  if (!elite && Dd.MON[out[0]].xp<=100 && R.rng()<0.12) out.push(pool[0]);
  if (elite && R.rng()<0.5) out.push(pool[Math.max(0,hi-2)]);
  return out;
}
function mkEnemy(key,i,n){ var b=Dd.MON[key]; return {key:key,name:b.name+(n>1?' '+String.fromCharCode(65+i):''),hp:b.hp,max:b.hp,ac:b.ac,atk:b.atk,dmg:b.dmg,xp:b.xp,tags:b.tags,boss:b.boss,multi:b.multi||1,breath:b.breath,dead:false}; }

function startFight(keys){
  var h=G.s.hero, en=keys.map(function(k,i){ return mkEnemy(k,i,keys.length); });
  var names={}; en.forEach(function(e){ names[e.key]=(names[e.key]||0)+1; });
  if (en.length===2 && en[0].key===en[1].key){} 
  G.c={ en:en, round:1, tgt:0, buff:{}, sneak:true, rage:0, surge:false, wardHp:0, uncanny:hasFeat(h,'uncanny'), indom:hasFeat(h,'indomitable'),
        reroll:(gear(h,'trinket')&&gear(h,'trinket').reroll)?1:0, turn:'player', over:false, result:null, evokeAlt:false, bossRound:0, revived:false };
  if (hasFeat(h,'ward')) G.c.wardHp=5+Math.max(0,m(h,'INT'));
  var hdr = en.map(function(e){return e.name;}).join(', ');
  say('Combat! '+hdr+'.');
  // initiative: if enemies win, they strike first
  var pi=d20()+initBonus(h), ei=d20()+1;
  say('Initiative: you '+pi+', them '+ei+'.');
  if (ei>pi){ say('They act first!'); enemiesAct(); }
}
function alive(){ return G.c.en.filter(function(e){return !e.dead;}); }
function target(){ var a=alive(); if (!a.length) return null; var t=G.c.en[G.c.tgt]; return (t&&!t.dead)?t:a[0]; }
function setTarget(i){ if (G.c.en[i] && !G.c.en[i].dead) G.c.tgt=i; }

function weaponDmg(h,crit,sneak){
  var w=gear(h,'weapon'), t=gear(h,'trinket'), n=w.dice[0]*(crit?2:1);
  var dm=d(n,w.dice[1])+wmod(h,w)+(w.bonus||0)+((t&&t.dmg)||0)+(G.c.rage?3:0);
  if (w.extra) dm+=d(w.extra[0]*(crit?2:1),w.extra[1]);
  if (sneak) dm+=d(Math.ceil(h.lvl/2)*(crit?2:1),6);
  return Math.max(1,dm);
}
function dmgEnemy(e,dm){
  e.hp-=dm; if (e.hp<=0){ e.hp=0; e.dead=true; G.s.kills++; say(e.name+' dies. '+pick(Dd.QUIPS.death)); }
}
function doAttack(){
  var h=G.s.hero, e=target(), w=gear(h,'weapon');
  var atk=atkBonus(h), crit=w.crit||(hasFeat(h,'crit19')?19:20);
  var r=d20();
  if (r===1 && h.race==='halfling'){ r=d20(); say('Lucky! You reroll the 1.'); }
  var bless=0; if (G.c.buff.bless){ bless=d(1,4); }
  var tot=r+atk+bless, hit=(r>=crit)||(r>1&&tot>=e.ac);
  if (!hit && G.c.reroll){ G.c.reroll=0; say('Lucky Coin spins. Reroll!'); r=d20(); tot=r+atk+bless; hit=(r>=crit)||(r>1&&tot>=e.ac); }
  var tag='['+r+sgn(atk)+(bless?'+'+bless:'')+'='+tot+' vs AC '+e.ac+'] ';
  if (!hit){ say(tag+'You swing at '+e.name+'. '+pick(Dd.QUIPS.miss)); return false; }
  var isCrit=r>=crit, sneak=false;
  if (hasFeat(h,'sneak')){ sneak=true; if (hasFeat(h,'assassinate') && G.c.round===1) isCrit=true; }
  var dm=weaponDmg(h,isCrit,sneak);
  say(tag+(isCrit?'CRIT! ':'')+'You hit '+e.name+' for '+dm+(sneak?' (sneak attack)':'')+'.');
  dmgEnemy(e,dm); if (e.dead) G.c.tgt=0; return true;
}
function doSpell(id){
  var h=G.s.hero, sp=Dd.SPELLS[id], c=G.c, e=target();
  if (sp.lvl>0){
    if (h.slots[sp.lvl-1]<=0 && !(c.evokeFree)) return say('No level '+sp.lvl+' slots left.'),false;
    var free=false;
    if (hasFeat(h,'evoker') && (id==='fireball'||id==='magicmissile')){ if (c.evokeAlt){ free=true; c.evokeAlt=false; say('Sculpt Spells: no slot spent.'); } else c.evokeAlt=true; }
    if (!free) h.slots[sp.lvl-1]--;
  }
  var mod=spellMod(h);
  if (sp.kind==='heal'){
    var v=d(sp.dice[0],sp.dice[1])+Math.max(0,mod); if (hasFeat(h,'blessed')) v+=2+h.lvl;
    var before=h.hp; h.hp=Math.min(maxHp(h),h.hp+v); say('Cure Wounds heals '+(h.hp-before)+' HP.'); return true;
  }
  if (sp.kind==='buff'){ c.buff[sp.buff]=true; say(sp.name+' takes hold.'); return true; }
  var sc=sp.scale?(h.lvl>=9?4:h.lvl>=5?2:1):1;
  var dice=sp.dice[0]*(sp.scale?sc:1), side=sp.dice[1], plus=sp.plus||0;
  function roll(crit){ return d(dice*(crit?2:1),side)+plus; }
  var targets = (id==='fireball') ? alive() : [e], tot=[];
  targets.forEach(function(t){
    var dm=0, txt='';
    if (sp.auto){ dm=roll(false); txt='auto-hit'; }
    else if (sp.atk){ var r=d20(), a=spellAtk(h), hit=r===20||(r>1&&r+a>=t.ac); txt='['+r+sgn(a)+' vs AC '+t.ac+']'; if (!hit){ say(txt+' '+sp.name+' misses '+t.name+'.'); return; } dm=roll(r===20); if (r===20) txt+=' CRIT'; }
    else if (sp.save){ var sv=d20()+Math.floor(t.atk/2); var dc=spellDC(h); var ok=sv>=dc; dm=roll(false); if (ok) dm=Math.floor(dm/2); txt='[save '+sv+' vs DC '+dc+(ok?' ok':' fail')+']'; }
    say(txt+' '+sp.name+' hits '+t.name+' for '+dm+'.'); dmgEnemy(t,dm);
  });
  if (sp.kind==='dmg' && id==='scorching'){ /* single big attack; rays modeled as 3d6 */ }
  return true;
}
function doFeat(id){
  var h=G.s.hero, c=G.c;
  if (id==='secondwind'){ if(!h.feat.secondwind) return say('Already used.'),false; h.feat.secondwind=0; var v=d(1,10)+h.lvl; var b=h.hp; h.hp=Math.min(maxHp(h),h.hp+v); say('Second Wind: healed '+(h.hp-b)+'.'); return true; }
  if (id==='actionsurge'){ if(!h.feat.actionsurge) return say('Already used.'),false; h.feat.actionsurge=0; say('Action Surge! Strike twice.'); doAttack(); if (alive().length) doAttack(); c.surge=true; return true; }
  if (id==='turn'){
    if(!h.feat.turn) return say('Already used.'),false; h.feat.turn=0; var un=alive().filter(function(e){return e.tags.indexOf('undead')>=0;});
    if (!un.length){ say('Turn Undead: no undead here. Wasted.'); return true; }
    un.forEach(function(e){ var dc=spellDC(h), sv=d20()+Math.floor(e.atk/2); if (sv>=dc){ var dm=d(2,6)+spellMod(h); say(e.name+' resists but is burned for '+dm+'.'); dmgEnemy(e,dm); } else if (hasFeat(h,'destroy') && e.max<=45){ say(e.name+' is destroyed!'); dmgEnemy(e,e.hp); } else { var dm2=d(3,6)+spellMod(h); say(e.name+' recoils for '+dm2+'.'); dmgEnemy(e,dm2); } });
    return true;
  }
  if (id==='cunning'){ return false; }
  return false;
}
function useItem(id){
  var h=G.s.hero, it=Dd.ITEMS[id]; if (!G.s.inv[id]) return false;
  if (it.heal){ G.s.inv[id]--; var v=d(it.heal[0],it.heal[1])+it.heal[2], b=h.hp; h.hp=Math.min(maxHp(h),h.hp+v); say(it.name+' heals '+(h.hp-b)+'.'); return true; }
  if (it.dmg){ if(!G.c) return false; G.s.inv[id]--; var e=target(), dm=d(it.dmg[0],it.dmg[1]); say('Alchemist Fire hits '+e.name+' for '+dm+'.'); dmgEnemy(e,dm); return true; }
  if (it.buff==='rage'){ if(!G.c||G.c.rage) return false; G.s.inv[id]--; G.c.rage=1; say('You feel rage-adjacent. +3 damage.'); return true; }
  return false;
}
function hurt(h,raw,src){
  var c=G.c;
  if (c.buff.dodgeWard && false){}
  if (c.uncanny){ c.uncanny=false; raw=Math.floor(raw/2); say('Uncanny Dodge halves it.'); }
  if (c.wardHp>0){ var ab=Math.min(c.wardHp,raw); c.wardHp-=ab; raw-=ab; say('Your ward absorbs '+ab+'.'); }
  h.hp-=raw;
  if (h.hp<=0){
    if (c.indom){ c.indom=false; h.hp=1; say('Indomitable! You refuse to die.'); return; }
    if (G.s.inv.scroll && !c.revived){ G.s.inv.scroll--; c.revived=true; h.hp=Math.floor(maxHp(h)/2); say('Scroll of Revival burns. You stand back up.'); return; }
    h.hp=0;
  }
}
function enemiesAct(){
  var h=G.s.hero, c=G.c;
  c.bossRound++;
  alive().forEach(function(e){
    if (h.hp<=0) return;
    if (e.breath && c.bossRound%3===0){
      var dm=d(e.breath[0],e.breath[1]), sv=d20()+m(h,'DEX')+(Dd.CLASSES[h.cls].saves.indexOf('DEX')>=0?Dd.prof(h.lvl):0);
      if (sv>=15){ dm=Math.floor(dm/2); }
      say(e.name+' BREATHES FIRE! [save '+sv+' vs 15] You take '+dm+'.'); hurt(h,dm); return;
    }
    for (var k=0;k<e.multi && h.hp>0;k++){
      var r=d20(), r2=c.dodge?d20():r; if (c.dodge) r=Math.min(r,r2);
      var a=ac(h,c.buff), tot=r+e.atk, hit=r===20||(r>1&&tot>=a);
      if (!hit){ say(e.name+' misses you. ['+r+sgn(e.atk)+' vs AC '+a+']'); continue; }
      var dm=d(e.dmg[0],e.dmg[1])+e.dmg[2]; if (r===20) dm+=d(e.dmg[0],e.dmg[1]);
      say(e.name+' hits you for '+dm+(r===20?' (CRIT)':'')+'.'); hurt(h,dm);
    }
  });
  var t=gear(h,'trinket'); if (t&&t.regen&&h.hp>0){ h.hp=Math.min(maxHp(h),h.hp+t.regen); say('Phylactery heals '+t.regen+'.'); }
  c.dodge=false; c.round++;
}
function playerAct(kind,id){
  var c=G.c, h=G.s.hero; if (!c||c.over) return;
  var ok=true;
  c.dodge=false;
  if (kind==='attack'){ doAttack(); if (hasFeat(h,'extraattack') && alive().length) doAttack(); }
  else if (kind==='spell') ok=doSpell(id);
  else if (kind==='feat') ok=doFeat(id);
  else if (kind==='item') ok=useItem(id);
  else if (kind==='dodge'){ c.dodge=true; say('You focus on defense. Attacks against you have disadvantage.'); }
  else if (kind==='flee'){
    var sure=hasFeat(h,'cunning')||false, r=d20()+m(h,'DEX');
    if (sure||r>=12){ say('You escape!'); endFight('flee'); return; } else say('You fail to escape ['+r+' vs 12].');
  }
  if (ok===false) return false;
  checkEnd(); if (c.over) return true;
  enemiesAct(); checkEnd(); return true;
}
function checkEnd(){
  var c=G.c, h=G.s.hero;
  if (h.hp<=0){ endFight('lose'); return; }
  if (!alive().length) endFight('win');
}
function endFight(res){
  var c=G.c, s=G.s, h=s.hero; c.over=true; c.result=res; c.loot=null;
  if (res==='win'){
    var xp=0, gold=0; c.en.forEach(function(e){ xp+=e.xp; gold+=Math.floor(e.xp/4)+d(1,8); });
    gold=Math.max(5,gold); s.gold+=gold; c.gold=gold; c.xp=xp;
    c.levels=addXp(xp);
    if (hasFeat(h,'arcane')){ var sl=Dd.SLOTS(h.cls,h.lvl); for (var i=0;i<3;i++) if (h.slots[i]<sl[i]){ h.slots[i]++; c.arcane=true; break; } }
    var elite=c.en.length&&c.en.some(function(e){return e.boss;});
    var chance = elite?1:0.3+0.02*s.floor; if (c.en[0].xp>=450) chance+=0.3;
    if (R.rng()<chance){ c.loot=Dd.LOOT(s.floor+(elite?1:0)); s.bag.push(c.loot); }
    if (R.rng()<0.25){ var pk=pick(['potion','potion','bomb']); s.inv[pk]=(s.inv[pk]||0)+1; c.drop=pk; }
  }
  if (res==='lose'){ s.deaths++; var lost=Math.floor(s.gold/2); s.gold-=lost; c.lost=lost; }
  save();
}
function afterFight(){ // advance after win/flee/loss
  var s=G.s, c=G.c; if (!c) return 'town';
  if (c.result==='lose'){ var h=s.hero; h.hp=1; s.room=0; s.route=null; save(); return 'death'; }
  if (c.result==='win' && c.en.some(function(e){return e.boss;})){ return nextRoom(true); }
  return nextRoom(false);
}
function nextRoom(bossDown){
  var s=G.s, f=floorInfo();
  if (bossDown){
    s.maxFloor=Math.max(s.maxFloor,s.floor+1);
    if (s.floor>=Dd.FLOORS.length-1){ s.won=true; save(); return 'victory'; }
    save(); return 'floorclear';
  }
  s.room++; s.route=genDoors(); save(); return 'doors';
}
function resolveDoor(type){
  var s=G.s, f=floorInfo(); G.log=[];
  if (type==='fight'){ startFight(pickMonsters(false)); return 'fight'; }
  if (type==='elite'){ startFight(pickMonsters(true)); return 'fight'; }
  if (type==='boss'){
    var b=f.boss || pick(f.pool);
    startFight([b]); return 'fight';
  }
  if (type==='trap') return 'trap';
  if (type==='event') return 'event';
  if (type==='treasure') return 'treasure';
  if (type==='rest') return 'rest';
  if (type==='shop') return 'shop';
}
function treasure(){
  var s=G.s, g=20+d(2,10)*(s.floor+1); s.gold+=g; var out={gold:g,item:null};
  if (R.rng()<0.45){ out.item=Dd.LOOT(s.floor); s.bag.push(out.item); }
  save(); return out;
}
function trapCheck(){
  var h=G.s.hero, dc=11+G.s.floor*2, r=d20(), pr=Dd.prof(h.lvl);
  var bonus=m(h,'DEX')+(Dd.CLASSES[h.cls].saves.indexOf('DEX')>=0?pr:0)+(h.race==='elf'?2:0)+(h.cls==='rogue'?pr:0);
  var ok=r+bonus>=dc, dm=0;
  if (!ok){ dm=d(2+G.s.floor,6); if (hasFeat(h,'evasion')) dm=Math.floor(dm/2); h.hp=Math.max(1,h.hp-dm); }
  save(); return {roll:r,bonus:bonus,dc:dc,ok:ok,dmg:dm};
}
function shuffle(a){ for (var i=a.length-1;i>0;i--){ var j=Math.floor(R.rng()*(i+1)), t=a[i]; a[i]=a[j]; a[j]=t; } return a; }
var seenRiddles={};
function riddleEvent(){
  var pool=Dd.RIDDLES.filter(function(r,i){ return !seenRiddles[i]; });
  if (!pool.length){ seenRiddles={}; pool=Dd.RIDDLES; }
  var r=pick(pool); seenRiddles[Dd.RIDDLES.indexOf(r)]=1;
  var opts=shuffle([r.a].concat(r.w)).map(function(t){ return riddleOpt(t,t===r.a); });
  opts.push({l:'Walk away', ok:'You leave the riddle unanswered. It will wait. They always do.'});
  return { t:r.who, txt:r.q+' Guess wrong and it will bite.', opts:opts };
}
function riddleOpt(text,right){ return {l:text, right:right, ok:'Correct. The way opens and a reward drops at your feet.', fx:pick(Dd.RIDDLE_REWARDS), fail:'Wrong! A burst of force slams into you.', fx2:'dmg:8'}; }
function numberLock(){
  var kind=Math.floor(R.rng()*5), a=2+Math.floor(R.rng()*6), s, ans;
  var d1=2+Math.floor(R.rng()*5), d2=1+Math.floor(R.rng()*4);
  if (kind===0){ s=[a,a+d1,a+2*d1,a+3*d1,a+4*d1]; ans=a+5*d1; }
  else if (kind===1){ var m=2+Math.floor(R.rng()*2); s=[a,a*m,a*m*m,a*m*m*m]; ans=a*m*m*m*m; }
  else if (kind===2){ s=[1,4,9,16,25]; ans=36; var o=Math.floor(R.rng()*3); s=s.map(function(x){return x+o;}); ans+=o; }
  else if (kind===3){ s=[a,a+1,2*a+1,3*a+2,5*a+3]; ans=8*a+5; }
  else { s=[a]; for (var i=0;i<5;i++) s.push(s[i]+(i%2?d2:d1)); ans=s[5]+d1; s=s.slice(0,5); ans=s[4]+(4%2?d2:d1); }
  var wrong=[ans+1,ans-1,ans+d1,ans*2,ans+2,ans-2].filter(function(x){return x!==ans&&x>0;});
  var seen={}, w=[]; wrong.forEach(function(x){ if(!seen[x]&&w.length<3){ seen[x]=1; w.push(x); } });
  while (w.length<3){ var x=ans+3+w.length; w.push(x); }
  var opts=shuffle([ans].concat(w)).map(function(n){ return riddleOpt(String(n),n===ans); });
  opts.push({l:'Walk away', ok:'The runes dim. Not today.'});
  return { t:'The Number Lock', txt:'Glowing runes circle a sealed door: '+s.join(', ')+', ... Which rune completes the sequence? A wrong guess shocks you.', opts:opts };
}
function pickEvent(){
  var r=R.rng();
  if (r<0.3) return riddleEvent();
  if (r<0.45) return numberLock();
  return pick(Dd.EVENTS);
}
function eventOpt(opt){
  var h=G.s.hero, s=G.s, res={ok:true,txt:'',roll:null};
  if (opt.cost){ if (s.gold<opt.cost) return {ok:false,txt:'Not enough gold.',blocked:true}; s.gold-=opt.cost; }
  if (opt.item){ if (!s.inv[opt.item]) return {ok:false,txt:'You have none of those.',blocked:true}; s.inv[opt.item]--; }
  var good=true;
  if (opt.right!==undefined) good=!!opt.right;
  if (opt.chk){
    var ab=opt.chk[0], dc=opt.chk[1]+Math.floor(s.floor/2), r=d20(), b=m(h,ab)+((h.race==='elf'&&false)?2:0)+(Dd.CLASSES[h.cls].saves.indexOf(ab)>=0?Dd.prof(h.lvl):0)+(h.cls==='rogue'&&(ab==='DEX'||ab==='INT'||ab==='CHA')?Dd.prof(h.lvl):0);
    good=r+b>=dc; res.roll=ab+' check: '+r+sgn(b)+'='+(r+b)+' vs DC '+dc+(good?' - success':' - fail');
  }
  var fx=good?opt.fx:opt.fx2; res.txt=(good?opt.ok:(opt.fail||'Nothing happens.'));
  if (fx) fx.split(',').forEach(function(f){ applyFx(f,res); });
  save(); return res;
}
function applyFx(fx,res){
  var s=G.s,h=s.hero,p=fx.split(':'),k=p[0],v=parseInt(p[1]||'0',10);
  if (k==='fullheal') h.hp=maxHp(h);
  else if (k==='heal') h.hp=Math.min(maxHp(h),h.hp+v);
  else if (k==='gold') s.gold+=v*(1+Math.floor(s.floor/2));
  else if (k==='xp'){ var l=addXp(v*(1+Math.floor(s.floor/2))); if (l.length) res.txt+=' '+l.join(' '); }
  else if (k==='dmg'||k==='trap'){ h.hp=Math.max(1,h.hp-(v+s.floor*2)); }
  else if (k==='loot'){ var it=Dd.LOOT(s.floor); s.bag.push(it); res.txt+=' You find: '+Dd.GEAR[it].name+'.'; }
}

function descend(){ enterFloor(G.s.floor+1); }
function toTown(){ var s=G.s; s.room=0; s.route=null; G.c=null; save(); }
function dungeonShopStock(){ return itemStock(); }

root.E={ R:R,d:d,d20:d20,newHero:newHero,m:m,gear:gear,maxHp:maxHp,ac:ac,atkBonus:atkBonus,spellDC:spellDC,spellMod:spellMod,spellAtk:spellAtk,initBonus:initBonus,stat:stat,hasFeat:hasFeat,
  G:G,fresh:fresh,save:save,load:load,wipe:wipe,say:say,addXp:addXp,xpToNext:xpToNext,knownSpells:knownSpells,equip:equip,unequip:unequip,sell:sell,sellVal:sellVal,buyGear:buyGear,buyItem:buyItem,
  shopStock:shopStock,itemStock:itemStock,shopNext:shopNext,innCost:innCost,longRest:longRest,shortRest:shortRest,floorInfo:floorInfo,enterFloor:enterFloor,genDoors:genDoors,DOOR:DOOR,resolveDoor:resolveDoor,startFight:startFight,
  playerAct:playerAct,alive:alive,target:target,setTarget:setTarget,afterFight:afterFight,treasure:treasure,trapCheck:trapCheck,pickEvent:pickEvent,riddleEvent:riddleEvent,numberLock:numberLock,eventOpt:eventOpt,descend:descend,toTown:toTown,
  dungeonShopStock:dungeonShopStock,pickMonsters:pickMonsters};
if (typeof module!=='undefined') module.exports=root.E;
})(typeof window!=='undefined'?window:global);
