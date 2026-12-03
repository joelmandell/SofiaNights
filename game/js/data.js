'use strict';
/* ============================================================
   SofiaNights · content database
   Every building, landmark, district and quest of Sofia.
   ============================================================ */

const CATS = [
  { id: 'home', name: 'cat_home', icon: 'home' },
  { id: 'prod', name: 'cat_prod', icon: 'factory' },
  { id: 'service', name: 'cat_service', icon: 'service' },
  { id: 'park', name: 'cat_park', icon: 'park' },
  { id: 'road', name: 'cat_road', icon: 'road' },
  { id: 'landmark', name: 'cat_landmark', icon: 'landmark' },
  { id: 'deco', name: 'cat_deco', icon: 'deco' }
];

/* shorthand for bilingual strings */
const bi = (en, bg) => ({ en, bg });

const BUILDINGS = {};
function def(id, o) { BUILDINGS[id] = Object.assign({ id, cat: 'home', size: [1, 1], level: 1, cost: { coins: 100, mats: 0 }, buildTime: 20, xp: 6 }, o); }

/* ---------------- HOMES ---------------- */
def('oldhouse', {
  name: bi('Old Sofia House', 'Стара софийска къща'), cat: 'home', art: 'oldhouse', size: [1, 1], level: 1,
  cost: { coins: 260, mats: 15 }, buildTime: 18, pop: 10, tax: { amount: 14, time: 40 }, happy: 1, xp: 8,
  desc: bi('Cream walls, terracotta roof, a vine over the door. The soul of the old city.', 'Кремави стени, керемиден покрив и лоза над вратата. Душата на стария град.')
});
def('townhouse', {
  name: bi('Town House', 'Градска къща'), cat: 'home', art: 'townhouse', size: [1, 1], level: 2,
  cost: { coins: 720, mats: 45 }, buildTime: 40, pop: 24, tax: { amount: 32, time: 45 }, happy: 1, xp: 14,
  desc: bi('Neoclassical facade with tall windows, the kind that lines the streets around the Largo.', 'Неокласическа фасада с високи прозорци — такива красят улиците около Ларгото.')
});
def('panel', {
  name: bi('Panel Block', 'Панелка'), cat: 'home', art: 'panel', size: [2, 2], level: 3,
  cost: { coins: 1700, mats: 110 }, buildTime: 85, pop: 68, tax: { amount: 82, time: 50 }, happy: 0, xp: 26,
  desc: bi('The concrete icon of Mladost and Lyulin. Ugly to some, home to thousands.', 'Бетонната икона на Младост и Люлин. За някои грозна, за хиляди — дом.')
});
def('villa', {
  name: bi('Lozenets Villa', 'Вила в Лозенец'), cat: 'home', art: 'villa', size: [2, 1], level: 5,
  cost: { coins: 3400, mats: 190 }, buildTime: 120, pop: 52, tax: { amount: 128, time: 55 }, happy: 4, xp: 40,
  desc: bi('Quiet garden, tall hedges, a view to Vitosha. Lozenets at its best.', 'Тиха градина, високи храсти и гледка към Витоша. Лозенец в най-добрия си вид.')
});
def('modern', {
  name: bi('Modern Coop', 'Модерна кооперация'), cat: 'home', art: 'modern', size: [2, 2], level: 7,
  cost: { coins: 7600, mats: 420 }, buildTime: 180, pop: 160, tax: { amount: 268, time: 60 }, happy: 3, xp: 70,
  desc: bi('Glass balconies, rooftop gardens and a coffee machine in every lobby.', 'Стъклени балкони, градини на покрива и кафе машина във всяко фоайе.')
});
def('tower', {
  name: bi('Residential Tower', 'Жилищна кула'), cat: 'home', art: 'tower', size: [2, 2], level: 9,
  cost: { coins: 16500, mats: 900 }, buildTime: 240, pop: 340, tax: { amount: 580, time: 70 }, happy: 2, xp: 120,
  desc: bi('Twenty floors over the boulevard, lights on until late. Sofia is a city of towers now.', 'Двадесет етажа над булеварда, светлини до късно. София вече е град на кули.')
});
def('dorm', {
  name: bi('Student Block', 'Студентски блок'), cat: 'home', art: 'dorm', size: [2, 1], level: 8,
  cost: { coins: 9600, mats: 520 }, buildTime: 200, pop: 220, tax: { amount: 330, time: 65 }, happy: 2, xp: 80,
  desc: bi('Studentski Grad: cheap rooms, loud music, endless potential.', 'Студентски град: евтини стаи, силна музика и безкраен потенциал.')
});

