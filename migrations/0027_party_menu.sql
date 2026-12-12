-- 078: меню праздника (specs/078-party-menu/). dishes — блюда события: название, name_key — название без регистра и
-- надстрочных знаков (foldWord; уникально в событии), кто и когда добавил. dish_claims — «приготовлю»: человек берёт блюдо
-- на себя, одно блюдо — сколько угодно человек. Применяется ДО выката кода: прежний код новые таблицы не читает.

CREATE TABLE dishes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL,
  created_by INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT 0
);

CREATE UNIQUE INDEX dishes_event_name ON dishes (event_id, name_key);

CREATE TABLE dish_claims (
  dish_id INTEGER NOT NULL,
  event_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (dish_id, user_id)
);

CREATE INDEX dish_claims_event ON dish_claims (event_id, user_id);

INSERT INTO settings (key, value) VALUES ('schema', '27') ON CONFLICT(key) DO UPDATE SET value = excluded.value;
