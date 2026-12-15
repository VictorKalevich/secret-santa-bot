// Меню праздника (078, specs/078-party-menu/): блюда добавляет любой человек события (участник и организатор), сразу или
// потом отмечает «приготовлю» — своя отметка, одно блюдо — сколько угодно человек, снять может только отметивший.
// Переименовать и удалить блюдо — любой человек события (080); удалить — пока его не отметил кто-то другой. Повторы и одновременные вызовы — один
// результат; каскады REGISTRY; завершённое событие; планы запросов; склейка приложения («Управление» над вкладками).
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorld, restoreFetch } from './support/world.mjs';
import { fullScans, statementsDuring } from './support/plans.mjs';
import { APP } from './support/app-source.mjs';

after(restoreFetch);

const boss = { id: 9001, name: 'Владелец', username: 'boss' };
const adm = { id: 9002, name: 'Админ', username: 'adm' };
const anya = { id: 101, name: 'Аня', username: 'anya' };
const borya = { id: 102, name: 'Боря', username: 'borya' };
const vera = { id: 103, name: 'Вера', username: 'vera' };
const dima = { id: 104, name: 'Дима', username: 'dima' };

const NAME_RULE = 'Название блюда — от 1 до 100 символов.';
const EXISTS = 'Такое блюдо уже есть в меню.';
const FULL = 'В меню уже максимум блюд: 100.';
const GONE = 'Этого блюда уже нет в меню.';
const TAKEN = 'Это блюдо уже отметили другие — удалить его нельзя, пока они не снимут отметку.';
const CLOSED = 'Событие завершено — менять его уже нельзя (доступны просмотр, раскрытие и удаление).';
const NOT_MEMBER = 'Ты не участвуешь в этом событии.';

// Событие «Праздник»: владелец (владелец бота) не участвует, Админ — администратор и участник, Аня, Боря, Вера —
// участники; Дима — только в событии «Другое»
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
  const other = await create('Другое', [dima]);
  const call = (u, action, body = {}, event = E) => w.api(u, action, { event, ...body }, true);
  const menu = async (u, event = E) => (await w.api(u, 'menu.get', { event })).menu;
  const add = async (u, name, claim = false, event = E) => (await w.api(u, 'menu.add', { event, name, claim })).menu;
  const dishId = (name, event = E) => w.query('SELECT id FROM dishes WHERE event_id = ? AND name = ?', event, name)[0]?.id;
  const claims = (event = E) => w.query('SELECT dish_id, user_id FROM dish_claims WHERE event_id = ? ORDER BY dish_id, user_id', event);
  const count = (table, event = E) => w.query(`SELECT COUNT(*) AS n FROM ${table} WHERE event_id = ?`, event)[0].n;
  return { w, E, other, create, call, menu, add, dishId, claims, count };
}

const cook = (u) => ({ id: u.id, name: u.name });