/* ---------------- PRODUCTION ---------------- */
def('sawmill', {
  name: bi('Sawmill', 'Дъскорезница'), cat: 'prod', art: 'sawmill', size: [2, 1], level: 2,
  cost: { coins: 430, mats: 20 }, buildTime: 30, prod: { res: 'mats', amount: 14, time: 30 }, xp: 12,
  desc: bi('Timber from the Vitosha foothills, sawn into beams for the growing city.', 'Дървесина от полите на Витоша, отсечена на греди за растящия град.')
});
def('quarry', {
  name: bi('Stone Quarry', 'Каменоломна'), cat: 'prod', art: 'quarry', size: [2, 2], level: 4,
  cost: { coins: 1300, mats: 70 }, buildTime: 65, prod: { res: 'mats', amount: 30, time: 45 }, xp: 24,
  desc: bi('Vitosha granite and the golden paving stones of Sofia start here.', 'Витошкият гранит и жълтите павета на София започват оттук.')
});
def('brick', {
  name: bi('Brickworks', 'Тухларна'), cat: 'prod', art: 'brick', size: [2, 2], level: 6,
  cost: { coins: 3800, mats: 210 }, buildTime: 120, prod: { res: 'mats', amount: 68, time: 60 }, xp: 44,
  desc: bi('Red bricks by the thousand, still the colour of old Sofia.', 'Червени тухли с хиляди — още цветът на стара София.')
});
def('bakery', {
  name: bi('Banitsa Bakery', 'Баничарница'), cat: 'prod', art: 'bakery', size: [1, 1], level: 1,
  cost: { coins: 320, mats: 10 }, buildTime: 22, prod: { res: 'food', amount: 22, time: 32 }, xp: 9,
  desc: bi('Warm banitsa with yogurt, baked before sunrise. The city runs on it.', 'Топла баница с айрян, изпечена преди изгрев. Градът работи с нея.')
});
def('farm', {
  name: bi('Market Garden', 'Зеленчукова градина'), cat: 'prod', art: 'farm', size: [2, 2], level: 3,
  cost: { coins: 980, mats: 55 }, buildTime: 50, prod: { res: 'food', amount: 38, time: 45 }, xp: 20,
  desc: bi('Tomatoes, peppers and cucumbers — the Sofia salad, grown inside the city.', 'Домати, чушки и краставици — софийската салата, отгледана в града.')
});
def('dairy', {
  name: bi('Dairy Farm', 'Кравеферма'), cat: 'prod', art: 'dairy', size: [2, 2], level: 5,
  cost: { coins: 2400, mats: 140 }, buildTime: 90, prod: { res: 'food', amount: 62, time: 55 }, xp: 36,
  desc: bi('Yogurt, sirene and kashkaval from the pastures beyond the ring road.', 'Кисело мляко, сирене и кашкавал от пасищата извън околовръстното.')
});
def('rosegarden', {
  name: bi('Rose Garden', 'Розова градина'), cat: 'prod', art: 'rosegarden', size: [2, 2], level: 3,
  cost: { coins: 1150, mats: 60 }, buildTime: 55, prod: { res: 'rose', amount: 6, time: 60 }, xp: 24,
  desc: bi('Damask roses, planted in rows. Sofia\'s rose oil is worth more than gold.', 'Дамаски рози в редици. Софийското розово масло е по-скъпо от злато.')
});
def('distillery', {
  name: bi('Rose Distillery', 'Розоварна'), cat: 'prod', art: 'distillery', size: [2, 1], level: 6,
  cost: { coins: 4400, mats: 250 }, buildTime: 150, prod: { res: 'rose', amount: 18, time: 90 }, xp: 52,
  desc: bi('Copper stills and steam. One kilo of oil takes four tonnes of petals.', 'Медни казани и пара. Един килограм масло иска четири тона листа.')
});
def('vineyard', {
  name: bi('Mavrud Vineyard', 'Лозя „Мавруд“'), cat: 'prod', art: 'vineyard', size: [2, 2], level: 4,
  cost: { coins: 1600, mats: 80 }, buildTime: 70, prod: { res: 'coins', amount: 76, time: 60 }, xp: 26,
  desc: bi('Deep red Mavrud grapes on the southern slopes. Sold by the crate at the market.', 'Тъмночервено маврудово грозде по южните склонове. Продава се с касетки на пазара.')
});
def('winery', {
  name: bi('Wine Cellar', 'Изба „Мавруд“'), cat: 'prod', art: 'winery', size: [2, 1], level: 6,
  cost: { coins: 3900, mats: 220 }, buildTime: 140, prod: { res: 'coins', amount: 200, time: 90 }, xp: 50,
  desc: bi('Oak barrels in a cool cellar. Sofia drinks its own wine again.', 'Дъбови бъчви в хладна изба. София отново пие своето вино.')
});
def('mineral', {
  name: bi('Mineral Water Plant', 'Бутилираща'), cat: 'prod', art: 'mineral', size: [2, 1], level: 5,
  cost: { coins: 2800, mats: 160 }, buildTime: 100, prod: { res: 'coins', amount: 128, time: 70 }, xp: 38,
  desc: bi('Warm springs rise under Sofia. Bottled, chilled, and shipped across the country.', 'Топли извори бликат под София. Бутилират се и тръгват из страната.')
});
def('rakia', {
  name: bi('Rakia Still', 'Казанджийница'), cat: 'prod', art: 'rakia', size: [1, 1], level: 4,
  cost: { coins: 1800, mats: 90 }, buildTime: 80, prod: { res: 'coins', amount: 95, time: 75 }, happy: 2, xp: 30,
  desc: bi('Grape rakia, distilled slowly. The neighbourhood will smell wonderful.', 'Гроздова ракия, дестилирана бавно. Кварталът ще ухае прекрасно.')
});
def('brewery', {
  name: bi('Craft Brewery', 'Малка пивоварна'), cat: 'prod', art: 'brewery', size: [2, 2], level: 7,
  cost: { coins: 5400, mats: 300 }, buildTime: 160, prod: { res: 'coins', amount: 270, time: 90 }, happy: 2, xp: 62,
  desc: bi('Hops, water from Vitosha, and a taproom full of students.', 'Хмел, вода от Витоша и кръчма, пълна със студенти.')
});
def('breadfactory', {
  name: bi('Bread Factory', 'Хлебозавод'), cat: 'prod', art: 'breadfactory', size: [2, 2], level: 8,
  cost: { coins: 8400, mats: 460 }, buildTime: 200, prod: { res: 'food', amount: 140, time: 70 }, xp: 78,
  desc: bi('Bread for a million breakfasts, from one long oven.', 'Хляб за милион закуски от една дълга пещ.')
});

