// Конкурс на празднике (067, specs/067-party-contest/): организатор раздаёт играющим случайные роли из своего списка —
// каждому одну, каждое поле — одному (одинаковые тексты — разные поля). Играющие — зарегистрированные участники без
// отметки «Не учитывать». Права и «событие идёт» проверены в api.js. Записи — пакетами atomic (src/claim.js): изменения
// захватывают новую версию от прочитанной (version: «захват мой»), создание и удаление — по прежнему состоянию.
// Участник видит только свою роль (event.get), организатор — статусы и роль по запросу «Показать роль».

import { atomic } from './claim.js';
import { cleanText, oneLine, randomCode, msg, q, appKeyboard } from './format.js';
import { no } from './result.js';
import { tx } from './i18n/index.js';

export const CONTEST_MAX = Object.freeze({ items: 200, item: 100, address: 1000 });

export const contestQuery = (db, eventId) => db.prepare('SELECT * FROM contests WHERE event_id = ?').bind(eventId);
// Розданные роли без текстов — статусы «знает роль» для панели
export const contestSeenQuery = (db, eventId) => db.prepare('SELECT user_id, seen_at FROM contest_roles WHERE event_id = ?').bind(eventId);
// Своя роль участника, обращение и версия раздачи
export const myContestQuery = (db, eventId, userId) => db.prepare(
  `SELECT r.role, r.seen_at, c.address, c.token FROM contest_roles r JOIN contests c ON c.event_id = r.event_id
    WHERE r.event_id = ? AND r.user_id = ?`
).bind(eventId, userId);
const skipsQuery = (db, eventId) => db.prepare('SELECT user_id FROM contest_skips WHERE event_id = ?').bind(eventId);
// Кто может играть: зарегистрированные участники события
const peopleQuery = (db, eventId) => db.prepare(
  `SELECT m.user_id, u.name, u.username FROM members m JOIN users u ON u.tg_id = m.user_id
    WHERE m.event_id = ? AND u.registered = 1`
).bind(eventId);

const ACTIVE = "EXISTS (SELECT 1 FROM events WHERE id = ? AND status = 'active')";
const MEMBER_STILL = 'EXISTS (SELECT 1 FROM members WHERE event_id = ? AND user_id = ?)';
const byName = (a, b) => String(a.name).localeCompare(String(b.name), 'ru') || a.user_id - b.user_id;

function itemsOf(json) {
  try {
    const list = JSON.parse(json);
    return Array.isArray(list) ? list.map(String) : [];
  } catch {
    return [];
  }
}

// Обращение и роли из запроса: пустые поля не роли; роль — одна строка
function contestInput(body) {
  const address = cleanText(body.address);
  if (address.length > CONTEST_MAX.address) return { error: tx('common.tooLong', { n: address.length, max: CONTEST_MAX.address }) };
  const items = (Array.isArray(body.items) ? body.items : []).map((x) => oneLine(x)).filter(Boolean);
  if (items.length > CONTEST_MAX.items) return { error: tx('contest.tooMany', { max: CONTEST_MAX.items }) };
  const long = items.findIndex((x) => x.length > CONTEST_MAX.item);
  if (long >= 0) return { error: tx('contest.itemLong', { n: long + 1, max: CONTEST_MAX.item }) };
  return { address, items, json: JSON.stringify(items) };
}

async function readState(ctx, ev, more = {}) {
  const { db } = ctx;
  const r = await ctx.read({
    contest: contestQuery(db, ev.id), skips: skipsQuery(db, ev.id), roles: contestSeenQuery(db, ev.id), people: peopleQuery(db, ev.id), ...more,
  });
  return { ...r, c: r.contest[0] ?? null };
}

function view({ c, people, skips, roles }) {
  if (!c) return null;
  const skip = new Set(skips.map((r) => r.user_id));
  const seen = new Map(roles.map((r) => [r.user_id, !!r.seen_at]));
  return {
    address: c.address, items: itemsOf(c.items), version: c.version, token: c.token, drawn_at: c.drawn_at,
    people: [...people].sort(byName).map((p) => ({
      id: p.user_id, name: p.name, username: p.username, skip: skip.has(p.user_id), role: seen.has(p.user_id), seen: !!seen.get(p.user_id),
    })),
  };
}

