// 072 (specs/072-plain-ward-letter/): Санта всегда видит обычное письмо подопечного — без плашки «Письмо изменилось» и
// подсветки правок, с первого же открытия после правки. Сервер: ward.get не отдаёт прежний текст (поля previous нет),
// запись увиденного прежняя (печать «Прочитано» 070). Приложение (по склейке): письмо Санты — только открытка с текстом
// письма, сравнения писем нет. Словари и дизайн-система — без подсветки. «От противного» — прежний код находится. Вид в
// Chrome — checkPlainWard (tests/screenshots.mjs).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startWorld, restoreFetch } from './support/world.mjs';
import { APP, where, code, topBlock } from './support/app-source.mjs';
import { LANGUAGES, DICTIONARIES } from '../src/i18n/index.js';

after(restoreFetch);

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// ---------- мир: событие, трое участников, после жеребьёвки ----------

async function letterWorld({ drafts = false } = {}) {
  const w = await startWorld();
  const owner = { id: 7201, name: 'Олег' };
  await w.say(owner, '/start ' + (await w.setup()).adminCode);
  await w.say(owner, owner.name);
  const E = (await w.api(owner, 'event.create', { participate: false, title: 'Ёлка' })).event.id;
  const invite = /start=(inv_[a-z0-9]+)/.exec((await w.api(owner, 'admin.state', { event: E })).settings.invite_link)[1];
  const people = ['Аня', 'Боря', 'Вера'].map((name, i) => ({ id: 7211 + i, name }));
  for (const u of people) { await w.say(u, '/start ' + invite); await w.say(u, u.name); }
  if (drafts) await w.api(owner, 'admin.game', { event: E, letter_drafts: true });
  const api = (u, action, body = {}) => w.api(u, action, { event: E, ...body });
  const save = async (u, text) => {
    if (!drafts) return api(u, 'wishlist.save', { text });
    const d = (await api(u, 'event.get')).member.draft;
    return api(u, 'wishlist.publish', { text, revision: d.revision, joined_at: d.joined_at });
  };
  const [anya] = people;
  await save(anya, 'Хочу варежки МЕТКА-1');
  await api(owner, 'admin.draw');
  const santaId = w.query('SELECT santa FROM pairs WHERE event_id = ? AND ward = ?', E, anya.id)[0].santa;
  const santa = people.find((u) => u.id === santaId);
  const seen = () => w.query('SELECT seen_text FROM pairs WHERE event_id = ? AND ward = ?', E, anya.id)[0].seen_text;
  return { w, E, anya, santa, api, save, seen };
}

// Ответ ward.get: письмо — нынешнее, прежнего текста нет ни полем, ни внутри ответа
function assertPlain(d, text, gone) {
  assert.equal(d.state, 'ok');
  assert.equal(d.ward.wishlist, text);
  assert.ok(!('previous' in d), 'поля previous нет');
  const body = JSON.stringify(d);
  for (const old of gone) assert.ok(!body.includes(old), `прежний текст «${old}» в ответе`);
}

for (const drafts of [false, true]) {
  test(`ward.get после правки письма — новое письмо без прежнего текста, повтор — тот же ответ${drafts ? ' (черновики)' : ''}`, async () => {
    const { anya, santa, api, save, seen } = await letterWorld({ drafts });
    assertPlain(await api(santa, 'ward.get'), 'Хочу варежки МЕТКА-1', []);
    assert.equal(seen(), 'Хочу варежки МЕТКА-1');

    await save(anya, 'Хочу шарф МЕТКА-2');
    const first = await api(santa, 'ward.get');
    assertPlain(first, 'Хочу шарф МЕТКА-2', ['МЕТКА-1']);
    assert.equal(seen(), 'Хочу шарф МЕТКА-2', 'открытие запоминает увиденное письмо');
    assert.equal((await api(anya, 'event.get')).member.letter_read, true, 'печать «Прочитано» (070)');
    assert.deepEqual(await api(santa, 'ward.get'), first, 'повторное открытие — тот же ответ');

    // Несколько правок между просмотрами — только последнее письмо
    await save(anya, 'Хочу книгу МЕТКА-3');
    await save(anya, 'Хочу книгу и чай МЕТКА-4');
    assertPlain(await api(santa, 'ward.get'), 'Хочу книгу и чай МЕТКА-4', ['МЕТКА-2', 'МЕТКА-3']);

    // Письмо стёрто — пустое письмо, без следов прежнего (опубликовать пустой черновик нельзя)
    if (drafts) return;
    await save(anya, '');
    assertPlain(await api(santa, 'ward.get'), '', ['МЕТКА-4']);
    assert.equal((await api(anya, 'event.get')).member.letter_read, false, 'пустое письмо — без печати');
  });
}