/* ---------------- SERVICES ---------------- */
def('kiosk', {
  name: bi('Corner Kiosk', 'Будка'), cat: 'service', art: 'kiosk', size: [1, 1], level: 1,
  cost: { coins: 160, mats: 5 }, buildTime: 12, service: { type: 'food', radius: 2, value: 5 }, happy: 1, xp: 6,
  desc: bi('Newspapers, cigarettes, sunflower seeds and gossip. Open before you wake.', 'Вестници, семки и клюки. Отваря преди да се събудиш.')
});
def('grocery', {
  name: bi('Neighbourhood Shop', 'Магазин'), cat: 'service', art: 'grocery', size: [1, 1], level: 2,
  cost: { coins: 520, mats: 25 }, buildTime: 28, service: { type: 'food', radius: 3, value: 9 }, happy: 1, xp: 12,
  desc: bi('A small shop with everything, and a queue that knows your name.', 'Малък магазин с всичко и опашка, която ти знае името.')
});
def('cafe', {
  name: bi('Café', 'Кафене'), cat: 'service', art: 'cafe', size: [1, 1], level: 3,
  cost: { coins: 980, mats: 55 }, buildTime: 45, service: { type: 'culture', radius: 3, value: 9 }, happy: 3, xp: 20,
  desc: bi('Espresso, gossip and a chessboard by the window. Sofia\'s second office.', 'Еспресо, клюки и шах пред прозореца. Вторият офис на София.')
});
def('pharmacy', {
  name: bi('Pharmacy', 'Аптека'), cat: 'service', art: 'pharmacy', size: [1, 1], level: 3,
  cost: { coins: 920, mats: 50 }, buildTime: 45, service: { type: 'health', radius: 3, value: 9 }, xp: 19,
  desc: bi('Green cross glowing at night, open until late.', 'Зелен кръст свети нощем, отворено до късно.')
});
def('fountain', {
  name: bi('Mineral Fountain', 'Минерална чешма'), cat: 'service', art: 'mineralfountain', size: [1, 1], level: 2,
  cost: { coins: 620, mats: 30 }, buildTime: 30, service: { type: 'water', radius: 3, value: 11 }, happy: 2, xp: 14,
  desc: bi('Warm mineral water runs day and night. Bring your own bottle.', 'Топла минерална вода тече ден и нощ. Носи си бутилка.')
});
def('tramstop', {
  name: bi('Tram Stop', 'Трамвайна спирка'), cat: 'service', art: 'tramstop', size: [1, 1], level: 2,
  cost: { coins: 720, mats: 35 }, buildTime: 32, service: { type: 'transport', radius: 3, value: 10 }, happy: 1, xp: 15,
  desc: bi('The yellow tram rattles past every eight minutes. Some things never change.', 'Жълтият трамвай минава на всеки осем минути. Някои неща не се менят.')
});
def('school', {
  name: bi('School', 'Училище'), cat: 'service', art: 'school', size: [2, 2], level: 4,
  cost: { coins: 2100, mats: 120 }, buildTime: 85, service: { type: 'culture', radius: 4, value: 13 }, happy: 2, xp: 30,
  desc: bi('Chalk, bells and a courtyard full of noise at ten past eight.', 'Тебешир, звънци и двор, пълен с шум в осем и десет.')
});
def('library', {
  name: bi('Chitalishte', 'Читалище'), cat: 'service', art: 'library', size: [2, 1], level: 5,
  cost: { coins: 2500, mats: 130 }, buildTime: 90, service: { type: 'culture', radius: 4, value: 14 }, happy: 3, xp: 34,
  desc: bi('Books, theatre clubs and amateur choirs — a Bulgarian institution since 1856.', 'Книги, театрални клубове и хорове — българска институция от 1856 г.')
});
def('clinic', {
  name: bi('Clinic', 'Поликлиника'), cat: 'service', art: 'clinic', size: [2, 1], level: 5,
  cost: { coins: 3100, mats: 170 }, buildTime: 105, service: { type: 'health', radius: 4, value: 15 }, happy: 2, xp: 38,
  desc: bi('Family doctors, a lab and a very long corridor.', 'Лични лекари, лаборатория и много дълъг коридор.')
});
def('metro', {
  name: bi('Metro Station', 'Метростанция'), cat: 'service', art: 'metro', size: [1, 1], level: 5,
  cost: { coins: 3600, mats: 200 }, buildTime: 110, service: { type: 'transport', radius: 5, value: 18 }, happy: 2, xp: 42,
  desc: bi('Three lines under the city, and a fourth on the way. Always on the way.', 'Три линии под града и четвърта — винаги в строеж.')
});
def('watertower', {
  name: bi('Water Tower', 'Водна кула'), cat: 'service', art: 'watertower', size: [1, 1], level: 6,
  cost: { coins: 3900, mats: 220 }, buildTime: 120, service: { type: 'water', radius: 5, value: 17 }, xp: 44,
  desc: bi('A concrete mushroom over the rooftops, keeping the pressure steady.', 'Бетонна гъба над покривите, която държи налягането.')
});
def('firestation', {
  name: bi('Fire Station', 'Пожарна'), cat: 'service', art: 'firestation', size: [2, 1], level: 6,
  cost: { coins: 3700, mats: 210 }, buildTime: 115, service: { type: 'safety', radius: 4, value: 13 }, happy: 1, xp: 42,
  desc: bi('Red doors, polished engines, and a dalmatian who sleeps on the roof.', 'Червени врати, лъскави коли и далматинец, който спи на покрива.')
});
def('police', {
  name: bi('Police Station', 'Районно управление'), cat: 'service', art: 'police', size: [2, 1], level: 7,
  cost: { coins: 4400, mats: 250 }, buildTime: 125, service: { type: 'safety', radius: 4, value: 15 }, xp: 48,
  desc: bi('Blue lights on a quiet street. The cats are not impressed.', 'Сини лампи на тиха улица. Котките не са впечатлени.')
});
def('theater', {
  name: bi('Theatre', 'Театър'), cat: 'service', art: 'theater', size: [2, 2], level: 7,
  cost: { coins: 6200, mats: 340 }, buildTime: 170, service: { type: 'culture', radius: 5, value: 19 }, happy: 4, xp: 66,
  desc: bi('Red velvet, a heavy curtain, and a full house on a Tuesday.', 'Червено кадифе, тежка завеса и пълна зала във вторник.')
});
def('hospital', {
  name: bi('Hospital', 'Болница'), cat: 'service', art: 'hospital', size: [2, 2], level: 8,
  cost: { coins: 11200, mats: 620 }, buildTime: 220, service: { type: 'health', radius: 6, value: 23 }, happy: 3, xp: 95,
  desc: bi('The big white block with a helicopter pad. Saving the city, one shift at a time.', 'Големият бял блок с площадка за хеликоптер. Спасява града, смяна след смяна.')
});
def('stadium', {
  name: bi('Stadium', 'Стадион'), cat: 'service', art: 'stadium', size: [3, 3], level: 9,
  cost: { coins: 19000, mats: 1100 }, buildTime: 280, service: { type: 'culture', radius: 6, value: 21 }, happy: 5, xp: 130,
  desc: bi('Floodlights, scarves, and the roar heard three neighbourhoods away.', 'Прожектори, шалове и рев, чут три квартала по-далеч.')
});