describe('меню: кто видит и добавляет (078)', () => {
  let z;
  before(async () => {
    z = await world();
  });

  it('участник, администратор и владелец-неучастник видят меню; человек другого события — нет', async () => {
    const empty = { max: { dishes: 100, name: 100 }, dishes: [] };
    for (const u of [anya, adm, boss]) assert.deepEqual(await z.menu(u), empty, u.name);
    const r = await z.call(dima, 'menu.get');
    assert.deepEqual([r.status, r.data.error], [403, NOT_MEMBER]);
    assert.equal((await z.call(dima, 'menu.add', { name: 'Суп' })).status, 403);
  });

  it('добавление сразу с отметкой и без; название — одна строка; порядок — порядок добавления', async () => {
    let m = await z.add(anya, '  Оливье   с\nгорошком ', true);
    m = await z.add(boss, 'Торт');
    const olivier = z.dishId('Оливье с горошком');
    const cake = z.dishId('Торт');
    assert.deepEqual(m.dishes, [
      { id: olivier, name: 'Оливье с горошком', cooks: [cook(anya)], mine: false },
      { id: cake, name: 'Торт', cooks: [], mine: false },
    ]);
    assert.deepEqual((await z.menu(anya)).dishes.map((d) => [d.name, d.mine]), [['Оливье с горошком', true], ['Торт', false]]);
  });

  it('то же название без учёта регистра и «ё» — отказ; пустое и длиннее 100 — отказ', async () => {
    await z.add(vera, 'Ёлочка из сыра');
    for (const name of ['ОЛИВЬЕ С ГОРОШКОМ', 'елочка ИЗ сыра', 'торт']) {
      assert.equal((await z.call(borya, 'menu.add', { name, claim: true })).data.error, EXISTS, name);
    }
    for (const name of ['', '   ', 'я'.repeat(101), undefined]) {
      assert.equal((await z.call(borya, 'menu.add', { name })).data.error, NAME_RULE, String(name));
    }
    assert.ok((await z.call(borya, 'menu.add', { name: 'я'.repeat(100) })).data.ok);
    assert.equal(z.claims().filter((c) => c.user_id === borya.id).length, 0, 'отказ — без отметки');
  });

  it('предел — 100 блюд в событии; в другом событии — своё меню', async () => {
    const { w, E } = z;
    const have = z.count('dishes');
    const rows = Array.from({ length: 100 - have }, (_, i) => `(${Number(E)}, 'Блюдо ${i}', 'БЛЮДО ${i}', ${anya.id}, 1)`);
    w.sql(`INSERT INTO dishes (event_id, name, name_key, created_by, created_at) VALUES ${rows.join(', ')}`);
    assert.equal((await z.call(anya, 'menu.add', { name: 'Ещё одно' })).data.error, FULL);
    assert.equal((await z.menu(anya)).dishes.length, 100);
    assert.deepEqual((await z.add(dima, 'Торт', true, z.other)).dishes.map((d) => d.name), ['Торт']);
  });
});

describe('меню: отметки «приготовлю» (078)', () => {
  let z;
  let soup, salad;
  before(async () => {
    z = await world();
    await z.add(adm, 'Суп');
    await z.add(adm, 'Салат');
    soup = z.dishId('Суп');
    salad = z.dishId('Салат');
  });

  it('несколько блюд одним человеком, одно блюдо — несколькими; повтор — без изменений', async () => {
    await z.call(anya, 'menu.claim', { dish: soup, on: true });
    await z.call(anya, 'menu.claim', { dish: salad, on: true });
    await z.call(borya, 'menu.claim', { dish: soup, on: true });
    const r = await z.call(anya, 'menu.claim', { dish: soup, on: true });
    assert.ok(r.data.ok);
    assert.deepEqual(r.data.menu.dishes.map((d) => [d.name, d.cooks, d.mine]), [
      ['Суп', [cook(anya), cook(borya)], true],
      ['Салат', [cook(anya)], true],
    ]);
    assert.equal(z.claims().length, 3);
  });

  it('снять можно только свою: запрос другого человека чужую отметку не трогает', async () => {
    const r = await z.call(vera, 'menu.claim', { dish: soup, on: false });
    assert.ok(r.data.ok);
    await z.call(adm, 'menu.claim', { dish: soup, on: false });
    await z.call(boss, 'menu.claim', { dish: soup, on: false });
    assert.deepEqual(z.claims().filter((c) => c.dish_id === soup).map((c) => c.user_id), [anya.id, borya.id]);
    await z.call(anya, 'menu.claim', { dish: soup, on: false });
    await z.call(anya, 'menu.claim', { dish: soup, on: false });
    assert.deepEqual(z.claims().filter((c) => c.dish_id === soup).map((c) => c.user_id), [borya.id]);
  });

  it('организатор-неучастник тоже отмечает; блюда нет (или оно чужого события) — отказ при отметке, снятие — успех', async () => {
    await z.call(boss, 'menu.claim', { dish: salad, on: true });
    assert.deepEqual((await z.menu(boss)).dishes.find((d) => d.id === salad).cooks, [cook(anya), cook(boss)]);
    assert.equal((await z.call(anya, 'menu.claim', { dish: 999999, on: true })).data.error, GONE);
    const foreign = (await z.add(dima, 'Пирог', false, z.other)) && z.dishId('Пирог', z.other);
    assert.equal((await z.call(anya, 'menu.claim', { dish: foreign, on: true })).data.error, GONE);
    assert.equal(z.claims(z.other).length, 0);
    assert.ok((await z.call(anya, 'menu.claim', { dish: 999999, on: false })).data.ok);
  });
});

