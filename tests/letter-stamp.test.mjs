// 070 (specs/070-letter-read-stamp/, контракт — contracts/letter-stamp.md): печать «Прочитано» на письме.
// Сервер: event.get → member.letter_read — Санта открыл «Подопечного» и видел нынешнюю публикацию письма (тот же текст с
// тем же временем); новая публикация снимает признак, черновик и открытка — нет; запись прочтения — только той же пары
// и не назад; организаторам признак не отдаётся. Приложение (по склейке): состояние печати — только stampState, печать —
// только letterStamp, признак приложение лишь снимает после новой публикации. Дизайн-система: токены, компонент, витрина,
// README; контраст слова и края печати на всех рамках открыток и фонах тем. 071: без пояснений о видимости письма, кнопка
// открытки над главной кнопкой, печать черновика — в строке плашки. Вид в Chrome — letter-stamp.ui.mjs.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startWorld, restoreFetch } from './support/world.mjs';
import { APP, where, code, topBlock, partLines } from './support/app-source.mjs';
import { LANGUAGES, DICTIONARIES } from '../src/i18n/index.js';

after(restoreFetch);

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const tokens = read('design-system/tokens.css');
const components = read('design-system/components.css');
const preview = read('design-system/preview.html');
const dsReadme = read('design-system/README.md');

// ---------- мир: событие, пятеро участников, владелец бота — организатор ----------

const NAMES = ['Аня', 'Боря', 'Вера', 'Гена', 'Даша'];
async function stampWorld({ drafts = false } = {}) {
  const w = await startWorld();
  const owner = { id: 7001, name: 'Олег' };
  await w.say(owner, '/start ' + (await w.setup()).adminCode);
  await w.say(owner, owner.name);
  const E = (await w.api(owner, 'event.create', { participate: false, title: 'Ёлка' })).event.id;
  const code = /start=(inv_[a-z0-9]+)/.exec((await w.api(owner, 'admin.state', { event: E })).settings.invite_link)[1];
  const people = NAMES.map((name, i) => ({ id: 7101 + i, name }));
  for (const u of people) { await w.say(u, '/start ' + code); await w.say(u, u.name); }
  if (drafts) await w.api(owner, 'admin.game', { event: E, letter_drafts: true });
  const api = (u, action, body = {}) => w.api(u, action, { event: E, ...body });
  const byId = new Map([owner, ...people].map((u) => [u.id, u]));
  const santaOf = (u) => byId.get(w.query('SELECT santa FROM pairs WHERE event_id = ? AND ward = ?', E, u.id)[0].santa);
  const isRead = async (u) => (await api(u, 'event.get')).member.letter_read;
  const draftBody = async (u, text) => {
    const d = (await api(u, 'event.get')).member.draft;
    return { text, revision: d.revision, joined_at: d.joined_at };
  };
  const save = async (u, text) => (drafts ? api(u, 'wishlist.publish', await draftBody(u, text)) : api(u, 'wishlist.save', { text }));
  const draft = async (u, text) => api(u, 'wishlist.draft', await draftBody(u, text));
  return { w, owner, E, people, api, santaOf, isRead, save, draft };
}

test('печать: нет Санты, пустое письмо, до открытия — нет; Санта открыл — есть; завершённое событие — прежняя', async () => {
  const s = await stampWorld();
  const [anya, borya] = s.people;
  await s.save(anya, 'Хочу варежки');
  assert.equal(await s.isRead(anya), false, 'до жеребьёвки — нет Санты');
  await s.api(s.owner, 'admin.draw');
  assert.equal(await s.isRead(anya), false, 'Санта ещё не открывал');
  const santa = s.santaOf(anya);
  await s.api(santa, 'ward.get');
  assert.equal(await s.isRead(anya), true, 'Санта открыл «Подопечного»');
  // Пустое письмо: Санта открыл, но печати нет
  await s.api(s.santaOf(borya), 'ward.get');
  assert.equal((await s.api(borya, 'event.get')).member.wishlist, '');
  assert.equal(await s.isRead(borya), false, 'пустое письмо — без печати');
  // Чужой Санта (открыл своего подопечного) печать Ане не ставит; открытие у организатора и служебный просмотр — тоже
  const other = s.people.find((u) => u !== anya && u !== santa);
  await s.save(other, 'Хочу книгу');
  await s.api(s.owner, 'admin.wishlist', { id: other.id });
  await s.api(s.owner, 'admin.vault.person', { id: other.id, confirm: 'ОТКРЫТЬ' });
  await s.api(s.owner, 'admin.vault.pairs', { confirm: 'ОТКРЫТЬ' });
  assert.equal(await s.isRead(other), false, 'организатор и служебный просмотр — не прочтение Сантой');
  await s.api(s.owner, 'admin.event.finish');
  assert.equal(await s.isRead(anya), true, 'в завершённом событии — как было');
});