/* ---------------- GREENERY ---------------- */
def('garden', {
  name: bi('Neighbourhood Garden', 'Градинка'), cat: 'park', art: 'garden', size: [1, 1], level: 1,
  cost: { coins: 210, mats: 8 }, buildTime: 14, happy: 3, xp: 7,
  desc: bi('A bench, two lindens and a sandbox. Enough to make a street feel like home.', 'Пейка, две липи и пясъчник. Достатъчно, за да заприлича улицата на дом.')
});
def('playground', {
  name: bi('Playground', 'Детска площадка'), cat: 'park', art: 'playground', size: [1, 1], level: 2,
  cost: { coins: 680, mats: 35 }, buildTime: 35, happy: 5, xp: 15,
  desc: bi('Swings, a slide and the sound of happy screaming.', 'Люлки, пързалка и звук от щастливи викове.')
});
def('park', {
  name: bi('City Park', 'Парк'), cat: 'park', art: 'park', size: [2, 2], level: 3,
  cost: { coins: 1250, mats: 70 }, buildTime: 60, happy: 7, xp: 24,
  desc: bi('Chestnuts, gravel paths and old men playing backgammon.', 'Кестени, алеи от чакъл и старци, играещи табла.')
});
def('square', {
  name: bi('Plaza', 'Площад'), cat: 'park', art: 'square', size: [2, 2], level: 4,
  cost: { coins: 1900, mats: 110 }, buildTime: 80, happy: 6, xp: 30,
  desc: bi('Yellow paving stones, a fountain, and pigeons with strong opinions.', 'Жълти павета, фонтан и гълъби с твърдо мнение.')
});
def('pond', {
  name: bi('Pond', 'Езерце'), cat: 'park', art: 'pond', size: [2, 2], level: 5,
  cost: { coins: 2500, mats: 150 }, buildTime: 100, happy: 7, xp: 36,
  desc: bi('Ducks, reeds and a wooden bridge. A small lake in the middle of the block.', 'Патета, тръстика и дървен мост. Малко езеро по средата на квартала.')
});
def('rosealley', {
  name: bi('Rose Alley', 'Розова алея'), cat: 'park', art: 'rosealley', size: [1, 1], level: 6,
  cost: { coins: 3200, mats: 180 }, buildTime: 110, happy: 8, xp: 44, bonus: { type: 'rose', pct: 5 },
  desc: bi('A walkway of climbing roses. The air smells of attar in June.', 'Алея с катерливи рози. Въздухът ухае на розово масло през юни.')
});

/* ---------------- STREETS (painted tiles) ---------------- */
def('road', {
  name: bi('Cobblestone Street', 'Калдъръмена улица'), cat: 'road', art: 'road', size: [1, 1], level: 1,
  cost: { coins: 28, mats: 0 }, buildTime: 0, tile: true, happy: 0, xp: 1,
  desc: bi('A stone street that carries trams, carts and gossip.', 'Каменна улица за трамваи, каруци и клюки.')
});
def('yellow', {
  name: bi('Yellow Paving', 'Жълти павета'), cat: 'road', art: 'yellow', size: [1, 1], level: 4,
  cost: { coins: 120, mats: 0 }, buildTime: 0, tile: true, happy: 1, xp: 2, taxBoost: 0.15,
  desc: bi('The famous yellow paving of the centre. Neighbours pay a little more to live here.', 'Прочутите жълти павета в центъра. Съседите плащат малко повече да живеят тук.')
});

/* ---------------- DETAILS ---------------- */
def('tree', {
  name: bi('Linden Tree', 'Липа'), cat: 'deco', art: 'tree', size: [1, 1], level: 1,
  cost: { coins: 65, mats: 0 }, buildTime: 0, happy: 1, xp: 2,
  desc: bi('In June the whole city smells of linden blossom.', 'През юни целият град ухае на липов цвят.')
});
def('chestnut', {
  name: bi('Chestnut Tree', 'Кестен'), cat: 'deco', art: 'chestnut', size: [1, 1], level: 3,
  cost: { coins: 130, mats: 0 }, buildTime: 0, happy: 2, xp: 4,
  desc: bi('White candles in spring, conkers in autumn.', 'Бели свещи през пролетта, кестени през есента.')
});
def('bench', {
  name: bi('Bench', 'Пейка'), cat: 'deco', art: 'bench', size: [1, 1], level: 1,
  cost: { coins: 45, mats: 0 }, buildTime: 0, happy: 0.5, xp: 1,
  desc: bi('For grandparents, first dates and tired pigeons.', 'За баби, първи срещи и уморени гълъби.')
});
def('lamp', {
  name: bi('Street Lamp', 'Лампа'), cat: 'deco', art: 'lamp', size: [1, 1], level: 2,
  cost: { coins: 95, mats: 0 }, buildTime: 0, happy: 1, xp: 3,
  desc: bi('A warm pool of light on the pavement at night.', 'Топла локва светлина върху тротоара нощем.')
});
def('flowerbed', {
  name: bi('Flower Bed', 'Леха'), cat: 'deco', art: 'flowerbed', size: [1, 1], level: 2,
  cost: { coins: 85, mats: 0 }, buildTime: 0, happy: 1, xp: 3,
  desc: bi('Tulips in April, roses in June, everything in between.', 'Лалета през април, рози през юни, всичко между тях.')
});
def('drinkingfountain', {
  name: bi('Drinking Fountain', 'Чешма'), cat: 'deco', art: 'drinkingfountain', size: [1, 1], level: 2,
  cost: { coins: 210, mats: 5 }, buildTime: 8, happy: 2, xp: 5,
  desc: bi('Cold water, a copper tap, and a queue of bottles.', 'Студена вода, медна чешма и опашка от бутилки.')
});
def('statue', {
  name: bi('Small Monument', 'Малък паметник'), cat: 'deco', art: 'statue', size: [1, 1], level: 5,
  cost: { coins: 850, mats: 30 }, buildTime: 40, happy: 3, xp: 12,
  desc: bi('A poet, a general, or somebody\'s uncle. Sofia has a statue for everyone.', 'Поет, генерал или нечий чичо. София има паметник за всеки.')
});

/* ---------------- LANDMARKS ---------------- */
function lm(id, o) { def(id, Object.assign({ cat: 'landmark', unique: true, size: [2, 2], level: 4, buildTime: 60, xp: 60, happy: 10, prestige: 10 }, o)); }

