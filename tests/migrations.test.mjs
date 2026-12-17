// 031: миграция 0008 — только индексы непрочитанных сообщений переписки. На базе с данными не меняет ни одной строки (и
// при повторе), версию схемы не трогает (код от индексов не зависит), подсчёт непрочитанных для «мои события» ищет по
// индексам вместо просмотра таблицы (specs/031-pins-audit-index/, research R4, R5).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { startWorld, restoreFetch } from './support/world.mjs';
import { createMigratedD1, createD1 } from './support/d1-sqlite.mjs';
import { unreadByEventQuery } from '../src/chat.js';

after(restoreFetch);

const SQL = readFileSync(new URL('../migrations/0008_unread_index.sql', import.meta.url), 'utf8');
const INDEXES = ['messages_unread_santa', 'messages_unread_ward'];
const statements = SQL.replace(/--[^\n]*/g, '').split(';').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);

// Текст запроса «мои события» — через подставной prepare (запрос в коде не меняется)
const UNREAD_ME = unreadByEventQuery({ prepare: (sql) => ({ bind: () => sql }) }, 0);
const plan = (sqlite) => sqlite.prepare('EXPLAIN QUERY PLAN ' + UNREAD_ME).all(1).map((r) => r.detail);

test('0008: только CREATE INDEX IF NOT EXISTS по messages — без данных и версии схемы', () => {
  assert.equal(statements.length, 2, statements.join('\n'));
  const names = statements.map((s) => /^CREATE INDEX IF NOT EXISTS (\w+) ON messages \(\w+, read_at\)$/.exec(s)?.[1]);
  assert.deepEqual(names, INDEXES, 'только два индекса');
  assert.doesNotMatch(SQL.replace(/--[^\n]*/g, ''), /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TABLE|settings)\b/i);
});

test('«мои события»: непрочитанные — поиском по двум индексам; без них — просмотр таблицы', () => {
  const db = createMigratedD1();
  const withIndexes = plan(db.sqlite);
  assert.ok(!withIndexes.some((d) => /^SCAN m\b/.test(d)), withIndexes.join('\n'));
  for (const name of INDEXES) assert.ok(withIndexes.some((d) => d.includes(name)), `${name}: ${withIndexes.join(' | ')}`);
  // От противного: база «до 0008» просматривает всю таблицу
  for (const name of INDEXES) db.sqlite.exec(`DROP INDEX ${name}`);
  assert.ok(plan(db.sqlite).some((d) => /^SCAN m\b/.test(d)), 'без индексов — SCAN');
});

// Мир с данными: участники, письма, исключение, закреплённая пара, семья, объявление, жеребьёвка, переписка (прочитанная
// и нет), обращение с ответом, журнал
async function filledWorld() {
  const w = await startWorld();
  const boss = { id: 9001, name: 'Владелец', username: 'boss' };
  const adm = { id: 9002, name: 'Админ', username: 'adm' };
  const p = Array.from({ length: 6 }, (_, i) => ({ id: 100 + i, name: 'Игрок' + (i + 1), username: 'p' + (i + 1) }));
  const s = await w.setup();
  await w.say(boss, '/start ' + s.adminCode);
  await w.say(boss, boss.name);
  const E = (await w.api(boss, 'event.create', { participate: false, title: 'Миграция' })).event.id;
  const code = /start=(inv_[a-z0-9]+)/.exec((await w.api(boss, 'admin.state', { event: E })).settings.invite_link)[1];
  for (const u of [adm, ...p]) {
    await w.say(u, '/start ' + code);
    await w.say(u, u.name);
  }
  await w.api(boss, 'admin.role.grant', { event: E, id: adm.id });
  for (const u of p) await w.api(u, 'wishlist.save', { event: E, text: 'Хочу книгу' });
  await w.api(adm, 'admin.ring', { event: E, on: false });
  await w.api(adm, 'admin.exclusion.add', { event: E, giver: p[0].id, receiver: p[1].id });
  await w.api(boss, 'admin.fixed.add', { event: E, giver: p[2].id, receiver: p[3].id });
  // Семья — строками, как их оставил прежний код (062: действий с семьями нет)
  w.sql(`INSERT INTO families (id, company_id, name, created_at) VALUES (1, 1, 'Ивановы', 1);
    INSERT INTO family_members (company_id, user_id, family_id) VALUES (1, ${p[4].id}, 1), (1, ${p[5].id}, 1)`);
  await w.api(adm, 'admin.announce', { event: E, text: 'Всем привет' });
  await w.api(adm, 'admin.draw', { event: E });
  for (const u of p) await w.api(u, 'ward.get', { event: E });
  await w.api(p[2], 'message.send', { event: E, to: 'ward', text: 'Привет!' });
  await w.api(p[3], 'chat.get', { event: E, with: 'santa' });
  await w.api(p[3], 'message.send', { event: E, to: 'santa', text: 'Спасибо!' });
  await w.api(p[3], 'message.send', { event: E, to: 'santa', text: 'Жду' });
  await w.api(p[0], 'support.send', { event: E, text: 'Помогите' });
  const th = w.query('SELECT id FROM support_threads')[0].id;
  await w.api(adm, 'admin.support.send', { event: E, thread: th, text: 'Сейчас' });
  return { w, readers: [p[2], p[3], adm] };
}

const snapshot = (w) => Object.fromEntries(
  w.query("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .map(({ name }) => [name, w.query(`SELECT * FROM ${name}`).map((r) => JSON.stringify(r)).sort()])
);
const indexNames = (w) => w.query("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'messages' ORDER BY name").map((r) => r.name);

test('база с данными «до 0008»: применение не меняет ни одной строки, повтор — тоже; числа непрочитанных прежние', async () => {
  const { w, readers } = await filledWorld();
  for (const t of ['users', 'events', 'members', 'pairs', 'messages', 'exclusions', 'fixed_pairs', 'families', 'announcements', 'audit', 'support_messages']) {
    assert.ok(w.query(`SELECT COUNT(*) AS n FROM ${t}`)[0].n > 0, `в ${t} есть строки`);
  }
  assert.ok(w.query('SELECT COUNT(*) AS n FROM messages WHERE read_at = 0')[0].n > 0, 'есть непрочитанные');
  for (const name of INDEXES) w.sql(`DROP INDEX ${name}`); // база, к которой 0008 ещё не применена
  const me = async () => Promise.all(readers.map((u) => w.api(u, 'me')));
  const meBefore = await me();
  assert.ok(meBefore.some((r) => r.events.some((e) => e.unread > 0)), 'непрочитанные видны');
  const before = snapshot(w);

  w.sql(SQL);
  assert.deepEqual(snapshot(w), before, 'данные не изменились');
  for (const name of INDEXES) assert.ok(indexNames(w).includes(name), name);
  assert.deepEqual(await me(), meBefore, '«мои события» — те же числа');
  w.sql(SQL);
  assert.deepEqual(snapshot(w), before, 'повтор безопасен');
});

// 037: миграция 0009 — параметр события contacts_on (у всех событий — выключено) и версия схемы 12; строки не меняются
const SQL9 = readFileSync(new URL('../migrations/0009_contacts.sql', import.meta.url), 'utf8');
const statements9 = SQL9.replace(/--[^\n]*/g, '').split(';').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);