test('новая публикация снимает печать до нового открытия; «А → Б → А» — тоже новая; тот же текст и открытка — нет', async () => {
  const s = await stampWorld();
  const [anya] = s.people;
  await s.save(anya, 'А');
  await s.api(s.owner, 'admin.draw');
  const santa = s.santaOf(anya);
  await s.api(santa, 'ward.get');
  assert.equal(await s.isRead(anya), true);
  await s.save(anya, 'А');
  await s.api(anya, 'card.set', { card: 'snow' });
  assert.equal(await s.isRead(anya), true, 'сохранение того же текста и смена открытки — печать прежняя');
  await s.save(anya, 'Б');
  assert.equal(await s.isRead(anya), false, 'изменённый текст — новое письмо');
  await s.api(santa, 'ward.get');
  assert.equal(await s.isRead(anya), true, 'Санта открыл снова');
  await s.save(anya, 'А');
  await s.save(anya, 'Б');
  assert.equal(await s.isRead(anya), false, '«Б → А → Б»: текст тот, что Санта видел, но публикация новая');
  assert.equal(s.w.query('SELECT seen_text FROM pairs WHERE ward = ?', anya.id)[0].seen_text, 'Б');
  await s.api(santa, 'ward.get');
  assert.equal(await s.isRead(anya), true);
});

test('черновики: черновик и публикация без изменений печать не трогают, публикация изменённого — снимает', async () => {
  const s = await stampWorld({ drafts: true });
  const [anya] = s.people;
  await s.save(anya, 'Письмо');
  await s.api(s.owner, 'admin.draw');
  const santa = s.santaOf(anya);
  await s.api(santa, 'ward.get');
  assert.equal(await s.isRead(anya), true);
  await s.draft(anya, 'Письмо с правкой');
  assert.equal(await s.isRead(anya), true, 'черновик Санта не видит — прочтение опубликованного в силе');
  await s.save(anya, 'Письмо');
  assert.equal(await s.isRead(anya), true, 'публикация без изменений только снимает черновик');
  await s.save(anya, 'Письмо с правкой');
  assert.equal(await s.isRead(anya), false, 'опубликованы изменения');
  await s.api(santa, 'ward.get');
  assert.equal(await s.isRead(anya), true);
});

test('новый Санта (удаление участника после жеребьёвки) — печати нет до его открытия; перенос участия — печать прежняя', async () => {
  const s = await stampWorld();
  for (const u of s.people) await s.save(u, 'Письмо ' + u.name);
  await s.api(s.owner, 'admin.draw');
  for (const u of s.people) await s.api(s.santaOf(u), 'ward.get');
  const [anya] = s.people;
  const oldSanta = s.santaOf(anya);
  assert.equal(await s.isRead(anya), true);
  await s.api(s.owner, 'admin.remove', { id: oldSanta.id });
  const newSanta = s.santaOf(anya);
  assert.notEqual(newSanta.id, oldSanta.id);
  assert.equal(await s.isRead(anya), false, 'новый Санта письма не видел');
  await s.api(newSanta, 'ward.get');
  assert.equal(await s.isRead(anya), true);
  // Перенос участия Ани на новый аккаунт: пара та же — печать прежняя
  const fresh = { id: 7201, name: 'Аня новая' };
  const other = (await s.w.api(s.owner, 'event.create', { participate: false, title: 'Другое' })).event.id;
  const code = /start=(inv_[a-z0-9]+)/.exec((await s.w.api(s.owner, 'admin.state', { event: other })).settings.invite_link)[1];
  await s.w.say(fresh, '/start ' + code); // новый аккаунт регистрируется в другом событии
  await s.w.say(fresh, fresh.name);
  await s.w.api(s.owner, 'admin.transfer', { from: anya.id, to: fresh.id });
  assert.equal(await s.isRead(fresh), true, 'после переноса');
});

