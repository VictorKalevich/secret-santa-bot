-- 067: конкурс на празднике (specs/067-party-contest/). contests — конкурс события (не больше одного): обращение,
-- роли по порядку (JSON-массив строк), version — случайная версия каждого изменения, token — версия последней раздачи
-- ('' — роли не разданы). contest_skips — «Не учитывать», contest_roles — розданные роли и когда участник впервые открыл
-- свою (seen_at, 0 — не знает). Применяется ДО выката кода: прежний код новые таблицы не читает.

CREATE TABLE contests (
  event_id INTEGER PRIMARY KEY,
  address TEXT NOT NULL DEFAULT '',
  items TEXT NOT NULL DEFAULT '[]',
  version TEXT NOT NULL DEFAULT '',
  token TEXT NOT NULL DEFAULT '',
  drawn_at INTEGER NOT NULL DEFAULT 0,
  created_by INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE contest_skips (
  event_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  PRIMARY KEY (event_id, user_id)
);

CREATE TABLE contest_roles (
  event_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  role TEXT NOT NULL,
  seen_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (event_id, user_id)
);

INSERT INTO settings (key, value) VALUES ('schema', '25') ON CONFLICT(key) DO UPDATE SET value = excluded.value;