lm('nevsky', {
  name: bi('Alexander Nevsky Cathedral', 'Александър Невски'), art: 'nevsky', size: [3, 3], level: 4,
  cost: { coins: 12000, mats: 600 }, buildTime: 180, happy: 20, prestige: 30, bonus: { type: 'culture', pct: 10 },
  fact: bi('Consecrated in 1912, its gold domes are one of the largest Orthodox cathedrals in the Balkans.', 'Осветена през 1912 г., със златните си куполи е сред най-големите православни храмове на Балканите.'),
  desc: bi('The golden heart of Sofia, visible from almost every hill.', 'Златното сърце на София, видимо от почти всеки хълм.')
});
lm('ndk', {
  name: bi('National Palace of Culture', 'НДК'), art: 'ndk', size: [3, 2], level: 5,
  cost: { coins: 15000, mats: 720 }, buildTime: 200, happy: 17, prestige: 26, bonus: { type: 'culture', pct: 8 },
  fact: bi('Opened in 1981 for the 1300th anniversary of the Bulgarian state — a brutalist icon.', 'Открит през 1981 г. за 1300-годишнината на българската държава — бруталистична икона.'),
  desc: bi('Concrete, glass and fountains at the end of Vitosha Boulevard.', 'Бетон, стъкло и фонтани в края на бул. „Витоша“.')
});
lm('theatre', {
  name: bi('Ivan Vazov National Theatre', 'Народен театър „Иван Вазов“'), art: 'nationaltheatre', size: [2, 2], level: 4,
  cost: { coins: 9000, mats: 460 }, buildTime: 150, happy: 14, prestige: 18,
  fact: bi('The theatre was founded in 1904 and its neoclassical building opened in 1907.', 'Театърът е основан през 1904 г., а неокласическата му сграда отваря врати през 1907 г.'),
  desc: bi('Columns, gold letters and a fountain in the garden behind.', 'Колони, златни букви и фонтан в градинката отзад.')
});
lm('halite', {
  name: bi('Central Market Hall', 'Централни хали'), art: 'halite', size: [2, 2], level: 4,
  cost: { coins: 8200, mats: 420 }, buildTime: 140, happy: 12, prestige: 16,
  fact: bi('Built in 1909–1911, the iron-and-glass hall still sells cheese, meat and spices.', 'Построени през 1909–1911 г., железно-стъклените хали още продават сирене, месо и подправки.'),
  desc: bi('A cathedral of food, with a clock and a thousand smells.', 'Катедрала на храната, с часовник и хиляда миризми.')
});
lm('banyabashi', {
  name: bi('Banya Bashi Mosque', 'Баня Баши джамия'), art: 'mosque', size: [2, 2], level: 5,
  cost: { coins: 7400, mats: 380 }, buildTime: 130, happy: 11, prestige: 15,
  fact: bi('Built in the 16th century by the great Ottoman architect Mimar Sinan, above natural hot springs.', 'Построена през XVI век от големия османски архитект Мимар Синан върху естествени топли извори.'),
  desc: bi('A single dome and a minaret, surrounded by the mineral baths.', 'Един купол и минаре, заобиколени от минералните бани.')
});
lm('synagogue', {
  name: bi('Sofia Synagogue', 'Софийска синагога'), art: 'synagogue', size: [2, 2], level: 5,
  cost: { coins: 7600, mats: 390 }, buildTime: 130, happy: 11, prestige: 15,
  fact: bi('Completed in 1909, it is one of the largest Sephardic synagogues in Europe.', 'Завършена през 1909 г., тя е сред най-големите сефарадски синагоги в Европа.'),
  desc: bi('Moorish arches and a great dome beside the market.', 'Мавритански арки и голям купол до пазара.')
});
lm('svetasofia', {
  name: bi('Statue of Saint Sofia', 'Статуя на Света София'), art: 'svetasofia', size: [1, 1], level: 3,
  cost: { coins: 3200, mats: 140 }, buildTime: 90, happy: 8, prestige: 12,
  fact: bi('Erected in 2000, the 8-metre bronze stands where Lenin\'s statue once looked over the city.', 'Издигната през 2000 г., 8-метровата бронзова статуя стои там, където някога беше Ленин.'),
  desc: bi('Gold face, owl in hand, watching the council building.', 'Златно лице, кукумявка в ръка, гледа към сградата на съвета.')
});
lm('largo', {
  name: bi('The Largo', 'Ларгото'), art: 'largo', size: [3, 2], level: 6,
  cost: { coins: 14000, mats: 700 }, buildTime: 190, happy: 15, prestige: 22,
  fact: bi('A 1950s ensemble of three buildings in socialist classicism, now wrapped around Roman ruins.', 'Ансамбъл от три сгради в социалистически класицизъм от 50-те, обграден с римски руини.'),
  desc: bi('The formal heart of the city, with the ancient Serdica below.', 'Официалното сърце на града, с антична Сердика под него.')
});
lm('university', {
  name: bi('Sofia University', 'Софийски университет'), art: 'university', size: [3, 2], level: 6,
  cost: { coins: 13000, mats: 650 }, buildTime: 180, happy: 14, prestige: 21,
  fact: bi('Founded in 1888, it is the oldest higher education institution in Bulgaria.', 'Основан през 1888 г., това е най-старото висше училище в България.'),
  desc: bi('Columns, a clock and generations of students on the steps.', 'Колони, часовник и поколения студенти по стъпалата.')
});
lm('library', {
  name: bi('National Library', 'Народна библиотека'), art: 'nationallibrary', size: [2, 2], level: 6,
  cost: { coins: 9600, mats: 480 }, buildTime: 160, happy: 12, prestige: 17,
  fact: bi('Founded in 1878, the National Library keeps millions of books, maps and manuscripts.', 'Основана през 1878 г., Народната библиотека пази милиони книги, карти и ръкописи.'),
  desc: bi('A quiet white temple of paper beside the university.', 'Тих бял храм на хартията до университета.')
});
lm('serdica', {
  name: bi('Ancient Serdica', 'Антична Сердика'), art: 'serdica', size: [2, 2], level: 3,
  cost: { coins: 5200, mats: 260 }, buildTime: 110, happy: 9, prestige: 14,
  fact: bi('Constantine the Great is said to have called Serdica "my Rome".', 'Смята се, че Константин Велики е наричал Сердика „моят Рим“.'),
  desc: bi('Roman walls, columns and mosaics under glass.', 'Римски стени, колони и мозайки под стъкло.')
});
lm('nedelya', {
  name: bi('Sveta Nedelya Church', 'Църква „Света Неделя“'), art: 'nedelya', size: [2, 2], level: 4,
  cost: { coins: 6800, mats: 340 }, buildTime: 120, happy: 11, prestige: 14,
  fact: bi('A 19th-century church that survived the 1925 bombing of its own roof.', 'Църква от XIX век, преживяла бомбардировката на покрива си през 1925 г.'),
  desc: bi('Domes and a bell tower at the busiest corner of the centre.', 'Куполи и камбанария на най-оживения ъгъл в центъра.')
});
lm('boyana', {
  name: bi('Boyana Church', 'Боянска църква'), art: 'boyana', size: [2, 2], level: 7,
  cost: { coins: 11500, mats: 560 }, buildTime: 170, happy: 13, prestige: 20, bonus: { type: 'culture', pct: 6 },
  fact: bi('A UNESCO World Heritage site since 1979, famous for frescoes painted in 1259.', 'Обект на ЮНЕСКО от 1979 г., прочута с фреските си от 1259 г.'),
  desc: bi('A small medieval church at the foot of Vitosha, painted inside like a jewel.', 'Малка средновековна църква в полите на Витоша, изписана като бижу.')
});
lm('kopitoto', {
  name: bi('Kopitoto TV Tower', 'Телевизионна кула „Копитото“'), art: 'kopitoto', size: [1, 1], level: 7,
  cost: { coins: 8800, mats: 400 }, buildTime: 150, happy: 10, prestige: 18, bonus: { type: 'tax', pct: 5 },
  fact: bi('The tower stands on Kopitoto peak at 1,810 m, above the city and its smog.', 'Кулата стои на връх Копитото на 1810 м, над града и смога му.'),
  desc: bi('A red-and-white needle on the mountain, blinking at night.', 'Червено-бяла игла на планината, мигаща нощем.')
});
lm('lift', {
  name: bi('Vitosha Cable Car', 'Витошки лифт'), art: 'lift', size: [2, 2], level: 6,
  cost: { coins: 10500, mats: 520 }, buildTime: 160, happy: 12, prestige: 19, bonus: { type: 'rose', pct: 10 },
  fact: bi('The Simeonovo–Aleko cabin lift climbs about 6.7 km up Vitosha, one of the longest in the Balkans.', 'Лифтът „Симеоново – Алеко“ се изкачва 6,7 км по Витоша — един от най-дългите на Балканите.'),
  desc: bi('Cables, cabins and a mountain that starts where the city ends.', 'Въжета, кабинки и планина, която започва там, където свършва градът.')
});
lm('borisova', {
  name: bi('Borisova Garden', 'Борисова градина'), art: 'borisovagarden', size: [3, 3], level: 5,
  cost: { coins: 9800, mats: 500 }, buildTime: 150, happy: 19, prestige: 18, bonus: { type: 'happy', pct: 5 },
  fact: bi('Laid out in 1884, it is the oldest and largest park in the centre of Sofia.', 'Оформена през 1884 г., тя е най-старият и най-голям парк в центъра на София.'),
  desc: bi('Alemans, a lake, a stadium and a hundred years of Sunday walks.', 'Алеи, езеро, стадион и сто години неделни разходки.')
});
lm('mineralbath', {
  name: bi('Central Mineral Baths', 'Минерална баня'), art: 'mineralbath', size: [2, 2], level: 6,
  cost: { coins: 9900, mats: 500 }, buildTime: 160, happy: 13, prestige: 18, bonus: { type: 'water', pct: 8 },
  fact: bi('Opened in 1913 above Sofia\'s hot springs, the building now houses the city history museum.', 'Открита през 1913 г. над софийските топли извори, днес сградата приютява музея за история на града.'),
  desc: bi('Yellow-and-orange majolica, arches and steam.', 'Жълто-оранжева майолика, арки и пара.')
});
lm('lionsbridge', {
  name: bi('Lions\' Bridge', 'Лъвов мост'), art: 'lionsbridge', size: [2, 2], level: 5,
  cost: { coins: 7200, mats: 360 }, buildTime: 125, happy: 9, prestige: 13, bonus: { type: 'tax', pct: 3 },
  fact: bi('Built in 1889–1891, the bridge is guarded by four bronze lions.', 'Построен през 1889–1891 г., мостът е пазен от четири бронзови лъва.'),
  desc: bi('A busy crossing over the Vladaya, lions polished by pigeons.', 'Оживено кръстовище над Владайска, лъвове, излъскани от гълъби.')
});
lm('eaglesbridge', {
  name: bi('Eagles\' Bridge', 'Орлов мост'), art: 'eaglesbridge', size: [2, 2], level: 4,
  cost: { coins: 6400, mats: 320 }, buildTime: 115, happy: 9, prestige: 12,
  fact: bi('Erected in 1891, its four bronze eagles look towards the mountain.', 'Издигнат през 1891 г., четирите бронзови орли гледат към планината.'),
  desc: bi('The meeting point of the city, under wide bronze wings.', 'Сборното място на града, под широки бронзови крила.')
});
lm('womensmarket', {
  name: bi('Women\'s Market', 'Женски пазар'), art: 'womensmarket', size: [2, 2], level: 3,
  cost: { coins: 4800, mats: 240 }, buildTime: 105, happy: 10, prestige: 11, bonus: { type: 'food', pct: 8 },
  fact: bi('Trading since the 19th century, it is one of the oldest markets in Sofia.', 'Търгува от XIX век и е един от най-старите пазари в София.'),
  desc: bi('Jars of lyutenitsa, piles of peppers and the best cheese in the city.', 'Буркани с лютеница, купчини чушки и най-хубавото сирене в града.')
});
lm('palace', {
  name: bi('Royal Palace', 'Царски дворец'), art: 'palace', size: [2, 2], level: 7,
  cost: { coins: 12500, mats: 620 }, buildTime: 175, happy: 13, prestige: 20,
  fact: bi('Built in 1882 for Prince Alexander Battenberg, it now houses the National Art Gallery.', 'Построен през 1882 г. за княз Александър Батенберг, днес приютява Националната художествена галерия.'),
  desc: bi('A long ochre facade with a flag and a garden of statues.', 'Дълга охра фасада с флаг и градина със статуи.')
});
lm('parliament', {
  name: bi('National Assembly', 'Народно събрание'), art: 'parliament', size: [2, 2], level: 8,
  cost: { coins: 16500, mats: 820 }, buildTime: 210, happy: 14, prestige: 24, bonus: { type: 'tax', pct: 6 },
  fact: bi('Completed in 1886, its facade reads "Unity makes strength".', 'Завършена през 1886 г., фасадата ѝ гласи „Съединението прави силата“.'),
  desc: bi('Where the country argues with itself, under a golden motto.', 'Където страната спори със себе си, под златен девиз.')
});
lm('zoo', {
  name: bi('Sofia Zoo', 'Софийски зоопарк'), art: 'zoo', size: [3, 3], level: 8,
  cost: { coins: 14500, mats: 740 }, buildTime: 200, happy: 17, prestige: 21, bonus: { type: 'happy', pct: 4 },
  fact: bi('Founded in 1888, it is one of the oldest zoos in Europe.', 'Основан през 1888 г., той е сред най-старите зоологически градини в Европа.'),
  desc: bi('Lions, bears and a very serious peacock at the gate.', 'Лъвове, мечки и много сериозен паун на входа.')
});
lm('vitoshapark', {
  name: bi('Vitosha Nature Park', 'Природен парк „Витоша“'), art: 'vitoshapark', size: [3, 3], level: 9,
  cost: { coins: 22000, mats: 1200 }, buildTime: 260, happy: 20, prestige: 30, bonus: { type: 'happy', pct: 8 },
  fact: bi('Declared in 1934, Vitosha is one of the oldest nature parks in Europe.', 'Обявен през 1934 г., Витоша е сред най-старите природни паркове в Европа.'),
  desc: bi('Pine forest, stone rivers and a mountain you can walk to.', 'Борова гора, каменни реки и планина, до която се стига пеша.')
});