test('организатор не получает признака ни в одном ответе', async () => {
  const s = await stampWorld();
  const [anya] = s.people;
  await s.api(s.owner, 'admin.participate', { on: true });
  await s.save(anya, 'Письмо');
  await s.api(s.owner, 'admin.draw');
  await s.api(s.santaOf(anya), 'ward.get');
  assert.equal(await s.isRead(anya), true);
  const seen = [];
  for (const [action, body] of [['admin.state', {}], ['admin.wishlist', { id: anya.id }],
    ['admin.vault.person', { id: anya.id, confirm: 'ОТКРЫТЬ' }], ['admin.vault.pairs', { confirm: 'ОТКРЫТЬ' }], ['bot.events', {}]]) {
    const text = (await s.w.api(s.owner, action, { event: s.E, ...body }, true)).text;
    if (/letter_read|seen_letter/.test(text)) seen.push(action);
  }
  assert.deepEqual(seen, []);
  // Организатор-участник видит только своё письмо
  const own = (await s.api(s.owner, 'event.get')).member;
  assert.equal(typeof own.letter_read, 'boolean');
});

test('запись прочтения: повторное открытие без изменений — без записи; одна запись при изменении', async () => {
  const s = await stampWorld();
  const [anya] = s.people;
  await s.save(anya, 'Письмо');
  await s.api(s.owner, 'admin.draw');
  const santa = s.santaOf(anya);
  const writes = () => s.w.last.sql.filter((q) => /^\s*UPDATE pairs/i.test(q.sql ?? q)).length;
  await s.api(santa, 'ward.get');
  assert.equal(writes(), 1, 'первое открытие');
  await s.api(santa, 'ward.get');
  assert.equal(writes(), 0, 'ничего не изменилось');
  await s.save(anya, 'Письмо');
  await s.api(santa, 'ward.get');
  assert.equal(writes(), 0, 'тот же текст сохранён повторно — то же письмо');
});

test('время письма строго растёт: два сохранения или публикации в одну миллисекунду — разные публикации', async () => {
  for (const drafts of [false, true]) {
    const s = await stampWorld({ drafts });
    const [anya] = s.people;
    const realNow = Date.now;
    const fixed = realNow();
    Date.now = () => fixed;
    try {
      const a = await s.save(anya, 'Раз');
      const b = await s.save(anya, 'Два');
      assert.equal(b.updated_at, a.updated_at + 1, drafts ? 'публикация черновика' : 'сохранение');
    } finally {
      Date.now = realNow;
    }
  }
});

test('запоздавшая запись более раннего открытия не отменяет более позднее (два устройства Санты)', async () => {
  const s = await stampWorld();
  const [anya] = s.people;
  await s.save(anya, 'Раз');
  await s.api(s.owner, 'admin.draw');
  const santa = s.santaOf(anya);
  await s.api(santa, 'ward.get');
  await s.save(anya, 'Два');
  const two = s.w.query('SELECT wishlist_updated_at AS at FROM members WHERE user_id = ?', anya.id)[0].at;
  // Устройство 1 прочитало «Два» и ждёт записи; Аня публикует «Раз», устройство 2 открывает и пишет; затем пишет первое
  await s.w.together([
    () => s.api(santa, 'ward.get'),
    async () => { await s.save(anya, 'Раз'); await s.api(santa, 'ward.get'); },
  ], { writeOrder: [1, 0] });
  assert.equal(await s.isRead(anya), true, 'последнее открытие — нынешнее письмо');
  // От противного: та же запоздавшая запись без условия «не назад» сняла бы печать
  s.w.sql(`UPDATE pairs SET seen_text = 'Два', seen_letter_at = ${two} WHERE ward = ${anya.id}`);
  assert.equal(await s.isRead(anya), false);
});

test('время письма откатилось (слияние при переносе) — открытие снова записывается', async () => {
  const s = await stampWorld();
  const [anya] = s.people;
  await s.save(anya, 'Письмо');
  await s.api(s.owner, 'admin.draw');
  const santa = s.santaOf(anya);
  await s.api(santa, 'ward.get');
  // Отметка Санты позже времени письма: так бывает, когда перенос сливает участие и берёт письмо старой записи
  s.w.sql(`UPDATE pairs SET seen_letter_at = seen_letter_at + 1000000 WHERE ward = ${anya.id}`);
  assert.equal(await s.isRead(anya), false);
  await s.api(santa, 'ward.get');
  assert.equal(await s.isRead(anya), true, 'запись не заблокирована навсегда');
});