// admin.contest.get и ответ изменений: конкурс события или null
export async function contestView(ctx, ev) {
  return view(await readState(ctx, ev));
}

// Захват новой версии от прочитанной — первым в пакете; остальные операторы — пока версия наша. set — что ещё поменять
function claimVersion(db, ev, c, set = {}) {
  const version = randomCode(16);
  const a = atomic(db, 'EXISTS (SELECT 1 FROM contests WHERE event_id = ? AND version = ?)', ev.id, version);
  const cols = Object.keys(set);
  a.claim(db.prepare(`UPDATE contests SET version = ?${cols.map((k) => `, ${k} = ?`).join('')}
      WHERE event_id = ? AND version = ? AND ${ACTIVE}`).bind(version, ...Object.values(set), ev.id, c.version, ev.id));
  return a;
}

// Проигравший захват: состояние уже такое, как просили (same), — успех без записи, иначе конкурс поменяли
async function afterLost(ctx, ev, same) {
  const now = await readState(ctx, ev);
  if (!now.c) return no(tx('contest.none'));
  return same(now) ? { ok: true, contest: view(now) } : no(tx('contest.changed'));
}

export async function createContest(ctx, ev) {
  const { db, me } = ctx;
  const a = atomic(db, `NOT EXISTS (SELECT 1 FROM contests WHERE event_id = ?) AND ${ACTIVE}`, ev.id, ev.id);
  a.audit(ev.id, me.tg_id, 'contest.create');
  a.claim(a.select('INSERT INTO contests (event_id, version, created_by, created_at) SELECT ?, ?, ?, ?', ev.id, randomCode(16), me.tg_id, Date.now()));
  const won = (await a.run()).won;
  const s = await readState(ctx, ev);
  if (!won) return no(tx(s.c ? 'contest.exists' : 'api.closed'));
  return { ok: true, contest: view(s) };
}

// Обращение и роли; без изменений — успех без записи
export async function saveContest(ctx, ev, body) {
  const input = contestInput(body);
  if (input.error) return no(input.error);
  const s = await readState(ctx, ev);
  if (!s.c) return no(tx('contest.none'));
  const same = ({ c }) => c.address === input.address && c.items === input.json;
  if (same(s)) return { ok: true, contest: view(s) };
  const a = claimVersion(ctx.db, ev, s.c, { address: input.address, items: input.json });
  const details = tx('contest.audit.items', { n: input.items.length });
  a.audit(ev.id, ctx.me.tg_id, 'contest.save', details);
  if (!(await a.run()).won) return afterLost(ctx, ev, same);
  return { ok: true, contest: await contestView(ctx, ev) };
}

// «Не учитывать»: отмеченные — только зарегистрированные участники события; набор заменяется целиком
export async function skipContest(ctx, ev, body) {
  const s = await readState(ctx, ev);
  if (!s.c) return no(tx('contest.none'));
  const allowed = new Set(s.people.map((p) => p.user_id));
  const want = [...new Set((Array.isArray(body.ids) ? body.ids : []).map(Number))].filter((id) => allowed.has(id)).sort((x, y) => x - y);
  const same = ({ skips }) => skips.map((r) => r.user_id).sort((x, y) => x - y).join() === want.join();
  if (same(s)) return { ok: true, contest: view(s) };
  const a = claimVersion(ctx.db, ev, s.c);
  a.where('DELETE FROM contest_skips WHERE event_id = ?', ev.id);
  for (const id of want) a.and(MEMBER_STILL, ev.id, id).select('INSERT INTO contest_skips (event_id, user_id) SELECT ?, ?', ev.id, id);
  const details = tx('contest.audit.skips', { n: want.length });
  a.audit(ev.id, ctx.me.tg_id, 'contest.skip', details);
  if (!(await a.run()).won) return afterLost(ctx, ev, same);
  return { ok: true, contest: await contestView(ctx, ev) };
}

