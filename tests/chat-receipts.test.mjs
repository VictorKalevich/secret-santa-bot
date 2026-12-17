// 081 (specs/081-chat-remind-receipts/, контракт — contracts/chat.md): переписка Санты и подопечного.
// Доставка: каждое сообщение — из приложения и из чата бота, в обе стороны — сразу приходит собеседнику сообщением бота
// со звуком. Напоминание chat.remind: текст, кнопки, причины отказа, раз в час, проверка без отправки, одновременные вызовы,
// смена пары перед записью, завершённое событие; организаторам и журналу — ничего. Прочтение read_to: открыл или ответил;
// подопечному — только при открытии. Приложение (по склейке): галочки — только в openChat, напоминание — проверка, окно,
// отправка. Вид и живое обновление в Chrome — chat-receipts.ui.mjs.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorld, restoreFetch } from './support/world.mjs';
import { fullScans, statementsDuring } from './support/plans.mjs';
import { APP, code, topBlock } from './support/app-source.mjs';
import { REMIND_MS } from '../src/chat.js';

after(restoreFetch);

const CLOSED = 'Событие завершено больше недели назад — переписка только для чтения.';
const EMPTY = 'Сначала задай вопрос — напоминать пока не о чем.';
const RECENT = 'Напоминание уже отправлено — повторить можно раз в час.';
const CHANGED = 'Пара изменилась — обнови экран.';

// Событие после жеребьёвки: четверо участников; santa → ward — первая пара; asked — Санта уже задал вопрос, ответа нет
async function chatWorld({ asked = false } = {}) {
  const w = await startWorld();
  const owner = { id: 8101, name: 'Олег' };
  await w.say(owner, '/start ' + (await w.setup()).adminCode);
  await w.say(owner, owner.name);
  const E = (await w.api(owner, 'event.create', { participate: false, title: 'Ёлка' })).event.id;
  const invite = /start=(inv_[a-z0-9]+)/.exec((await w.api(owner, 'admin.state', { event: E })).settings.invite_link)[1];
  const people = ['Аня', 'Боря', 'Вера', 'Гена'].map((name, i) => ({ id: 8111 + i, name }));
  for (const u of people) { await w.say(u, '/start ' + invite); await w.say(u, u.name); }
  const api = (u, action, body = {}) => w.api(u, action, { event: E, ...body });
  const raw = async (u, action, body = {}) => {
    const r = await w.api(u, action, { event: E, ...body }, true);
    return r.data.ok ? 'ok' : `${r.status} ${r.data.error}`;
  };
  await api(owner, 'admin.draw');
  const [santa] = people;
  const ward = people.find((u) => u.id === w.query('SELECT ward FROM pairs WHERE event_id = ? AND santa = ?', E, santa.id)[0].ward);
  // Сообщения бота человеку с этого места
  const inbox = (u) => {
    const from = w.calls.length;
    return () => w.calls.slice(from).filter((c) => c.method === 'sendMessage' && c.params.chat_id === u.id).map((c) => c.params);
  };
  if (asked) await api(santa, 'message.send', { to: 'ward', text: 'Какой размер?' });
  return { w, E, owner, people, santa, ward, api, raw, inbox };
}

// ---------- доставка сообщений переписки ----------

test('сообщение переписки — из приложения и из чата бота, в обе стороны — приходит собеседнику сразу и со звуком', async () => {
  const z = await chatWorld();
  const cases = [
    ['Санта из приложения', z.ward, 'santa', (text) => z.api(z.santa, 'message.send', { to: 'ward', text })],
    ['подопечный из приложения', z.santa, 'ward', (text) => z.api(z.ward, 'message.send', { to: 'santa', text })],
    ['Санта из бота', z.ward, 'santa', async (text) => { await z.w.press(z.santa, `msg:ward:${z.E}`); await z.w.say(z.santa, text); }],
    ['подопечный из бота', z.santa, 'ward', async (text) => { await z.w.press(z.ward, `msg:santa:${z.E}`); await z.w.say(z.ward, text); }],
  ];
  for (const mode of ['sound', 'off']) { // «Уведомления» — только про письмо подопечного
    for (const u of [z.santa, z.ward]) await z.w.api(u, 'notify.set', { mode });
    for (const [name, to, from, send] of cases) {
      const got = z.inbox(to);
      const text = `${name}, ${mode}`;
      await send(text);
      const list = got().filter((m) => m.text.includes(text));
      assert.equal(list.length, 1, `${name} (${mode}): одно сообщение`);
      assert.ok(list[0].text.startsWith(from === 'santa' ? '💬 <b>Твой Тайный Санта («Ёлка») пишет:</b>' : '💬 <b>Тебе пишет твой подопечный («Ёлка»):</b>'), list[0].text);
      assert.ok(!list[0].disable_notification, `${name}: со звуком`);
      assert.equal(list[0].reply_markup.inline_keyboard[0][0].callback_data, `msg:${from}:${z.E}`, `${name}: «Ответить»`);
    }
  }
});