describe('меню: переименование (080)', () => {
  let z;
  let soup;
  before(async () => {
    z = await world();
    await z.add(adm, 'Суп');
    await z.add(anya, 'Салат', true);
    soup = z.dishId('Суп');
    await z.call(borya, 'menu.claim', { dish: soup, on: true });
  });

  it('любой человек события — любое блюдо, и отмеченное другими: отметки, автор и место прежние, название — одна строка', async () => {
    for (const [u, name] of [[vera, '  Борщ  со\nсметаной '], [boss, 'Щи'], [adm, 'Уха']]) {
      const r = await z.call(u, 'menu.rename', { dish: soup, name });
      assert.ok(r.data.ok, u.name);
      assert.deepEqual(r.data.menu.dishes.map((d) => [d.id, d.name, d.cooks]), [
        [soup, name.trim().split(/\s+/).join(' '), [cook(borya)]],
        [z.dishId('Салат'), 'Салат', [cook(anya)]],
      ]);
    }
    assert.equal(z.w.query('SELECT created_by FROM dishes WHERE id = ?', soup)[0].created_by, adm.id);
    assert.equal(z.w.query('SELECT name_key FROM dishes WHERE id = ?', soup)[0].name_key, 'УХА');
    assert.equal((await z.call(dima, 'menu.rename', { dish: soup, name: 'Чужой' })).status, 403);
  });

  it('название другого блюда — отказ; регистр своего и то же название — успех; прежнее название снова свободно', async () => {
    assert.equal((await z.call(vera, 'menu.rename', { dish: soup, name: 'САЛАТ' })).data.error, EXISTS);
    for (const name of ['', '  ', 'я'.repeat(101), undefined]) {
      assert.equal((await z.call(vera, 'menu.rename', { dish: soup, name })).data.error, NAME_RULE, String(name));
    }
    assert.equal(z.w.query('SELECT name FROM dishes WHERE id = ?', soup)[0].name, 'Уха');
    for (const name of ['УХА', 'УХА', 'Уха царская']) assert.ok((await z.call(vera, 'menu.rename', { dish: soup, name })).data.ok, name);
    assert.ok((await z.call(vera, 'menu.add', { name: 'уха' })).data.ok);
  });

  it('удалённое блюдо и блюдо чужого события — отказ без записи; журнала и сообщений нет', async () => {
    await z.add(dima, 'Пирог', false, z.other);
    const foreign = z.dishId('Пирог', z.other);
    const sent = z.w.calls.filter((c) => c.method === 'sendMessage').length;
    for (const dish of [999999, foreign, undefined]) {
      assert.equal((await z.call(anya, 'menu.rename', { dish, name: 'Кекс' })).data.error, GONE, String(dish));
    }
    assert.equal(z.dishId('Пирог', z.other), foreign);
    assert.equal(z.w.calls.filter((c) => c.method === 'sendMessage').length, sent);
    assert.deepEqual(z.w.query("SELECT action FROM audit WHERE action LIKE 'menu%' OR action LIKE 'dish%'"), []);
  });
});