test('0009: только колонка events.contacts_on с умолчанием 0 и версия схемы 12', () => {
  assert.deepEqual(statements9, [
    'ALTER TABLE events ADD COLUMN contacts_on INTEGER NOT NULL DEFAULT 0',
    "INSERT INTO settings (key, value) VALUES ('schema', '12') ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ]);
});

test('база с данными «до 0009»: у всех событий contacts_on = 0, остальные строки прежние, версия 12', async () => {
  const { w } = await filledWorld();
  w.sql("ALTER TABLE events DROP COLUMN contacts_on; UPDATE settings SET value = '11' WHERE key = 'schema'");
  const before = snapshot(w);
  w.sql(SQL9);
  const after = snapshot(w);
  const events = w.query('SELECT * FROM events');
  assert.ok(events.length > 0 && events.every((e) => e.contacts_on === 0), 'выключено у всех');
  const withoutContacts = after.events.map((r) => { const { contacts_on, ...rest } = JSON.parse(r); return JSON.stringify(rest); }).sort();
  assert.deepEqual(withoutContacts, before.events, 'события — те же значения');
  const schema = (snap) => snap.settings.map((r) => JSON.parse(r)).find((r) => r.key === 'schema').value;
  assert.equal(schema(before), '11');
  assert.equal(schema(after), '12');
  for (const t of Object.keys(before).filter((t) => t !== 'events' && t !== 'settings')) assert.deepEqual(after[t], before[t], t);
  assert.deepEqual(after.settings.filter((r) => !r.includes('"schema"')), before.settings.filter((r) => !r.includes('"schema"')));
});

// 038: миграция 0010 — значок у имени (users.emoji) и открытка письма (members.card), у всех пусто; версия схемы 13
const SQL10 = readFileSync(new URL('../migrations/0010_looks.sql', import.meta.url), 'utf8');
const statements10 = SQL10.replace(/--[^\n]*/g, '').split(';').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);

test('0010: только колонки users.emoji и members.card с умолчанием пусто и версия схемы 13', () => {
  assert.deepEqual(statements10, [
    "ALTER TABLE users ADD COLUMN emoji TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE members ADD COLUMN card TEXT NOT NULL DEFAULT ''",
    "INSERT INTO settings (key, value) VALUES ('schema', '13') ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ]);
});

test('база с данными «до 0010»: значки и открытки пусты, остальные строки прежние, версия 13', async () => {
  const { w } = await filledWorld();
  w.sql("ALTER TABLE users DROP COLUMN emoji; ALTER TABLE members DROP COLUMN card; UPDATE settings SET value = '12' WHERE key = 'schema'");
  const before = snapshot(w);
  w.sql(SQL10);
  const after = snapshot(w);
  const without = (rows, col) => rows.map((r) => { const { [col]: _, ...rest } = JSON.parse(r); return JSON.stringify(rest); }).sort();
  assert.ok(w.query('SELECT emoji FROM users').every((u) => u.emoji === ''), 'значки пусты');
  assert.ok(w.query('SELECT card FROM members').every((m) => m.card === ''), 'открытки пусты');
  assert.deepEqual(without(after.users, 'emoji'), before.users, 'люди — те же значения');
  assert.deepEqual(without(after.members, 'card'), before.members, 'участия — те же значения');
  const schema = (snap) => snap.settings.map((r) => JSON.parse(r)).find((r) => r.key === 'schema').value;
  assert.equal(schema(before), '12');
  assert.equal(schema(after), '13');
  for (const t of Object.keys(before).filter((t) => !['users', 'members', 'settings'].includes(t))) assert.deepEqual(after[t], before[t], t);
});

// 040: миграция 0011 — маска Санты в переписке (pairs.mask), у всех пар пусто; версия схемы 14
const SQL11 = readFileSync(new URL('../migrations/0011_santa_mask.sql', import.meta.url), 'utf8');
const statements11 = SQL11.replace(/--[^\n]*/g, '').split(';').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);

test('0011: только колонка pairs.mask с умолчанием пусто и версия схемы 14', () => {
  assert.deepEqual(statements11, [
    "ALTER TABLE pairs ADD COLUMN mask TEXT NOT NULL DEFAULT ''",
    "INSERT INTO settings (key, value) VALUES ('schema', '14') ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ]);
});

test('база с данными «до 0011»: маски пар пусты, остальные строки прежние, версия 14', async () => {
  const { w } = await filledWorld();
  w.sql("ALTER TABLE pairs DROP COLUMN mask; UPDATE settings SET value = '13' WHERE key = 'schema'");
  const before = snapshot(w);
  w.sql(SQL11);
  const after = snapshot(w);
  const without = (rows, col) => rows.map((r) => { const { [col]: _, ...rest } = JSON.parse(r); return JSON.stringify(rest); }).sort();
  const pairs = w.query('SELECT mask FROM pairs');
  assert.ok(pairs.length > 0 && pairs.every((p) => p.mask === ''), 'маски пусты');
  assert.deepEqual(without(after.pairs, 'mask'), before.pairs, 'пары — те же значения');
  const schema = (snap) => snap.settings.map((r) => JSON.parse(r)).find((r) => r.key === 'schema').value;
  assert.equal(schema(before), '13');
  assert.equal(schema(after), '14');
  for (const t of Object.keys(before).filter((t) => !['pairs', 'settings'].includes(t))) assert.deepEqual(after[t], before[t], t);
});

test('0014 очищает отдельные значки у всех пользователей и сохраняет остальные данные', async () => {
  const { w } = await filledWorld();
  w.sql("UPDATE users SET name = 'Игрок1 🦊', emoji = '🦊' WHERE tg_id = 100");
  w.sql("UPDATE users SET emoji = '🎅' WHERE is_admin = 1");
  w.sql("UPDATE members SET card = 'night' WHERE user_id = 100");
  w.sql("UPDATE pairs SET mask = 'dragon' WHERE santa = 100");
  const before = snapshot(w);
  const sql = readFileSync(new URL('../migrations/0014_remove_profile_badges.sql', import.meta.url), 'utf8');
  const expected = {
    ...before,
    users: before.users.map((row) => JSON.stringify({ ...JSON.parse(row), emoji: '' })).sort(),
  };
  w.sql(sql);
  assert.deepEqual(snapshot(w), expected);
  w.sql(sql);
  assert.deepEqual(snapshot(w), expected);
});

// 050: миграция 0015 — компании. База схемы 16 (миграции 0001–0014) с данными прежнего кода: события, люди (в т.ч. без
// имени), админы, семьи, журнал (события и общий). После 0015 строки прежних таблиц те же (новая колонка company_id = 1),
// всё — в компании №1 «Основная», права админов перенесены в строки компании, версия 17.
const MIGRATIONS_DIR = new URL('../migrations/', import.meta.url);
const OLD_MIGRATIONS = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql') && f < '0015').sort()
  .map((f) => readFileSync(new URL(f, MIGRATIONS_DIR), 'utf8'));
const SQL15 = readFileSync(new URL('0015_companies.sql', MIGRATIONS_DIR), 'utf8');
const rowsOf = (sqlite, sql, ...args) => sqlite.prepare(sql).all(...args).map((r) => ({ ...r }));
const tablesOf = (sqlite) => rowsOf(sqlite, "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").map((r) => r.name);
const dump = (sqlite, table) => rowsOf(sqlite, `SELECT * FROM ${table}`).map((r) => JSON.stringify(r)).sort();

// База схемы 16 с данными «мира» (данные те же, что пишет код; колонки — только прежние)
async function schema16() {
  const { w } = await filledWorld();
  // Человек, начавший регистрацию по ссылке, но без имени
  w.sql("INSERT INTO users (tg_id, username, created_at, pending) VALUES (555, 'noname', 5, 'name:1:x')");
  const db = createD1();
  for (const sql of OLD_MIGRATIONS) db.sqlite.exec(sql);
  for (const t of tablesOf(db.sqlite)) {
    const cols = rowsOf(db.sqlite, `PRAGMA table_info(${t})`).map((c) => c.name);
    for (const r of w.query(`SELECT ${cols.join(', ')} FROM ${t}`)) {
      if (t === 'settings' && r.key === 'schema') continue;
      db.sqlite.prepare(`INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).run(...cols.map((c) => r[c]));
    }
  }
  return db.sqlite;
}

test('0015: база схемы 16 с данными — строки прежние, всё в компании 1, права админов перенесены, версия 17', async () => {
  const sqlite = await schema16();
  const tables = tablesOf(sqlite);
  assert.ok(!tables.includes('companies') && !tables.includes('company_members'));
  for (const t of ['users', 'events', 'members', 'families', 'family_members', 'audit']) {
    assert.ok(rowsOf(sqlite, `SELECT COUNT(*) AS n FROM ${t}`)[0].n > 0, `в ${t} есть строки`);
  }
  assert.ok(rowsOf(sqlite, 'SELECT COUNT(*) AS n FROM users WHERE is_admin = 1')[0].n >= 2, 'есть админы');
  assert.ok(rowsOf(sqlite, "SELECT COUNT(*) AS n FROM users WHERE name = '' AND registered = 0")[0].n > 0, 'есть человек без имени');
  assert.ok(rowsOf(sqlite, 'SELECT COUNT(*) AS n FROM audit WHERE event_id = 0')[0].n > 0, 'есть общий журнал');
  const before = Object.fromEntries(tables.map((t) => [t, dump(sqlite, t)]));

  sqlite.exec(SQL15);

  const withCompany = ['events', 'families', 'family_members', 'audit'];
  for (const t of tables) {
    if (t === 'settings') continue;
    const now = dump(sqlite, t);
    assert.equal(now.length, before[t].length, `${t}: число строк`);
    if (!withCompany.includes(t)) {
      assert.deepEqual(now, before[t], t);
      continue;
    }
    const rows = now.map((r) => JSON.parse(r));
    assert.ok(rows.every((r) => r.company_id === 1), `${t}: компания 1`);
    assert.deepEqual(rows.map(({ company_id, ...rest }) => JSON.stringify(rest)).sort(), before[t], t);
  }
  const settings = rowsOf(sqlite, 'SELECT key, value FROM settings ORDER BY key');
  assert.equal(settings.find((r) => r.key === 'schema').value, '17');
  assert.deepEqual(settings.filter((r) => r.key !== 'schema').map((r) => JSON.stringify(r)).sort(),
    before.settings.filter((r) => !r.includes('"schema"')));

  const companies = rowsOf(sqlite, 'SELECT id, name, owner_id, owner_code, created_by FROM companies');
  assert.deepEqual(companies, [{ id: 1, name: 'Основная', owner_id: 0, owner_code: '', created_by: 0 }]);
  assert.ok(rowsOf(sqlite, 'SELECT created_at FROM companies')[0].created_at > 1e12, 'время создания — мс');
  assert.deepEqual(rowsOf(sqlite, 'SELECT company_id, user_id, is_admin, label, joined_at FROM company_members ORDER BY user_id'),
    rowsOf(sqlite, "SELECT 1 AS company_id, tg_id AS user_id, is_admin, '' AS label, created_at AS joined_at FROM users ORDER BY tg_id"));

  const indexes = rowsOf(sqlite, "SELECT name FROM sqlite_master WHERE type = 'index' AND name NOT LIKE 'sqlite_%'").map((r) => r.name);
  for (const i of ['companies_owner_code', 'company_members_user', 'events_company', 'audit_company', 'family_members_family']) {
    assert.ok(indexes.includes(i), i);
  }
  // Ключ семей — (компания, человек): по строке в двух компаниях можно, вторую в той же — нельзя (текст ошибки — прежний)
  const { user_id: uid, family_id: fam } = rowsOf(sqlite, 'SELECT user_id, family_id FROM family_members LIMIT 1')[0];
  sqlite.prepare('INSERT INTO family_members (company_id, user_id, family_id) VALUES (2, ?, ?)').run(uid, fam);
  assert.throws(() => sqlite.prepare('INSERT INTO family_members (user_id, family_id) VALUES (?, ?)').run(uid, fam),
    /^Error: UNIQUE constraint failed: family_members\./);
  // Код ссылки владельца компании — уникален среди непустых
  sqlite.exec("INSERT INTO companies (name) VALUES ('Б'), ('В')");
  sqlite.exec("UPDATE companies SET owner_code = 'x' WHERE id = 2");
  assert.throws(() => sqlite.exec("UPDATE companies SET owner_code = 'x' WHERE id = 3"), /UNIQUE constraint failed: companies\.owner_code/);
});

test('0015 на пустой базе: компания 1 без людей, версия 17', () => {
  const db = createD1();
  for (const sql of OLD_MIGRATIONS) db.sqlite.exec(sql);
  db.sqlite.exec(SQL15);
  assert.equal(rowsOf(db.sqlite, 'SELECT COUNT(*) AS n FROM companies')[0].n, 1);
  assert.equal(rowsOf(db.sqlite, 'SELECT COUNT(*) AS n FROM company_members')[0].n, 0);
  assert.equal(rowsOf(db.sqlite, "SELECT value FROM settings WHERE key = 'schema'")[0].value, '17');
});

// 052: миграция 0016 — признак «название общее» у компаний (companies.shared), у прежних 0; версия схемы 18
const SQL16 = readFileSync(new URL('0016_open_bot.sql', MIGRATIONS_DIR), 'utf8');
const statements16 = SQL16.replace(/--[^\n]*/g, '').split(';').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);

test('0016: только колонка companies.shared с умолчанием 0 и версия схемы 18', () => {
  assert.deepEqual(statements16, [
    'ALTER TABLE companies ADD COLUMN shared INTEGER NOT NULL DEFAULT 0',
    "INSERT INTO settings (key, value) VALUES ('schema', '18') ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ]);
});

test('база с данными «до 0016»: у всех компаний shared = 0, остальные строки прежние, версия 18', async () => {
  const { w } = await filledWorld();
  w.sql("INSERT INTO companies (name, created_at) VALUES ('Вторая', 1)");
  w.sql("ALTER TABLE companies DROP COLUMN shared; UPDATE settings SET value = '17' WHERE key = 'schema'");
  const before = snapshot(w);
  w.sql(SQL16);
  const after = snapshot(w);
  const companies = w.query('SELECT shared FROM companies');
  assert.ok(companies.length === 2 && companies.every((c) => c.shared === 0), 'признак у всех — 0');
  const without = (rows) => rows.map((r) => { const { shared: _, ...rest } = JSON.parse(r); return JSON.stringify(rest); }).sort();
  assert.deepEqual(without(after.companies), before.companies, 'компании — те же значения');
  const schema = (snap) => snap.settings.map((r) => JSON.parse(r)).find((r) => r.key === 'schema').value;
  assert.equal(schema(before), '17');
  assert.equal(schema(after), '18');
  for (const t of Object.keys(before).filter((t) => !['companies', 'settings'].includes(t))) assert.deepEqual(after[t], before[t], t);
  // от противного: колонка уже есть — повтор миграции падает (Wrangler применяет её один раз)
  assert.throws(() => w.sql(SQL16), /duplicate column name: shared/);
});

// 054: миграция 0017 — только частичный индекс идущих событий для минутной проверки (tests/cron-reads.test.mjs)
const SQL17 = readFileSync(new URL('0017_active_events_index.sql', MIGRATIONS_DIR), 'utf8');

test('0017: только CREATE INDEX IF NOT EXISTS events_active по идущим событиям — без данных и версии схемы', () => {
  const statements17 = SQL17.replace(/--[^\n]*/g, '').split(';').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
  assert.deepEqual(statements17, ["CREATE INDEX IF NOT EXISTS events_active ON events (id) WHERE status = 'active'"]);
  assert.doesNotMatch(SQL17.replace(/--[^\n]*/g, ''), /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TABLE|settings)\b/i);
});

test('база с данными «до 0017»: применение и повтор не меняют ни одной строки', async () => {
  const { w } = await filledWorld();
  w.sql('DROP INDEX events_active');
  const before = snapshot(w);
  w.sql(SQL17);
  assert.deepEqual(snapshot(w), before);
  w.sql(SQL17);
  assert.deepEqual(snapshot(w), before, 'повтор');
  assert.equal(w.query("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'index' AND name = 'events_active'")[0].n, 1);
});

// 055: миграция 0018 — только индексы для чтений API (tests/api-reads.test.mjs)
const SQL18 = readFileSync(new URL('0018_read_indexes.sql', MIGRATIONS_DIR), 'utf8');
const INDEXES18 = [
  'CREATE INDEX IF NOT EXISTS companies_owner ON companies (owner_id)',
  'CREATE INDEX IF NOT EXISTS support_threads_user ON support_threads (user_id)',
  "CREATE INDEX IF NOT EXISTS support_threads_taken ON support_threads (assignee) WHERE status = 'open' AND assignee != 0",
  'CREATE INDEX IF NOT EXISTS join_requests_event ON join_requests (event_id, user_id)',
  'CREATE INDEX IF NOT EXISTS families_company ON families (company_id)',
];
const NAMES18 = INDEXES18.map((s) => /EXISTS (\w+)/.exec(s)[1]);

test('0018: только пять CREATE INDEX IF NOT EXISTS — без данных и версии схемы', () => {
  const statements18 = SQL18.replace(/--[^\n]*/g, '').split(';').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
  assert.deepEqual(statements18, INDEXES18);
  assert.doesNotMatch(SQL18.replace(/--[^\n]*/g, ''), /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TABLE|settings)\b/i);
});

test('база с данными «до 0018»: применение и повтор не меняют ни одной строки', async () => {
  const { w } = await filledWorld();
  for (const name of NAMES18) w.sql(`DROP INDEX ${name}`);
  const before = snapshot(w);
  w.sql(SQL18);
  assert.deepEqual(snapshot(w), before);
  w.sql(SQL18);
  assert.deepEqual(snapshot(w), before, 'повтор');
  const made = w.query(`SELECT name FROM sqlite_master WHERE type = 'index' AND name IN (${NAMES18.map(() => '?').join(',')})`, ...NAMES18);
  assert.equal(made.length, NAMES18.length);
});

// 056: миграция 0019 — отметка предупреждения об автозавершении (events.finish_warned), у всех пусто; версия схемы 19
const SQL19 = readFileSync(new URL('0019_finish_warned.sql', MIGRATIONS_DIR), 'utf8');
const statements19 = SQL19.replace(/--[^\n]*/g, '').split(';').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);

test('0019: только колонка events.finish_warned с умолчанием пусто и версия схемы 19', () => {
  assert.deepEqual(statements19, [
    "ALTER TABLE events ADD COLUMN finish_warned TEXT NOT NULL DEFAULT ''",
    "INSERT INTO settings (key, value) VALUES ('schema', '19') ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ]);
});

test('база с данными «до 0019»: у всех событий finish_warned пусто, остальные строки прежние, версия 19', async () => {
  const { w } = await filledWorld();
  w.sql("ALTER TABLE events DROP COLUMN finish_warned; UPDATE settings SET value = '18' WHERE key = 'schema'");
  const before = snapshot(w);
  w.sql(SQL19);
  const after = snapshot(w);
  const events = w.query('SELECT finish_warned FROM events');
  assert.ok(events.length > 0 && events.every((e) => e.finish_warned === ''), 'отметка у всех пуста');
  const without = (rows) => rows.map((r) => { const { finish_warned: _, ...rest } = JSON.parse(r); return JSON.stringify(rest); }).sort();
  assert.deepEqual(without(after.events), before.events, 'события — те же значения');
  const schema = (snap) => snap.settings.map((r) => JSON.parse(r)).find((r) => r.key === 'schema').value;
  assert.equal(schema(before), '18');
  assert.equal(schema(after), '19');
  for (const t of Object.keys(before).filter((t) => !['events', 'settings'].includes(t))) assert.deepEqual(after[t], before[t], t);
  // от противного: колонка уже есть — повтор миграции падает (Wrangler применяет её один раз)
  assert.throws(() => w.sql(SQL19), /duplicate column name: finish_warned/);
});

// ---------- 057: миграция 0020 и сверка tools/notify-reconcile.sql (specs/057-cron-marks/) ----------

const SQL20 = readFileSync(new URL('0020_cron_marks.sql', MIGRATIONS_DIR), 'utf8');
const statementsOf = (sql) => sql.replace(/--[^\n]*/g, '').split(';').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
const NOTIFY_RECONCILE = readFileSync(new URL('../tools/notify-reconcile.sql', import.meta.url), 'utf8');
const MARK_PENDING = statementsOf(SQL20).find((s) => s.startsWith('UPDATE members'));

test('0020: две колонки, два частичных индекса, отметки ждущих правок и версия схемы 20', () => {
  assert.deepEqual(statementsOf(SQL20), [
    'ALTER TABLE members ADD COLUMN notify_at INTEGER NOT NULL DEFAULT 0',
    "ALTER TABLE events ADD COLUMN checked_on TEXT NOT NULL DEFAULT ''",
    'CREATE INDEX IF NOT EXISTS members_notify ON members (notify_at) WHERE notify_at > 0',
    "CREATE INDEX IF NOT EXISTS events_unchecked ON events (checked_on) WHERE status = 'active'",
    MARK_PENDING,
    "INSERT INTO settings (key, value) VALUES ('schema', '20') ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ]);
  assert.match(MARK_PENDING, /^UPDATE members SET notify_at = MAX\(wishlist_updated_at, delivery_updated_at\) WHERE EXISTS/);
});

// База «до 0020»: колонок и индексов 057 нет, версия 19 (данные «мира» — прежние)
const before20 = (w) => w.sql(`DROP INDEX members_notify; DROP INDEX events_unchecked;
  ALTER TABLE members DROP COLUMN notify_at; ALTER TABLE events DROP COLUMN checked_on;
  UPDATE settings SET value = '19' WHERE key = 'schema'`);
const stripped = (rows, col) => rows.map((r) => { const o = JSON.parse(r); delete o[col]; return JSON.stringify(o); }).sort();

test('база с данными «до 0020»: отметка — только у подопечного с неучтённой правкой в идущем событии, остальное прежнее, версия 20; cron шлёт ждущее уведомление', async () => {
  const { w } = await filledWorld();
  const E = w.query('SELECT id FROM events')[0].id;
  await w.api({ id: 100, name: 'Игрок1' }, 'wishlist.save', { event: E, text: 'Правка, ждущая уведомления' });
  before20(w);
  const before = snapshot(w);
  w.sql(SQL20);
  const after = snapshot(w);
  const marked = w.query('SELECT user_id, notify_at, MAX(wishlist_updated_at, delivery_updated_at) AS upd FROM members WHERE notify_at > 0');
  assert.deepEqual(marked.map((r) => r.user_id), [100], 'отмечен только подопечный с неучтённой правкой');
  assert.equal(marked[0].notify_at, marked[0].upd, 'отметка — время правки');
  assert.ok(w.query('SELECT checked_on FROM events').every((e) => e.checked_on === ''), 'события не проверены');
  assert.deepEqual(stripped(after.members, 'notify_at'), before.members, 'участники — те же значения');
  assert.deepEqual(stripped(after.events, 'checked_on'), before.events, 'события — те же значения');
  const schema = (snap) => snap.settings.map((r) => JSON.parse(r)).find((r) => r.key === 'schema').value;
  assert.deepEqual([schema(before), schema(after)], ['19', '20']);
  for (const t of Object.keys(before).filter((t) => !['members', 'events', 'settings'].includes(t))) assert.deepEqual(after[t], before[t], t);
  const santa = w.query('SELECT santa FROM pairs WHERE event_id = ? AND ward = 100', E)[0].santa;
  await w.cron();
  assert.equal(w.texts({ id: santa }).filter((t) => /обновил письмо/.test(t)).length, 1, 'ждавшая правка — уведомление');
  assert.equal(w.query('SELECT notify_at FROM members WHERE user_id = 100')[0].notify_at, 0);
  // Колонка уже есть — повтор миграции падает (Wrangler применяет её один раз)
  assert.throws(() => w.sql(SQL20), /duplicate column name: notify_at/);
});

test('от противного (057): миграция без отметок ждущих правок теряет уведомление', async () => {
  const { w } = await filledWorld();
  const E = w.query('SELECT id FROM events')[0].id;
  await w.api({ id: 100, name: 'Игрок1' }, 'wishlist.save', { event: E, text: 'Правка, ждущая уведомления' });
  before20(w);
  w.sql(statementsOf(SQL20).filter((st) => st !== MARK_PENDING).join(';\n'));
  const santa = w.query('SELECT santa FROM pairs WHERE event_id = ? AND ward = 100', E)[0].santa;
  await w.cron();
  assert.equal(w.texts({ id: santa }).filter((t) => /обновил письмо/.test(t)).length, 0, 'без отметки уведомления нет');
});

test('сверка 057: тот же оператор, что в 0020; правка «прежним кодом» отмечается, история — нет, повтор ничего не меняет', async () => {
  assert.deepEqual(statementsOf(NOTIFY_RECONCILE), [MARK_PENDING], 'один оператор — как в миграции');
  assert.ok(!/schema|DELETE|ALTER|CREATE/i.test(NOTIFY_RECONCILE.replace(/--[^\n]*/g, '')), 'схему не трогает');
  const { w } = await filledWorld();
  const E = w.query('SELECT id FROM events')[0].id;
  // Прежний код между миграцией и выкатом: правка письма без отметки
  w.sql(`UPDATE members SET wishlist = 'Правка прежнего кода', wishlist_updated_at = ${Date.now() + 5} WHERE event_id = ${E} AND user_id = 101`);
  assert.equal(w.query('SELECT notify_at FROM members WHERE user_id = 101')[0].notify_at, 0);
  w.sql(`UPDATE events SET status = 'finished' WHERE id = ${E}`);
  w.sql(NOTIFY_RECONCILE);
  assert.equal(w.query('SELECT COUNT(*) AS n FROM members WHERE notify_at > 0')[0].n, 0, 'завершённое событие — без отметок');
  w.sql(`UPDATE events SET status = 'active' WHERE id = ${E}`);
  w.sql(NOTIFY_RECONCILE);
  assert.deepEqual(w.query('SELECT user_id FROM members WHERE notify_at > 0').map((r) => r.user_id), [101], 'правка отмечена');
  const once = snapshot(w);
  w.sql(NOTIFY_RECONCILE);
  assert.deepEqual(snapshot(w), once, 'повтор ничего не меняет');
});

// ---------- 060: миграция 0021 — язык интерфейса человека (specs/060-i18n-dictionary/) ----------

const SQL21 = readFileSync(new URL('0021_user_lang.sql', MIGRATIONS_DIR), 'utf8');

test('0021: только колонка users.lang с умолчанием пусто и версия схемы 21', () => {
  assert.deepEqual(statementsOf(SQL21), [
    "ALTER TABLE users ADD COLUMN lang TEXT NOT NULL DEFAULT ''",
    "INSERT INTO settings (key, value) VALUES ('schema', '21') ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ]);
});

test('база с данными «до 0021»: у всех людей lang пусто, остальные строки прежние, версия 21', async () => {
  const { w } = await filledWorld();
  w.sql("ALTER TABLE users DROP COLUMN lang; UPDATE settings SET value = '20' WHERE key = 'schema'");
  const before = snapshot(w);
  w.sql(SQL21);
  const after = snapshot(w);
  const users = w.query('SELECT lang FROM users');
  assert.ok(users.length > 0 && users.every((u) => u.lang === ''), 'язык у всех пуст');
  const without = (rows) => rows.map((r) => { const { lang: _, ...rest } = JSON.parse(r); return JSON.stringify(rest); }).sort();
  assert.deepEqual(without(after.users), before.users, 'люди — те же значения');
  const schema = (snap) => snap.settings.map((r) => JSON.parse(r)).find((r) => r.key === 'schema').value;
  assert.equal(schema(before), '20');
  assert.equal(schema(after), '21');
  for (const t of Object.keys(before).filter((t) => !['users', 'settings'].includes(t))) assert.deepEqual(after[t], before[t], t);
  // от противного: колонка уже есть — повтор миграции падает (Wrangler применяет её один раз)
  assert.throws(() => w.sql(SQL21), /duplicate column name: lang/);
});

// ---------- 061: миграция 0022 — язык Telegram, кнопка меню, журнал на языке смотрящего (specs/061-i18n-languages/) ----------

const SQL22 = readFileSync(new URL('0022_languages.sql', MIGRATIONS_DIR), 'utf8');

test('0022: колонки users.tg_lang, users.menu_lang, audit.details_tx с умолчанием пусто и версия схемы 22', () => {
  assert.deepEqual(statementsOf(SQL22), [
    "ALTER TABLE users ADD COLUMN tg_lang TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE users ADD COLUMN menu_lang TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE audit ADD COLUMN details_tx TEXT NOT NULL DEFAULT ''",
    "INSERT INTO settings (key, value) VALUES ('schema', '22') ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ]);
});

test('база с данными «до 0022»: новые колонки пусты, остальные строки прежние, версия 22', async () => {
  const { w } = await filledWorld();
  w.sql("ALTER TABLE users DROP COLUMN tg_lang; ALTER TABLE users DROP COLUMN menu_lang; ALTER TABLE audit DROP COLUMN details_tx; UPDATE settings SET value = '21' WHERE key = 'schema'");
  const before = snapshot(w);
  w.sql(SQL22);
  const after = snapshot(w);
  assert.ok(w.query('SELECT tg_lang, menu_lang FROM users').every((u) => u.tg_lang === '' && u.menu_lang === ''), 'у людей пусто');
  assert.ok(w.query('SELECT details_tx FROM audit').every((a) => a.details_tx === ''), 'у записей журнала пусто');
  const without = (rows, ...cols) => rows.map((r) => { const o = JSON.parse(r); for (const c of cols) delete o[c]; return JSON.stringify(o); }).sort();
  assert.deepEqual(without(after.users, 'tg_lang', 'menu_lang'), before.users, 'люди — те же значения');
  assert.deepEqual(without(after.audit, 'details_tx'), before.audit, 'журнал — те же значения');
  const schema = (snap) => snap.settings.map((r) => JSON.parse(r)).find((r) => r.key === 'schema').value;
  assert.equal(schema(before), '21');
  assert.equal(schema(after), '22');
  for (const t of Object.keys(before).filter((t) => !['users', 'audit', 'settings'].includes(t))) assert.deepEqual(after[t], before[t], t);
  assert.throws(() => w.sql(SQL22), /duplicate column name: tg_lang/);
});

// 063: миграция 0024 — события без комнат. База «как у 062» (миграции до 0023) с комнатой владельца бота, комнатой с
// назначенным владельцем, администраторами, завершёнными событиями, событием без создателя и человеком вне комнат. После
// 0024: владелец события — назначенный владелец комнаты или владелец бота, организаторы — администраторы комнаты и
// владелец, факты создания — по created_by, разрешение создавать — администраторам и владельцам комнат; прочие строки
// прежние. Роль каждого человека в каждом событии — та же, что у 062; «не повторять пары» берёт те же прошлые пары.
// Сверка tools/rooms-reconcile.sql переносит событие, созданное прежним кодом после миграции, и повтором ничего не меняет.
const BEFORE_24 = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql') && f < '0024').sort()
  .map((f) => readFileSync(new URL(f, MIGRATIONS_DIR), 'utf8'));
const SQL24 = readFileSync(new URL('0024_events_without_rooms.sql', MIGRATIONS_DIR), 'utf8');
const RECONCILE24 = readFileSync(new URL('../tools/rooms-reconcile.sql', import.meta.url), 'utf8');

// Люди: 100 — владелец бота, 101 — назначенный владелец комнаты 2, 102 — администратор комнаты 1, 103 — администратор
// комнаты 2, 104–106 — участники, 107 — человек без комнат
function base062() {
  const db = createD1();
  for (const sql of BEFORE_24) db.sqlite.exec(sql);
  db.sqlite.exec(`
    INSERT INTO settings (key, value) VALUES ('owner_id', '100');
    INSERT INTO users (tg_id, name, registered, is_admin, created_at) VALUES
      (100, 'Владелец', 1, 1, 1), (101, 'Олег', 1, 1, 2), (102, 'Аня', 1, 1, 3), (103, 'Боря', 1, 1, 4),
      (104, 'Вера', 1, 0, 5), (105, 'Гена', 1, 0, 6), (106, 'Даша', 1, 0, 7), (107, 'Женя', 1, 0, 8);
    INSERT INTO companies (id, name, owner_id, created_by, created_at) VALUES (2, 'Работа', 101, 100, 20);
    INSERT INTO company_members (company_id, user_id, is_admin, joined_at) VALUES
      (1, 100, 1, 11), (1, 102, 1, 12), (1, 104, 0, 13), (1, 105, 0, 14), (1, 106, 0, 15),
      (2, 101, 1, 21), (2, 103, 1, 22), (2, 104, 0, 23), (2, 105, 0, 24), (2, 106, 0, 25);
    INSERT INTO events (id, title, invite_code, company_id, created_by, created_at, status, avoid_previous) VALUES
      (1, 'Семья 2024', 'a1', 1, 100, 100, 'finished', 0), (2, 'Семья 2025', 'a2', 1, 102, 200, 'active', 1),
      (3, 'Работа 2024', 'b1', 2, 0, 110, 'finished', 0), (4, 'Работа 2025', 'b2', 2, 103, 210, 'active', 1);
    INSERT INTO members (event_id, user_id) VALUES
      (1, 104), (1, 105), (1, 106), (2, 102), (2, 104), (2, 105), (2, 106),
      (3, 101), (3, 104), (3, 105), (3, 106), (4, 104), (4, 105), (4, 106);
    INSERT INTO pairs (event_id, santa, ward) VALUES
      (1, 104, 105), (1, 105, 106), (1, 106, 104), (3, 104, 106), (3, 106, 105), (3, 105, 104), (3, 101, 101);
    INSERT INTO audit (event_id, company_id, actor, action, details, created_at) VALUES
      (1, 1, 100, 'draw', '', 101), (0, 2, 100, 'company.owner', '→ Олег', 21), (0, 0, 100, 'owner.link', 'Владелец', 1);
  `);
  return db.sqlite;
}

// Роль человека в событии: 062 — по комнате (владелец комнаты или, без него, владелец бота; администратор комнаты;
// участник), 063 — по событию. [событие, человек, роль], по порядку
const roles062 = (s) => rowsOf(s, `
  SELECT e.id AS event, u.tg_id AS user,
         CASE WHEN u.tg_id = COALESCE(NULLIF(c.owner_id, 0), (SELECT CAST(value AS INTEGER) FROM settings WHERE key = 'owner_id')) THEN 'owner'
              WHEN EXISTS (SELECT 1 FROM company_members cm WHERE cm.company_id = e.company_id AND cm.user_id = u.tg_id AND cm.is_admin = 1) THEN 'admin'
              WHEN EXISTS (SELECT 1 FROM members m WHERE m.event_id = e.id AND m.user_id = u.tg_id) THEN 'member' END AS role
    FROM events e JOIN companies c ON c.id = e.company_id CROSS JOIN users u
   WHERE role IS NOT NULL ORDER BY e.id, u.tg_id`);
const roles063 = (s) => rowsOf(s, `
  SELECT e.id AS event, u.tg_id AS user,
         CASE WHEN u.tg_id = e.owner_id THEN 'owner'
              WHEN EXISTS (SELECT 1 FROM event_admins a WHERE a.event_id = e.id AND a.user_id = u.tg_id) THEN 'admin'
              WHEN EXISTS (SELECT 1 FROM members m WHERE m.event_id = e.id AND m.user_id = u.tg_id) THEN 'member' END AS role
    FROM events e CROSS JOIN users u
   WHERE role IS NOT NULL ORDER BY e.id, u.tg_id`);
// «Не повторять пары»: прошлые пары события — 062 по комнате, 063 по владельцу (src/pairs.js, previousPairsQuery)
const previous = (s, by) => rowsOf(s, `SELECT id, ${by} AS k, created_at FROM events ORDER BY id`).map((ev) => [ev.id,
  rowsOf(s, `SELECT p.event_id, p.santa, p.ward FROM pairs p JOIN events e ON e.id = p.event_id
              WHERE e.${by} = ? AND p.event_id != ? AND e.created_at <= ? ORDER BY e.created_at DESC, e.id DESC, p.santa`,
  ev.k, ev.id, ev.created_at)]);

test('0024: база «как у 062» — владельцы, организаторы, факты создания и разрешения по правилу; прочие строки прежние; версия 24', () => {
  const s = base062();
  const tables = tablesOf(s);
  const before = Object.fromEntries(tables.map((t) => [t, dump(s, t)]));
  const roles = roles062(s);
  const prev = previous(s, 'company_id');
  s.exec(SQL24);

  assert.deepEqual(rowsOf(s, 'SELECT id, owner_id FROM events ORDER BY id'),
    [{ id: 1, owner_id: 100 }, { id: 2, owner_id: 100 }, { id: 3, owner_id: 101 }, { id: 4, owner_id: 101 }]);
  assert.deepEqual(rowsOf(s, 'SELECT event_id, user_id FROM event_admins ORDER BY event_id, user_id').map((r) => [r.event_id, r.user_id]),
    [[1, 100], [1, 102], [2, 100], [2, 102], [3, 101], [3, 103], [4, 101], [4, 103]]);
  assert.deepEqual(rowsOf(s, 'SELECT event_id, user_id, created_at FROM event_creations ORDER BY event_id').map((r) => [r.event_id, r.user_id, r.created_at]),
    [[1, 100, 100], [2, 102, 200], [4, 103, 210]], 'у события без создателя факта нет');
  assert.deepEqual(rowsOf(s, 'SELECT tg_id FROM users WHERE can_create = 1 ORDER BY tg_id').map((r) => r.tg_id), [100, 101, 102, 103]);
  assert.equal(rowsOf(s, "SELECT value FROM settings WHERE key = 'schema'")[0].value, '24');
  // Роли и прошлые пары — те же, что у 062
  assert.deepEqual(roles063(s), roles);
  assert.deepEqual(previous(s, 'owner_id'), prev);
  // Прочие строки прежние: у событий и людей — новые колонки, остальное то же
  const without = (rows, col) => rows.map((r) => { const o = JSON.parse(r); delete o[col]; return JSON.stringify(o); }).sort();
  assert.deepEqual(without(dump(s, 'events'), 'owner_id'), before.events);
  assert.deepEqual(without(dump(s, 'users'), 'can_create'), before.users);
  for (const t of tables.filter((t) => !['events', 'users', 'settings'].includes(t))) assert.deepEqual(dump(s, t), before[t], t);
  const indexes = rowsOf(s, "SELECT name FROM sqlite_master WHERE type = 'index'").map((r) => r.name);
  for (const i of ['event_admins_user', 'event_creations_user', 'events_owner']) assert.ok(indexes.includes(i), i);
  assert.throws(() => s.exec(SQL24), /duplicate column name: owner_id/);
});

test('0024 на пустой базе: версия 24, строк нет', () => {
  const db = createD1();
  for (const sql of BEFORE_24) db.sqlite.exec(sql);
  db.sqlite.exec(SQL24);
  assert.equal(rowsOf(db.sqlite, "SELECT value FROM settings WHERE key = 'schema'")[0].value, '24');
  for (const t of ['event_admins', 'event_creations']) assert.equal(rowsOf(db.sqlite, `SELECT COUNT(*) AS n FROM ${t}`)[0].n, 0, t);
});

test('сверка 063: событие прежнего кода после миграции переносится, снятые организаторы не возвращаются, повтор ничего не меняет', () => {
  const s = base062();
  s.exec(SQL24);
  // Владелец снял организатора события 4 (063); прежний код между миграцией и выкатом создал событие в комнате 2
  s.exec('DELETE FROM event_admins WHERE event_id = 4 AND user_id = 103');
  s.exec("INSERT INTO events (id, title, invite_code, company_id, created_by, created_at) VALUES (5, 'Новое', 'b3', 2, 103, 300)");
  s.exec(RECONCILE24);
  assert.equal(rowsOf(s, 'SELECT owner_id FROM events WHERE id = 5')[0].owner_id, 101);
  assert.deepEqual(rowsOf(s, 'SELECT user_id FROM event_admins WHERE event_id = 5 ORDER BY user_id').map((r) => r.user_id), [101, 103]);
  assert.deepEqual(rowsOf(s, 'SELECT user_id FROM event_admins WHERE event_id = 4').map((r) => r.user_id), [101], 'снятый не вернулся');
  assert.deepEqual(rowsOf(s, 'SELECT user_id FROM event_creations WHERE event_id = 5').map((r) => r.user_id), [103]);
  const once = Object.fromEntries(tablesOf(s).map((t) => [t, dump(s, t)]));
  s.exec(RECONCILE24);
  for (const t of Object.keys(once)) assert.deepEqual(dump(s, t), once[t], t);
});

test('от противного (063): миграция без организаторов из комнаты меняет роли; прошлые пары по владельцу бота — по всем его комнатам', () => {
  const s = base062();
  const roles = roles062(s);
  s.exec(SQL24.replace(/INSERT OR IGNORE INTO event_admins \(event_id, user_id, created_at\)\nSELECT e\.id, cm\.user_id[\s\S]*?;\n/, ''));
  assert.notDeepEqual(roles063(s), roles);
  // Вторая комната без назначенного владельца: её события тоже у владельца бота — прошлые пары по владельцу их объединяют
  const t = base062();
  t.exec('UPDATE companies SET owner_id = 0 WHERE id = 2');
  const prev = previous(t, 'company_id');
  t.exec(SQL24);
  assert.notDeepEqual(previous(t, 'owner_id'), prev);
});

// ---------- 067: миграция 0025 — конкурс на празднике (specs/067-party-contest/data-model.md) ----------

const SQL25 = readFileSync(new URL('0025_party_contest.sql', MIGRATIONS_DIR), 'utf8');

test('0025: только новые таблицы конкурса и версия схемы 25', () => {
  const st = statementsOf(SQL25);
  assert.deepEqual(st.map((s) => /^CREATE TABLE (\w+) \(/.exec(s)?.[1] ?? s.slice(0, 40)), [
    'contests', 'contest_skips', 'contest_roles', "INSERT INTO settings (key, value) VALUES",
  ]);
  assert.equal(st.at(-1), "INSERT INTO settings (key, value) VALUES ('schema', '25') ON CONFLICT(key) DO UPDATE SET value = excluded.value");
});

test('база с данными «до 0025»: прежние строки те же, новые таблицы пусты, версия 25', async () => {
  const { w } = await filledWorld();
  w.sql("DROP TABLE contests; DROP TABLE contest_skips; DROP TABLE contest_roles; UPDATE settings SET value = '24' WHERE key = 'schema'");
  const before = snapshot(w);
  w.sql(SQL25);
  const after = snapshot(w);
  for (const t of ['contests', 'contest_skips', 'contest_roles']) assert.deepEqual(after[t], [], t);
  const schema = (snap) => snap.settings.map((r) => JSON.parse(r)).find((r) => r.key === 'schema').value;
  assert.equal(schema(before), '24');
  assert.equal(schema(after), '25');
  for (const t of Object.keys(before).filter((t) => t !== 'settings')) assert.deepEqual(after[t], before[t], t);
  // от противного: таблица уже есть — повтор миграции падает (Wrangler применяет её один раз)
  assert.throws(() => w.sql(SQL25), /table contests already exists/);
});

// ---------- 070: миграция 0026 — печать «Прочитано» (specs/070-letter-read-stamp/data-model.md) ----------

const SQL26 = readFileSync(new URL('0026_letter_seen.sql', MIGRATIONS_DIR), 'utf8');
const CARRY_SEEN = statementsOf(SQL26).find((s) => s.startsWith('UPDATE pairs'));

test('0026: колонка pairs.seen_letter_at, перенос прочтений по тексту и версия схемы 26', () => {
  assert.deepEqual(statementsOf(SQL26), [
    'ALTER TABLE pairs ADD COLUMN seen_letter_at INTEGER NOT NULL DEFAULT 0',
    CARRY_SEEN,
    "INSERT INTO settings (key, value) VALUES ('schema', '26') ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ]);
  assert.match(CARRY_SEEN, /^UPDATE pairs SET seen_letter_at = \(SELECT m\.wishlist_updated_at FROM members m .* WHERE seen_text IS NOT NULL AND seen_text = \(SELECT m\.wishlist FROM members m/);
});

// База «до 0026» с данными «мира»: Санты-игроки открыли подопечных (админ — нет); у Игрока2 письмо после этого изменено
// прежним кодом. read — подопечный-игрок, чей Санта открыл нынешнее письмо (кто чей Санта — случайно)
async function before26() {
  const { w } = await filledWorld();
  const E = w.query('SELECT id FROM events')[0].id;
  w.sql(`ALTER TABLE pairs DROP COLUMN seen_letter_at; UPDATE settings SET value = '25' WHERE key = 'schema';
    UPDATE members SET wishlist = 'Хочу шарф', wishlist_updated_at = wishlist_updated_at + 5 WHERE event_id = ${Number(E)} AND user_id = 101`);
  const read = w.query('SELECT ward FROM pairs WHERE seen_text IS NOT NULL AND ward BETWEEN 100 AND 105 AND ward != 101 ORDER BY ward')[0].ward;
  return { w, E, read };
}
const readOf = async (w, E, id) => (await w.api({ id, name: 'Игрок' }, 'event.get', { event: E })).member.letter_read;

test('база с данными «до 0026»: время — у пар, где Санта видел нынешний текст, остальное прежнее, версия 26; печать сразу после выката', async () => {
  const { w, E, read } = await before26();
  const before = snapshot(w);
  w.sql(SQL26);
  const after = snapshot(w);
  const rows = w.query(`SELECT p.ward, p.seen_text, p.seen_letter_at, m.wishlist, m.wishlist_updated_at FROM pairs p
    JOIN members m ON m.event_id = p.event_id AND m.user_id = p.ward`);
  assert.ok(rows.length >= 7);
  for (const r of rows) {
    const seen = r.seen_text !== null && r.seen_text === r.wishlist;
    assert.equal(r.seen_letter_at, seen ? r.wishlist_updated_at : 0, `подопечный ${r.ward}`);
  }
  assert.equal(rows.find((r) => r.ward === 101).seen_letter_at, 0, 'письмо изменено после прочтения — не перенесено');
  assert.ok(rows.some((r) => r.ward !== 101 && r.seen_letter_at > 0), 'прочитанные — перенесены');
  assert.deepEqual(stripped(after.pairs, 'seen_letter_at'), before.pairs, 'пары — те же значения');
  const schema = (snap) => snap.settings.map((r) => JSON.parse(r)).find((r) => r.key === 'schema').value;
  assert.deepEqual([schema(before), schema(after)], ['25', '26']);
  for (const t of Object.keys(before).filter((t) => !['pairs', 'settings'].includes(t))) assert.deepEqual(after[t], before[t], t);
  assert.equal(await readOf(w, E, read), true, 'прочитанное письмо — с печатью');
  assert.equal(await readOf(w, E, 101), false, 'изменённое после прочтения — без печати');
  // Колонка уже есть — повтор миграции падает (Wrangler применяет её один раз)
  assert.throws(() => w.sql(SQL26), /duplicate column name: seen_letter_at/);
});

test('от противного (070): миграция без переноса — прочитанное до выката письмо без печати', async () => {
  const { w, E, read } = await before26();
  w.sql(statementsOf(SQL26).filter((st) => st !== CARRY_SEEN).join(';\n'));
  assert.equal(await readOf(w, E, read), false);
});

// ---------- 078: миграция 0027 — меню праздника (specs/078-party-menu/data-model.md) ----------

const SQL27 = readFileSync(new URL('0027_party_menu.sql', MIGRATIONS_DIR), 'utf8');

test('0027: только таблицы и индексы меню и версия схемы 27', () => {
  const st = statementsOf(SQL27);
  assert.deepEqual(st.map((s) => /^CREATE (?:UNIQUE )?(?:TABLE|INDEX) (\w+)/.exec(s)?.[1] ?? s.slice(0, 40)), [
    'dishes', 'dishes_event_name', 'dish_claims', 'dish_claims_event', "INSERT INTO settings (key, value) VALUES",
  ]);
  assert.equal(st[1], 'CREATE UNIQUE INDEX dishes_event_name ON dishes (event_id, name_key)');
  assert.equal(st.at(-1), "INSERT INTO settings (key, value) VALUES ('schema', '27') ON CONFLICT(key) DO UPDATE SET value = excluded.value");
});

test('база с данными «до 0027»: прежние строки те же, меню пусто, версия 27', async () => {
  const { w } = await filledWorld();
  w.sql("DROP TABLE dish_claims; DROP TABLE dishes; UPDATE settings SET value = '26' WHERE key = 'schema'");
  const before = snapshot(w);
  w.sql(SQL27);
  const after = snapshot(w);
  for (const t of ['dishes', 'dish_claims']) assert.deepEqual(after[t], [], t);
  const schema = (snap) => snap.settings.map((r) => JSON.parse(r)).find((r) => r.key === 'schema').value;
  assert.deepEqual([schema(before), schema(after)], ['26', '27']);
  for (const t of Object.keys(before).filter((t) => t !== 'settings')) assert.deepEqual(after[t], before[t], t);
  // от противного: таблица уже есть — повтор миграции падает (Wrangler применяет её один раз)
  assert.throws(() => w.sql(SQL27), /table dishes already exists/);
});

// ---------- 081: миграция 0028 — напоминание подопечному (specs/081-chat-remind-receipts/contracts/chat.md) ----------

const SQL28 = readFileSync(new URL('0028_chat_remind.sql', MIGRATIONS_DIR), 'utf8');

test('0028: только колонка pairs.reminded_at и версия схемы 28; база с данными — прежние строки те же', async () => {
  assert.deepEqual(statementsOf(SQL28), [
    'ALTER TABLE pairs ADD COLUMN reminded_at INTEGER NOT NULL DEFAULT 0',
    "INSERT INTO settings (key, value) VALUES ('schema', '28') ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ]);
  const { w } = await filledWorld();
  w.sql("ALTER TABLE pairs DROP COLUMN reminded_at; UPDATE settings SET value = '27' WHERE key = 'schema'");
  const before = snapshot(w);
  w.sql(SQL28);
  const after = snapshot(w);
  assert.ok(after.pairs.length && after.pairs.every((r) => JSON.parse(r).reminded_at === 0), 'никому не напоминали');
  assert.deepEqual(stripped(after.pairs, 'reminded_at'), before.pairs, 'пары — те же значения');
  const schema = (snap) => snap.settings.map((r) => JSON.parse(r)).find((r) => r.key === 'schema').value;
  assert.deepEqual([schema(before), schema(after)], ['27', '28']);
  for (const t of Object.keys(before).filter((t) => !['pairs', 'settings'].includes(t))) assert.deepEqual(after[t], before[t], t);
  assert.throws(() => w.sql(SQL28), /duplicate column name: reminded_at/);
});
