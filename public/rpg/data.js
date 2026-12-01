/* DELVE - game data. 5e-flavoured: six abilities, d20, AC, proficiency, hit dice, slots. */
var D = {};
D.ABIL = ['STR','DEX','CON','INT','WIS','CHA'];
D.XP = [0,300,900,2700,6500,14000,23000,34000,48000,64000]; // xp to reach level index+1 (5e table, capped at 10)
D.MAXLVL = 10;
D.prof = function(l){ return 2 + Math.floor((l-1)/4); };
D.mod = function(s){ return Math.floor((s-10)/2); };

D.RACES = {
  human:  { name:'Human',    bonus:{STR:1,DEX:1,CON:1,INT:1,WIS:1,CHA:1}, blurb:'+1 to everything. Boringly competent.' },
  elf:    { name:'Elf',      bonus:{DEX:2,INT:1}, blurb:'+2 DEX, +1 INT. Resist charm. Sees in the dark.', trait:'Fey Ancestry: +2 to saves vs. traps and curses.' },
  dwarf:  { name:'Dwarf',    bonus:{CON:2,STR:1}, blurb:'+2 CON, +1 STR. Poison-proof liver.', trait:'Dwarven Resilience: +2 max HP per level.' },
  halfling:{name:'Halfling', bonus:{DEX:2,CHA:1}, blurb:'+2 DEX, +1 CHA. Annoyingly lucky.', trait:'Lucky: natural 1s on attack rolls are rerolled.' }
};

/* Classes. primary = ability used for attacks/spells/DC. Standard array 15,14,13,12,10,8 assigned in order. */
D.CLASSES = {
  fighter: { name:'Fighter', hd:10, primary:'STR', array:['STR','CON','DEX','WIS','CHA','INT'],
    saves:['STR','CON'], armor:3, blurb:'Heavy armor, big hits, hard to kill.',
    start:{weapon:'longsword',armor:'chain',off:'shield'},
    feats:[ {lvl:1,id:'secondwind',name:'Second Wind',desc:'Heal 1d10+level. Recharges on rest.'},
            {lvl:2,id:'actionsurge',name:'Action Surge',desc:'Attack twice this turn. 1 per rest.'},
            {lvl:3,id:'crit19',name:'Improved Critical',desc:'Crit on 19-20.'},
            {lvl:5,id:'extraattack',name:'Extra Attack',desc:'Attack twice every turn.'},
            {lvl:9,id:'indomitable',name:'Indomitable',desc:'Survive one killing blow per fight at 1 HP.'} ] },
  rogue:   { name:'Rogue', hd:8, primary:'DEX', array:['DEX','CON','INT','CHA','WIS','STR'],
    saves:['DEX','INT'], armor:2, blurb:'Sneak attack, skills, glass cannon.',
    start:{weapon:'rapier',armor:'leather',off:null},
    feats:[ {lvl:1,id:'sneak',name:'Sneak Attack',desc:'+Nd6 damage on each weapon hit (N = ceil(level/2)).'},
            {lvl:2,id:'cunning',name:'Cunning Action',desc:'Disengage: flee always succeeds.'},
            {lvl:3,id:'evasion',name:'Evasion',desc:'Take half damage from traps.'},
            {lvl:5,id:'uncanny',name:'Uncanny Dodge',desc:'Halve the first hit you take each fight.'},
            {lvl:7,id:'assassinate',name:'Assassinate',desc:'Sneak Attack always crits on the opening round.'} ] },
  wizard:  { name:'Wizard', hd:6, primary:'INT', array:['INT','CON','DEX','WIS','CHA','STR'],
    saves:['INT','WIS'], armor:1, blurb:'Spell slots. Fragile. Terrifying.',
    start:{weapon:'staff',armor:'robe',off:null},
    feats:[ {lvl:1,id:'arcane',name:'Arcane Recovery',desc:'Regain 1 spell slot after each victory.'},
            {lvl:3,id:'evoker',name:'Sculpt Spells',desc:'Fireball and Magic Missile cost no slot every other cast.'},
            {lvl:5,id:'fireball',name:'3rd-level Spells',desc:'Unlocks Fireball.'},
            {lvl:7,id:'ward',name:'Arcane Ward',desc:'Start each fight with a ward absorbing 5+INT mod damage.'} ] },
  cleric:  { name:'Cleric', hd:8, primary:'WIS', array:['WIS','CON','STR','DEX','CHA','INT'],
    saves:['WIS','CHA'], armor:3, blurb:'Healing, radiant smites, armored.',
    start:{weapon:'mace',armor:'scale',off:'shield'},
    feats:[ {lvl:1,id:'divine',name:'Divine Spark',desc:'Spells use WIS. Cure Wounds and Sacred Flame.'},
            {lvl:2,id:'turn',name:'Turn Undead',desc:'Undead flee or take radiant damage. 1 per rest.'},
            {lvl:5,id:'destroy',name:'Destroy Undead',desc:'Turn Undead kills weak undead outright.'},
            {lvl:6,id:'blessed',name:'Blessed Healer',desc:'Cure Wounds also heals +2+level extra.'} ] }
};

