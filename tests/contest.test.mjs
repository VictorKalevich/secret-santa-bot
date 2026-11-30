// Конкурс на празднике (067, specs/067-party-contest/): создание, обращение и роли, «Не учитывать», раздача — каждому
// играющему одна роль, каждое поле — одному; сообщение без текста роли; участник видит только свою роль, организатор —
// статусы и роль по запросу; повтор без записи, одновременные вызовы — один результат; каскады REGISTRY; завершённое
// событие; предел запросов на 200 играющих; склейка приложения (068 — карточка «сцена», кнопки одной карточкой).
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorld, restoreFetch } from './support/world.mjs';
import { APP } from './support/app-source.mjs';

after(restoreFetch);

const boss = { id: 9001, name: 'Владелец', username: 'boss' };
const adm = { id: 9002, name: 'Админ', username: 'adm' };
const anya = { id: 101, name: 'Аня', username: 'anya' };
const borya = { id: 102, name: 'Боря', username: 'borya' };
const vera = { id: 103, name: 'Вера', username: 'vera' };
const dima = { id: 104, name: 'Дима', username: 'dima' };

const CHANGED = 'Конкурс только что изменили. Проверь роли и попробуй ещё раз.';
const NONE = 'Конкурса нет — создай его в «Управлении».';
const STALE = 'Роли в конкурсе раздали заново — обнови экран.';

// Событие «Праздник»: владелец не участвует, админ, Аня, Боря и Вера — участники
async function world() {
  const w = await startWorld();
  const s = await w.setup();
  await w.say(boss, '/start ' + s.adminCode);
  await w.say(boss, boss.name);
  const create = async (title, people) => {
    const id = (await w.api(boss, 'event.create', { participate: false, title })).event.id;
    const code = /start=(inv_[a-z0-9]+)/.exec((await w.api(boss, 'admin.state', { event: id })).settings.invite_link)[1];
    for (const u of people) {
      const known = w.query('SELECT registered FROM users WHERE tg_id = ?', u.id)[0]?.registered;
      await w.say(u, '/start ' + code);
      if (!known) await w.say(u, u.name);
    }
    return id;
  };
  const E = await create('Праздник', [adm, anya, borya, vera]);
  await w.api(boss, 'admin.role.grant', { event: E, id: adm.id });
  const get = async (event = E) => (await w.api(adm, 'admin.contest.get', { event })).contest;
  const draw = async (items, more = {}, event = E) =>
    w.api(adm, 'admin.contest.draw', { event, items, address: '', version: (await get(event)).version, ...more }, true);
  const roles = (event = E) => w.query('SELECT user_id, role, seen_at FROM contest_roles WHERE event_id = ? ORDER BY user_id', event);
  const records = (action, event = E) => w.query('SELECT * FROM audit WHERE event_id = ? AND action = ?', event, action);
  const notes = (u) => w.calls.filter((c) => c.method === 'sendMessage' && c.params.chat_id === u.id && c.params.text.includes('Конкурс'));
  return { w, E, create, get, draw, roles, records, notes };
}

