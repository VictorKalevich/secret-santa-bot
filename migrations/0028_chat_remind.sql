-- 081: напоминание подопечному об ответе (specs/081-chat-remind-receipts/). pairs.reminded_at — когда Санта последний раз
-- нажал «Напомнить об ответе» (мс, 0 — не нажимал): не чаще раза в час. Применяется ДО выката кода: прежний код колонку не
-- читает (требует схему не ниже 27).

ALTER TABLE pairs ADD COLUMN reminded_at INTEGER NOT NULL DEFAULT 0;

INSERT INTO settings (key, value) VALUES ('schema', '28') ON CONFLICT(key) DO UPDATE SET value = excluded.value;
