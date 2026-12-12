# Модель данных 078: меню праздника

Миграция `migrations/0027_party_menu.sql` (схема 27) — до выката кода: прежний код новые таблицы не читает.

## `dishes` — блюда события

| Колонка | Тип | Смысл |
|---|---|---|
| `id` | INTEGER PRIMARY KEY AUTOINCREMENT | номер блюда (не переиспользуется: старый экран не попадёт в новое блюдо) |
| `event_id` | INTEGER NOT NULL | событие |
| `name` | TEXT NOT NULL | название, одна строка, 1–100 символов |
| `name_key` | TEXT NOT NULL | `foldWord(name)` — для «такое блюдо уже есть» |
| `created_by` | INTEGER NOT NULL DEFAULT 0 | кто добавил (`ACTOR`) |
| `created_at` | INTEGER NOT NULL DEFAULT 0 | когда добавил, мс |

Индекс: `UNIQUE dishes_event_name (event_id, name_key)`.

## `dish_claims` — «приготовлю»

| Колонка | Тип | Смысл |
|---|---|---|
| `dish_id` | INTEGER NOT NULL | блюдо |
| `event_id` | INTEGER NOT NULL | событие блюда (для каскадов `REGISTRY`) |
| `user_id` | INTEGER NOT NULL | кто приготовит (`MEMBER`) |
| `created_at` | INTEGER NOT NULL DEFAULT 0 | когда отметил — порядок имён под блюдом |

Ключ: `PRIMARY KEY (dish_id, user_id)`; индекс `dish_claims_event (event_id, user_id)`.

## `REGISTRY` (`src/db.js`)

| Таблица | Событие | Люди | Удаление события / сброс | Уход участника | Перенос |
|---|---|---|---|---|---|
| `dish_claims` | `event_id` | `user_id: MEMBER` | удалить | удалить | `dedupe` (у нового аккаунта уже есть — остаётся его) |
| `dishes` | `event_id` | `created_by: ACTOR` | удалить | остаётся | `update` |

`dish_claims` — раньше `dishes` в списке (дочерние строки удаляются первыми).

## Правила

- Название: `oneLine`, длина 1–100; в событии не больше 100 блюд; `name_key` уникален в событии.
- Отметку пишет и удаляет только сам человек (`user_id` вызывающего в каждом операторе).
- Блюдо удаляется вместе с отметкой удаляющего, только если других отметок нет; удаляет автор или организатор события.
- Изменения — только в идущем событии (`status = 'active'` в условии записи).
