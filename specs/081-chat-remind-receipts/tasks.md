# Задачи 081: напоминание подопечному и галочки в переписке

- [x] T001 `migrations/0028_chat_remind.sql`, `REQUIRED_SCHEMA = 28`
- [x] T002 `src/chat.js`, `src/api.js`: `remindWard` / `chat.remind`, `read_to` в `chatHistory`
- [x] T003 Словари 11 языков: `chat.remind*`, `app.event.chat.remind*`, `app.sheet.chat.sent|read`
- [x] T004 Дизайн-система 1.23.0: `ds-chat__ticks` — `tokens.css`, `components.css`, `preview.html`, `README.md`
- [x] T005 `src/app/05-event.js.txt`: `remindButton`; `src/app/08-sheet-chat.js.txt`: галочки
- [x] T006 Тесты: `chat-receipts` (новый: доставка в обе стороны, напоминание, одновременные вызовы, `read_to`), `migrations`
  (0028), `secrecy`, `api-refusals` (ключи «081 …»), `api-table`, `api-doc`, `rights`, `queries`; Chrome — `chat-receipts.ui.mjs`
- [x] T007 `docs/api.md`, `docs/todo.md`, Конституция 5.5.0, `README.md`, `CLAUDE.md`
- [x] T008 `npm run test:all`, Chrome; слияние, push (выкат — по слову владельца)

## Выкат

2026-12-17 — оба бота, перед каждым — копия базы и миграция `0028` (схема 28): второй — `bdfd15d8` (откат — `e87584a4`, 080),
первый — `243b4bae` (откат — `7f90674d`, 080). Откат кода безопасен, колонка остаётся.