// ---------- напоминание ----------

test('напоминание: подопечному — одно сообщение со звуком и кнопками переписки, без имён; ответ из него уходит Санте', async () => {
  const z = await chatWorld({ asked: true });
  const toWard = z.inbox(z.ward);
  const toOthers = [z.owner, ...z.people].filter((u) => u !== z.ward).map(z.inbox);
  const audit = () => z.w.query('SELECT COUNT(*) AS n FROM audit')[0].n;
  const before = audit();
  assert.equal(await z.raw(z.santa, 'chat.remind', { check: true }), 'ok');
  assert.deepEqual(toWard(), [], 'проверка ничего не отправляет');
  assert.equal(await z.raw(z.santa, 'chat.remind'), 'ok', 'после проверки — можно');
  const [m, ...rest] = toWard();
  assert.deepEqual(rest, []);
  assert.equal(m.text, '🔔 <b>Санта ждёт вашего ответа</b> («Ёлка»)');
  assert.ok(!m.disable_notification, 'со звуком');
  const [[reply, history]] = m.reply_markup.inline_keyboard;
  assert.equal(reply.callback_data, `msg:santa:${z.E}`);
  assert.match(history.web_app.url, /chat=santa/);
  assert.deepEqual(toOthers.flatMap((f) => f()), [], 'больше никому');
  assert.equal(audit(), before, 'в журнале записи нет');
  for (const [action, body] of [['admin.state', {}], ['admin.audit', {}], ['admin.vault.pairs', { confirm: 'ОТКРЫТЬ' }], ['admin.vault.person', { id: z.santa.id, confirm: 'ОТКРЫТЬ' }]]) {
    assert.ok(!/remind(ed_at|er)|chat\.remind/.test((await z.w.api(z.owner, action, { event: z.E, ...body }, true)).text), action);
  }
  const toSanta = z.inbox(z.santa);
  await z.w.press(z.ward, reply.callback_data);
  await z.w.say(z.ward, 'Размер M');
  assert.ok(toSanta().some((x) => x.text.includes('Размер M')));
});

test('напоминание: причины отказа — нет сообщений, раз в час; те же — у проверки; кто написал последним — не важно (082)', async () => {
  const z = await chatWorld();
  const both = async (expected, why) => {
    assert.equal(await z.raw(z.santa, 'chat.remind', { check: true }), expected, why + ' (проверка)');
    const got = z.inbox(z.ward);
    if (expected !== 'ok') assert.equal(await z.raw(z.santa, 'chat.remind'), expected, why);
    assert.deepEqual(got(), [], why);
  };
  await both('400 ' + EMPTY, 'переписки нет');
  await z.api(z.ward, 'message.send', { to: 'santa', text: 'Привет' });
  await both('ok', 'подопечный написал последним — напомнить можно (082)');
  await z.api(z.santa, 'message.send', { to: 'ward', text: 'Какой размер?' });
  await both('ok', 'вопрос без ответа');
  await z.api(z.santa, 'chat.remind');
  await both('400 ' + RECENT, 'только что напомнили');
  // Новый вопрос час не отменяет; через час — снова можно
  await z.api(z.ward, 'message.send', { to: 'santa', text: 'M' });
  await z.api(z.santa, 'message.send', { to: 'ward', text: 'А цвет?' });
  await both('400 ' + RECENT, 'новый вопрос в тот же час');
  z.w.query('UPDATE pairs SET reminded_at = reminded_at - ? WHERE event_id = ?', REMIND_MS, z.E);
  await both('ok', 'через час');
  // Напоминания пар независимы: своему Санте подопечный напомнить не может — только своему подопечному
  assert.equal(await z.raw(z.ward, 'chat.remind'), '400 ' + EMPTY);
  assert.equal(await z.raw(z.owner, 'chat.remind'), '403 Ты не участвуешь в этом событии.');
});