/* ---------------- DISTRICTS (expansions) ---------------- */
const DISTRICTS = [
  { name: bi('Sredets', 'Средец'), size: 16, cost: 0, level: 1, perk: bi('The historic core around the Largo', 'Историческото ядро около Ларгото') },
  { name: bi('Lozenets', 'Лозенец'), size: 24, cost: 1600, level: 2, perk: bi('+5% taxes from homes', '+5% данъци от домове') },
  { name: bi('Oborishte', 'Оборище'), size: 32, cost: 4200, level: 3, perk: bi('+6% culture coverage', '+6% културно покритие') },
  { name: bi('Mladost', 'Младост'), size: 40, cost: 9500, level: 4, perk: bi('−8% construction cost', '−8% цена на строеж') },
  { name: bi('Lyulin', 'Люлин'), size: 48, cost: 19000, level: 5, perk: bi('+10% housing capacity', '+10% капацитет на жилищата') },
  { name: bi('Nadezhda', 'Надежда'), size: 56, cost: 34000, level: 6, perk: bi('+8% production speed', '+8% скорост на производство') },
  { name: bi('Vitosha', 'Витоша'), size: 64, cost: 58000, level: 7, perk: bi('+15% rose oil output', '+15% розово масло') },
  { name: bi('Poduyane', 'Подуяне'), size: 72, cost: 95000, level: 8, perk: bi('+10% taxes', '+10% данъци') },
  { name: bi('Studentski Grad', 'Студентски град'), size: 80, cost: 150000, level: 9, perk: bi('+12% experience gained', '+12% опит') },
  { name: bi('Pancharevo', 'Панчарево'), size: 88, cost: 230000, level: 10, perk: bi('+10% happiness everywhere', '+10% щастие навсякъде') },
  { name: bi('Sofia Metropolitan', 'София Метрополия'), size: 96, cost: 420000, level: 12, perk: bi('The whole map — a city bigger than the real one', 'Цялата карта — град, по-голям от реалния') }
];