/* Spell slots by level: [L1,L2,L3] */
D.SLOTS = function(cls, lvl){
  if (cls !== 'wizard' && cls !== 'cleric') return [0,0,0];
  var t = [[2,0,0],[3,0,0],[4,2,0],[4,3,0],[4,3,2],[4,3,3],[4,3,3],[4,3,3],[4,3,3],[4,3,3]];
  return t[Math.min(lvl,10)-1];
};

/* Spells. kind: dmg | heal | buff. save: ability enemy saves with (half on success) or 'atk' for spell attack. */
D.SPELLS = {
  firebolt:  { name:'Fire Bolt',    lvl:0, cls:['wizard'], kind:'dmg', atk:true, dice:[1,10], scale:true, desc:'Spell attack, 1d10 fire. Scales at 5 and 9. Free.' },
  sacredflame:{name:'Sacred Flame', lvl:0, cls:['cleric'], kind:'dmg', save:'DEX', dice:[1,8], scale:true, desc:'DEX save or 1d8 radiant. Never misses. Free.' },
  magicmissile:{name:'Magic Missile',lvl:1,cls:['wizard'],kind:'dmg', auto:true, dice:[3,4], plus:3, desc:'3 darts, 1d4+1 each. Always hits.' },
  curewounds:{ name:'Cure Wounds',  lvl:1, cls:['cleric'], kind:'heal', dice:[1,8], desc:'Heal 1d8 + WIS mod.' },
  shield:    { name:'Shield',       lvl:1, cls:['wizard'], kind:'buff', buff:'ac5', desc:'+5 AC for the rest of this fight.' },
  bless:     { name:'Bless',        lvl:1, cls:['cleric'], kind:'buff', buff:'bless', desc:'+1d4 to attacks for this fight.' },
  scorching: { name:'Scorching Ray',lvl:2, cls:['wizard'], kind:'dmg', atk:true, dice:[3,6], desc:'Spell attack, 3d6 fire.' },
  spiritual: { name:'Spiritual Weapon',lvl:2,cls:['cleric'],kind:'dmg', auto:true, dice:[2,8], desc:'Spectral mace. 2d8 force, always hits.' },
  fireball:  { name:'Fireball',     lvl:3, cls:['wizard'], kind:'dmg', save:'DEX', dice:[8,6], desc:'DEX save, 8d6 fire (half on save).' }
};
D.SPELLLIST = {
  wizard:[['firebolt',1],['magicmissile',1],['shield',1],['scorching',3],['fireball',5]],
  cleric:[['sacredflame',1],['curewounds',1],['bless',1],['spiritual',3]]
};