test('подопечного сменили между чтением и записью — новая пара не получает чужое прочтение', async () => {
  const s = await stampWorld();
  for (const u of s.people) await s.save(u, 'Письмо ' + u.name);
  await s.api(s.owner, 'admin.draw');
  const [anya] = s.people;
  const santa = s.santaOf(anya);
  // Санта открывает «Подопечного» (Аня), а до его записи владелец удаляет Аню: Санте достаётся подопечный Ани
  await s.w.together([
    () => s.api(santa, 'ward.get'),
    () => s.api(s.owner, 'admin.remove', { id: anya.id }),
  ], { writeOrder: [1, 0] });
  const row = s.w.query('SELECT ward, seen_text, seen_letter_at FROM pairs WHERE santa = ?', santa.id)[0];
  assert.notEqual(row.ward, anya.id);
  assert.deepEqual([row.seen_text, row.seen_letter_at], [null, 0], 'новую пару Санта не открывал');
  const ward = s.people.find((u) => u.id === row.ward);
  assert.equal(await s.isRead(ward), false);
});

// ---------- приложение (по склейке) ----------

const appLines = APP.split('\n');
const blockText = (name) => {
  const r = topBlock(appLines, name);
  assert.ok(r, `нет ${name} в склейке`);
  return appLines.slice(r[0], r[1] + 1).join('\n');
};
const stampState = new Function(`${blockText('stampState')}\nreturn stampState;`)();

test('состояние печати (stampState из склейки): нет / яркая / бледная', () => {
  const cases = [
    [{ letter_read: false, wishlist: 'А' }, 'А', ''],
    [{ wishlist: 'А' }, 'А', ''],
    [{ letter_read: true, wishlist: '' }, '', ''],
    [{ letter_read: true, wishlist: '  \n' }, 'правка', ''],
    [{ letter_read: true, wishlist: 'А' }, 'А', 'read'],
    [{ letter_read: true, wishlist: 'А' }, 'А!', 'faded'],
    [{ letter_read: true, wishlist: 'А' }, '', 'faded'],
  ];
  for (const [m, shown, want] of cases) assert.equal(stampState(m, shown), want, JSON.stringify([m, shown]));
});