/* ---------------- QUESTS ---------------- */
const QUESTS = [
  {
    id: 'q1', t: bi('A place to sleep', 'Място за спане'),
    d: bi('Place your first home in Sofia.', 'Постави първия си дом в София.'),
    goal: 1, get: g => g.countBuilt('cat', 'home'),
    reward: { coins: 200, mats: 20, xp: 12 }
  },
  {
    id: 'q2', t: bi('Taxes, please', 'Данъци, моля'),
    d: bi('Collect coins from homes 5 times.', 'Събери монети от домове 5 пъти.'),
    goal: 5, get: g => g.stats.taxCollected,
    reward: { coins: 350, xp: 18 }
  },
  {
    id: 'q3', t: bi('The smell of banitsa', 'Мирис на баница'),
    d: bi('Build a Banitsa Bakery and collect food.', 'Построй баничарница и събери храна.'),
    goal: 1, get: g => g.countBuilt('id', 'bakery') > 0 && g.stats.foodCollected > 0 ? 1 : 0,
    reward: { coins: 400, mats: 30, xp: 22 }
  },
  {
    id: 'q4', t: bi('A greener street', 'По-зелена улица'),
    d: bi('Build 3 parks, gardens or trees.', 'Построй 3 парка, градинки или дървета.'),
    goal: 3, get: g => g.countBuilt('cat', 'park') + g.countBuilt('id', 'tree') + g.countBuilt('id', 'chestnut'),
    reward: { coins: 500, mats: 40, xp: 26 }
  },
  {
    id: 'q5', t: bi('Fifty neighbours', 'Петдесет съседа'),
    d: bi('Reach 50 citizens.', 'Достигни 50 жители.'),
    goal: 50, get: g => g.pop,
    reward: { coins: 700, mats: 60, xp: 34 }
  },
  {
    id: 'q6', t: bi('Timber and stone', 'Дърво и камък'),
    d: bi('Build a Sawmill and gather 60 materials.', 'Построй дъскорезница и събери 60 материала.'),
    goal: 60, get: g => Math.min(60, g.stats.matsCollected + (g.countBuilt('id', 'sawmill') ? 0 : 0)),
    reward: { coins: 900, mats: 60, xp: 40 }
  },
  {
    id: 'q7', t: bi('Land of roses', 'Земя на рози'),
    d: bi('Build a Rose Garden and collect 15 rose oil.', 'Построй розова градина и събери 15 розово масло.'),
    goal: 15, get: g => g.stats.roseCollected,
    reward: { coins: 1200, mats: 80, xp: 52 }
  },
  {
    id: 'q8', t: bi('A happy city', 'Щастлив град'),
    d: bi('Reach 70 happiness.', 'Достигни 70 щастие.'),
    goal: 70, get: g => Math.floor(g.happiness),
    reward: { coins: 1500, mats: 100, xp: 60 }
  },
  {
    id: 'q9', t: bi('Beyond the centre', 'Отвъд центъра'),
    d: bi('Expand Sofia into Lozenets.', 'Разшири София към Лозенец.'),
    goal: 1, get: g => g.districtIndex,
    reward: { coins: 2000, mats: 150, xp: 70 }
  },
  {
    id: 'q10', t: bi('A landmark rises', 'Забележителност се издига'),
    d: bi('Place any landmark in your city.', 'Постави забележителност в града си.'),
    goal: 1, get: g => g.landmarksPlaced,
    reward: { coins: 3000, mats: 250, xp: 100 }
  },
  {
    id: 'q11', t: bi('Rails and tunnels', 'Релси и тунели'),
    d: bi('Build a Tram Stop and a Metro Station.', 'Построй трамвайна спирка и метростанция.'),
    goal: 2, get: g => (g.countBuilt('id', 'tramstop') ? 1 : 0) + (g.countBuilt('id', 'metro') ? 1 : 0),
    reward: { coins: 4000, mats: 300, xp: 120 }
  },
  {
    id: 'q12', t: bi('The golden domes', 'Златните куполи'),
    d: bi('Build Alexander Nevsky Cathedral.', 'Построй „Александър Невски“.'),
    goal: 1, get: g => g.countBuilt('id', 'nevsky'),
    reward: { coins: 6000, mats: 500, xp: 180 }
  },
  {
    id: 'q13', t: bi('A thousand citizens', 'Хиляда жители'),
    d: bi('Grow the city to 1,000 citizens.', 'Достигни 1000 жители.'),
    goal: 1000, get: g => g.pop,
    reward: { coins: 8000, mats: 700, xp: 220 }
  },
  {
    id: 'q14', t: bi('Attar of roses', 'Розов есенциал'),
    d: bi('Build a Rose Distillery and collect 100 rose oil.', 'Построй розоварна и събери 100 розово масло.'),
    goal: 100, get: g => g.stats.roseCollected,
    reward: { coins: 12000, mats: 900, xp: 300 }
  },
  {
    id: 'q15', t: bi('Five wonders', 'Пет чудеса'),
    d: bi('Place 5 landmarks.', 'Постави 5 забележителности.'),
    goal: 5, get: g => g.landmarksPlaced,
    reward: { coins: 16000, mats: 1200, xp: 380 }
  },
  {
    id: 'q16', t: bi('A city of districts', 'Град от квартали'),
    d: bi('Expand Sofia to 5 districts.', 'Разшири София до 5 квартала.'),
    goal: 5, get: g => g.districtIndex,
    reward: { coins: 24000, mats: 1800, xp: 480 }
  },
  {
    id: 'q17', t: bi('Bigger than real life', 'По-голям от реалния'),
    d: bi('Expand Sofia to the full metropolitan map.', 'Разшири София до цялата метрополна карта.'),
    goal: 1, get: g => g.districtIndex >= DISTRICTS.length - 1 ? 1 : 0,
    reward: { coins: 80000, mats: 6000, xp: 1500 }
  },
  {
    id: 'q18', t: bi('Sofia is yours', 'София е твоя'),
    d: bi('Reach 10,000 citizens and 10 landmarks.', 'Достигни 10 000 жители и 10 забележителности.'),
    goal: 2, get: g => (g.pop >= 10000 ? 1 : 0) + (g.landmarksPlaced >= 10 ? 1 : 0),
    reward: { coins: 200000, mats: 12000, xp: 4000 }
  }
];