function shuffled(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Раздача — от версии, которую видел организатор (body.version): обращение и роли с экрана сохраняются той же записью.
// Роли и сообщения — только тем, кто ещё участник в момент записи; сообщение — без текста роли
export async function drawContest(ctx, ev, body) {
  const { db, me } = ctx;
  const input = contestInput(body);
  if (input.error) return no(input.error);
  const s = await readState(ctx, ev, { settings: true });
  if (!s.c) return no(tx('contest.none'));
  if (body.version !== s.c.version) return no(tx('contest.changed'));
  const skip = new Set(s.skips.map((r) => r.user_id));
  const players = s.people.filter((p) => !skip.has(p.user_id));
  if (!players.length) return no(tx('contest.noPlayers'));
  if (input.items.length < players.length) return no(tx('contest.fewItems', { items: input.items.length, players: players.length }));
  const roles = shuffled(input.items);
  const text = tx(s.c.token ? 'contest.redrawn' : 'contest.drawn', { title: q(ev) });
  const button = appKeyboard(s.settings, tx('contest.button'), { event: ev.id, tab: 'info' });
  const token = randomCode(16);
  const a = atomic(db, 'EXISTS (SELECT 1 FROM contests WHERE event_id = ? AND version = ?)', ev.id, token);
  a.claim(db.prepare(`UPDATE contests SET version = ?, token = ?, drawn_at = ?, address = ?, items = ?
      WHERE event_id = ? AND version = ? AND ${ACTIVE}`).bind(token, token, Date.now(), input.address, input.json, ev.id, s.c.version, ev.id));
  a.where('DELETE FROM contest_roles WHERE event_id = ?', ev.id);
  players.forEach((p, i) => {
    const still = a.and(MEMBER_STILL, ev.id, p.user_id);
    still.select('INSERT INTO contest_roles (event_id, user_id, role, seen_at) SELECT ?, ?, ?, 0', ev.id, p.user_id, roles[i]);
    still.enqueue(p.user_id, msg(text, button));
  });
  const details = tx('contest.audit.drawn', { n: players.length });
  a.audit(ev.id, me.tg_id, 'contest.draw', details);
  if (!(await a.run()).won) return no(tx('contest.changed'));
  return { ok: true, count: players.length, contest: await contestView(ctx, ev) };
}

// Роли, отметки и сам конкурс (последним); второй из одновременных — «конкурса нет»
export async function deleteContest(ctx, ev) {
  const a = atomic(ctx.db, 'EXISTS (SELECT 1 FROM contests WHERE event_id = ?)', ev.id);
  a.audit(ev.id, ctx.me.tg_id, 'contest.delete');
  a.where('DELETE FROM contest_roles WHERE event_id = ?', ev.id);
  a.where('DELETE FROM contest_skips WHERE event_id = ?', ev.id);
  a.claim(a.where('DELETE FROM contests WHERE event_id = ?', ev.id));
  return (await a.run()).won ? { ok: true } : no(tx('contest.none'));
}

// «Показать роль»: роль участника — организатору; статус участника не меняется, журнала нет
export async function contestRole(ctx, ev, rawId) {
  const row = await ctx.db.prepare(
    'SELECT r.role, u.name FROM contest_roles r JOIN users u ON u.tg_id = r.user_id WHERE r.event_id = ? AND r.user_id = ?'
  ).bind(ev.id, Number(rawId) || 0).first();
  return row ? { ok: true, name: row.name, role: row.role } : no(tx('contest.noRole'));
}

// Участник открыл свою роль: отметка — только роли той раздачи, которую он видел (token)
export async function markContestSeen(ctx, ev, body) {
  const { db, me } = ctx;
  const token = String(body.token ?? '');
  const r = await db.prepare(`UPDATE contest_roles SET seen_at = ? WHERE event_id = ? AND user_id = ? AND seen_at = 0
      AND EXISTS (SELECT 1 FROM contests WHERE event_id = ? AND token = ? AND token != '')`)
    .bind(Date.now(), ev.id, me.tg_id, ev.id, token).run();
  if (r.meta.changes) return { ok: true };
  const mine = await myContestQuery(db, ev.id, me.tg_id).first();
  return mine && token && mine.token === token ? { ok: true } : no(tx('contest.stale'));
}

// Участнику (event.get): своя роль, обращение, знает ли он её; без роли — null
export const myContestView = (row) => (row ? { address: row.address, role: row.role, seen: !!row.seen_at, token: row.token } : null);

// Панели (admin.state): есть ли конкурс, когда разданы роли, сколько ещё не знают своей
export function contestPanelView(c, roles) {
  if (!c) return null;
  return { drawn_at: c.drawn_at, roles: roles.length, unseen: roles.filter((r) => !r.seen_at).length };
}