// Правила склейки: классы печати — только в letterStamp; letter_read читает только stampState, а пишется лишь снятием
// после ответа с новым временем письма
function stampRules(lines) {
  const found = [];
  const [from, to] = topBlock(lines, 'letterStamp') ?? [-1, -1];
  const [sFrom, sTo] = topBlock(lines, 'stampState') ?? [-1, -1];
  lines.map(code).forEach((l, i) => {
    if (/['" ]ds-stamp/.test(l) && (i < from || i > to)) found.push([i + 1, 'печать собрана в обход letterStamp']);
    if (/letter_read/.test(l) && (i < sFrom || i > sTo)
      && !/^\s*if \(\w+\.updated_at !== m\.wishlist_updated_at\) m\.letter_read = false;$/.test(l)) {
      found.push([i + 1, 'letter_read — только в stampState и снятие после новой публикации']);
    }
  });
  return found;
}

test('печать строит только letterStamp, признак приложение лишь снимает после новой публикации', () => {
  const found = stampRules(appLines);
  assert.deepEqual(found.map(([n, why]) => `${where(n)}: ${why}`), []);
  const [a, b] = partLines('05-event.js.txt');
  const sets = appLines.slice(a, b + 1).filter((l) => /letter_read = false/.test(l));
  assert.equal(sets.length, 2, 'после «Сохранить» и после «Опубликовать»');
});

test('от противного: печать в обход и самодельный признак находятся', () => {
  const bad = [
    '  function letterStamp() {',
    "    return h('div', { class: 'ds-stamp' });",
    '  }',
    '  function stampState(m) {',
    '    return m.letter_read;',
    '  }',
    "  const fake = h('div', { class: 'ds-stamp ds-stamp--faded' });",
    '  m.letter_read = true;',
    '  if (r.updated_at !== m.wishlist_updated_at) m.letter_read = false;',
  ];
  assert.deepEqual(stampRules(bad).map(([n]) => n), [7, 8]);
});

// 071: пояснений «Письмо увидит твой Санта…» и «Это письмо доступно твоему Санте.» нет; «Раскрасить письмо» — прямо над
// главной кнопкой письма в обоих редакторах; в редакторе черновика печать — в строке заголовка плашки (letterStamp без
// содержимого), письмо — без обёртки печати
const REMOVED_KEYS = ['app.event.letter.hint', 'app.event.draft.seesLetter'];
function layoutRules(lines) {
  const found = [];
  lines.map(code).forEach((l, i) => {
    for (const k of REMOVED_KEYS) if (l.includes(`'${k}'`)) found.push([i + 1, `пояснение ${k} вернулось`]);
  });
  const part = (name) => {
    const r = topBlock(lines, name);
    return r ? { at: r[0] + 1, text: lines.slice(r[0], r[1] + 1).map(code).join('\n') } : { at: 1, text: '' };
  };
  const my = part('renderMy'), ed = part('letterDraftEditor');
  if (!/ui\.card\(letter\.node, [^;]*, cardBtn, saveBtn\)\);/.test(my.text)) {
    found.push([my.at, 'renderMy: «Раскрасить письмо» — не прямо над «Сохранить» внизу карточки']);
  }
  if (!/, card, publish\);/.test(ed.text)) found.push([ed.at, 'letterDraftEditor: «Раскрасить письмо» — не прямо над «Опубликовать»']);
  const own = /const (\w+) = letterStamp\(\);/.exec(ed.text);
  if (!own || !new RegExp(`'ds-row ds-row--between' \\}, title, ${own[1]}\\.node\\)`).test(ed.text)) {
    found.push([ed.at, 'letterDraftEditor: печать — не в строке заголовка плашки']);
  }
  if (/letterStamp\(\w/.test(ed.text)) found.push([ed.at, 'letterDraftEditor: письмо в обёртке печати']);
  return found;
}

test('071: без пояснений о видимости письма, кнопка открытки внизу, печать черновика — в строке плашки', () => {
  assert.deepEqual(layoutRules(appLines).map(([n, why]) => `${where(n)}: ${why}`), []);
  for (const lang of LANGUAGES) {
    for (const k of REMOVED_KEYS) assert.ok(!(k in DICTIONARIES[lang].app), `${lang}: ${k}`);
  }
});

test('от противного: пояснение, кнопка открытки сверху и печать вокруг письма черновика находятся', () => {
  const bad = [
    '  function renderMy() {',
    "    nodes.push(ui.hint(t('app.event.letter.hint')));",
    '    nodes.push(ui.card(cardBtn, letter.node, counter, saveBtn));',
    '  }',
    '  function letterDraftEditor(m, markDirty) {',
    '    const letter = letterStamp(paper);',
    "    const status = h('div', {}, title, detail);",
    '    return h(\'div\', {}, status, card, letter.node, publish);',
    '  }',
  ];
  assert.deepEqual(layoutRules(bad).map(([n, why]) => [n, why.split(':')[0]]), [
    [2, 'пояснение app.event.letter.hint вернулось'],
    [1, 'renderMy'],
    [5, 'letterDraftEditor'],
    [5, 'letterDraftEditor'],
    [5, 'letterDraftEditor'],
  ]);
});

// ---------- дизайн-система и контраст ----------

const token = (name) => new RegExp(`--${name}:\\s*([^;]+);`).exec(tokens)?.[1].trim();
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const hex = (...rgb) => '#' + rgb.map((v) => Number(v).toString(16).padStart(2, '0')).join('');
// Все цвета рамок открыток (#rrggbb и rgb[a] — без прозрачности: худший случай) и фоны экрана: светлая тема —
// запасные значения токенов, тёмная — как у Telegram (tests/screenshots.mjs)
function backgrounds(css) {
  const out = new Set();
  for (const m of css.matchAll(/--ds-postcard-[a-z]+-frame:([^;]+);/g)) {
    for (const c of m[1].matchAll(/#[0-9a-f]{6}\b/gi)) out.add(c[0].toLowerCase());
    for (const c of m[1].matchAll(/rgba?\((\d+),\s*(\d+),\s*(\d+)/g)) out.add(hex(c[1], c[2], c[3]));
  }
  for (const c of ['#ffffff', '#f2f2f7', '#1c1c1e', '#0f0f10']) out.add(c);
  return [...out];
}
const edgeProblems = (paper, ink, colors) => colors.filter((c) => Math.max(contrast(paper, c), contrast(ink, c)) < 3);

test('печать читается на любом фоне: слово ≥ 4.5 : 1, край ≥ 3 : 1 к каждому цвету рамок и фонам тем', () => {
  const paper = token('ds-stamp-paper');
  const ink = token('ds-stamp-ink');
  assert.match(paper, /^#[0-9a-f]{6}$/i);
  assert.match(ink, /^#[0-9a-f]{6}$/i);
  assert.ok(contrast(paper, ink) >= 4.5, `слово: ${contrast(paper, ink).toFixed(2)}`);
  assert.ok(tokens.includes('#ffffff') && tokens.includes('#f2f2f7'), 'светлые фоны — из токенов');
  const colors = backgrounds(tokens);
  assert.ok(colors.length > 30, 'цвета рамок найдены');
  assert.deepEqual(edgeProblems(paper, ink, colors), []);
});

test('от противного: ярко-красные чернила теряются на золотой и мандариновой рамках', () => {
  const lost = edgeProblems('#fffaf0', '#b3261e', backgrounds(tokens));
  assert.ok(lost.includes('#d4a017') && lost.includes('#f28c28'), lost.join(', '));
});

test('дизайн-система: токены, компонент печати, витрина, README', () => {
  for (const t of ['ds-stamp-paper', 'ds-stamp-ink', 'ds-stamp-tilt', 'ds-stamp-border', 'ds-stamp-tracking', 'ds-size-stamp',
    'ds-stamp-room', 'ds-stamp-overlap', 'ds-opacity-stamp-faded']) assert.ok(token(t), `tokens.css: --${t}`);
  assert.match(token('ds-stamp-overlap'), /var\(--ds-postcard-frame-w\) \/ 2/, 'на рамку — не глубже половины');
  const rule = (sel) => new RegExp(`${sel.replace(/[.:()-]/g, (c) => '\\' + c)}\\s*\\{([^}]*)\\}`).exec(components)?.[1] ?? '';
  assert.match(rule('.ds-stamp'), /pointer-events:\s*none/, 'нажатия проходят насквозь');
  assert.match(rule('.ds-stamp'), /white-space|display/);
  assert.match(rule('.ds-stamp__word'), /white-space:\s*nowrap/, 'слово — одной строкой');
  assert.match(rule('.ds-stamp--faded'), /opacity:\s*var\(--ds-opacity-stamp-faded\)/);
  assert.match(rule('.ds-stamped--on'), /padding-top/);
  assert.match(rule('.ds-stamped--on:has(.ds-postcard)'), /--ds-stamp-overlap/);
  assert.ok(preview.includes('ds-stamp ds-stamp--faded') && /ds-stamped--on">\s*<div class="ds-letter"/.test(preview), 'витрина: бледная и без открытки');
  assert.match(dsReadme, /\| Печать письма \| `ds-stamped`/);
  // 071: печать в строке плашки черновика — в потоке, не сжимается; плашка не липнет
  assert.match(rule('.ds-stamp--inline'), /position:\s*static/);
  assert.match(rule('.ds-stamp--inline'), /flex:\s*none/);
  assert.match(rule('.ds-stamp--inline'), /margin-block:\s*var\(--ds-stamp-room\)/, 'запас на наклон: углы не задевают пояснение');
  assert.doesNotMatch(rule('.ds-notice--letter'), /sticky/);
  assert.ok(/ds-notice--letter[^>]*>\s*<div class="ds-row ds-row--between"><strong>[^<]+<\/strong><div class="ds-stamp ds-stamp--inline"/.test(preview),
    'витрина: печать в строке плашки');
  assert.match(dsReadme, /`--inline`/);
  const [major, minor] = /Версия (\d+)\.(\d+)\.\d+/.exec(dsReadme).slice(1).map(Number);
  assert.ok(major > 1 || minor >= 15, 'версия дизайн-системы не ниже 1.15.0');
});

test('слово печати на каждом языке — одно слово заглавными', () => {
  for (const lang of LANGUAGES) {
    const word = DICTIONARIES[lang].app['app.event.letter.stamp'];
    assert.ok(word && !/\s/.test(word), `${lang}: «${word}»`);
    assert.equal(word, word.toLocaleUpperCase(lang), `${lang}: заглавными`);
  }
});