/* Gear. slot: weapon|armor|off|trinket. Weapons: dice, ability ('F' finesse = better of STR/DEX, 'S' STR, 'D' DEX, 'P' primary). */
D.RAR = ['Common','Uncommon','Rare','Legendary'];
D.GEAR = {
  // weapons
  dagger:   {name:'Dagger',      slot:'weapon', dice:[1,4], ab:'F', r:0, cost:20},
  staff:    {name:'Quarterstaff',slot:'weapon', dice:[1,6], ab:'S', r:0, cost:15},
  mace:     {name:'Mace',        slot:'weapon', dice:[1,6], ab:'S', r:0, cost:30},
  rapier:   {name:'Rapier',      slot:'weapon', dice:[1,8], ab:'F', r:0, cost:40},
  longsword:{name:'Longsword',   slot:'weapon', dice:[1,8], ab:'S', r:0, cost:45},
  greataxe: {name:'Greataxe',    slot:'weapon', dice:[1,12],ab:'S', r:1, cost:120},
  flameblade:{name:'Flametongue Blade',slot:'weapon',dice:[1,8],ab:'F',bonus:1,extra:[1,6],r:2,cost:400, note:'+1d6 fire'},
  vorpal:   {name:'Vorpal Edge', slot:'weapon', dice:[2,6], ab:'F', bonus:2,crit:19,r:3,cost:1500, note:'Crit on 19-20'},
  wand:     {name:'Wand of Sparks',slot:'weapon',dice:[1,6],ab:'P',bonus:1,spell:1,r:2,cost:350, note:'+1 spell DC'},
  blessmace:{name:'Mace of Dawn',slot:'weapon', dice:[1,6], ab:'S', bonus:1,extra:[1,6],r:2,cost:380, note:'+1d6 radiant'},
  // armor (base AC, dexCap: null=full, 2, or 0)
  robe:     {name:'Traveler Robes',slot:'armor',ac:10,dex:null,r:0,cost:5},
  leather:  {name:'Leather Armor',slot:'armor',ac:11,dex:null,r:0,cost:25},
  studded:  {name:'Studded Leather',slot:'armor',ac:12,dex:null,r:1,cost:80},
  scale:    {name:'Scale Mail',  slot:'armor',ac:14,dex:2,r:0,cost:60},
  chain:    {name:'Chain Mail',  slot:'armor',ac:16,dex:0,r:0,cost:90},
  plate:    {name:'Plate Armor', slot:'armor',ac:18,dex:0,r:2,cost:600},
  mithral:  {name:'Mithral Shirt',slot:'armor',ac:15,dex:2,r:2,cost:550},
  robestars:{name:'Robe of Stars',slot:'armor',ac:12,dex:null,bonus:1,r:3,cost:1200,note:'+1 AC'},
  // offhand
  shield:   {name:'Shield',      slot:'off', ac:2, r:0, cost:30},
  tower:    {name:'Tower Shield',slot:'off', ac:3, r:1, cost:110},
  orb:      {name:'Arcane Orb',  slot:'off', spell:1, r:1, cost:140, note:'+1 spell DC'},
  // trinkets
  ring:     {name:'Ring of Protection',slot:'trinket',acb:1,r:1,cost:200,note:'+1 AC'},
  amulet:   {name:'Amulet of Health',slot:'trinket',hpb:10,r:1,cost:180,note:'+10 max HP'},
  boots:    {name:'Boots of Speed',slot:'trinket',init:5,r:1,cost:150,note:'+5 initiative'},
  gauntlet: {name:'Gauntlets of Might',slot:'trinket',dmg:2,r:2,cost:420,note:'+2 weapon damage'},
  lucky:    {name:'Lucky Coin',slot:'trinket',reroll:1,r:2,cost:450,note:'Reroll one miss per fight'},
  phylactery:{name:'Phylactery of Vigor',slot:'trinket',regen:3,r:3,cost:1300,note:'Heal 3 HP each round'}
};
/* Merchant unlock level for a piece of gear: cheap commons from level 1, stronger stock as you level. Legendaries are loot only. */
D.minLvl = function(id){ var g=D.GEAR[id]; if (g.r>=3) return 99;
  if (g.r===0) return g.cost<=45?1:3;
  if (g.r===1) return g.cost<=150?4:6;
  return g.cost<=450?7:8; };
D.GEARBY = function(r){ var o=[]; for (var k in D.GEAR) if (D.GEAR[k].r===r) o.push(k); return o; };

