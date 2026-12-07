'use strict';
/* ============================================================
   SofiaNights · tiny i18n (English / Български)
   ============================================================ */
const STRINGS = {
  en: {
    coins: 'Coins', mats: 'Materials', food: 'Food', rose: 'Rose oil', pop: 'Citizens', happy: 'Happiness',
    cat_home: 'Homes', cat_prod: 'Production', cat_service: 'Services', cat_park: 'Greenery',
    cat_road: 'Streets', cat_landmark: 'Landmarks', cat_deco: 'Details',
    place: 'Place', cancel: 'Cancel', close: 'Close', collect: 'Collect', upgrade: 'Upgrade',
    demolish: 'Demolish', move: 'Move', info: 'Details', done: 'Done', locked: 'Locked',
    level: 'Level', requires: 'Requires level', built: 'Built', income: 'Income', produces: 'Produces',
    every: 'every', capacity: 'Capacity', coverage: 'Coverage', radius: 'Radius', happiness: 'Happiness',
    upgrade_cost: 'Upgrade cost', refund: 'Refund', quests: 'Quests', districts: 'Districts',
    codex: 'Codex', settings: 'Menu', claim: 'Claim', claimed: 'Claimed', reward: 'Reward',
    expand: 'Expand', unlocked: 'Unlocked', next: 'Next', in_progress: 'In progress',
    tutorial_welcome_t: 'Welcome to Sofia', tutorial_welcome_p: 'Your city starts with a handful of old houses and a big dream. Let\'s build something beautiful.',
    tutorial_build_t: 'Build your first home', tutorial_build_p: 'Open the Homes tab and place a house. Homes bring citizens, and citizens pay taxes.',
    tutorial_collect_t: 'Collect the taxes', tutorial_collect_p: 'Tap a home with a coin bubble above it to collect. Coins build the city.',
    tutorial_prod_t: 'Start production', tutorial_prod_p: 'Open Production, build a Bakery, then tap it to start baking banitsa.',
    tutorial_quest_t: 'Follow the quests', tutorial_quest_p: 'Quests guide your growth and pay generous rewards. Tap the scroll to see them.',
    tap_to_start: 'Tap to start', ok: 'Got it', skip: 'Skip',
    not_enough: 'Not enough resources', no_space: 'No room here', saved: 'City saved',
    nothing_ready: 'Nothing to collect yet', collected_all: 'Collected from {n} buildings',
    level_up: 'Level {n}!', new_unlocks: 'New buildings unlocked', collected: '+{n} {res}',
    prod_started: 'Production started', prod_ready: 'Ready to collect', quest_done: 'Quest complete',
    quest_reward: 'Reward', landmark_fact: 'Did you know?', district_unlocked: 'District unlocked',
    city_grew: 'Sofia grew!', pop_full: 'Housing full — build more homes', starving: 'Citizens are hungry — build farms',
    day: 'Day', night: 'Night', weather_clear: 'Clear', weather_cloud: 'Cloudy', weather_rain: 'Rain', weather_snow: 'Snow',
    sound_on: 'Sound on', sound_off: 'Sound off', restart: 'Restart city', restart_q: 'Erase this city and start over?',
    yes: 'Yes', no: 'No', language: 'Language', credits: 'Made with love for Sofia · София',
    game_paused: 'Paused', resume: 'Resume', save_now: 'Save now', demolish_q: 'Demolish this building?',
    move_hint: 'Tap a spot to move here', place_hint: 'Tap a spot, then press Place',
    housing: 'Housing', jobs: 'Jobs', taxes: 'Taxes', production: 'Production', service: 'Service',
    speed: 'Speed', storage: 'Storage', pop_growth: 'Growing', no_food: 'No food',
    unlocked_at: 'Unlocks at level {n}', unique: 'One per city', total_pop: 'Population',
    tax_rate: 'Tax rate', income_bonus: 'Neighbourhood bonus', district_perk: 'Perk',
    welcome_back: 'Welcome back', offline_earnings: 'While you were away',
    cannot_place_here: 'Cannot build here', too_expensive: 'Too expensive',
    confirm: 'Confirm', tap_landmark: 'Tap a landmark to learn its story',
    empty_slot: 'Empty plot', build_here: 'Build here', expand_to: 'Expand to {name}',
    cost: 'Cost', time: 'Time', size: 'Size', xp: 'XP', prestige: 'Prestige',
    happy_great: 'Thriving', happy_ok: 'Content', happy_low: 'Unhappy',
    quest_all_done: 'All quests complete. Sofia is yours!',
    bg_note: 'Bulgarian names are kept in Cyrillic, as they belong to the city.',
    codex_intro: 'A field guide to the city you are building.',
    codex_empty: 'Place landmarks to fill the codex.',
    traffic: 'Traffic', pollution: 'Pollution', culture: 'Culture', water: 'Water', health: 'Health', transport: 'Transport',
    tax_boost: 'Tax +{n}%', service_boost: 'Neighbour boost +{n}%', empty: 'Nothing here yet',
    buy: 'Buy', free: 'Free', tap_anywhere: 'Tap anywhere to continue'
  },
  bg: {
    coins: 'Монети', mats: 'Материали', food: 'Храна', rose: 'Розово масло', pop: 'Жители', happy: 'Щастие',
    cat_home: 'Домове', cat_prod: 'Производство', cat_service: 'Услуги', cat_park: 'Зеленина',
    cat_road: 'Улици', cat_landmark: 'Забележителности', cat_deco: 'Детайли',
    place: 'Постави', cancel: 'Отказ', close: 'Затвори', collect: 'Събери', upgrade: 'Подобри',
    demolish: 'Събори', move: 'Премести', info: 'Детайли', done: 'Готово', locked: 'Заключено',
    level: 'Ниво', requires: 'Изисква ниво', built: 'Построено', income: 'Приход', produces: 'Произвежда',
    every: 'на всеки', capacity: 'Капацитет', coverage: 'Покритие', radius: 'Радиус', happiness: 'Щастие',
    upgrade_cost: 'Цена за подобрение', refund: 'Връщане', quests: 'Задачи', districts: 'Квартали',
    codex: 'Енциклопедия', settings: 'Меню', claim: 'Вземи', claimed: 'Взето', reward: 'Награда',
    expand: 'Разшири', unlocked: 'Отключено', next: 'Следващ', in_progress: 'В ход',
    tutorial_welcome_t: 'Добре дошъл в София', tutorial_welcome_p: 'Градът ти започва с няколко стари къщи и голяма мечта. Да построим нещо красиво.',
    tutorial_build_t: 'Построй първия си дом', tutorial_build_p: 'Отвори „Домове“ и постави къща. Къщите носят жители, а жителите плащат данъци.',
    tutorial_collect_t: 'Събери данъците', tutorial_collect_p: 'Докосни дом с монета над него, за да събереш. С монети се строи градът.',
    tutorial_prod_t: 'Пусни производство', tutorial_prod_p: 'Отвори „Производство“, построи фурна и я докосни, за да започне печене на баница.',
    tutorial_quest_t: 'Следвай задачите', tutorial_quest_p: 'Задачите водят растежа и дават щедри награди. Докосни свитъка, за да ги видиш.',
    tap_to_start: 'Докосни за начало', ok: 'Разбрах', skip: 'Пропусни',
    not_enough: 'Няма достатъчно ресурси', no_space: 'Тук няма място', saved: 'Градът е запазен',
    nothing_ready: 'Още няма какво да събереш', collected_all: 'Събра от {n} сгради',
    level_up: 'Ниво {n}!', new_unlocks: 'Отключени нови сгради', collected: '+{n} {res}',
    prod_started: 'Производството започна', prod_ready: 'Готово за събиране', quest_done: 'Задачата е изпълнена',
    quest_reward: 'Награда', landmark_fact: 'Знаете ли, че?', district_unlocked: 'Кварталът е отключен',
    city_grew: 'София порасна!', pop_full: 'Няма места — построи още домове', starving: 'Жителите са гладни — построи ферми',
    day: 'Ден', night: 'Нощ', weather_clear: 'Ясно', weather_cloud: 'Облачно', weather_rain: 'Дъжд', weather_snow: 'Сняг',
    sound_on: 'Звук включен', sound_off: 'Звук изключен', restart: 'Нов град', restart_q: 'Да изтрием ли този град и да започнем отначало?',
    yes: 'Да', no: 'Не', language: 'Език', credits: 'Създадено с обич за София · София',
    game_paused: 'Пауза', resume: 'Продължи', save_now: 'Запази сега', demolish_q: 'Да съборим ли тази сграда?',
    move_hint: 'Докосни място, за да преместиш', place_hint: 'Докосни място и натисни „Постави“',
    housing: 'Жилища', jobs: 'Работни места', taxes: 'Данъци', production: 'Производство', service: 'Услуга',
    speed: 'Скорост', storage: 'Склад', pop_growth: 'Растеж', no_food: 'Няма храна',
    unlocked_at: 'Отключва се на ниво {n}', unique: 'Една в града', total_pop: 'Население',
    tax_rate: 'Данъчна ставка', income_bonus: 'Бонус от квартала', district_perk: 'Бонус',
    welcome_back: 'Добре дошъл отново', offline_earnings: 'Докато те нямаше',
    cannot_place_here: 'Тук не може да се строи', too_expensive: 'Твърде скъпо',
    confirm: 'Потвърди', tap_landmark: 'Докосни забележителност, за да научиш историята ѝ',
    empty_slot: 'Празен парцел', build_here: 'Строи тук', expand_to: 'Разшири до {name}',
    cost: 'Цена', time: 'Време', size: 'Размер', xp: 'Опит', prestige: 'Престиж',
    happy_great: 'Процъфтява', happy_ok: 'Доволен', happy_low: 'Недоволен',
    quest_all_done: 'Всички задачи са изпълнени. София е твоя!',
    bg_note: 'Българските имена са на кирилица — те принадлежат на града.',
    codex_intro: 'Пътеводител за града, който строиш.',
    codex_empty: 'Постави забележителности, за да попълниш енциклопедията.',
    traffic: 'Трафик', pollution: 'Замърсяване', culture: 'Култура', water: 'Вода', health: 'Здраве', transport: 'Транспорт',
    tax_boost: 'Данък +{n}%', service_boost: 'Бонус от съседи +{n}%', empty: 'Тук още няма нищо',
    buy: 'Купи', free: 'Безплатно', tap_anywhere: 'Докосни, за да продължиш'
  }
};

let LANG = (typeof navigator !== 'undefined' && /^bg/i.test(navigator.language || '')) ? 'bg' : 'en';
function T(key, vars) {
  let s = (STRINGS[LANG] && STRINGS[LANG][key]) || STRINGS.en[key] || key;
  if (vars) for (const k in vars) s = s.replace(new RegExp('\\{' + k + '\\}', 'g'), vars[k]);
  return s;
}
function pick(obj) { // {en,bg} pair -> string
  if (obj == null) return '';
  if (typeof obj === 'string') return obj;
  return obj[LANG] || obj.en || '';
}
