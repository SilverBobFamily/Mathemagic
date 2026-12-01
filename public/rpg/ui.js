/* DELVE UI - renders E.G state into #app. Single-file view machine. */
(function(){
var A=document.getElementById('app'), V={v:'title'}, S, H;
function $(s){return s;}
function esc(s){return String(s).replace(/[&<>]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;'}[c];});}
function go(name,x){ V=x||{}; V.v=name; render(); }
function pct(a,b){ return Math.max(0,Math.min(100,Math.round(100*a/Math.max(1,b)))); }
function bar(a,b,cls){ return '<div class="bar '+(cls||'')+'"><i style="width:'+pct(a,b)+'%"></i></div>'; }
function btn(act,label,sub,cls,arg,dis){ return '<button class="btn '+(cls||'')+'" data-a="'+act+'"'+(arg!==undefined?' data-x="'+arg+'"':'')+(dis?' disabled':'')+'>'+label+(sub?'<small>'+sub+'</small>':'')+'</button>'; }
function gname(id){ var g=D.GEAR[id]; return '<span class="r'+g.r+'">'+g.name+'</span>'; }
function gdesc(id){ var g=D.GEAR[id], p=[];
  if(g.dice) p.push(g.dice[0]+'d'+g.dice[1]+(g.bonus?' +'+g.bonus:''));
  if(g.ac!==undefined&&g.slot==='armor') p.push('AC '+g.ac+(g.dex===0?' (no DEX)':g.dex===2?' (+DEX max 2)':' +DEX'));
  if(g.ac!==undefined&&g.slot==='off') p.push('+'+g.ac+' AC');
  if(g.note) p.push(g.note); return p.join(' · '); }
function sheetHdr(){ var st=E.stat(H); return '<div class="card"><div class="row"><div class="sp"><b>'+esc(H.name)+'</b> <span class="dim sm">'+D.RACES[H.race].name+' '+D.CLASSES[H.cls].name+' L'+H.lvl+'</span></div><span class="y">'+S.gold+'g</span></div>'
  +'<div class="row sm"><span class="sp">HP '+H.hp+'/'+st.hp+'</span><span class="dim">AC '+st.ac+' · ATK '+(st.atk>=0?'+':'')+st.atk+'</span></div>'+bar(H.hp,st.hp)
  +(H.lvl<D.MAXLVL?'<div class="bar x" style="margin-top:4px"><i style="width:'+pct(H.xp-D.XP[H.lvl-1],D.XP[H.lvl]-D.XP[H.lvl-1])+'%"></i></div>':'')+'</div>'; }
function slotsTxt(){ var s=H.slots, out=[]; for(var i=0;i<3;i++) if(D.SLOTS(H.cls,H.lvl)[i]>0) out.push('L'+(i+1)+':'+s[i]+'/'+D.SLOTS(H.cls,H.lvl)[i]); return out.join(' '); }
function inv(){ var out=[]; for(var k in D.ITEMS) if(S.inv[k]) out.push(D.ITEMS[k].name+' x'+S.inv[k]); return out.join(', ')||'nothing'; }

/* ---------- screens ---------- */
var R={};
R.title=function(){
  var has=E.G.s; var hero=has?E.G.s.hero:null;
  return '<div class="screen" style="justify-content:center"><div class="col"><h1>DELVE</h1><p class="center dim">A text-only dungeon crawler.<br>d20 combat, classes, loot, regret.</p>'
  +(has?btn('continue','Continue','<span>'+esc(hero.name)+' - L'+hero.lvl+' '+D.CLASSES[hero.cls].name+' - Floor '+(S.floor+1)+'</span>','go'):'')
  +btn('new','New Hero',null,has?'':'go')+(has?btn('wipe','Delete Save',null,'bad'):'')
  +'<p class="center dim sm" style="margin-top:12px">Rules loosely follow 5th edition. Progress saves on your device.</p></div></div>';
};
R.create=function(){
  var v=V; v.race=v.race||'human'; v.cls=v.cls||'fighter'; v.name=v.name||'';
  var rb=Object.keys(D.RACES).map(function(k){ return btn('race',D.RACES[k].name,null,v.race===k?'sel':'',k); }).join('');
  var cb=Object.keys(D.CLASSES).map(function(k){ var c=D.CLASSES[k]; return btn('cls',c.name,'d'+c.hd+' HP - '+c.primary,v.cls===k?'sel':'',k); }).join('');
  var c=D.CLASSES[v.cls], r=D.RACES[v.race];
  var preview=D.CLASSES[v.cls].feats.slice(0,3).map(function(f){return '<div class="sm"><b class="y">L'+f.lvl+' '+f.name+'</b> - '+f.desc+'</div>';}).join('');
  var tmp=E.newHero('x',v.race,v.cls), ab=tmp.abil;
  var abil=D.ABIL.map(function(a){return '<div><b>'+ab[a]+'</b><span>'+a+'</span></div>';}).join('');
  return '<div class="screen"><h2>Create Hero</h2><input id="nm" class="btn" style="text-align:left" placeholder="Name" maxlength="14" value="'+esc(v.name)+'">'
  +'<h3>Race</h3><div class="grid2">'+rb+'</div><p class="dim sm">'+r.blurb+' '+(r.trait||'')+'</p>'
  +'<h3>Class</h3><div class="grid2">'+cb+'</div><p class="dim sm">'+c.blurb+'</p><div class="card">'+preview+'</div>'
  +'<h3>Abilities</h3><div class="stat">'+abil+'</div>'
  +'<div class="row mt">'+btn('back','Back')+btn('start','Begin','','go')+'</div></div>';
};
R.town=function(){
  var cost=E.innCost();
  return '<div class="screen">'+sheetHdr()+'<h2>Thornhaven</h2><p class="dim">Smoke, mud and a tavern that has never been cleaned. Home.</p>'
  +'<div class="col">'+btn('delve','Enter the Dungeon','Floor '+(S.floor+1)+': '+D.FLOORS[S.floor].name,'go')
  +(S.maxFloor>S.floor?btn('pickfloor','Choose Floor','Deepest reached: '+(S.maxFloor+1)):'')
  +btn('inn','Rest at the Inn',cost+'g - full heal, slots, abilities',null,null,S.gold<cost&&H.hp>=E.maxHp(H)&&false)
  +btn('shop','Merchant','Buy gear and supplies')+btn('sheet','Hero and Gear',null)
  +btn('quit','Title Screen')+'</div></div>';
};
R.pickfloor=function(){
  var b=''; for(var i=0;i<=Math.min(S.maxFloor,D.FLOORS.length-1);i++) b+=btn('setfloor',D.FLOORS[i].name,'Floor '+(i+1)+(i===S.floor?' (current)':''),i===S.floor?'sel':'',i);
  return '<div class="screen"><h2>Choose Floor</h2>'+b+'<div class="mt">'+btn('town','Back')+'</div></div>';
};
R.sheet=function(){
  var st=E.stat(H), abil=D.ABIL.map(function(a){return '<div><b>'+H.abil[a]+'</b><span>'+a+' '+(D.mod(H.abil[a])>=0?'+':'')+D.mod(H.abil[a])+'</span></div>';}).join('');
  var feats=D.CLASSES[H.cls].feats.map(function(f){ var on=H.lvl>=f.lvl; return '<div class="sm '+(on?'':'dim')+'"><b class="'+(on?'y':'')+'">L'+f.lvl+' '+f.name+'</b> - '+f.desc+'</div>'; }).join('');
  var sl=['weapon','armor','off','trinket'], nm={weapon:'Weapon',armor:'Armor',off:'Off-hand',trinket:'Trinket'};
  var eq=sl.map(function(s){ var id=H.gear[s]; return '<div class="card row"><div class="sp"><span class="dim sm">'+nm[s]+'</span><br>'+(id?gname(id)+'<div class="dim sm">'+gdesc(id)+'</div>':'<span class="dim">Empty</span>')+'</div>'+(id&&(s==='off'||s==='trinket')?btn('unequip','Remove','','',s):'')+'</div>'; }).join('');
  var bag=S.bag.map(function(id,i){ var g=D.GEAR[id]; return '<div class="card"><div>'+gname(id)+' <span class="dim sm">'+g.slot+' - '+D.RAR[g.r]+'</span></div><div class="dim sm">'+gdesc(id)+'</div><div class="row" style="margin-top:6px">'+btn('equip','Equip','','',id)+btn('sell','Sell '+E.sellVal(id)+'g','','',id)+'</div></div>'; }).join('')||'<p class="dim">Bag empty.</p>';
  var sp=''; if(E.knownSpells(H).length) sp='<h3>Spells</h3><div class="card">'+E.knownSpells(H).map(function(k){var s=D.SPELLS[k];return '<div class="sm"><b class="b">'+s.name+'</b> '+(s.lvl?'(L'+s.lvl+')':'(cantrip)')+' - '+s.desc+'</div>';}).join('')+'<div class="sm dim" style="margin-top:4px">Slots '+slotsTxt()+' - Spell DC '+st.dc+'</div></div>';
  return '<div class="screen">'+sheetHdr()+'<div class="stat">'+abil+'</div><div class="card sm">Prof +'+st.prof+' - XP '+H.xp+(H.lvl<D.MAXLVL?' ('+E.xpToNext(H)+' to L'+(H.lvl+1)+')':' (max)')+'<br>Items: '+inv()+'</div>'
  +'<h3>Features</h3><div class="card">'+feats+'</div>'+sp+'<h3>Equipped</h3>'+eq+'<h3>Bag</h3>'+bag+'<div class="mt">'+btn(V.from||'town','Back')+'</div></div>';
};
function sellList(){ if(!S.bag.length) return ''; return '<h3>Sell your gear</h3>'+S.bag.map(function(id){ var g=D.GEAR[id]; return '<div class="card"><div class="row"><div class="sp">'+gname(id)+'<div class="dim sm">'+g.slot+' - '+gdesc(id)+'</div></div>'+btn('sell','Sell '+E.sellVal(id)+'g','','',id)+'</div></div>'; }).join(''); }
R.shop=function(){
  var gear=E.shopStock().map(function(id){ var g=D.GEAR[id]; return '<div class="card"><div class="row"><div class="sp">'+gname(id)+'<div class="dim sm">'+g.slot+' - '+gdesc(id)+'</div></div>'+btn('buyg',g.cost+'g','','go',id,S.gold<g.cost)+'</div></div>'; }).join('');
  var items=E.itemStock().map(function(id){ var t=D.ITEMS[id]; return '<div class="card"><div class="row"><div class="sp">'+t.name+' <span class="dim sm">(have '+(S.inv[id]||0)+')</span><div class="dim sm">'+t.desc+'</div></div>'+btn('buyi',t.cost+'g','','go',id,S.gold<t.cost)+'</div></div>'; }).join('');
  return '<div class="screen"><div class="row"><h2 class="sp">Merchant</h2><span class="y">'+S.gold+'g</span></div><p class="dim sm">'+(E.shopNext()?'Stock improves as you level. More arrives at level '+E.shopNext()+'.':'Full stock unlocked.')+' Sell gear below or from the Hero screen.</p>'+sellList()+'<h3>Supplies</h3>'+items+'<h3>Gear</h3>'+gear+'<div class="mt">'+btn('town','Back')+'</div></div>';
};
R.doors=function(){
  var f=E.floorInfo(), r=S.route;
  var b=r.map(function(d,i){ var o=E.DOOR[d.type]; return btn('door',o.ico+'  '+o.n,d.type==='boss'?'Floor boss':'', d.type==='boss'?'bad':'',i); }).join('');
  return '<div class="screen">'+sheetHdr()+'<h3>'+f.name+' - Room '+(S.room+1)+'/'+f.rooms+'</h3><p class="dim">'+f.theme+'</p>'
  +'<div class="col">'+b+'</div><div class="row mt">'+btn('sheet','Hero',null,null,'doors')+btn('use','Items')+btn('retreat','Retreat')+'</div></div>';
};
R.use=function(){
  var b=''; Object.keys(D.ITEMS).forEach(function(k){ var t=D.ITEMS[k]; if(S.inv[k]&&t.heal) b+=btn('useitem',t.name+' x'+S.inv[k],t.desc,null,k); });
  return '<div class="screen">'+sheetHdr()+'<h2>Items</h2>'+(b||'<p class="dim">No healing items.</p>')+(H.cls==='cleric'&&H.slots[0]>0?btn('castheal','Cure Wounds','Spell slot L1'):'')+'<div class="mt">'+btn('doors','Back')+'</div></div>';
};
R.fight=function(){
  var c=E.G.c, st=E.stat(H), t=E.target();
  var foes=c.en.map(function(e,i){ return '<button class="foe '+(e.dead?'dead':'')+(t===e?' tgt':'')+'" data-a="tgt" data-x="'+i+'"><div class="row"><b class="sp">'+esc(e.name)+(e.boss?' ♛':'')+'</b><span class="sm dim">AC '+e.ac+' · '+e.hp+'/'+e.max+'</span></div>'+bar(e.hp,e.max,'e')+'</button>'; }).join('');
  var log=E.G.log.slice(-9).map(function(l){return '<p>'+esc(l)+'</p>';}).join('');
  var menu='';
  if(!c.over){
    if(V.menu==='spell'){
      menu=E.knownSpells(H).map(function(k){ var s=D.SPELLS[k], dis=s.lvl>0&&H.slots[s.lvl-1]<=0; return btn('cast',s.name,(s.lvl?'L'+s.lvl+' slot':'free')+' - '+s.desc,null,k,dis); }).join('')+btn('menu','Back',null,null,'');
    } else if(V.menu==='feat'){
      var fs=D.CLASSES[H.cls].feats.filter(function(f){return ['secondwind','actionsurge','turn'].indexOf(f.id)>=0&&H.lvl>=f.lvl;});
      menu=fs.map(function(f){ return btn('feat',f.name,f.desc,null,f.id,!H.feat[f.id]); }).join('')+btn('menu','Back',null,null,'');
    } else if(V.menu==='item'){
      menu=Object.keys(D.ITEMS).filter(function(k){return S.inv[k]&&(D.ITEMS[k].heal||D.ITEMS[k].dmg||D.ITEMS[k].buff);}).map(function(k){return btn('item',D.ITEMS[k].name+' x'+S.inv[k],D.ITEMS[k].desc,null,k);}).join('')+btn('menu','Back',null,null,'');
    } else {
      var hasS=E.knownSpells(H).length, hasF=D.CLASSES[H.cls].feats.some(function(f){return ['secondwind','actionsurge','turn'].indexOf(f.id)>=0&&H.lvl>=f.lvl;});
      menu='<div class="grid2">'+btn('attack','Attack',gearW())+(hasS?btn('menu','Spells',slotsTxt(),null,'spell'):'')+(hasF?btn('menu','Features',null,null,'feat'):'')+btn('menu','Items',null,null,'item')+btn('dodge','Dodge','Enemies roll twice, take worse')+btn('flee','Flee',null,'bad')+'</div>';
    }
  } else {
    var r=c.result, txt='';
    if(r==='win'){ txt='<h2>Victory</h2><p>+'+c.xp+' XP, +'+c.gold+' gold.'+(c.loot?' Loot: '+gname(c.loot)+'.':'')+(c.drop?' Found a '+D.ITEMS[c.drop].name+'.':'')+(c.arcane?' Arcane Recovery restores a slot.':'')+'</p>'+(c.levels||[]).map(function(l){return '<div class="card hl y">'+esc(l)+'</div>';}).join('')+btn('after','Continue',null,'go'); }
    else if(r==='flee') txt='<h2>Escaped</h2>'+btn('after','Continue',null,'go');
    else txt='<h2 class="r">You Fall</h2><p>You wake in town, missing '+(c.lost||0)+' gold and some dignity.</p>'+btn('after','Return to Town',null,'go');
    menu=txt;
  }
  return '<div class="screen">'+sheetHdr()+'<div class="col">'+foes+'</div><div class="log" id="log">'+log+'</div><div class="col">'+menu+'</div></div>';
};
function gearW(){ var w=E.gear(H,'weapon'); return w.name+' '+w.dice[0]+'d'+w.dice[1]; }
R.event=function(){
  var ev=V.ev, res=V.res;
  if(res) return '<div class="screen">'+sheetHdr()+'<h2>'+ev.t+'</h2>'+(res.roll?'<div class="card sm dim">'+res.roll+'</div>':'')+'<p>'+esc(res.txt)+'</p><div class="mt">'+btn('next','Continue',null,'go')+'</div></div>';
  var o=ev.opts.map(function(op,i){ return btn('opt',op.l,'',null,i); }).join('');
  return '<div class="screen">'+sheetHdr()+'<h2>'+ev.t+'</h2><p>'+ev.txt+'</p><div class="col">'+o+'</div></div>';
};
R.simple=function(){
  return '<div class="screen">'+sheetHdr()+'<h2>'+V.title+'</h2><p>'+V.txt+'</p>'+(V.extra||'')+'<div class="mt">'+btn(V.next||'next','Continue',null,'go')+'</div></div>';
};
R.dshop=function(){
  var items=E.dungeonShopStock().map(function(id){ var t=D.ITEMS[id]; var c=Math.floor(t.cost*1.25); return '<div class="card"><div class="row"><div class="sp">'+t.name+'<div class="dim sm">'+t.desc+' (have '+(S.inv[id]||0)+')</div></div>'+btn('dbuy',c+'g','','go',id,S.gold<c)+'</div></div>'; }).join('');
  return '<div class="screen"><div class="row"><h2 class="sp">Wandering Merchant</h2><span class="y">'+S.gold+'g</span></div><p class="dim sm">Prices are 25% worse. Location markup. Gear sells at the normal rate.</p>'+sellList()+'<h3>Supplies</h3>'+items+'<div class="mt">'+btn('next','Move On',null,'go')+'</div></div>';
};
R.floorclear=function(){ return '<div class="screen"><h2>Floor Cleared</h2><p>The way down opens. You can also head to town to rest, shop and sell.</p><div class="col mt">'+btn('descend','Descend','Floor '+(S.floor+2)+': '+D.FLOORS[S.floor+1].name,'go')+btn('replay','Delve this floor again')+btn('town','Return to Town')+'</div></div>'; };
R.victory=function(){ return '<div class="screen" style="justify-content:center"><h1>VICTORY</h1><p class="center">Ashmaw is dead. The hoard is yours. Thornhaven names a tavern after you.</p><p class="center dim">Level '+H.lvl+' - '+S.kills+' kills - '+S.deaths+' deaths - '+S.gold+' gold</p>'+btn('town','Back to Town',null,'go')+'</div>'; };
R.levels=function(){ return ''; };

/* ---------- render + events ---------- */
function render(){ var r=R[V.v]; A.innerHTML=r?r():''; var l=document.getElementById('log'); if(l) l.scrollTop=l.scrollHeight; }
function after(){ // post-combat routing
  var res=E.afterFight(); if(res==='death'){ E.G.c=null; E.longRest(true); go('town'); return; }
  E.G.c=null; if(res==='doors') go('doors'); else if(res==='floorclear') go('floorclear'); else if(res==='victory') go('victory'); else go('town');
}
function doorAction(i){
  var d=S.route[i], t=d.type, r=E.resolveDoor(t);
  if(r==='fight') go('fight',{});
  else if(r==='trap'){ var x=E.trapCheck(); go('simple',{title:'Trap!',txt:(x.ok?'You spot the mechanism and slip past.':'Click. Take '+x.dmg+' damage.')+'<br><span class="dim sm">DEX check '+x.roll+'+'+x.bonus+' vs DC '+x.dc+'</span>'}); }
  else if(r==='event') go('event',{ev:E.pickEvent()});
  else if(r==='treasure'){ var tr=E.treasure(); go('simple',{title:'Treasure',txt:'You find '+tr.gold+' gold'+(tr.item?' and '+gname(tr.item)+'.':'.')}); }
  else if(r==='rest'){ var hp=E.shortRest(); go('simple',{title:'Short Rest',txt:'You bandage up and catch your breath. Healed '+hp+' HP; a spell slot and class features return.'}); }
  else if(r==='shop') go('dshop');
}
function next(){ S.room++; S.route=E.genDoors(); E.save(); go('doors'); }
var ACTS={
  continue:function(){ go('town'); }, new:function(){ go('create'); }, wipe:function(){ if(confirm('Delete your hero?')){ E.wipe(); S=null; go('title'); } },
  back:function(){ go('title'); }, race:function(x){ V.race=x; V.name=(document.getElementById('nm')||{}).value||V.name; render(); },
  cls:function(x){ V.cls=x; V.name=(document.getElementById('nm')||{}).value||V.name; render(); },
  start:function(){ var n=((document.getElementById('nm')||{}).value||'').trim()||D.NAMES[Math.floor(Math.random()*D.NAMES.length)];
    E.G.s=E.fresh(E.newHero(n,V.race,V.cls)); S=E.G.s; H=S.hero; E.save(); go('town'); },
  town:function(){ E.toTown(); go('town'); }, quit:function(){ go('title'); },
  delve:function(){ E.enterFloor(S.floor); go('doors'); },
  pickfloor:function(){ go('pickfloor'); }, setfloor:function(x){ S.floor=+x; E.save(); go('town'); },
  inn:function(){ if(!E.longRest(false)) return go('simple',{title:'Inn',txt:'You cannot afford a bed. The innkeeper points at the floor.',next:'town'}); go('simple',{title:'Rested',txt:'Full HP, spell slots and features restored. -'+E.innCost()+' gold.',next:'town'}); },
  shop:function(){ go('shop'); }, buyg:function(x){ E.buyGear(x); render(); }, buyi:function(x){ E.buyItem(x); render(); },
  sheet:function(x){ go('sheet',{from:x||'town'}); },
  equip:function(x){ E.equip(x); render(); }, unequip:function(x){ E.unequip(x); render(); }, sell:function(x){ E.sell(x); render(); },
  door:function(x){ doorAction(+x); },
  use:function(){ go('use'); }, useitem:function(x){ var h=H, it=D.ITEMS[x]; if(!S.inv[x]) return; S.inv[x]--; var v=E.d(it.heal[0],it.heal[1])+it.heal[2]; h.hp=Math.min(E.maxHp(h),h.hp+v); E.save(); render(); },
  castheal:function(){ if(H.slots[0]>0){ H.slots[0]--; var v=E.d(1,8)+Math.max(0,E.spellMod(H))+(E.hasFeat(H,'blessed')?2+H.lvl:0); H.hp=Math.min(E.maxHp(H),H.hp+v); E.save(); } render(); },
  doors:function(){ go('doors'); },
  retreat:function(){ if(confirm('Retreat to town? You keep everything but restart this floor.')){ E.toTown(); go('town'); } },
  tgt:function(x){ E.setTarget(+x); render(); },
  menu:function(x){ V.menu=x||null; render(); },
  attack:function(){ E.playerAct('attack'); V.menu=null; render(); },
  cast:function(x){ var ok=E.playerAct('spell',x); V.menu=null; render(); },
  feat:function(x){ E.playerAct('feat',x); V.menu=null; render(); },
  item:function(x){ E.playerAct('item',x); V.menu=null; render(); },
  dodge:function(){ E.playerAct('dodge'); render(); }, flee:function(){ E.playerAct('flee'); render(); },
  after:function(){ after(); },
  opt:function(x){ var op=V.ev.opts[+x], r=E.eventOpt(op); if(r.blocked){ V.res=null; alert(r.txt); return; } V.res=r; render(); },
  next:function(){ next(); },
  dbuy:function(x){ var c=Math.floor(D.ITEMS[x].cost*1.25); if(S.gold>=c){ S.gold-=c; S.inv[x]=(S.inv[x]||0)+1; E.save(); } render(); },
  descend:function(){ E.descend(); go('doors'); }, replay:function(){ E.enterFloor(S.floor); go('doors'); }
};
A.addEventListener('click',function(ev){ var b=ev.target.closest('[data-a]'); if(!b||b.disabled) return; var a=b.getAttribute('data-a'), x=b.getAttribute('data-x'); if(ACTS[a]) ACTS[a](x); });
if(E.load()){ S=E.G.s; H=S.hero; }
render();
if('serviceWorker' in navigator) navigator.serviceWorker.register('/rpg/sw.js').catch(function(){});
})();