/* Consumables */
D.ITEMS = {
  potion:   {lvl:1, name:'Healing Potion', heal:[2,4,2], cost:25, desc:'Heal 2d4+2.'},
  greater:  {lvl:3, name:'Greater Healing',heal:[4,4,4], cost:70, desc:'Heal 4d4+4.'},
  bomb:     {lvl:1, name:'Alchemist Fire', dmg:[2,6],    cost:35, desc:'Throw for 2d6 fire. Auto-hit.'},
  elixir:   {lvl:2, name:'Elixir of Rage', buff:'rage',  cost:45, desc:'+3 damage on attacks this fight.'},
  scroll:   {lvl:5, name:'Scroll of Revival',revive:1,  cost:200,desc:'Auto-revive at half HP if you fall. Single use.'}
};

/* Monsters. cr scales loot/xp. hp/ac/atk bonus/damage dice. tags: undead, beast, etc. */
D.MON = {
  rat:      {name:'Giant Rat',     hp:7,  ac:12, atk:4, dmg:[1,4,0], xp:25,  tags:['beast']},
  goblin:   {name:'Goblin',        hp:11, ac:13, atk:4, dmg:[1,6,0], xp:50,  tags:[]},
  skeleton: {name:'Skeleton',      hp:13, ac:13, atk:4, dmg:[1,6,0], xp:50,  tags:['undead']},
  kobold:   {name:'Kobold Slinger',hp:9,  ac:12, atk:4, dmg:[1,4,0], xp:35,  tags:[]},
  wolf:     {name:'Dire Wolf',     hp:26, ac:13, atk:5, dmg:[2,6,1], xp:200, tags:['beast']},
  orc:      {name:'Orc Raider',    hp:30, ac:13, atk:5, dmg:[1,12,1],xp:200, tags:[]},
  zombie:   {name:'Zombie',        hp:22, ac:8,  atk:3, dmg:[1,6,0], xp:75,  tags:['undead']},
  cultist:  {name:'Cultist',       hp:22, ac:12, atk:4, dmg:[1,6,1], xp:100, tags:[]},
  ghoul:    {name:'Ghoul',         hp:30, ac:12, atk:4, dmg:[2,6,1], xp:200, tags:['undead']},
  ogre:     {name:'Ogre',          hp:59, ac:11, atk:6, dmg:[2,8,2], xp:450, tags:[]},
  owlbear:  {name:'Owlbear',       hp:59, ac:13, atk:7, dmg:[2,8,3], xp:700, tags:['beast']},
  wight:    {name:'Wight',         hp:45, ac:14, atk:4, dmg:[1,8,1], xp:450, tags:['undead']},
  gargoyle: {name:'Gargoyle',      hp:52, ac:15, atk:4, dmg:[2,6,1], xp:450, tags:[]},
  troll:    {name:'Troll',         hp:84, ac:15, atk:7, dmg:[2,6,3], xp:1800,tags:[]},
  wraith:   {name:'Wraith',        hp:67, ac:13, atk:6, dmg:[4,8,3], xp:1100,tags:['undead']},
  golem:    {name:'Stone Golem',   hp:178,ac:17, atk:10,dmg:[3,8,6], xp:5000,tags:[]},
  // bosses
  gruk:     {name:'Gruk the Goblin King', hp:34, ac:14, atk:4, dmg:[1,8,1], xp:300, tags:[], boss:1, multi:1},
  bonewarden:{name:'The Bone Warden',hp:58,ac:14,atk:5,dmg:[1,10,2],xp:700,tags:['undead'],boss:1,multi:1},
  ogrechief:{name:'Ogre Chieftain',hp:95,ac:14,atk:6,dmg:[2,8,3],xp:1100,tags:[],boss:1,multi:1},
  lich:     {name:'Vess the Lich',hp:110,ac:16, atk:8, dmg:[2,8,3], xp:5000,tags:['undead'], boss:1, multi:2},
  dragon:   {name:'Ashmaw the Red Dragon',hp:210,ac:18,atk:10,dmg:[2,10,4],xp:15000,tags:['beast'],boss:1,multi:2,breath:[8,6]}
};