describe('меню: удаление (078, 080)', () => {
  let z;
  before(async () => {
    z = await world();
  });

  it('любой человек события удаляет своё и чужое блюдо — и свою отметку с ним; человек другого события — нет', async () => {
    for (const [author, u] of [[anya, anya], [anya, borya], [adm, vera], [vera, boss]]) {
      await z.add(author, 'Холодец');
      const id = z.dishId('Холодец');
      await z.call(u, 'menu.claim', { dish: id, on: true });
      assert.equal((await z.call(dima, 'menu.delete', { dish: id })).status, 403);
      const r = await z.call(u, 'menu.delete', { dish: id });
      assert.ok(r.data.ok, `${author.name} → ${u.name}`);
      assert.deepEqual(r.data.menu.dishes, []);
      assert.equal(z.claims().length, 0);
    }
  });

  it('блюдо с чужой отметкой не удалить никому — ни добавившему, ни администратору, ни владельцу', async () => {
    await z.add(anya, 'Пельмени', true);
    const id = z.dishId('Пельмени');
    await z.call(borya, 'menu.claim', { dish: id, on: true });
    for (const u of [anya, vera, adm, boss]) assert.equal((await z.call(u, 'menu.delete', { dish: id })).data.error, TAKEN, u.name);
    assert.deepEqual(z.claims().map((c) => c.user_id), [anya.id, borya.id]);
    await z.call(anya, 'menu.claim', { dish: id, on: false });
    assert.equal((await z.call(anya, 'menu.delete', { dish: id })).data.error, TAKEN, 'Боря ещё готовит');
    await z.call(borya, 'menu.claim', { dish: id, on: false });
    assert.ok((await z.call(vera, 'menu.delete', { dish: id })).data.ok, 'никто не готовит — удаляет любой');
    assert.equal(z.count('dishes'), 0);
  });

  it('повторное удаление и удаление несуществующего — успех без изменений; журнала и сообщений нет', async () => {
    const { w, E } = z;
    await z.add(vera, 'Сельдь под шубой');
    const id = z.dishId('Сельдь под шубой');
    const sent = w.calls.filter((c) => c.method === 'sendMessage').length;
    assert.ok((await z.call(vera, 'menu.delete', { dish: id })).data.ok);
    assert.ok((await z.call(vera, 'menu.delete', { dish: id })).data.ok);
    assert.ok((await z.call(vera, 'menu.delete', { dish: 999999 })).data.ok);
    assert.equal(w.calls.filter((c) => c.method === 'sendMessage').length, sent);
    assert.deepEqual(w.query("SELECT action FROM audit WHERE event_id = ? AND (action LIKE 'menu%' OR action LIKE 'dish%')", E), []);
  });
});

