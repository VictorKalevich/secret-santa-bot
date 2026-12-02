-- 070: печать «Прочитано» на письме — какую публикацию письма подопечного Санта видел последней (pairs.seen_letter_at =
-- members.wishlist_updated_at письма, показанного при открытии «Подопечного»; 0 — не видел). Прежние прочтения
-- переносятся по тексту: до 070 публикации различались только им. Применяется ДО выката кода: прежний код колонку не
-- читает (требует схему не ниже 25).

ALTER TABLE pairs ADD COLUMN seen_letter_at INTEGER NOT NULL DEFAULT 0;

UPDATE pairs SET seen_letter_at = (SELECT m.wishlist_updated_at FROM members m WHERE m.event_id = pairs.event_id AND m.user_id = pairs.ward)
  WHERE seen_text IS NOT NULL
    AND seen_text = (SELECT m.wishlist FROM members m WHERE m.event_id = pairs.event_id AND m.user_id = pairs.ward);

INSERT INTO settings (key, value) VALUES ('schema', '26') ON CONFLICT(key) DO UPDATE SET value = excluded.value;