/* Floors: monsters pool by floor, boss, theme text. */
D.FLOORS = [
  { name:'Goblin Warrens', pool:['rat','goblin','kobold','skeleton'], boss:'gruk', rooms:6, theme:'Damp tunnels stink of smoke and old socks.' },
  { name:'The Drowned Crypt', pool:['skeleton','zombie','cultist','wolf','ghoul'], boss:'bonewarden', rooms:6, theme:'Cold water laps at ancient bones.' },
  { name:'Ogre Hollow', pool:['orc','ogre','wolf','owlbear','cultist'], boss:'ogrechief', rooms:7, theme:'Bones, bonfires, and one very bad smell.' },
  { name:'Halls of the Dead', pool:['ghoul','wight','gargoyle','zombie','wraith'], boss:'lich', rooms:7, theme:'The torches burn blue. Nobody lit them.' },
  { name:'Ashmaw\'s Lair', pool:['troll','wraith','gargoyle','golem','owlbear'], boss:'dragon', rooms:7, theme:'The floor is warm. That is not a good sign.' }
];
/* Mid-boss for crypt floor 2 and floor 3 minibosses */


/* Room events: choice-driven, skill check vs DC. */
D.EVENTS = [
  { t:'A Suspicious Altar', txt:'A black altar hums with power. A coin-sized dent suggests an offering.',
    opts:[ {l:'Donate 30 gold', cost:30, ok:'The altar blesses you. +10 max HP until you rest in town... and you heal fully.', fx:'fullheal'},
           {l:'Smash it (STR DC 14)', chk:['STR',14], ok:'It cracks. A gem tumbles out.', fx:'gold:80', fail:'It cracks back. Take 6 damage.', fx2:'dmg:6'},
           {l:'Leave it', ok:'Wise. Probably.'} ] },
  { t:'The Locked Chest', txt:'A chest, three locks, one very smug-looking mimic-shaped shadow.',
    opts:[ {l:'Pick the lock (DEX DC 13)', chk:['DEX',13], ok:'Click. Loot.', fx:'loot', fail:'It was a mimic. Take 8 damage.', fx2:'dmg:8'},
           {l:'Check for traps (INT DC 12)', chk:['INT',12], ok:'Disarmed. Free gold.', fx:'gold:60', fail:'You find nothing. You also find nothing safe to open.'},
           {l:'Kick it open (STR DC 15)', chk:['STR',15], ok:'Wood splinters. Treasure.', fx:'loot', fail:'You stub your toe. 2 damage.', fx2:'dmg:2'} ] },
  { t:'A Wounded Traveler', txt:'A halfling in a torn cloak slumps against the wall, clutching a satchel.',
    opts:[ {l:'Share a potion', item:'potion', ok:'She gifts you a trinket and thanks you with a tear.', fx:'loot'},
           {l:'Question her (CHA DC 12)', chk:['CHA',12], ok:'She whispers a secret route. +120 XP.', fx:'xp:120', fail:'She says nothing useful and bites you. 3 damage.', fx2:'dmg:3'},
           {l:'Walk on', ok:'You feel mildly bad.'} ] },
  { t:'Mushroom Garden', txt:'Glowing mushrooms in every color. One of them is definitely edible.',
    opts:[ {l:'Eat the blue one (CON DC 12)', chk:['CON',12], ok:'Delicious. Heal 15 HP.', fx:'heal:15', fail:'Poison. Take 7 damage.', fx2:'dmg:7'},
           {l:'Harvest for sale (WIS DC 12)', chk:['WIS',12], ok:'You bag valuable spores. +70 gold.', fx:'gold:70', fail:'You grab the wrong ones. Nothing.'},
           {l:'Back away slowly', ok:'The mushrooms look disappointed.'} ] },
  { t:'Pit Trap Corridor', txt:'The floor ahead is suspiciously clean. Click-click-click.',
    opts:[ {l:'Disarm it (DEX DC 14)', chk:['DEX',14], ok:'Disarmed. You feel clever. +80 XP.', fx:'xp:80', fail:'Spikes. Take 10 damage.', fx2:'trap:10'},
           {l:'Jump across (DEX DC 12)', chk:['DEX',12], ok:'Nailed it.', fail:'You fall short. Take 8 damage.', fx2:'trap:8'},
           {l:'Search for a bypass (WIS DC 13)', chk:['WIS',13], ok:'A hidden door. Nice.', fx:'gold:40', fail:'You find the bypass is also trapped. 6 damage.', fx2:'trap:6'} ] }
];