describe('конкурс: создание, обращение и роли, «Не учитывать» (067)', () => {
  let z;
  before(async () => {
    z = await world();
  });

  it('админ создаёт пустой конкурс; второй раз — отказ; участнику — нет', async () => {
    const { w, E } = z;
    const r = await w.api(adm, 'admin.contest.create', { event: E });
    assert.deepEqual({ ...r.contest, version: '' }, {
      address: '', items: [], version: '', token: '', drawn_at: 0,
      people: [adm, anya, borya, vera].map((u) => ({ id: u.id, name: u.name, username: u.username, skip: false, role: false, seen: false })),
    });
    assert.ok(r.contest.version);
    assert.equal((await w.api(boss, 'admin.contest.create', { event: E }, true)).data.error, 'Конкурс уже создан.');
    assert.equal((await w.api(anya, 'admin.contest.create', { event: E }, true)).status, 403);
    assert.equal(z.records('contest.create').length, 1);
    assert.equal((await w.api(anya, 'event.get', { event: E })).contest, null, 'ролей ещё нет');
  });

  it('сохранение: роль — одна строка, пустые поля пропускаются, одинаковые тексты остаются; повтор — без записи', async () => {
    const { w, E } = z;
    const before = (await z.get()).version;
    const r = await w.api(adm, 'admin.contest.save', { event: E, address: '  Играем в мафию!\n\nНе показывай роль.  ', items: ['Мафия', '  ', 'Мафия', ' Мирный   житель '] });
    assert.equal(r.contest.address, 'Играем в мафию!\n\nНе показывай роль.');
    assert.deepEqual(r.contest.items, ['Мафия', 'Мафия', 'Мирный житель']);
    assert.notEqual(r.contest.version, before);
    assert.deepEqual(z.records('contest.save').map((x) => x.details), ['ролей: 3']);
    const again = await w.api(adm, 'admin.contest.save', { event: E, address: 'Играем в мафию!\n\nНе показывай роль.', items: ['Мафия', 'Мафия', 'Мирный житель', ''] });
    assert.equal(again.contest.version, r.contest.version, 'то же — без новой версии');
    assert.equal(z.records('contest.save').length, 1, 'то же — без записи журнала');
    assert.ok(!JSON.stringify(w.query('SELECT details FROM audit WHERE event_id = ?', E)).includes('Мафия'), 'журнал без текстов ролей');
  });

  it('«Не учитывать»: только зарегистрированные участники события, набор целиком; тот же — без записи', async () => {
    const { w, E } = z;
    const r = await w.api(adm, 'admin.contest.skip', { event: E, ids: [vera.id, boss.id, 777, 'x', vera.id] });
    assert.deepEqual(r.contest.people.filter((u) => u.skip).map((u) => u.id), [vera.id]);
    await w.api(adm, 'admin.contest.skip', { event: E, ids: [vera.id] });
    assert.deepEqual(z.records('contest.skip').map((x) => x.details), ['не учитываются: 1']);
  });
});