describe('меню: одновременные вызовы — один результат (078)', () => {
  const ok = (rs) => rs.filter((r) => r.data.ok).length;

  it('два нажатия «Добавить» в одну миллисекунду — одно блюдо, одна отметка', async () => {
    const z = await world();
    const rs = await z.w.together([1, 2].map(() => () => z.call(anya, 'menu.add', { name: 'Оливье', claim: true })), { sameMoment: true });
    assert.equal(ok(rs), 1);
    assert.equal(rs.find((r) => !r.data.ok).data.error, EXISTS);
    assert.equal(z.count('dishes'), 1);
    assert.deepEqual(z.claims().map((c) => c.user_id), [anya.id]);
  });

  it('двое добавляют одно блюдо — одно блюдо, отметка только у успевшего', async () => {
    const z = await world();
    const rs = await z.w.together([anya, borya].map((u) => () => z.call(u, 'menu.add', { name: 'Торт', claim: true })));
    assert.equal(ok(rs), 1);
    assert.equal(z.count('dishes'), 1);
    assert.equal(z.claims().length, 1);
    const winner = rs[0].data.ok ? anya : borya;
    assert.deepEqual(z.claims().map((c) => c.user_id), [winner.id]);
  });

  it('удаление ↔ чужая отметка в обоих порядках: либо блюда нет и отметки нет, либо блюдо с отметкой и отказ', async () => {
    for (const writeOrder of [[0, 1], [1, 0]]) {
      const z = await world();
      await z.add(anya, 'Сало');
      const id = z.dishId('Сало');
      const [del, claim] = await z.w.together([
        () => z.call(anya, 'menu.delete', { dish: id }),
        () => z.call(borya, 'menu.claim', { dish: id, on: true }),
      ], { writeOrder });
      if (z.count('dishes')) {
        assert.equal(del.data.error, TAKEN, `порядок ${writeOrder}`);
        assert.ok(claim.data.ok);
        assert.deepEqual(z.claims().map((c) => c.user_id), [borya.id]);
      } else {
        assert.ok(del.data.ok, `порядок ${writeOrder}`);
        assert.equal(claim.data.error, GONE);
        assert.equal(z.claims().length, 0, 'отметки удалённого блюда не осталось');
      }
    }
  });

  it('080: переименование ↔ добавление того же названия и двое в одно название — одно блюдо с ним, второму отказ', async () => {
    for (const writeOrder of [[0, 1], [1, 0]]) {
      const z = await world();
      await z.add(anya, 'Сок');
      await z.add(anya, 'Чай');
      const [juice, tea] = [z.dishId('Сок'), z.dishId('Чай')];
      const rename = (u, dish) => () => z.call(u, 'menu.rename', { dish, name: 'Морс' });
      for (const other of [() => z.call(borya, 'menu.add', { name: 'морс' }), rename(borya, tea)]) {
        const rs = await z.w.together([rename(vera, juice), other], { writeOrder });
        assert.equal(ok(rs), 1, `порядок ${writeOrder}`);
        assert.equal(rs.find((r) => !r.data.ok).data.error, EXISTS);
        assert.equal(z.w.query("SELECT COUNT(*) AS n FROM dishes WHERE name_key = 'МОРС'")[0].n, 1);
        z.w.sql("UPDATE dishes SET name = 'Сок', name_key = 'СОК' WHERE id = " + juice);
        z.w.sql("UPDATE dishes SET name = 'Чай', name_key = 'ЧАЙ' WHERE id = " + tea);
        z.w.sql("DELETE FROM dishes WHERE name_key = 'МОРС'");
      }
    }
  });

  it('080: переименование ↔ удаление — блюда нет: удалившему успех, переименовавшему успех или «уже нет»', async () => {
    for (const writeOrder of [[0, 1], [1, 0]]) {
      const z = await world();
      await z.add(anya, 'Квас');
      const id = z.dishId('Квас');
      const [ren, del] = await z.w.together([
        () => z.call(vera, 'menu.rename', { dish: id, name: 'Компот' }),
        () => z.call(borya, 'menu.delete', { dish: id }),
      ], { writeOrder });
      assert.ok(del.data.ok);
      assert.equal(z.count('dishes'), 0);
      if (!ren.data.ok) assert.equal(ren.data.error, GONE);
    }
  });

  it('отметка ×2 и снятие ×2 одного человека в одну миллисекунду — одна строка / ни одной', async () => {
    const z = await world();
    await z.add(adm, 'Компот');
    const id = z.dishId('Компот');
    const on = await z.w.together([1, 2].map(() => () => z.call(vera, 'menu.claim', { dish: id, on: true })), { sameMoment: true });
    assert.equal(ok(on), 2);
    assert.equal(z.claims().length, 1);
    const off = await z.w.together([1, 2].map(() => () => z.call(vera, 'menu.claim', { dish: id, on: false })), { sameMoment: true });
    assert.equal(ok(off), 2);
    assert.equal(z.claims().length, 0);
  });

  it('удаление ×2 — оба успех, блюда нет', async () => {
    const z = await world();
    await z.add(adm, 'Морс', true);
    const id = z.dishId('Морс');
    const rs = await z.w.together([1, 2].map(() => () => z.call(adm, 'menu.delete', { dish: id })), { sameMoment: true });
    assert.equal(ok(rs), 2);
    assert.equal(z.count('dishes') + z.count('dish_claims'), 0);
  });
});

