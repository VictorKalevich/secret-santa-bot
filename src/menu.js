// Меню праздника (078, specs/078-party-menu/): блюда события и кто что приготовит. Блюдо добавляет любой человек события
// (участник или организатор — роль VIEWER в api.js) и может сразу взять его на себя; «приготовлю» — своя отметка: одно
// блюдо берут сколько угодно человек, снять отметку может только отметивший. Переименовать и удалить блюдо — любой человек
// события (080); удалить — пока его не отметил никто, кроме удаляющего: иначе удаление сняло бы чужую отметку. Роль и
// «событие идёт» проверены в api.js, «идёт» в момент записи — ещё раз. Журнала и сообщений нет. Контракты —
// contracts/menu-api.md, specs/080-dish-menu-filter/contracts/dish-menu.md.

import { atomic } from './claim.js';
import { oneLine, displayName } from './format.js';
import { no } from './result.js';
import { tx, foldWord } from './i18n/index.js';

export const MENU_MAX = Object.freeze({ dishes: 100, name: 100 });

const ACTIVE = "EXISTS (SELECT 1 FROM events WHERE id = ? AND status = 'active')";
// Отметки блюда кроме человека — удаление их не трогает
const OTHERS = 'EXISTS (SELECT 1 FROM dish_claims WHERE dish_id = ? AND user_id != ?)';

export const dishesQuery = (db, eventId) => db.prepare('SELECT id, name FROM dishes WHERE event_id = ? ORDER BY id').bind(eventId);
export const claimsQuery = (db, eventId) => db.prepare(
  `SELECT c.dish_id, c.user_id, u.name, u.username FROM dish_claims c JOIN users u ON u.tg_id = c.user_id
    WHERE c.event_id = ? ORDER BY c.created_at, c.user_id`
).bind(eventId);
const statusQuery = (db, eventId) => db.prepare('SELECT status FROM events WHERE id = ?').bind(eventId);

const readMenu = (ctx, ev) => ctx.read({ dishes: dishesQuery(ctx.db, ev.id), claims: claimsQuery(ctx.db, ev.id), status: statusQuery(ctx.db, ev.id) });
const stillActive = (s) => s.status[0]?.status === 'active';

function view(ctx, { dishes, claims }) {
  const me = ctx.me.tg_id;
  const cooks = new Map(dishes.map((d) => [d.id, []]));
  for (const c of claims) cooks.get(c.dish_id)?.push({ id: c.user_id, name: displayName(c) });
  return {
    max: MENU_MAX,
    dishes: dishes.map((d) => ({
      id: d.id,
      name: d.name,
      cooks: cooks.get(d.id),
      mine: cooks.get(d.id).some((c) => c.id === me),
    })),
  };
}

// menu.get и ответ изменений
export async function menuView(ctx, ev) {
  return view(ctx, await readMenu(ctx, ev));
}

const menuOk = async (ctx, ev) => ({ ok: true, menu: await menuView(ctx, ev) });

// Новое блюдо; claim — сразу «приготовлю». Захват — вставка блюда (идёт, такого нет, меньше предела); отметка — блюду
// этого вызова: того же автора в ту же миллисекунду (второе нажатие в ту же миллисекунду — то же блюдо и та же отметка)
export async function addDish(ctx, ev, body) {
  const { db, me } = ctx;
  const name = oneLine(body.name);
  if (!name || name.length > MENU_MAX.name) return no(tx('menu.nameRule', { max: MENU_MAX.name }));
  const key = foldWord(name);
  const now = Date.now();
  const a = atomic(db, `${ACTIVE} AND NOT EXISTS (SELECT 1 FROM dishes WHERE event_id = ? AND name_key = ?)
      AND (SELECT COUNT(*) FROM dishes WHERE event_id = ?) < ?`, ev.id, ev.id, key, ev.id, MENU_MAX.dishes);
  a.claim(a.select('INSERT INTO dishes (event_id, name, name_key, created_by, created_at) SELECT ?, ?, ?, ?, ?', ev.id, name, key, me.tg_id, now));
  if (body.claim) {
    a.add(db.prepare(`INSERT OR IGNORE INTO dish_claims (dish_id, event_id, user_id, created_at)
        SELECT id, event_id, ?, ? FROM dishes WHERE event_id = ? AND name_key = ? AND created_by = ? AND created_at = ?`)
      .bind(me.tg_id, now, ev.id, key, me.tg_id, now));
  }
  const won = (await a.run()).won;
  const s = await readMenu(ctx, ev);
  if (won) return { ok: true, menu: view(ctx, s) };
  if (s.dishes.some((d) => foldWord(d.name) === key)) return no(tx('menu.exists'));
  if (s.dishes.length >= MENU_MAX.dishes) return no(tx('menu.full', { max: MENU_MAX.dishes }));
  return no(tx('api.closed'));
}