describe('конкурс: раздача ролей (067)', () => {
  let z;
  let drawn;
  before(async () => {
    z = await world();
    const { w, E } = z;
    await w.api(adm, 'admin.contest.create', { event: E });
    await w.api(adm, 'admin.contest.skip', { event: E, ids: [vera.id] });
    drawn = (await z.draw(['Волк', 'Лиса', 'Сова', 'Ёж'], { address: 'Найди пару по роли' })).data;
  });

  it('играющим — по одной роли из списка, разные поля — разным людям; не учитываемому — ничего', () => {
    assert.equal(drawn.count, 3);
    const rows = z.roles();
    assert.deepEqual(rows.map((r) => r.user_id), [anya.id, borya.id, adm.id].sort((a, b) => a - b));
    assert.equal(new Set(rows.map((r) => r.role)).size, 3, 'каждое поле — одному');
    for (const r of rows) assert.ok(['Волк', 'Лиса', 'Сова', 'Ёж'].includes(r.role));
    assert.ok(rows.every((r) => r.seen_at === 0));
    assert.deepEqual(z.records('contest.draw').map((x) => x.details), ['роли получили: 3']);
    assert.ok(drawn.contest.token && drawn.contest.drawn_at > 0);
    assert.equal(drawn.contest.address, 'Найди пару по роли', 'обращение с экрана сохраняется раздачей');
  });

  it('сообщение — каждому получившему роль, без текста роли, с кнопкой на «Инфо»', () => {
    for (const u of [adm, anya, borya]) {
      const got = z.notes(u);
      assert.equal(got.length, 1, u.name);
      const role = z.roles().find((r) => r.user_id === u.id).role;
      assert.ok(!got[0].params.text.includes(role), 'без роли');
      assert.ok(got[0].params.text.includes('Праздник'));
      const button = got[0].params.reply_markup.inline_keyboard[0][0];
      assert.equal(button.text, '🎭 Моя роль');
      assert.match(button.web_app.url, new RegExp(`/app\\?event=${z.E}&tab=info$`));
    }
    assert.equal(z.notes(vera).length, 0);
    assert.equal(z.notes(boss).length, 0);
  });

  it('участник видит только свою роль и обращение; не учитываемый и организатор-неучастник — ничего', async () => {
    const { w, E } = z;
    const mine = z.roles().find((r) => r.user_id === anya.id).role;
    const g = await w.api(anya, 'event.get', { event: E });
    assert.deepEqual(g.contest, { address: 'Найди пару по роли', role: mine, seen: false, token: drawn.contest.token });
    const others = z.roles().filter((r) => r.user_id !== anya.id).map((r) => r.role);
    for (const role of others) assert.ok(!JSON.stringify(g).includes(role), 'чужих ролей нет');
    assert.equal((await w.api(vera, 'event.get', { event: E })).contest, null);
    assert.equal((await w.api(boss, 'event.get', { event: E })).contest, null);
  });

  it('организатор: статусы без ролей в admin.state и admin.contest.get; «Показать роль» — роль одного', async () => {
    const { w, E } = z;
    const st = await w.api(adm, 'admin.state', { event: E });
    assert.deepEqual({ ...st.contest, drawn_at: 1 }, { drawn_at: 1, roles: 3, unseen: 3 });
    const seen = Object.fromEntries(st.users.map((u) => [u.id, u.contest_seen]));
    assert.deepEqual(seen, { [adm.id]: false, [anya.id]: false, [borya.id]: false, [vera.id]: null });
    const all = z.roles().map((r) => r.role);
    for (const role of all) {
      assert.ok(!JSON.stringify(st).includes(role), 'в панели нет ролей');
    }
    const view = await w.api(adm, 'admin.contest.get', { event: E });
    assert.deepEqual(view.contest.people.map((u) => [u.id, u.role, u.seen]), [[adm.id, true, false], [anya.id, true, false], [borya.id, true, false], [vera.id, false, false]]);
    const r = await w.api(adm, 'admin.contest.role', { event: E, id: anya.id });
    assert.deepEqual({ name: r.name, role: r.role }, { name: 'Аня', role: z.roles().find((x) => x.user_id === anya.id).role });
    assert.equal(z.roles().find((x) => x.user_id === anya.id).seen_at, 0, '«Показать роль» статус не меняет');
    assert.equal((await w.api(adm, 'admin.contest.role', { event: E, id: vera.id }, true)).data.error, 'У этого участника нет роли в конкурсе.');
  });

  it('участник открыл роль — статус снят; повтор — успех; журнала нет', async () => {
    const { w, E } = z;
    const audit = w.query('SELECT COUNT(*) AS n FROM audit')[0].n;
    await w.api(anya, 'contest.seen', { event: E, token: drawn.contest.token });
    await w.api(anya, 'contest.seen', { event: E, token: drawn.contest.token });
    assert.equal((await w.api(anya, 'event.get', { event: E })).contest.seen, true);
    const st = await w.api(adm, 'admin.state', { event: E });
    assert.equal(st.contest.unseen, 2);
    assert.equal(st.users.find((u) => u.id === anya.id).contest_seen, true);
    assert.equal(w.query('SELECT COUNT(*) AS n FROM audit')[0].n, audit);
    assert.equal((await w.api(vera, 'contest.seen', { event: E, token: drawn.contest.token }, true)).data.error, STALE, 'без роли');
  });

  it('раздать заново: новые роли, статусы сброшены, прежняя раздача — «обнови экран», сообщение «заново»', async () => {
    const { w, E } = z;
    const again = (await z.draw(['Волк', 'Лиса', 'Сова'])).data;
    assert.notEqual(again.contest.token, drawn.contest.token);
    assert.ok(z.roles().every((r) => r.seen_at === 0));
    assert.equal((await w.api(anya, 'contest.seen', { event: E, token: drawn.contest.token }, true)).data.error, STALE);
    const last = z.notes(anya).at(-1).params.text;
    assert.ok(last.includes('заново'), last);
    assert.equal(z.records('contest.draw').length, 2);
  });

  it('одинаковые тексты — разные поля: каждое поле достаётся одному, случайно', async () => {
    const got = new Set();
    for (let i = 0; i < 20; i++) {
      await z.draw(['Мафия', 'Мафия', 'Шериф']);
      const rows = z.roles();
      assert.deepEqual(rows.map((r) => r.role).sort(), ['Мафия', 'Мафия', 'Шериф']);
      got.add(rows.find((r) => r.role === 'Шериф').user_id);
    }
    assert.ok(got.size > 1, 'шерифом бывают разные люди');
  });

  it('ролей меньше, чем играющих, и устаревшая версия — отказ, роли прежние', async () => {
    const { w, E } = z;
    const before = z.roles();
    assert.equal((await z.draw(['Один', 'Два'])).data.error, 'Ролей: 2, играют: 3. Ролей должно быть не меньше, чем играющих.');
    assert.equal((await w.api(adm, 'admin.contest.draw', { event: E, items: ['А', 'Б', 'В'], version: 'old' }, true)).data.error, CHANGED);
    assert.deepEqual(z.roles(), before);
  });
});