describe('меню: данные уходят с человеком и событием (078, REGISTRY)', () => {
  const ready = async () => {
    const z = await world();
    await z.add(anya, 'Оливье', true);
    await z.add(vera, 'Торт', true);
    await z.call(anya, 'menu.claim', { dish: z.dishId('Торт'), on: true });
    return z;
  };

  it('выход и удаление участника — его отметки уходят, его блюда остаются', async () => {
    const z = await ready();
    await z.w.api(anya, 'event.leave', { event: z.E, confirm: 'ВЫЙТИ' });
    await z.w.api(boss, 'admin.remove', { event: z.E, id: vera.id });
    assert.equal(z.claims().length, 0);
    assert.deepEqual((await z.menu(adm)).dishes.map((d) => [d.name, d.cooks]), [['Оливье', []], ['Торт', []]]);
  });

  it('перенос участия — отметки и авторство переходят на новый аккаунт', async () => {
    const z = await ready();
    await z.w.api(boss, 'admin.transfer', { from: anya.id, to: dima.id });
    assert.deepEqual(z.claims().map((c) => c.user_id).sort(), [dima.id, dima.id, vera.id].sort());
    assert.equal(z.w.query('SELECT created_by FROM dishes WHERE name = ?', 'Оливье')[0].created_by, dima.id);
    const m = await z.menu(dima);
    assert.deepEqual(m.dishes.map((d) => d.mine), [true, true]);
  });

  it('полный сброс и удаление события — меню нет', async () => {
    const z = await ready();
    await z.w.api(boss, 'admin.reset.full', { event: z.E, confirm: 'СБРОС' });
    assert.equal(z.count('dishes') + z.count('dish_claims'), 0);
    await z.add(adm, 'Суп', true);
    await z.w.api(boss, 'admin.event.delete', { event: z.E, confirm: 'УДАЛИТЬ' });
    assert.equal(z.count('dishes') + z.count('dish_claims'), 0);
  });

  it('завершённое событие: меню видно, менять нельзя', async () => {
    const z = await ready();
    await z.w.api(boss, 'admin.event.finish', { event: z.E });
    assert.equal((await z.menu(anya)).dishes.length, 2);
    const id = z.dishId('Оливье');
    for (const [action, body] of [['menu.add', { name: 'Суп' }], ['menu.claim', { dish: id, on: false }],
      ['menu.rename', { dish: id, name: 'Винегрет' }], ['menu.delete', { dish: id }]]) {
      assert.equal((await z.call(anya, action, body)).data.error, CLOSED, action);
    }
    assert.equal(z.claims().length, 3);
  });
});

describe('меню: запросы (078)', () => {
  it('каждое действие — не больше 6 запросов к базе, без полного просмотра таблиц', async () => {
    const z = await world();
    const { w } = z;
    await z.add(anya, 'Оливье', true);
    const id = z.dishId('Оливье');
    const calls = [
      () => z.call(borya, 'menu.get'),
      () => z.call(borya, 'menu.add', { name: 'Торт', claim: true }),
      () => z.call(borya, 'menu.claim', { dish: id, on: true }),
      () => z.call(borya, 'menu.claim', { dish: id, on: false }),
      () => z.call(borya, 'menu.rename', { dish: id, name: 'Винегрет' }),
      () => z.call(anya, 'menu.delete', { dish: id }),
    ];
    for (const run of calls) {
      const list = await statementsDuring(w, async () => {
        const r = await run();
        assert.ok(r.data.ok, JSON.stringify(r.data));
        assert.ok(w.last.db <= 6, `запросов к базе: ${w.last.db}`);
      });
      const own = list.filter((sql) => /dish/.test(sql));
      assert.ok(own.length, 'операторы меню');
      assert.deepEqual(own.flatMap((sql) => fullScans(w.DB.sqlite, sql, { tables: ['settings', 'outbox'] })), []);
    }
  });
});