test('напоминание: до жеребьёвки — нет подопечного; в завершённом — неделю, потом отказ', async () => {
  const z = await chatWorld({ asked: true });
  await z.api(z.owner, 'admin.event.finish');
  assert.equal(await z.raw(z.santa, 'chat.remind'), 'ok', 'переписка ещё открыта');
  z.w.query('UPDATE pairs SET reminded_at = 0');
  z.w.query('UPDATE events SET finished_at = finished_at - ? WHERE id = ?', 8 * 24 * 3600 * 1000, z.E);
  assert.equal(await z.raw(z.santa, 'chat.remind'), '400 ' + CLOSED);
  const other = (await z.w.api(z.owner, 'event.create', { participate: true, title: 'Другое' })).event.id;
  assert.equal(await z.raw(z.owner, 'chat.remind', { event: other }), '400 У тебя пока нет подопечного.');
});

test('напоминание: два нажатия в одну миллисекунду — одно сообщение, второму — отказ', async () => {
  const z = await chatWorld({ asked: true });
  const got = z.inbox(z.ward);
  const rs = await z.w.together([1, 2].map(() => () => z.raw(z.santa, 'chat.remind')), { sameMoment: true });
  assert.deepEqual(rs, ['ok', '400 ' + RECENT]);
  assert.equal(got().length, 1);
});

test('напоминание ↔ ответ подопечного — одно напоминание; смена пары перед записью — ни прежнему, ни новому подопечному', async () => {
  const z = await chatWorld({ asked: true });
  let got = z.inbox(z.ward);
  const rs = await z.w.together([
    () => z.raw(z.santa, 'chat.remind'), () => z.raw(z.ward, 'message.send', { to: 'santa', text: 'M' }),
  ], { writeOrder: [1, 0] });
  assert.deepEqual(rs, ['ok', 'ok'], 'ответ в ту же секунду напоминанию не мешает (082)');
  assert.equal(got().length, 1);
  z.w.query('UPDATE pairs SET reminded_at = 0');

  await z.api(z.santa, 'message.send', { to: 'ward', text: 'А цвет?' });
  got = z.inbox(z.ward);
  const all = z.people.filter((u) => u !== z.ward).map(z.inbox);
  z.w.beforeWrite('SET reminded_at', () => z.api(z.owner, 'admin.remove', { id: z.ward.id }));
  assert.equal(await z.raw(z.santa, 'chat.remind'), '400 ' + CHANGED);
  for (const list of [got(), ...all.map((f) => f())]) assert.ok(!list.some((m) => m.text.includes('ждёт вашего ответа')));
  assert.equal(z.w.query('SELECT reminded_at FROM pairs WHERE santa = ?', z.santa.id)[0].reminded_at, 0, 'у новой пары — с нуля');
});

// ---------- прочтение ----------

test('read_to: открыл переписку или ответил — прочитано; после нового сообщения — до прежнего; времени прочтения нет', async () => {
  const z = await chatWorld();
  const send = async (u, to, text) => (await z.api(u, 'message.send', { to, text })).message.id;
  const open = (u, who, after) => z.api(u, 'chat.get', { with: who, ...(after ? { after } : {}) });
  assert.equal((await open(z.santa, 'ward')).read_to, 0, 'сообщений нет');
  const first = await send(z.santa, 'ward', 'Какой размер?');
  assert.equal((await open(z.santa, 'ward')).read_to, 0, 'своё открытие — не прочтение');
  const wardView = await open(z.ward, 'santa');
  assert.equal(wardView.read_to, 0, 'чужое сообщение — не своё прочитанное');
  assert.equal((await open(z.santa, 'ward')).read_to, first, 'подопечный открыл переписку');
  const second = await send(z.santa, 'ward', 'А цвет?');
  assert.equal((await open(z.santa, 'ward', second)).read_to, first, 'новое — ещё не прочитано');
  // Ответ из чата бота — тоже прочтение; Санте — и в опросе (after)
  await z.w.press(z.ward, `msg:santa:${z.E}`);
  assert.equal((await open(z.santa, 'ward', second)).read_to, first, '«Ответить» без ответа — ещё нет');
  await z.w.say(z.ward, 'Синий');
  const poll = await open(z.santa, 'ward', second);
  assert.equal(poll.read_to, second);
  assert.deepEqual(poll.messages.map((m) => Object.keys(m).sort()), [['created_at', 'id', 'mine', 'text']]);
  assert.ok(!JSON.stringify(poll).includes('read_at'));
});