describe('конкурс: одновременные вызовы — один результат (067)', () => {
  let z;
  before(async () => {
    z = await world();
    await z.w.api(adm, 'admin.contest.create', { event: z.E });
  });
  const ok = (rs) => rs.filter((r) => r.data.ok).length;

  it('admin.contest.create ×2 — один конкурс, одна запись', async () => {
    const z2 = await world();
    const rs = await z2.w.together([adm, boss].map((u) => () => z2.w.api(u, 'admin.contest.create', { event: z2.E }, true)), { sameMoment: true });
    assert.equal(ok(rs), 1);
    assert.equal(rs.find((r) => !r.data.ok).data.error, 'Конкурс уже создан.');
    assert.equal(z2.records('contest.create').length, 1);
  });

  it('admin.contest.save ×2 одного и того же — оба успех, одна запись', async () => {
    const { w, E } = z;
    const body = { event: E, address: 'Привет', items: ['А', 'Б', 'В', 'Г'] };
    const rs = await w.together([1, 2].map(() => () => w.api(adm, 'admin.contest.save', body, true)), { sameMoment: true });
    assert.equal(ok(rs), 2);
    assert.equal(z.records('contest.save').length, 1);
  });

  it('admin.contest.draw ×2 — одна раздача, по одному сообщению', async () => {
    const { w, E } = z;
    const version = (await z.get()).version;
    const body = { event: E, address: 'Привет', items: ['А', 'Б', 'В', 'Г'], version };
    const rs = await w.together([1, 2].map(() => () => w.api(adm, 'admin.contest.draw', body, true)), { sameMoment: true });
    assert.equal(ok(rs), 1);
    assert.equal(rs.find((r) => !r.data.ok).data.error, CHANGED);
    assert.equal(z.records('contest.draw').length, 1);
    for (const u of [adm, anya, borya, vera]) assert.equal(z.notes(u).length, 1, u.name);
    assert.equal(z.roles().length, 4);
  });

  it('раздача ↔ «Не учитывать» в обоих порядках — проходит одно, второму «конкурс изменили»', async () => {
    const { w, E } = z;
    for (const writeOrder of [[0, 1], [1, 0]]) {
      const version = (await z.get()).version;
      const rs = await w.together([
        () => w.api(adm, 'admin.contest.draw', { event: E, address: 'Привет', items: ['А', 'Б', 'В', 'Г'], version }, true),
        () => w.api(boss, 'admin.contest.skip', { event: E, ids: [vera.id] }, true),
      ], { writeOrder });
      assert.equal(ok(rs), 1, JSON.stringify(rs.map((r) => r.data)));
      assert.equal(rs.find((r) => !r.data.ok).data.error, CHANGED);
      await w.api(adm, 'admin.contest.skip', { event: E, ids: [] });
    }
  });

  it('раздача ↔ выход участника в обоих порядках — у вышедшего роли нет', async () => {
    for (const writeOrder of [[0, 1], [1, 0]]) {
      const z2 = await world();
      const { w, E } = z2;
      await w.api(adm, 'admin.contest.create', { event: E });
      const version = (await z2.get()).version;
      await w.together([
        () => w.api(adm, 'admin.contest.draw', { event: E, items: ['А', 'Б', 'В', 'Г'], version }, true),
        () => w.api(anya, 'event.leave', { event: E, confirm: 'ВЫЙТИ' }, true),
      ], { writeOrder });
      assert.equal(w.query('SELECT 1 FROM members WHERE event_id = ? AND user_id = ?', E, anya.id).length, 0);
      assert.equal(z2.roles().filter((r) => r.user_id === anya.id).length, 0, `порядок ${writeOrder}`);
      assert.equal(z2.roles().length, 3);
    }
  });

  it('admin.contest.delete ×2 — одно удаление, одна запись', async () => {
    const { w, E } = z;
    const rs = await w.together([1, 2].map(() => () => w.api(adm, 'admin.contest.delete', { event: E }, true)), { sameMoment: true });
    assert.equal(ok(rs), 1);
    assert.equal(rs.find((r) => !r.data.ok).data.error, NONE);
    assert.equal(z.records('contest.delete').length, 1);
    assert.equal(z.roles().length, 0);
    assert.equal(w.query('SELECT COUNT(*) AS n FROM contest_skips WHERE event_id = ?', E)[0].n, 0);
    assert.equal((await w.api(anya, 'event.get', { event: E })).contest, null, 'роль пропала с «Инфо»');
  });
});