/* Riddles: one right answer, three plausible wrong ones. Shuffled at runtime. Wrong answers hurt; walking away is free but pays nothing. */
D.RIDDLES = [
  {who:'A sphinx-cat on a pedestal', q:'"I speak without a mouth and hear without ears. I have no body, but I come alive with wind. What am I?"', a:'An echo', w:['A ghost','A whisper','A shadow']},
  {who:'A sphinx-cat on a pedestal', q:'"The more of me you take, the more you leave behind. What am I?"', a:'Footsteps', w:['Memories','Gold coins','Breath']},
  {who:'A stone face in the wall', q:'"I have cities but no houses, mountains but no trees, water but no fish. What am I?"', a:'A map', w:['A painting','A dream','A storybook']},
  {who:'A stone face in the wall', q:'"I am not alive, but I grow. I have no lungs, but I need air. I have no mouth, but water kills me. What am I?"', a:'Fire', w:['Ivy','Mold','A storm cloud']},
  {who:'A sphinx-cat on a pedestal', q:'"What has a mouth but never talks, a bed but never sleeps, and runs but never walks?"', a:'A river', w:['A horse','A clock','A snake']},
  {who:'A grinning skull', q:'"The one who makes me sells me. The one who buys me never uses me. The one who uses me never knows. What am I?"', a:'A coffin', w:['A sword','A poison','A crown']},
  {who:'A grinning skull', q:'"I am tall when I am young and short when I am old. What am I?"', a:'A candle', w:['A tree','A tower','A river']},
  {who:'A stone face in the wall', q:'"What gets wetter the more it dries?"', a:'A towel', w:['A bucket','A cloud','A well']},
  {who:'A sphinx-cat on a pedestal', q:'"What has keys but no locks, space but no room, and lets you enter but never go in?"', a:'A keyboard', w:['A music box','A treasure chest','A castle']},
  {who:'A grinning skull', q:'"Forward I am heavy. Backward I am not. What am I?"', a:'The word "ton"', w:['A boulder','An anchor','A coffin lid']},
  {who:'A sphinx-cat on a pedestal', q:'"Feed me and I live. Give me water and I die. What am I?"', a:'Fire', w:['A plant','A fish','A cat']},
  {who:'A stone face in the wall', q:'"A man looks at a portrait and says: Brothers and sisters I have none, but that man\'s father is my father\'s son. Who is in the portrait?"', a:'His son', w:['Himself','His father','His nephew']}
];
D.RIDDLE_REWARDS = ['gold:90','xp:150','loot','gold:50,xp:80'];

D.LOOT = function(floor){ // pick rarity by floor
  var r=Math.random(), rar=0;
  var c = [[0.75,0.2,0.05,0],[0.55,0.3,0.13,0.02],[0.4,0.33,0.2,0.07],[0.3,0.35,0.25,0.1],[0.2,0.35,0.3,0.15]][Math.min(floor,4)];
  for (var i=0,t=0;i<4;i++){ t+=c[i]; if (r<t){ rar=i; break; } }
  var pool = D.GEARBY(rar); if(!pool.length) pool=D.GEARBY(0);
  return pool[Math.floor(Math.random()*pool.length)];
};

D.NAMES = ['Aldric','Brynn','Cael','Dara','Eryn','Fenwick','Garrick','Hana','Isolde','Jorin','Kestrel','Lyra','Mordo','Nyx','Orin','Petra'];
D.QUIPS = { crit:['Critical hit!','Perfect strike!','They felt that in their ancestors.'], miss:['Whiff.','Swing and a miss.','Your swing meets only regret.'], death:['Down they go.','Not getting back up.','Another one for the ledger.'] };
if (typeof module !== 'undefined') module.exports = D;