test('read_to подопечному — только при открытии переписки, в опросе поля нет; организатору в ответах — нигде', async () => {
  const z = await chatWorld();
  const id = (await z.api(z.ward, 'message.send', { to: 'santa', text: 'Привет' })).message.id;
  await z.api(z.santa, 'chat.get', { with: 'ward' });
  const poll = await z.api(z.ward, 'chat.get', { with: 'santa', after: id });
  assert.ok(!('read_to' in poll), 'вживую подопечный не узнаёт, что Санта сейчас в приложении');
  assert.equal((await z.api(z.ward, 'chat.get', { with: 'santa' })).read_to, id);
  for (const [action, body] of [['admin.state', {}], ['admin.vault.pairs', { confirm: 'ОТКРЫТЬ' }], ['admin.vault.person', { id: z.ward.id, confirm: 'ОТКРЫТЬ' }]]) {
    assert.ok(!/read_to|read_at/.test((await z.w.api(z.owner, action, { event: z.E, ...body }, true)).text), action);
  }
});

test('чтения по индексам, запросов у chat.get — как раньше', async () => {
  const z = await chatWorld({ asked: true });
  await z.api(z.santa, 'chat.get', { with: 'ward' });
  assert.ok(z.w.last.db <= 5, `chat.get: ${z.w.last.db}`);
  const statements = await statementsDuring(z.w, async () => {
    await z.api(z.santa, 'chat.get', { with: 'ward' });
    await z.api(z.santa, 'chat.remind', { check: true });
    await z.api(z.santa, 'chat.remind');
  });
  const ours = statements.filter((sql) => /\b(messages|pairs)\b/.test(sql));
  assert.ok(ours.some((sql) => sql.includes('+read_at > 0')) && ours.some((sql) => sql.includes('reminded_at')), 'запросы попали в проверку');
  assert.deepEqual(ours.flatMap((sql) => fullScans(z.w.DB.sqlite, sql)), []);
  // Чтения — по индексу переписки пары, без сортировки
  const last = ours.find((sql) => sql.includes('+read_at > 0'));
  const plan = z.w.DB.sqlite.prepare('EXPLAIN QUERY PLAN ' + last).all().map((r) => r.detail).join('; ');
  assert.match(plan, /messages_pair/);
  assert.ok(!/TEMP B-TREE/.test(plan), plan);
});

// ---------- приложение по склейке ----------

const LINES = APP.split('\n');
const blockOf = (lines, name) => {
  const [from, to] = topBlock(lines, name);
  return lines.slice(from, to + 1).map(code).join('\n');
};
// Нарушения: галочки вне openChat; напоминание без проверки или подтверждения перед отправкой
function problems(src) {
  const lines = src.split('\n');
  const found = [];
  const chat = topBlock(lines, 'openChat');
  lines.forEach((l, i) => {
    if (/ds-chat__ticks/.test(code(l)) && !(i >= chat[0] && i <= chat[1])) found.push('галочка вне openChat');
  });
  const remind = blockOf(lines, 'remindButton');
  const order = ["{ event: evId, check: true }", "confirmBox(t('app.event.chat.remindConfirm'))", "api('chat.remind', { event: evId })"].map((s) => remind.indexOf(s));
  if (order.includes(-1) || order.some((x, i) => i && x < order[i - 1])) found.push('порядок: проверка → окно → отправка');
  if (!/busy\(btn/.test(remind)) found.push('кнопка доступна во время запроса');
  return found;
}

test('приложение: галочки — только в переписке Санты и подопечного; напоминание — проверка, окно, отправка', () => {
  assert.deepEqual(problems(APP), []);
  assert.match(blockOf(LINES, 'renderWard'), /chatButton\('ward'\), remindButton\(\)\)/, 'под «Написать подопечному»');
});

test('от противного: напоминание без окна и галочка в обращениях находятся', () => {
  const noAsk = APP.replace("if (!(await confirmBox(t('app.event.chat.remindConfirm')))) return;", '');
  assert.notEqual(noAsk, APP);
  assert.deepEqual(problems(noAsk), ['порядок: проверка → окно → отправка']);
  const inSupport = APP.replace("  const supportBubble = (m) =>", "  const extra = () => h('span', { class: 'ds-chat__ticks' });\n  const supportBubble = (m) =>");
  assert.notEqual(inSupport, APP);
  assert.deepEqual(problems(inSupport), ['галочка вне openChat']);
});