// ---------- приложение: письмо Санты как есть ----------

const appLines = APP.split('\n');
const DIFF = /\brenderDiff\b|\bdiffTokens\b|ds-diff-|\.previous\b|app\.event\.ward\.(?:changed|added|removed)\b/;
const PLAIN = "postcard(d.ward.card, h('div', { class: 'ds-letter' }, text))";

// → [номер строки склейки (с 1), почему]
function plainWardRules(lines) {
  const found = [];
  lines.forEach((l, i) => { if (DIFF.test(code(l))) found.push([i + 1, 'сравнение писем: ' + l.trim()]); });
  const [from, to] = topBlock(lines, 'renderWard') ?? [-1, -1];
  if (from < 0) return [...found, [1, 'нет renderWard']];
  const body = lines.slice(from, to + 1).map(code);
  const text = body.join('\n');
  if ((text.match(/postcard\(/g) || []).length !== 1 || !text.includes(PLAIN)) found.push([from + 1, 'письмо подопечного — не только открытка с текстом письма']);
  body.forEach((l, i) => { if (/ds-notice|'mark'|'del'/.test(l)) found.push([from + i + 1, 'плашка или разметка правок в renderWard']); });
  return found;
}

test('приложение: письмо подопечного — только открытка с текстом, сравнения писем нет', () => {
  assert.deepEqual(plainWardRules(appLines).map(([n, why]) => `${where(n)}: ${why}`), []);
});

test('от противного: прежняя ветка со сравнением, функция сравнения и плашка находятся', () => {
  const old = APP.replace(`? ${PLAIN}`,
    `? (d.previous ? postcard(d.ward.card, renderDiff(d.previous, text)) : ${PLAIN})`);
  assert.notEqual(old, APP, 'подмена применилась');
  const why = plainWardRules(old.split('\n')).map(([, w]) => w);
  assert.ok(why.some((w) => w.startsWith('сравнение писем')), 'renderDiff и previous не найдены');
  assert.ok(why.includes('письмо подопечного — не только открытка с текстом письма'), 'вторая открытка не найдена');
  const helper = APP.replace('  function autosize(el) {', '  function renderDiff(a, b) { return b; }\n  function autosize(el) {');
  assert.ok(plainWardRules(helper.split('\n')).some(([, w]) => w.includes('renderDiff')), 'функция сравнения не найдена');
  const notice = APP.replace(`? ${PLAIN}`, `? h('div', { class: 'ds-notice' }, ${PLAIN})`);
  assert.ok(plainWardRules(notice.split('\n')).some(([, w]) => w.startsWith('плашка')), 'плашка не найдена');
});

// ---------- словари и дизайн-система ----------

const GONE_KEYS = ['app.event.ward.changed', 'app.event.ward.added', 'app.event.ward.removed'];
const DS = ['design-system/tokens.css', 'design-system/components.css', 'design-system/preview.html', 'design-system/README.md'];
const DS_DIFF = /ds-diff-|--ds-color-diff-|diff-add|diff-del|--ds-border-strike/;

test('словари 11 языков и дизайн-система — без подсветки правок', () => {
  for (const lang of LANGUAGES) {
    for (const k of GONE_KEYS) assert.ok(!(k in DICTIONARIES[lang].app), `${lang}: ${k}`);
  }
  for (const file of DS) assert.deepEqual(read(file).split('\n').filter((l) => DS_DIFF.test(l)), [], file);
});

test('от противного: ключ плашки и класс подсветки находятся', () => {
  const app = { ...DICTIONARIES.ru.app, 'app.event.ward.changed': 'x' };
  assert.ok(GONE_KEYS.some((k) => k in app));
  assert.ok(DS_DIFF.test('.ds-diff-add { background: var(--ds-color-diff-add); }'));
});