describe('конкурс: данные уходят с человеком и событием (067, REGISTRY)', () => {
  const ready = async () => {
    const z = await world();
    await z.w.api(adm, 'admin.contest.create', { event: z.E });
    await z.w.api(adm, 'admin.contest.skip', { event: z.E, ids: [vera.id] });
    await z.draw(['А', 'Б', 'В']);
    return z;
  };
  const count = (w, table, E) => w.query(`SELECT COUNT(*) AS n FROM ${table} WHERE event_id = ?`, E)[0].n;

  it('выход и удаление участника — его роль и отметка уходят', async () => {
    const z = await ready();
    const { w, E } = z;
    await w.api(anya, 'event.leave', { event: E, confirm: 'ВЫЙТИ' });
    await w.api(boss, 'admin.remove', { event: E, id: vera.id });
    assert.deepEqual(z.roles().map((r) => r.user_id), [borya.id, adm.id].sort((a, b) => a - b));
    assert.equal(count(w, 'contest_skips', E), 0);
    assert.equal((await w.api(adm, 'admin.state', { event: E })).contest.roles, 2);
  });

  it('перенос участия — роль переходит на новый аккаунт', async () => {
    const z = await ready();
    const { w, E } = z;
    await z.create('Другое', [dima]);
    const role = z.roles().find((r) => r.user_id === anya.id).role;
    await w.api(boss, 'admin.transfer', { from: anya.id, to: dima.id });
    assert.equal(z.roles().find((r) => r.user_id === dima.id)?.role, role);
    assert.equal(z.roles().filter((r) => r.user_id === anya.id).length, 0);
    assert.equal((await w.api(dima, 'event.get', { event: E })).contest.role, role);
  });

  it('полный сброс и удаление события — конкурса нет', async () => {
    const z = await ready();
    const { w, E } = z;
    await w.api(boss, 'admin.reset.full', { event: E, confirm: 'СБРОС' });
    for (const t of ['contests', 'contest_skips', 'contest_roles']) assert.equal(count(w, t, E), 0, t);
    await w.api(adm, 'admin.contest.create', { event: E });
    await w.api(boss, 'admin.event.delete', { event: E, confirm: 'УДАЛИТЬ' });
    assert.equal(count(w, 'contests', E), 0);
  });

  it('завершённое событие: менять нельзя, смотреть и открыть свою роль — можно', async () => {
    const z = await ready();
    const { w, E } = z;
    await w.api(boss, 'admin.event.finish', { event: E });
    const closed = 'Событие завершено — менять его уже нельзя (доступны просмотр, раскрытие и удаление).';
    for (const action of ['admin.contest.save', 'admin.contest.skip', 'admin.contest.draw', 'admin.contest.delete', 'admin.contest.create']) {
      assert.equal((await w.api(adm, action, { event: E, items: ['А'] }, true)).data.error, closed, action);
    }
    assert.ok((await w.api(adm, 'admin.contest.get', { event: E })).contest.token);
    const mine = (await w.api(anya, 'event.get', { event: E })).contest;
    assert.ok(mine.role);
    await w.api(anya, 'contest.seen', { event: E, token: mine.token });
    assert.equal((await w.api(anya, 'event.get', { event: E })).contest.seen, true);
    await w.api(adm, 'admin.contest.role', { event: E, id: anya.id });
  });
});