/* ---------------- AMBIENT EVENTS ---------------- */
const EVENTS = [
  { t: bi('A tram is late again on Graf Ignatiev. Nobody is surprised.', 'Трамвай отново закъснява по „Граф Игнатиев“. Никой не е изненадан.'), icon: 'transport' },
  { t: bi('Rose festival in the parks! Citizens are smiling.', 'Фестивал на розата в парковете! Жителите се усмихват.'), icon: 'rose', happy: 3 },
  { t: bi('Fresh banitsa at the bakery. The queue reaches the corner.', 'Прясна баница във фурната. Опашката стига до ъгъла.'), icon: 'food' },
  { t: bi('Vitosha is white with snow. Everyone is suddenly a skier.', 'Витоша е бяла. Всички изведнъж са скиори.'), icon: 'snow' },
  { t: bi('Roadworks on the boulevard. Traffic is creative today.', 'Ремонт на булеварда. Трафикът днес е творчески.'), icon: 'road', happy: -2 },
  { t: bi('A street cat has adopted the tram stop. It accepts no pets.', 'Улична котка осинови трамвайната спирка. Не приема галене.'), icon: 'heart' },
  { t: bi('The mineral spring is warm and steaming. Free spa for the block.', 'Минералният извор е топъл и пуши. Безплатен спа за квартала.'), icon: 'water', happy: 2 },
  { t: bi('Students are playing backgammon in the park until dark.', 'Студенти играят табла в парка до тъмно.'), icon: 'culture', happy: 1 }
];

/* helpers */
const HOME_LIST = Object.values(BUILDINGS).filter(b => b.cat === 'home');
const PROD_LIST = Object.values(BUILDINGS).filter(b => b.cat === 'prod');
const SERVICE_LIST = Object.values(BUILDINGS).filter(b => b.cat === 'service');
const LANDMARK_LIST = Object.values(BUILDINGS).filter(b => b.cat === 'landmark');

function buildingsOfCat(cat) {
  return Object.values(BUILDINGS).filter(b => b.cat === cat).sort((a, b) => (a.level - b.level) || (a.cost.coins - b.cost.coins));
}
function xpForLevel(l) { return Math.round(90 * Math.pow(l, 1.45)); }