describe('меню: приложение (078, по склейке)', () => {
  it('«Управление» — вкладка во всю ширину над строкой вкладок, «Меню» — после «Инфо»', () => {
    assert.match(APP, /tabs\.push\(\['info', 'ℹ️', t\('app\.event\.tab\.info'\)\], \['menu', '🍽', t\('app\.event\.tab\.menu'\)\]\);/);
    assert.match(APP, /const admin = state\.me\.is_admin \? \[tab\(\['admin', '🛠', t\('app\.event\.tab\.admin'\)\], true\)\] : \[\];/);
    assert.match(APP, /nav\.replaceChildren\(\.\.\.admin, h\('div', \{ class: 'ds-tabs__row' \}, \.\.\.tabsList\(\)\.map\(\(x\) => tab\(x\)\)\)\);/);
    assert.ok(!/tabs\.push\(\['admin'/.test(APP), '«Управление» не в строке вкладок');
    assert.match(APP, /menu: renderMenu, admin: renderAdmin \}\[state\.tab\]/);
  });

  it('экран: под screen; отметка — bindToggle; удаление: чужие отметки — без запроса, иначе окно подтверждения', () => {
    assert.match(APP, /const renderMenu = screen\(async \(\) => \{/);
    assert.match(APP, /bindToggle\(box, \(on\) => act\('menu\.claim', \{ dish: dish\.id, on \}\)\)/);
    const remove = APP.slice(APP.indexOf('async function removeDish('), APP.indexOf('function dishRow('));
    assert.ok(remove.indexOf("t('app.event.menu.taken')") < remove.indexOf('confirmBox('), 'чужие отметки — до окна подтверждения');
    assert.match(remove, /confirmBox\(t\('app\.event\.menu\.deleteConfirm', \{ name: dish\.name \}\)\)/);
    assert.match(APP, /load\(eapi\('menu\.get'\)\)/);
  });

  it('080: «⋯» — у каждой строки идущего события, ведёт в шторку «Изменить» / «Удалить»; «✕» и can_delete нет', () => {
    const screen = APP.slice(APP.indexOf('const renderMenu = screen('), APP.indexOf('// Новое блюдо: поле'));
    assert.match(screen, /if \(open\) row\.append\(h\('button', \{ class: 'ds-icon-btn', title: t\('app\.event\.menu\.actions'\), onclick: \(e\) => dishMenu\(e\.currentTarget, dish\) \}, '⋯'\)\);/);
    assert.ok(!/✕|can_delete/.test(screen));
    assert.match(screen, /del\.addEventListener\('click', \(\) => \{ closeSheet\(\); removeDish\(btn, dish\); \}\);/);
    assert.match(screen, /await act\('menu\.rename', \{ dish: dish\.id, name \}\);/);
  });

  it('080: «Все блюда» / «Только мои» — сегменты над списком, выбран один, по своей отметке, без запроса', () => {
    assert.match(APP, /let shown = d\.menu, onlyMine = false;/);
    assert.match(APP, /onclick: \(\) => \{ onlyMine = on; paint\(\); \},/);
    assert.match(APP, /const dishes = onlyMine \? menu\.dishes\.filter\(\(x\) => x\.mine\) : menu\.dishes;/);
    assert.match(APP, /'ds-hint--inset'\) : null, seg, list\]\.filter\(Boolean\)\)/);
  });

  it('079: «Я приготовлю» — подпись с полосой нажатия (ds-check--target); другие флажки приложения — прежние', () => {
    assert.match(APP, /h\('label', \{ class: 'ds-check ds-check--target' \}, mine, t\('app\.event\.menu\.cookCheck'\)\)/);
    assert.equal((APP.match(/ds-check--target/g) || []).length, 1);
  });
});