describe('конкурс: 200 играющих — в пределах бюджета вызова (067)', () => {
  it('раздача на 200 человек: запросов ≤ 50, остаток сообщений — cron', async () => {
    const z = await world();
    const { w, E } = z;
    const people = Array.from({ length: 196 }, (_, i) => 5000 + i);
    w.sql(`INSERT INTO users (tg_id, name, username, registered, created_at) VALUES ${people.map((id) => `(${id}, 'Гость ${id}', '', 1, 1)`).join(', ')}`);
    w.sql(`INSERT INTO members (event_id, user_id, joined_at) VALUES ${people.map((id) => `(${E}, ${id}, 1)`).join(', ')}`);
    await w.api(adm, 'admin.contest.create', { event: E });
    const items = Array.from({ length: 200 }, (_, i) => 'Роль ' + (i + 1));
    const r = (await z.draw(items)).data;
    assert.equal(r.count, 200);
    assert.ok(w.last.db + w.last.tg <= 50, `к базе ${w.last.db} + к Telegram ${w.last.tg}`);
    assert.equal(new Set(z.roles().map((x) => x.role)).size, 200);
    for (let i = 0; i < 10 && w.query('SELECT COUNT(*) AS n FROM outbox')[0].n; i++) await w.cron();
    assert.equal(w.query('SELECT COUNT(*) AS n FROM outbox')[0].n, 0, 'cron отправил остаток');
    assert.equal(w.calls.filter((c) => c.method === 'sendMessage' && c.params.text.includes('Конкурс')).length, 200);
    assert.deepEqual(w.log().filter((l) => l.includes('budget exceeded')), []);
  });
});

describe('конкурс: приложение (067, по склейке)', () => {
  it('роль открывается касанием и отмечается contest.seen; «Показать роль» и метка — в «Участниках»', () => {
    assert.match(APP, /function contestCard\(\)/);
    assert.match(APP, /eapi\('contest\.seen', \{ token: c\.token \}\)/);
    assert.match(APP, /xapi\('admin\.contest\.role', \{ id: u\.id \}\)/);
    assert.match(APP, /u\.contest_seen === false\) chips\.push\(ui\.chip\(t\('app\.admin\.contest\.unseen'\)/);
    assert.match(APP, /api\('admin\.contest\.get', \{ event: evId \}\)/);
  });

  it('поле ролей: ввод в последнее добавляет пустое снизу; раздача — с версией и вопросом', () => {
    assert.match(APP, /if \(el === fields\(\)\.at\(-1\) && el\.value\.trim\(\)\) add\(''\);/);
    assert.match(APP, /xapi\('admin\.contest\.draw', \{ \.\.\.current\(\), version: c\.version \}\)/);
    assert.match(APP, /confirmBox\(c\.token \? t\('app\.admin\.contest\.redrawConfirm'/);
  });

  it('068: роль — на «сцене» (блок на «Инфо» и шторка «Показать роль»), кнопки экрана — одной карточкой', () => {
    const stage = APP.match(/class: 'ds-ward-card ds-ward-card--stage'/g) || [];
    assert.equal(stage.length, 2, 'contestCard и шторка «Показать роль»');
    const card = APP.slice(APP.indexOf('function contestCard()'), APP.indexOf('function donateSection()'));
    assert.ok(card.includes("class: 'ds-ward-card ds-ward-card--stage'"), 'блок роли на «Инфо» — «сцена»');
    assert.match(APP, /if \(!done\) nodes\.push\(ui\.card\(save, unsaved, draw, contestDelete\(xapi, drafts\)\)\);/);
    const del = APP.slice(APP.indexOf('function contestDelete('));
    assert.ok(del.slice(0, del.indexOf('\n  }\n')).endsWith('    return del;'), 'contestDelete отдаёт кнопку, карточку собирает экран');
  });
});
