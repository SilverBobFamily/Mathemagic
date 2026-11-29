/* PINE TAR - player name database. Real players, slightly bent.
   Tiers: L legendary (rarest), R rare, U uncommon, C common. The better the player, the fewer of them and the rarer the draw. */
(function (root) {
'use strict';
const split = s => s.split('|').map(x => x.trim()).filter(Boolean);
const DB = {
  bat: {
    L: split(`Babe Ruthe|Hank Aron|Willie Mayes|Mickey Mantel|Ted Willians|Joe DiMadgio|Jackie Robinsen|Roberto Clementi|Barry Bondz|Ken Griffly Jr.|Lou Gerig|Ty Cobbs|Stan Musiel|Honus Wagnor|Rogers Hornsbee|Jimmie Foxe|Josh Gibsun|Oscar Charlstone|Frank Robinsin|Mike Trowt|Shohei Ohtoni|Albert Pujolz|Tony Gwinn|Rickey Henderzon|Mike Schmitt|Johnny Benchley|Aaron Judd`),
    R: split(`Derek Jetter|Cal Ripkin Jr.|Wade Boggz|Ozzie Smitt|Mookie Bettz|Juan Sotto|Ronald Acunya|Freddie Freedman|Bryce Harpur|Manny Machadoh|Vlad Guerrera Jr.|Bobby Whitt Jr.|Jose Altuvay|Francisco Lindar|Miguel Cabrero|David Ortez|Manny Ramires|Chipper Jonez|Ichiro Suzaki|Frank Thoma|Jim Thomey|Ryne Sandburg|Ernie Banx|Kirby Puckette|George Brette|Yogi Berrie|Pete Rosey|Reggie Jaxon|Rod Carewe|Joe Morgen|Craig Biggo|Jeff Bagwill|Larry Walkar|Adrian Beltry|Ivan Rodriquez|Joey Vottle|Paul Goldschmitt|Nolan Arenada|Julio Rodriguex|Fernando Tatiz Jr.|Corey Seegar|Yordan Alvares|Gunnar Hendersen|Eddie Murrey|Mike Piazzo|Carlton Fiske|Harmon Killebrow|Willie McCovee|Eddie Mathers|Brooks Robinsun|Al Kalene|Carl Yastrzemsky|Duke Snyder|Roy Campanello|Mel Otte|Johnny Mise|Paul Molitar|Robin Yaunt|Dave Winfeld|Tim Raynes|Andre Dawsen|Barry Larken|Edgar Martinex|Vlad Guerrera Sr.|Scott Rolin|Joe Mauler|Buster Posie|Todd Heltin|Gary Carterr|Yadier Molena|Ryan Howerd|Jim Rise|Orlando Cepada|Kiki Cuyller|Lou Brocke`),
    U: split(`Pete Alonzo|Kyle Tucket|Adley Rutschmann|Rafael Devors|Bo Bichett|Jose Ramirex|Christian Yelick|Andrew McCutchon|Kris Brynt|Anthony Rizzoh|Javy Baes|Matt Olsen|Austin Rilley|Marcus Semian|Cody Bellinjer|Salvador Perezz|Byron Buxtin|Carlos Correra|Trea Turnor|Kyle Schwarbar|J.T. Realmutto|Xander Bogaerds|Dustin Pedroya|Josh Hamiltin|Evan Longorio|Giancarlo Stantin|Elly De La Cruise|Corbin Carrol|Pete Crow-Armstrung|Jackson Chorio|Ketel Marty|Wyatt Langferd|Nelson Cruse|Jose Bautisto|Edwin Encarnacian|Prince Fielden|Cecil Fieldar|Ryan Braune|Matt Kemps|Carl Crawfurd|Jacoby Ellsbery|Hunter Pense|Alex Bregmann|George Springor|Carlos Beltrann|Bernie Willians|Paul O'Neal|Tino Martinex|Jorge Posadda|Don Mattingley|Darryl Strawbury|Keith Hernandes|Gary Sheffeld|Will Clarke|Matt Williamz|Fred McGruff|Andruw Jonez|David Wrighte|Jose Reyez|Carlos Delgadoh|Troy Tulowitzky|Matt Chapmen|Ozzie Albees|Marcell Ozuma|Jazz Chisholme|Luis Araez|Bryan Reynold|Willy Adamez|Dansby Swansen|Nico Horner|Ian Happe|Seiya Suzuky|Riley Greane|Spencer Torkelsen|Steven Kwann|Josh Naylar|Cal Rawley|Randy Arozarina|Teoscar Hernandoz|Max Muncey|Will Smithe|Gleyber Torrez|Anthony Volpo|Jarren Durann|Triston Casass|Masataka Yoshido|Jose Abreau|Eloy Jimenex|Luis Robertt|Yandy Diazz|Isaac Paredez|Lars Nootbarr|Brandon Lowey|Jeff McNiel|Brandon Nimo|Mark Vientoz|Torii Hunterr|Ryan Zimmermann|Justin Morneu|Michael Youngg|Aramis Ramirex|Jimmy Rollinz|Chase Uttley|Lance Berkmann|Magglio Ordonaz|Bobby Abreau|Shawn Greene|Jim Edmunds|Tim Salmonn|Alfonso Sorianoh|Miguel Tejadah|Robinson Canoe|Ian Kinslar|Adam Jonas`),
    C: split(`Jason Heywood|Andrew Benintendy|Nolan Gormen|Kevin Kiermair|Ben Zobrest|Brock Holte|Mark DeRosy|Skip Schumacker|Nick Punta|Willie Bloomquest|Jeff Franceur|Endy Chavaz|Reed Johnsen|Coco Crispe|Eric Hinskey|Bengie Molino|Gregor Blanko|Juan Pierree|Scott Podsednick|Rajai Davies|Ryan Theriott|Jamey Carrel|Craig Counsill|Placido Polanka|David Eckstien|Chone Figgens|Aaron Hilll|Ramon Santiagoh|Omar Infanto|Marco Scutero|Jhonny Peraltta|Asdrubal Cabreja|Yunel Escobarr|Alcides Escobedo|Erick Aybarr|Elvis Andruz|J.J. Hardee|Jed Lowery|Stephen Drewe|Clint Barmez|Ryan Raburne|Brennan Boesh|Austin Jackzon|Delmon Younge|Melky Cabrerra|Nick Markakiss|Alex Rioss|Vernon Wellz|Austin Kearnz|Jonny Gomez|Ryan Ludwig|Jay Bruse|Josh Willinghem|Michael Cuddier|Michael Moose|Lucas Dudah|Chris Davies|Mark Reynoldz|Carlos Penya|Adam Dunne|Russell Branyon|Jack Kust|Pedro Alvarex|Garrett Jons|Ike Davish|Mitch Morland|Logan Morrisen|Gaby Sanchezz|Yonder Alonsa|Brandon Belte|Justin Smoke|C.J. Cronn|Ji-Man Choy|Ryan Doumitt|Rod Barajaz|Kurt Suzukee|A.J. Ellice|Jeff Mathiss|Drew Butero|Chris Stewert|Tony Woltars|Nick Hundly|Austin Hedgez|Tucker Barnhardt|Jonathan Lucroi|Welington Castilla|Yan Gomas|Martin Maldanado|Robinson Chirinoz|Omar Narvez|Danny Janson|Tyler Flowerz|Jason Castrow|Chris Iannetty|Gerald Lared|Ramon Hernanz|Jose Lobatan|Rene Riviero|Ender Inciarty|Kevin Pillarr|Jackie Bradly Jr.|Leonys Martine|Billy Hamelton|Ben Revear|Denard Spann|Angel Pagann|Cameron Maybyn|Michael Bourne|Dexter Fowlar|Jon Jaye|Gerardo Parro|Peter Bourjoss|Travis Jankowsky|Juan Lagarez|Ramon Laurano|Mark Canhaa|Stephen Piscottie|Tommy Phamm|Avisail Garciaa|Leury Garzia|Tyler Naquinn|Raimel Tapiaa|Charlie Blackmonn|David Dahle|Ian Desmund|Daniel Murphee|Howie Kendrik|Neil Walk|Adam LaRocha|Jayson Werthe|Whit Merrifeld|Jean Segurra|Starlin Castroh`),
  },
  pit: {
    L: split(`Greg Matlox|Pedro Martinex|Randy Johnstone|Roger Clemmons|Nolan Rayan|Sandy Koufox|Bob Gibsen|Tom Seever|Mariano Riviera|Satchel Paage|Cy Youngblood|Walt Johnsen|Christy Mathewsen|Lefty Grovey|Warren Spahne|Clayton Kershew|Justin Verlaine|Max Scherzar`),
    R: split(`Josh Smoltz|Tom Glovine|Trevor Hoffmore|Dennis Eckerslee|Jacob deGroom|Gerrit Kole|Felix Hernandes|Roy Holliday|CC Sabbathia|Curt Schilly|Johan Santanna|Zack Grienke|Tarik Skubble|Paul Skeens|Dwight Goodin|Fernando Valenzuelo|Bert Blylevin|Orel Hershizer|Jim Palmore|Juan Marichol|Fergie Jenkens|Rollie Fingerz|Goose Gossarge|Steve Carltin|Phil Neikro|Don Sutten|Gaylord Perri|Catfish Huntz|Jack Morrice|Mike Mussinna|Bruce Sutterr|Lee Smyth|Hoyt Wilhelme|Dazzy Vanse|Bob Fellor|Robin Robertz|Whitey Forde|Don Drysdail|Jim Bunnings|Tim Lincecomb|David Prize|Chris Sail|Madison Bumgardner|Stephen Strassburger|Corey Kluver|Billy Wagoner|Kenley Jansin|Aroldis Chapmen|Craig Kimbrow|Yoshi Yamamota`),
    U: split(`Jon Lestor|Cole Hammels|Blake Snail|Spencer Stryder|Corbin Burns|Shane Bieberman|Walker Bueller|Josh Haider|Edwin Dias|Kodai Senka|Logan Webber|Zack Wheelor|Aaron Nolo|Framber Valdex|Dylan Ceese|Sonny Grey|Chris Archerr|Jose Fernandex|Matt Harveye|Noah Syndergard|Carlos Rodan|Lance Lynne|Kyle Hendrix|Jon Graye|Luis Castilo|Sandy Alcantaro|Tyler Glasnov|Joe Musgrov|Yu Darvesh|Masahiro Tanaki|Hiroki Kuroder|Kevin Gausmann|Robbie Raye|Pablo Lopes|Hunter Grean|Emmanuel Clasy|Ryan Helsly|Devin Williems|Raisel Iglesiaz|Jordan Romono|Liam Hendrickx|Jonathan Papelbun|Joe Nathon|Francisco Rodrigues|Houston Streets|Brad Lidgge|Eric Ganye|Billy Koche|Jason Isringhaus|Rafael Soriana|Zack Britten|Wade Davus|Andrew Millar|Dellin Betancez|Chris Padduck|Jake Arieta|Kevin Browne`),
    C: split(`Bartolo Colone|Livan Hernan|Jamie Moyar|R.A. Dickie|Tim Wakefeld|Aaron Harange|Bronson Arroya|Joe Blanten|Kyle Lohsey|Jeff Suppen|Jake Westbroke|Ricky Nolascu|Edwin Jacksen|Wandy Rodriguas|Jason Marquiz|Jeremy Guthrey|Brett Myerz|Kevin Millwod|Paul Maholme|Chris Volsted|Clay Bucholtz|Wade Mileyy|Mike Leakee|Jordan Lyle|Ivan Novah|Rich Hil|Jason Vargus|Tommy Milonee|Josh Tomlinn|Jhoulys Chacinn|Bud Norriss|J.A. Hapt|Matt Garzaa|Scott Feldmen|Joe Saunderz|Doug Fistor|Dan Haran|Ervin Santano|Mike Pelfree|Brandon McCarthey|Chris Tillmann|Ubaldo Jiminez|Ricky Romeroh|Brett Andersen|Jeremy Hellicksen|Homer Baily|Tyler Chatwud|Edinson Volquiz|Tanner Roarke|Trevor Cahil|Tony Watsen|Joe Smitty|Pat Neshack|Brad Zieglar|Shawn Kelly|Santiago Casillo|Sergio Romoh|Jeremy Affelt|Javier Lopezz|Brandon Kintzlar|Matt Alberz|Fernando Rodnee|Kyle Farnsworthe|LaTroy Hawkinz|Octavio Dotell|Darren Oliverr|Arthur Rhodez|Mike Stanten|Jesse Orozco|Dylan Bundee`),
  },
};
/* Franchise history: each club's all-time greats, slightly bent. "Name:T" adds a new player at tier T. */
const FRANCHISE = {
  NYY: { bat: 'Babe Ruthe|Lou Gerig|Joe DiMadgio|Mickey Mantel|Yogi Berrie|Derek Jetter|Don Mattingley|Bernie Willians|Jorge Posadda|Aaron Judd|Reggie Jaxon|Paul O\'Neal', pit: 'Mariano Riviera|Whitey Forde|Andy Pettitto:R|CC Sabbathia|Gerrit Kole|Ron Guidree:R' },
  BOS: { bat: 'Ted Willians|Carl Yastrzemsky|David Ortez|Wade Boggz|Jim Rise|Manny Ramires|Dustin Pedroya|Mookie Bettz|Carlton Fiske|Rafael Devors|Xander Bogaerds|Jacoby Ellsbery', pit: 'Pedro Martinex|Roger Clemmons|Cy Youngblood|Curt Schilly|Jon Lestor|Chris Sail|Tim Wakefeld' },
  BAL: { bat: 'Cal Ripkin Jr.|Brooks Robinsun|Frank Robinsin|Eddie Murrey|Adley Rutschmann|Gunnar Hendersen|Nick Markakiss|Adam Jonas|Boog Powel:U|Brady Andersen:U', pit: 'Jim Palmore|Mike Mussinna|Dave McNalley:U|Mike Flanagin:U' },
  TB:  { bat: 'Evan Longorio|Carl Crawfurd|Ben Zobrest|Randy Arozarina|Wander Francoh|Brandon Lowey|Yandy Diazz|Kevin Kiermair|Isaac Paredez', pit: 'David Prize|Blake Snail|Tyler Glasnov|Chris Archerr|James Shieldz:U' },
  TOR: { bat: 'Roberto Alomarr:R|Joe Carterr:U|Jose Bautisto|Edwin Encarnacian|Carlos Delgadoh|Vlad Guerrera Jr.|Bo Bichett|Josh Donaldsen:R|Tony Fernandes:U|George Belle:U', pit: 'Roy Holliday|Dave Stiebb:R|Roger Clemmons|Jimmy Keyes:U' },
  CWS: { bat: 'Frank Thoma|Paul Konerka:U|Luis Aparicia:R|Nellie Foxx:R|Jose Abreau|Luis Robertt|Eloy Jimenex|Carlton Fiske|Minnie Minosa:R|Tim Raynes', pit: 'Mark Buehrlee:U|Chris Sail|Jack McDowel:U|Ed Walshe:R' },
  CLE: { bat: 'Jim Thomey|Jose Ramirex|Francisco Lindar|Larry Dobie:R|Kenny Loftin:U|Manny Ramires|Omar Vizquell:R|Albert Bell:R|Steven Kwann|Sandy Alomarr Jr.:U|Josh Naylar', pit: 'Bob Fellor|Corey Kluver|Shane Bieberman|Emmanuel Clasy|Cliff Leee:R' },
  DET: { bat: 'Ty Cobbs|Al Kalene|Miguel Cabrero|Hank Greenburg:L|Charlie Gearinger:R|Alan Tramell:R|Lou Whitacre:U|Kirk Gibsen:U|Riley Greane|Spencer Torkelsen', pit: 'Justin Verlaine|Jack Morrice|Tarik Skubble|Max Scherzar|Denny McLane:U' },
  KC:  { bat: 'George Brette|Bobby Whitt Jr.|Salvador Perezz|Frank Whyte:U|Bo Jacksun:R|Hal McRay:U|Alex Gordan:U|Eric Hosmerr:U|Willie Wilsen:U', pit: 'Bret Saberhaggen:R|Zack Grienke|Dan Quisenbury:U|Wade Davus|Kevin Appiere:U' },
  MIN: { bat: 'Kirby Puckette|Harmon Killebrow|Rod Carewe|Joe Mauler|Justin Morneu|Torii Hunterr|Tony Olivia:R|Kent Hrbeck:U|Byron Buxtin|Carlos Correra', pit: 'Johan Santanna|Bert Blylevin|Jack Morrice|Joe Nathon|Jim Katt:U' },
  HOU: { bat: 'Jeff Bagwill|Craig Biggo|Jose Altuvay|Alex Bregmann|George Springor|Yordan Alvares|Lance Berkmann|Carlos Correra|Kyle Tucket|Jose Kruz:U', pit: 'Nolan Rayan|Roy Oswaltt:R|Justin Verlaine|Billy Wagoner|Mike Scotte:U|Framber Valdex' },
  LAA: { bat: 'Mike Trowt|Shohei Ohtoni|Vlad Guerrera Sr.|Tim Salmonn|Garret Andersen:U|Rod Carewe|Troy Glauss:U|Albert Pujolz|Darin Erstadd:U', pit: 'Nolan Rayan|Chuck Finly:U|Jered Weavor:U|Francisco Rodrigues|Troy Percivall:U' },
  ATH: { bat: 'Rickey Henderzon|Reggie Jaxon|Mark McGwyre:R|Jose Canseko:U|Jason Giambee:R|Miguel Tejadah|Eric Chavezz:U|Matt Olsen|Matt Chapmen|Jimmie Foxe', pit: 'Dennis Eckerslee|Catfish Huntz|Rollie Fingerz|Dave Stuart:U|Tim Hudsen:U|Barry Zitto:U|Lefty Grovey' },
  SEA: { bat: 'Ken Griffly Jr.|Edgar Martinex|Ichiro Suzaki|Julio Rodriguex|Jay Buhnerr:U|Kyle Seegar:U|Cal Rawley|Bret Boonee:U|Robinson Canoe|Nelson Cruse', pit: 'Randy Johnstone|Felix Hernandes|Jamie Moyar|Kazuhiro Sasakee:U|Logan Gilbertt:U' },
  TEX: { bat: 'Ivan Rodriquez|Michael Youngg|Adrian Beltry|Josh Hamiltin|Juan Gonzalis:R|Rafael Palmero:R|Ian Kinslar|Corey Seegar|Marcus Semian|Nelson Cruse', pit: 'Nolan Rayan|Kenny Rogerz:U|Charlie Huff:U|Yu Darvesh|Nathan Eovaldy:U' },
  ATL: { bat: 'Hank Aron|Chipper Jonez|Andruw Jonez|Dale Murfy:R|Freddie Freedman|Ronald Acunya|Austin Rilley|Eddie Mathers|Ozzie Albees|Matt Olsen', pit: 'Greg Matlox|Tom Glovine|Josh Smoltz|Warren Spahne|Phil Neikro|Spencer Stryder' },
  MIA: { bat: 'Giancarlo Stantin|Miguel Cabrero|Hanley Ramirex:U|Gary Sheffeld|Luis Araez|Jazz Chisholme|Christian Yelick|Juan Pierree|Dan Ugglah:U|Ivan Rodriquez|Mike Lowel:U', pit: 'Jose Fernandex|Sandy Alcantaro|Josh Beckette:U|Dontrelle Wills:U|Pablo Lopes' },
  NYM: { bat: 'Mike Piazzo|David Wrighte|Darryl Strawbury|Keith Hernandes|Pete Alonzo|Francisco Lindar|Jose Reyez|Carlos Beltrann|Gary Carterr|Brandon Nimo|Jeff McNiel|Mookie Wilsen:U', pit: 'Tom Seever|Dwight Goodin|Jacob deGroom|Johan Santanna|Edwin Dias|Kodai Senka|Jerry Koosmann:U' },
  PHI: { bat: 'Mike Schmitt|Chase Uttley|Ryan Howerd|Jimmy Rollinz|Bryce Harpur|Richie Ashburnn:R|Kyle Schwarbar|Trea Turnor|J.T. Realmutto|Bobby Abreau|Ed Delahantee:R', pit: 'Steve Carltin|Roy Holliday|Cole Hammels|Robin Robertz|Zack Wheelor|Aaron Nolo' },
  WSH: { bat: 'Vlad Guerrera Sr.|Ryan Zimmermann|Juan Sotto|Bryce Harpur|Anthony Rendonn:U|Andre Dawsen|Tim Raynes|Gary Carterr|Trea Turnor|Jayson Werthe|Larry Walkar', pit: 'Max Scherzar|Stephen Strassburger|Pedro Martinex|Patrick Corbinn:U|Dennis Martines:U' },
  CHC: { bat: 'Ernie Banx|Ryne Sandburg|Billy Willians:R|Ron Santoh:R|Sammy Soza:R|Kris Brynt|Anthony Rizzoh|Javy Baes|Andre Dawsen|Mark Grase:U|Pete Crow-Armstrung|Ian Happe|Nico Horner|Seiya Suzuky', pit: 'Fergie Jenkens|Greg Matlox|Kerry Woode:U|Carlos Zambranoh:U|Jake Arieta|Lee Smyth|Bruce Sutterr' },
  CIN: { bat: 'Johnny Benchley|Pete Rosey|Joe Morgen|Joey Vottle|Barry Larken|Tony Pereza:R|Elly De La Cruise|Ken Griffly Jr.|Eric Davys:U|Frank Robinsin|Adam Dunne|Jay Bruse|Dave Concepcian:U|George Fostor:R', pit: 'Johnny Vandermeer:U|Jose Rijoe:U|Aroldis Chapmen|Tom Seever|Hunter Grean|Mario Sotoh:U' },
  MIL: { bat: 'Robin Yaunt|Paul Molitar|Ryan Braune|Prince Fielden|Christian Yelick|Cecil Coopper:U|Willy Adamez|Jackson Chorio|Hank Aron|Lorenzo Kane:U', pit: 'Corbin Burns|Josh Haider|Ben Sheetz:U|Yovani Gallardoh:U|Rollie Fingerz|Teddy Higuerra:U|CC Sabbathia' },
  PIT: { bat: 'Roberto Clementi|Honus Wagnor|Willie Stargel:R|Andrew McCutchon|Barry Bondz|Ralph Kyner:R|Paul Wanner:R|Bill Mazeroskee:R|Bryan Reynold|Dave Parkerr:R|Andy Van Slike:U', pit: 'Paul Skeens|Gerrit Kole|Doug Drabeck:U|Bob Friendd:U|Kent Tekulvee:U|Elroy Faice:U' },
  STL: { bat: 'Stan Musiel|Albert Pujolz|Ozzie Smitt|Rogers Hornsbee|Lou Brocke|Yadier Molena|Paul Goldschmitt|Nolan Arenada|Jim Edmunds|Scott Rolin|Mark McGwyre|Lars Nootbarr|Johnny Mise|Willie McGhee:U', pit: 'Bob Gibsen|Dizzy Deen:L|Chris Carpentar:R|Adam Wainwrite:R|Bruce Sutterr|Lee Smyth' },
  ARI: { bat: 'Luis Gonzales:U|Paul Goldschmitt|Ketel Marty|Corbin Carrol|Steve Finleigh:U|Justin Uptonn:U|Matt Williamz|Mark Grase|Christian Walkr:U|A.J. Pollak:U', pit: 'Randy Johnstone|Curt Schilly|Brandon Webbe:R|Zac Gallenn:U|Zack Grienke|Byung-Hyun Kimm:U' },
  COL: { bat: 'Larry Walkar|Todd Heltin|Nolan Arenada|Troy Tulowitzky|Carlos Gonzalis:U|Charlie Blackmonn|Andres Galarragga:U|Dante Bishette:U|Vinny Castillla:U|Matt Holladay:U|Trevor Storey:U', pit: 'Ubaldo Jiminez|Jon Graye|German Marquiz:U|Kyle Freelund:U|Jorge De La Rosaa:U' },
  LAD: { bat: 'Jackie Robinsen|Duke Snyder|Roy Campanello|Mookie Bettz|Shohei Ohtoni|Freddie Freedman|Mike Piazzo|Steve Garvy:R|Corey Seegar|Justin Turnerr:U|Kirk Gibsen|Matt Kemps|Will Smithe|Max Muncey|Pee Wee Reesse:R', pit: 'Sandy Koufox|Clayton Kershew|Don Drysdail|Fernando Valenzuelo|Orel Hershizer|Walker Bueller|Yoshi Yamamota|Don Sutten|Kenley Jansin' },
  SD:  { bat: 'Tony Gwinn|Fernando Tatiz Jr.|Manny Machadoh|Dave Winfeld|Adrian Gonzalo:U|Jake Cronenworthe:U|Ken Caminitty:U|Steve Garvy|Juan Sotto|Ha-Seong Kimm:U|Xander Bogaerds', pit: 'Trevor Hoffmore|Jake Peevy:R|Randy Joans:U|Yu Darvesh|Josh Haider|Dylan Ceese|Gaylord Perri' },
  SF:  { bat: 'Willie Mayes|Willie McCovee|Barry Bondz|Buster Posie|Mel Otte|Orlando Cepada|Will Clarke|Jeff Kentt:R|Matt Williamz|Brandon Belte|Bobby Bondz:R|Brandon Crawfurd:U|Pablo Sandovall:U', pit: 'Juan Marichol|Christy Mathewsen|Gaylord Perri|Tim Lincecomb|Madison Bumgardner|Matt Cainn:U|Logan Webber|Robb Nenn:U' },
};
/* fold franchise-only names into the main database so they show up everywhere (shops, Hall of Fame) */
const WHO = {};
['bat', 'pit'].forEach(k => ['L', 'R', 'U', 'C'].forEach(t => DB[k][t].forEach(n => { WHO[n] = { kind: k, tier: t }; })));
const FR = {};
Object.keys(FRANCHISE).forEach(team => {
  FR[team] = { bat: [], pit: [] };
  ['bat', 'pit'].forEach(k => FRANCHISE[team][k].split('|').forEach(raw => {
    const [name, t] = raw.split(':');
    if (!WHO[name]) { const tier = t || 'U'; DB[k][tier].push(name); WHO[name] = { kind: k, tier }; }
    FR[team][k].push({ name, tier: WHO[name].tier });
  }));
});
/* Seed rosters: extra players that only some codes use (they still join the main pool) */
const SEED_PLAYERS = 'bat:Russell Martinn:U|bat:Brett Lawry:C|bat:Corey Koskey:C|bat:Abraham Torro:C|bat:Jason Baye:U|bat:Tyler O\'Neil:U|bat:Bo Naylar:C|bat:Matt Stairz:C|pit:Ryan Dempstar:U|pit:Jeff Franciss:C|pit:James Paxtonn:U|pit:Cal Quantrel:C|pit:John Axfurd:C|pit:Nick Pivettah:C|pit:Rich Hardin:U|pit:Paul Quantril:C|bat:Kenji Jojima:C|bat:Tadahito Iguchy:C|bat:Akinori Iwamora:C|bat:Kazuo Matsuey:C|bat:Kosuke Fukudomi:C|bat:Hideki Matsuy:R|bat:So Taguchy:C|bat:Munetaka Murakame:U|pit:Hideo Nomoh:R|pit:Koji Uehera:U|pit:Shota Imanoga:U|pit:Daisuke Matsuzawa:U|pit:Roki Sasakki:R|bat:Scott Hattenberg:C|bat:Mark Elliss:C|bat:Terrence Longg:C|bat:Chris Singletin:C|bat:Jermaine Dey:U|bat:David Justis:U|bat:Ray Durhamm:C|bat:Jeremy Giambee:C|pit:Chad Bradferd:C|pit:Mark Mulderr:U|pit:Mike Magnant:C|pit:Jim Mecirr:C|pit:Ted Lilley:C|pit:Cory Lidel:C|bat:Jason Varitech:U|bat:Kevin Millarr:C|bat:Mark Bellhorne:C|bat:Bill Muller:C|bat:Orlando Cabrero:U|bat:Johnny Daemon:U|bat:Trot Nixxon:C|bat:Dave Robertz:C|bat:Doug Mientkewicz:C|bat:Pokey Reece:C|pit:Keith Foulk:U|pit:Mike Timlinn:C|pit:Derek Loew:U|pit:Alan Embrey:C|bat:Biz Mackie:U|bat:Buck Leonardo:R|bat:Newt Allan:U|bat:Judy Johnsen:R|bat:Willie Welles:R|bat:Turkey Stearns:R|bat:Cool Papa Belle:R|bat:Martin Dihego:R|bat:Mule Suttle:U|bat:Pop Loyd:R|bat:Ray Dandrige:R|bat:Monte Irvine:R|pit:Bullet Rogann:R|pit:Hilton Smyth:U|pit:Ray Browne:U|pit:Smokey Joe Willams:R|pit:Leon Daye:U|bat:Harrison Baider:U|bat:Zack Geloff:U|bat:Gabe Kaplar:C|bat:Joc Pedersen:U|bat:Rowdy Tellas:C|bat:Kevin Youkilus:R|bat:Hunter Bishopp:C|bat:Alex Dickersen:C|bat:Sam Fould:C|bat:Dalton Guthry:C|bat:Ryan Lavarnwey:C|bat:Mike Liebertal:U|bat:Matt Mervys:C|bat:Al Rosenn:R|bat:Garrett Stubbz:C|pit:Jake Fishmann:C|pit:Max Freid:R|pit:Dean Kremmer:U|pit:Rob Kaminski:C|pit:Jared Schuster:C|pit:Jacob Steinmitz:C|pit:Rob Stocke:C|pit:Steve Stoan:U';
SEED_PLAYERS.split('|').forEach(r => { const [k, name, tier] = r.split(':'); if (!WHO[name]) { DB[k][tier].push(name); WHO[name] = { kind: k, tier }; } });
/* More players, each tagged with the franchise he played for. Format per line: TEAM|kind|tier|Name,Name,... */
const EXTRA = `
NYY|bat|R|Tony Lazzari,Earle Combes
NYY|bat|U|Bob Meusell
NYY|bat|C|Pat Collinz,Joe Dugann,Mark Koenigg,Ben Paschall,Benny Bengo,Mike Gazela,Cedric Durrst
NYY|pit|R|Waite Hoit,Herb Pennok
NYY|pit|U|Urban Shoker,Wilcy Moor
NYY|pit|C|Dutch Reuther,George Pipgrass,Myles Tomas
CIN|bat|C|Dan Driesen,Doug Flinn,Merv Rettenmond
CIN|pit|U|Don Gulett,Rawly Eastwik,Gary Nolen
CIN|pit|C|Pedro Borbonn,Jack Billingam,Fred Normann,Pat Zachary
NYM|bat|C|Choo Choo Colman,Marv Thronebury,Charlie Neale,Felix Mantila,Elio Chacone,Jim Hickmann,Don Zimmerr,Hobie Landreth,Rod Kanel
NYM|bat|U|Frank Tomas
NYM|pit|U|Roger Craigg
NYM|pit|C|Al Jacksen,Craig Andersen,Jay Hooke,Bob Millar
CHC|bat|U|Willson Contreraz
CHC|bat|C|Addison Russel,David Rosse,Miguel Monterro
CHC|pit|C|John Lackie,Hector Rondan,Mike Montgomerie
XXX|bat|R|Dottie Kamenshik,Sophie Kuris,Betty Fosse,Joanne Weavor
XXX|bat|U|Pepper Pair,Dottie Schroder,Doris Samms
XXX|pit|R|Jean Fautt
XXX|pit|U|Connie Wisnewski,Jackie Mitchel,Lois Florrich
XXX|pit|C|Maybelle Blaire,Mary Pratte,Ila Bordars,Kelsie Whitmor
ATL|bat|C|Tommie Aron
NYY|bat|C|Aaron Boon
SF|bat|U|Felipe Alu,Matty Alu
SF|bat|C|Jesus Alu
HOU|pit|U|Joe Neikro
CLE|pit|U|Jim Perri
BOS|bat|U|Dom DiMadgio
PIT|bat|C|Vince DiMadgio
BAL|bat|C|Billy Ripkin
LAA|bat|C|Jose Molino
STL|pit|U|Paul Deen
TB|bat|C|B.J. Uptonn
NYY|bat|C|Bucky Dente,Chris Chamblis,Mickey Rivvers,Tony Kubeck,Bobby Richardsen,Lou Pinella
NYY|bat|U|Graig Nettels,Elston Howerd,Willie Randolf
NYY|bat|R|Thurman Munsen,Roger Marris
NYY|pit|U|David Coan,Sparky Lyl
NYY|pit|C|Clay Holms
BOS|bat|C|Mike Greenwel,Ellis Burke,Bill Bucknerr,Rick Burlesen
BOS|bat|U|Dwight Evens,Fred Lynne
BOS|bat|R|Nomar Garciaparrah
BOS|pit|R|Luis Tiantt
BOS|pit|U|Tom Gordan
BOS|pit|C|Joe Kelley
BAL|bat|C|Jordan Westberg,Rick Dempsy,Mark Bellanger,Al Bumbrey
BAL|bat|U|Anthony Santandar
BAL|pit|U|Felix Bautisto
BAL|pit|C|Mike Bodicker
TB|bat|C|Josh Lowee,Rocco Baldeli
TB|bat|U|Junior Camino
TB|pit|U|Shane McClanahen
TB|pit|C|Pete Fairbank
TOR|bat|C|Pat Bordars,Lloyd Mosby
TOR|bat|U|Devon Whitte,John Olerude
TOR|pit|U|Tom Henkey
TOR|pit|C|Jose Berrioz,Duane Warde
CWS|bat|C|Ozzie Guilen,Chet Lemmon,Joe Creed,A.J. Pierzinski
CWS|bat|U|Harold Baynes,Robin Venturra
CWS|pit|R|Garrett Crochett
CWS|pit|C|Wilbur Woode
CLE|bat|C|Carlos Baerg,Travis Hafnerr
CLE|bat|U|Rocky Colavitto,Grady Sizemor
CLE|pit|R|Bob Lemmon
CLE|pit|U|Tanner Bibbee,Sam McDowall
CLE|pit|C|Charles Nagi
DET|bat|C|Colt Keyth,Travis Frymann
DET|bat|U|Norm Kash,Bill Freehen,Willie Hortan
DET|pit|R|Hal Newhowser
DET|pit|U|Mickey Lolitch
KC|bat|C|Amos Otiss,Mike Sweenie,Mike Moustakis
KC|pit|U|Cole Raggans
KC|pit|C|Seth Lugoh,Paul Splitorff
MIN|bat|C|Gary Gaeti,Dan Gladdon,Shane Mackk
MIN|bat|U|Chuck Knoblock,Royce Luis
MIN|pit|U|Joe Ryann,Frank Viollah,Rick Aguilerra
MIN|pit|C|Bailey Obber
HOU|bat|C|Jim Wynne,Bob Watsen,Brad Ausmuss,Jake Myers
HOU|bat|U|Cesar Cedenio
HOU|pit|R|J.R. Richerd
HOU|pit|C|Hunter Browne,Ryan Pressley
LAA|bat|C|Brian Downings,Wally Joiner,Zach Netto,Logan O'Hopp
LAA|bat|U|Bobby Gritch,Don Bayler
LAA|pit|U|Mark Langstun,Frank Tananah
ATH|bat|C|Lawrence Butlerr,Brent Rookerr,Joe Rudy,Carney Lansferd,Dave Hendersen
ATH|bat|U|Bert Campanaris,Sal Bandoh
ATH|pit|U|Mason Millar,Vida Bleu,Bob Welsh
SEA|bat|C|Alvin Davies,Dan Willson,J.P. Crawfurd
SEA|bat|U|Mike Camron
SEA|pit|U|George Kirbee
SEA|pit|C|Bryce Millar
TEX|bat|C|Josh Junge,Rusty Greere,Ruben Sierrah,Pete Incavigla
TEX|bat|U|Evan Cartter
TEX|pit|C|Jeff Russel
ATL|bat|C|Ron Gantt,Terry Pendelton,Javy Lopes,Rafael Furkal,Mark Lemkey
ATL|bat|U|Michael Harriss II
ATL|pit|C|Mark Wohlerz,Steve Averee,A.J. Mintor
MIA|bat|C|Jeff Conyne,Cliff Floyde
MIA|pit|C|A.J. Burnet,Jesus Luzzardo
NYM|bat|C|Lenny Dykstrah,Bud Harrelsen,Ed Kranpool
NYM|bat|U|Rusty Staube
NYM|pit|U|Ron Darlin,Tug McGrawe,John Francko,Al Lieter
NYM|pit|C|Sid Fernandes
PHI|bat|C|Bryson Stot,Alec Bohme,Larry Bowah,Darren Daulten,John Krukk
PHI|bat|U|Greg Luzinsky,Garry Maddix
PHI|pit|C|Mitch Williems,Ranger Suares
WSH|bat|C|Jose Vidrow,Tim Wallack
WSH|bat|U|C.J. Abramz,James Woode
WSH|pit|U|Steve Rodgers
WSH|pit|C|Jeff Reardan,MacKenzie Goar
CHC|bat|C|Shawon Dunstan,Keith Morland,Jody Davys
CHC|pit|U|Rick Sutcliff,Justin Steel
CIN|bat|C|Spencer Steere,T.J. Friedel,Matt McLaine,Cesar Geronimoh
CIN|bat|U|Ken Griffly Sr.
CIN|pit|U|Tom Browing
CIN|pit|C|Nick Lodollo,Andrew Abbot,Rob Dibbel
MIL|bat|C|Gorman Tomas,Jim Gantnerr,Ben Ogilvie
MIL|bat|U|Ted Simmonz
MIL|pit|U|Freddy Peraltta,Brandon Woodrough
PIT|bat|C|Jason Kendal,Jay Bel
PIT|bat|U|Oneil Cruise,Bill Madlok,Al Olivier,Bobby Bonila
PIT|pit|U|John Candelarria
PIT|pit|C|Mitch Kellar,Jared Joanz,Steve Blas
STL|bat|C|Tommy Hurr,Edgar Renterria
STL|bat|U|Ken Boyerr,Curt Floode,Vince Colemen
STL|pit|U|Joaquin Andujarr
STL|pit|C|Bob Forsh
ARI|bat|C|Gabriel Morenno,Lourdes Gurrel,Geraldo Perdommo,Tony Wommack
ARI|pit|C|Brandon Pfaad,Merrill Kelley
COL|bat|C|Nolan Joans,Ezequiel Tovarr,Brenton Doil,Ryan McMahan
COL|pit|C|Pedro Astasio,Jason Jenings
LAD|bat|C|Ron Ceyy,Davey Lopess,Steve Saxx,Bill Russel,Mike Sciossia,Tommy Davys
LAD|bat|U|Pedro Guerrera,Maury Willz
LAD|bat|R|Gil Hodgez
LAD|pit|U|Ramon Martinex
LAD|pit|C|Ismael Valdes,Ralph Brancah
SD|bat|C|Garry Templetin,Wil Meyers
SD|bat|U|Jackson Merril,Benito Santiagoh
SD|pit|U|Robert Suares
SD|pit|C|Andy Benez,Heath Belll
SF|bat|C|Kevin Mitchel,Jack Clarke,Rich Aurillia,J.T. Sno,Bobby Thompsen
SF|pit|C|Rod Becke
NYY|pit|R|Grover Alexandar
BOS|bat|L|Tris Speakerr
CWS|bat|R|Eddie Collinz,Shoeless Joe Jacksen
CLE|bat|R|Nap Lajoy,Lou Boudro
DET|bat|R|Harry Heilman
ATH|bat|R|Al Simmonz
ATH|pit|R|Eddie Plankk,Rube Waddel
WSH|bat|R|Goose Gosling,Joe Cronen
PHI|bat|R|Chuck Kline,Dick Allenn
CHC|bat|R|Hack Willson
CHC|pit|R|Three Finger Browne
PIT|bat|R|Arky Vaughn
SF|pit|R|Carl Hubbel
CLE|pit|R|Early Wynne
CIN|pit|R|Kid Nickols
STL|bat|U|Enos Slauter
KC|bat|R|Willard Browne
KC|bat|U|Buck O'Neel,Ted Stronge,Toni Stonne,Dobie Moor,Bonnie Serell
KC|bat|C|Frank Dunkan
KC|pit|R|Jose Mendes
KC|pit|U|Connie Jonson,Chet Brewster
PIT|bat|R|Jud Willson
PIT|bat|U|Sam Bankhed,Jimmie Crutchfeld,Vic Harriss
CWS|bat|R|Pete Hil,Cristobal Torrente
CWS|bat|U|Jelly Gardener
CWS|pit|R|Rube Fostre,Bill Forster
BAL|bat|U|Henry Kimbroe,Lennie Pearsen,Bill Wrighte
BAL|pit|U|Bill Bird
PHI|bat|R|Louis Santopp
PHI|bat|U|Oliver Marcel,Dick Lundee,Gene Bensen
PHI|pit|U|Nip Winterz
NYY|bat|U|Spottswood Pole
NYY|pit|R|Cannonball Redd
NYM|bat|U|Sol Whyte,Frank Grantt,John Beckwyth
NYM|pit|U|Max Mannings
LAD|pit|R|Don Newcomb
LAD|pit|U|Dan Bankhed
CLE|bat|U|Sam Jethro,Quincy Troope
SF|bat|U|Artie Willson,Hank Thomsen
DET|pit|R|Double Duty Radcliff
MIA|bat|U|Connie Morgann
MIA|pit|U|Peanut Johnsonn
STL|bat|U|Chino Smyth
`;
/* Negro Leagues names already in the game, now tagged to their cities too */
const NLB_TAGS = 'KC:Newt Allan,Bullet Rogann,Hilton Smyth|PIT:Josh Gibsun,Buck Leonardo,Smokey Joe Willams,Ray Browne,Satchel Paage,Oscar Charlstone,Judy Johnsen,Cool Papa Belle|DET:Turkey Stearns|STL:Willie Welles,Mule Suttle|BAL:Biz Mackie|NYM:Leon Daye,Ray Dandrige,Pop Loyd|SF:Monte Irvine|CLE:Larry Dobie|CHC:Martin Dihego';
EXTRA.trim().split('\n').forEach(line => {
  const [team, k, tier, names] = line.split('|');
  names.split(',').forEach(raw => {
    const name = raw.trim(); if (!name) return;
    if (!WHO[name]) { DB[k][tier].push(name); WHO[name] = { kind: k, tier }; }
    if (FR[team] && !FR[team][k].some(x => x.name === name)) FR[team][k].push({ name, tier: WHO[name].tier });
  });
});
NLB_TAGS.split('|').forEach(g => { const [team, names] = g.split(':'); names.split(',').forEach(name => { const w = WHO[name]; if (w && FR[team] && !FR[team][w.kind].some(x => x.name === name)) FR[team][w.kind].push({ name, tier: w.tier }); }); });

const COMMON_TAGS = `CHC:Jason Heywood,Ryan Theriott,Kosuke Fukudomi,Rich Hil,Jeff Samardzija,Kyle Farnsworthe,Willson Contreras,David Dahle,Starlin Castroh,Ian Happe
KC:Andrew Benintendy,Whit Merrifeld,Alcides Escobedo,Jarrod Dyson,Kelvin Herrera,Jeremy Guthrey,Luke Hochevar
STL:Nolan Gormen,Skip Schumacker,David Eckstien,Ryan Ludwig,Jon Jaye,Tommy Phamm,Jeff Suppen,Kyle Lohsey,Jason Marquiz,So Taguchy,Placido Polanka
BOS:Brock Holte,Coco Crispe,Mike Lowel,Kevin Millarr,Mark Bellhorne,Bill Muller,Trot Nixxon,Dave Robertz,Doug Mientkewicz,Pokey Reece,Gabe Kaplar,Jackie Bradly Jr.,Clay Bucholtz,Mike Timlinn,Alan Embrey,Ryan Lavarnwey,Christian Vazquez,Kevin Youkilus,Bronson Arroya
SF:Mark DeRosy,Gregor Blanko,Angel Pagann,Hunter Pense,Javier Lopezz,Santiago Casillo,Sergio Romoh,Jeremy Affelt,Ryan Vogelsong,Ryan Theriot,Aaron Rowand,Joe Panik,Brandon Belte,Pablo Sandovall,Kevin Mitchel
MIN:Nick Punta,Tsuyoshi Nishioka,Tony Batista,Matt Garzaa,Kurt Suzukee,Brian Dozier,Eddie Rosario,Jason Kubel
SEA:Willie Bloomquest,Raul Ibanes,Jose Lopez,Mike Leakee,Kenji Jojima,Dee Gordon,Mitch Haniger,Jesus Montero
ATL:Jeff Franceur,Gerald Lared,Ender Inciarty,Nick Markakiss,Martin Prado,Brian McCann,Dansby Swansen
NYM:Endy Chavaz,Kazuo Matsuey,Daniel Murphee,Juan Lagarez,Lucas Dudah,Ike Davish,Wilmer Flores,Jeff Mathiss,R.A. Dickie,Jon Niese,Mike Pelfree,Dillon Gee
TOR:Reed Johnsen,Eric Hinskey,Aaron Hilll,Yunel Escobarr,Kevin Pillarr,Danny Janson,Ricky Romeroh,Marco Estrada,J.A. Hapt,Brett Lawry,Matt Stairz,Russell Martinn
LAD:Bengie Molino,Andre Etheir,Juan Pierree,Matt Kemps,Chris Taylor,Rich Hil,Brandon McCarthey,Joe Blanten
CWS:Scott Podsednick,Tadahito Iguchy,Juan Uribe,A.J. Pierzinski,Adam LaRocha,Gordon Beckham,Avisail Garciaa,Tyler Flowerz,Gavin Floyd,Jose Contreras,John Danks,Bobby Jenks,Matt Thornton,Mark DeRosy
OAK:Ryan Ludwick
ATH:Coco Crispe,Josh Reddick,Jed Lowery,Stephen Drewe,Mark Canhaa,Stephen Piscottie,Ramon Laurano,Chris Singletin,Ray Durhamm,Jeremy Giambee,Scott Hattenberg,Mark Elliss,Terrence Longg,Chad Bradferd,Mike Magnant,Jim Mecirr,Ted Lilley,Cory Lidel,Dan Haran,Joe Blanten,Brett Andersen,Sean Doolittle
COL:Clint Barmez,Chris Iannetty,Ian Desmund,Jamey Carrel,Jhoulys Chacinn,Jeff Franciss,Jason Marquiz,Tony Woltars,Jorge De La Rosaa
MIA:Gaby Sanchezz,Logan Morrisen,J.T. Realmutto,Josh Willinghem,Ricky Nolascu,Wandy Rodriguas,Jose Fernandex,A.J. Burnet,Edinson Volquiz
CLE:Asdrubal Cabreja,Jhonny Peraltta,Michael Brantley,Lonnie Chisenhall,Yan Gomas,Roberto Perez,Ubaldo Jiminez,Corey Kluver,Josh Tomlinn,Bryan Shaw,Cody Allen,Jake Westbroke,Fausto Carmona,Brad Ziegler
DET:Ramon Santiagoh,Brennan Boesh,Ryan Raburne,Austin Jackzon,Delmon Younge,Jhonny Peraltta,Omar Infanto,Alex Avila,James McCann,Rick Porcello,Armando Galarraga,Joaquin Benoit,Phil Coke,Max Scherzar,Anibal Sanchez
LAA:Erick Aybarr,Chone Figgens,Howie Kendrik,Jered Weavor,Ervin Santano,Joe Saunderz,Kole Calhoun,Peter Bourjoss,Jeff Mathiss,Scot Shields,Brendan Donnelly,Garrett Richards
TEX:Elvis Andruz,Mitch Morland,David Murphy,Leonys Martine,Robinson Chirinoz,Derek Holland,Matt Harrison,Colby Lewis,Scott Feldmen,Joe Nathon,Neftali Feliz,C.J. Wilson,Darren Oliverr,Tanner Roarke
PIT:Jose Tabata,Pedro Alvarex,Neil Walk,Garrett Jons,Jordy Mercer,Russell Martinn,Josh Harrison,Starling Marte,Gregory Polanco,Francisco Liriano,Charlie Morton,A.J. Burnet,Paul Maholme,Mark Melancon,Tony Watsen,Jason Grilli,Ryan Doumitt
MIL:J.J. Hardee,Rickie Weeks,Corey Hart,Nyjer Morgan,Carlos Gomez,Jonathan Lucroi,Martin Maldanado,Scooter Gennett,Hernan Perez,Jean Segurra,Chris Davies,Yovani Gallardoh,Dave Bush,Chris Narveson,Jimmy Nelson,Brandon Kintzlar,LaTroy Hawkinz,Jeremy Jeffress
SD:Will Venable,Chase Headley,Everth Cabrera,Yonder Alonsa,Cameron Maybyn,Jedd Gyorko,Austin Hedgez,Tyson Ross,Andrew Cashner,Luke Gregerson,Joaquin Benoit,Jake Peevy,Brandon Morrow
ARI:Mark Reynoldz,Stephen Drewe,Gerardo Parro,Miguel Montero,Chris Young,Justin Uptonn,Ender Inciarty,Wade Mileyy,Ian Kennedy,Daniel Hudson,Brad Zieglar,J.J. Putz,David Peralta,Brandon Webbe
HOU:Michael Bourne,Hunter Pense,Jason Castrow,Robbie Grossman,Dexter Fowlar,Jake Marisnick,Jose Lobatan,Wandy Rodriguas,Bud Norriss,Lucas Harrell,Brett Myerz,Brad Lidgge,Collin McHugh
BAL:Adam Jonas,Nick Markakiss,Brian Roberts,Matt Wieters,Chris Davies,J.J. Hardee,Mark Reynoldz,Nolan Reimold,Steve Pearce,Chris Tillmann,Jeremy Guthrey,Brian Matusz,Darren O'Day,Zach Britten,Brad Bergesen,Dylan Bundee,Jake Arieta
TB:Carlos Penya,B.J. Upton,Ben Zobrest,Kevin Kiermair,Sean Rodriguez,Matt Joyce,Desmond Jennings,Logan Forsythe,Steven Souza,Jason Bartlett,Dioner Navarro,Jeremy Hellicksen,Matt Garzaa,Wade Davus,Andy Sonnanstine,J.P. Howell,Grant Balfour,Fernando Rodnee,Kevin Cash
NYY:Brett Gardner,Nick Swisher,Melky Cabrerra,Francisco Cervelli,Austin Romine,Eduardo Nunez,Ivan Novah,Phil Hughes,Joba Chamberlain,David Robertson,Adam Warren,Dellin Betancez,Chien-Ming Wang,Jake Westbroke
PHI:Shane Victorino,Jayson Werthe,Ben Revear,Carlos Ruiz,Pedro Feliz,Freddy Galvis,Cesar Hernandez,Domonic Brown,Kyle Kendrick,Joe Blanton,Jamie Moyar,Brett Myerz,Ryan Madsen,J.C. Romero,Chad Durbin
WSH:Denard Spann,Wilson Ramos,Danny Espinosa,Michael Morse,Adam LaRocha,Jayson Werthe,Roger Bernadina,Livan Hernan,John Lannan,Jordan Zimmermann,Tanner Roarke,Tyler Clippard,Drew Storen,Craig Stammen,Matt Capps
CIN:Brandon Phillips,Drew Stubbs,Ryan Hanigan,Devin Mesoraco,Zack Cozart,Billy Hamelton,Todd Frazier,Jay Bruse,Bronson Arroya,Homer Baily,Johnny Cueto,Mike Leakee,Edinson Volquiz,Sean Marshall,Jonathan Broxton
`;
COMMON_TAGS.trim().split('\n').forEach(line => { const [team, names] = line.split(':'); if (!FR[team]) return; names.split(',').forEach(n => { const w = WHO[n.trim()]; if (w && !w.flix && !FR[team][w.kind].some(x => x.name === n.trim())) FR[team][w.kind].push({ name: n.trim(), tier: w.tier }); }); });
/* Movie characters: locked until a player enters the code 'flix', then they join every pool */
const FLIX = 'bat:L:Roy Hobbz|bat:U:Crash Davys|bat:R:Dottie Hinsen|bat:U:Kelly Leek|bat:C:Roger Dornn|bat:R:Leon Cartter|bat:U:Pedro Cerranno|bat:U:Willie Mays Hays|bat:U:Jimmy Duggan|pit:R:Billy Chappel|pit:R:Nuke LaLoosch|pit:R:Wild Thing Vaughnn|bat:R:Benny the Jet|bat:U:Jake Tayler|bat:C:Ham Portter|bat:C:Moonlight Grahamm|pit:U:Henry Rowengardner|pit:U:Amanda Wurlitzer|pit:R:Steve Nebraskah|pit:R:Bingo Longg';
const FLIX_LIST = FLIX.split('|').map(r => { const [k, tier, name] = r.split(':'); if (!WHO[name]) WHO[name] = { kind: k, tier, flix: true }; return name; });
let flixOn = false;
function unlockFlix() {
  if (flixOn) return; flixOn = true;
  FLIX_LIST.forEach(n => { const w = WHO[n]; if (!DB[w.kind][w.tier].includes(n)) DB[w.kind][w.tier].push(n); });
}
const TIERS = {
  C: { name: 'COMMON',    short: 'C', color: '#b8c7d4', boost: 0,  trait: 0.12 },
  U: { name: 'UNCOMMON',  short: 'U', color: '#a7f070', boost: 5,  trait: 0.35 },
  R: { name: 'RARE',      short: 'R', color: '#41a6f6', boost: 10, trait: 0.7 },
  L: { name: 'LEGENDARY', short: 'L', color: '#ffcd75', boost: 17, trait: 1 },
};
const api = { DB, TIERS, FR, WHO, FLIX_LIST, unlockFlix };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PT_PLAYERS = api;
})(typeof window !== 'undefined' ? window : globalThis);