// «Приготовлю» (on) и снять свою отметку: одна запись строки вызывающего; повтор — без изменений
export async function claimDish(ctx, ev, body) {
  const { db, me } = ctx;
  const id = Number(body.dish) || 0;
  const on = !!body.on;
  const stmt = on
    ? db.prepare(`INSERT OR IGNORE INTO dish_claims (dish_id, event_id, user_id, created_at)
        SELECT id, event_id, ?, ? FROM dishes WHERE id = ? AND event_id = ? AND ${ACTIVE}`).bind(me.tg_id, Date.now(), id, ev.id, ev.id)
    : db.prepare(`DELETE FROM dish_claims WHERE dish_id = ? AND user_id = ? AND event_id = ? AND ${ACTIVE}`).bind(id, me.tg_id, ev.id, ev.id);
  await stmt.run();
  const s = await readMenu(ctx, ev);
  const dish = s.dishes.find((d) => d.id === id);
  if (on && !dish) return no(tx('menu.gone'));
  const mine = s.claims.some((c) => c.dish_id === id && c.user_id === me.tg_id);
  if (dish && mine !== on && !stillActive(s)) return no(tx('api.closed'));
  return { ok: true, menu: view(ctx, s) };
}

// Новое название (080): любой человек события, любое блюдо; отметки и место в списке прежние. Условия — в самой записи
export async function renameDish(ctx, ev, body) {
  const id = Number(body.dish) || 0;
  const name = oneLine(body.name);
  if (!name || name.length > MENU_MAX.name) return no(tx('menu.nameRule', { max: MENU_MAX.name }));
  const key = foldWord(name);
  const r = await ctx.db.prepare(`UPDATE dishes SET name = ?, name_key = ? WHERE id = ? AND event_id = ? AND ${ACTIVE}
      AND NOT EXISTS (SELECT 1 FROM dishes WHERE event_id = ? AND name_key = ? AND id != ?)`)
    .bind(name, key, id, ev.id, ev.id, ev.id, key, id).run();
  const s = await readMenu(ctx, ev);
  if (r.meta.changes) return { ok: true, menu: view(ctx, s) };
  if (!s.dishes.some((d) => d.id === id)) return no(tx('menu.gone'));
  if (s.dishes.some((d) => d.id !== id && foldWord(d.name) === key)) return no(tx('menu.exists'));
  return no(tx('api.closed'));
}

// Удаление: любой человек события (080); чужих отметок нет — в момент записи. Своя отметка — под тем же условием перед
// блюдом (по прежнему состоянию). Блюда уже нет — успех
export async function deleteDish(ctx, ev, body) {
  const { db, me } = ctx;
  const id = Number(body.dish) || 0;
  const s = await readMenu(ctx, ev);
  if (!s.dishes.some((d) => d.id === id)) return { ok: true, menu: view(ctx, s) };
  const taken = (rows) => rows.some((c) => c.dish_id === id && c.user_id !== me.tg_id);
  if (taken(s.claims)) return no(tx('app.event.menu.taken'));
  const a = atomic(db, `EXISTS (SELECT 1 FROM dishes WHERE id = ? AND event_id = ?) AND NOT ${OTHERS} AND ${ACTIVE}`,
    id, ev.id, id, me.tg_id, ev.id);
  a.where('DELETE FROM dish_claims WHERE dish_id = ?', id);
  a.claim(a.where('DELETE FROM dishes WHERE id = ?', id));
  if ((await a.run()).won) return menuOk(ctx, ev);
  const now = await readMenu(ctx, ev);
  if (!now.dishes.some((d) => d.id === id)) return { ok: true, menu: view(ctx, now) };
  return no(taken(now.claims) ? tx('app.event.menu.taken') : tx('api.closed'));
}
