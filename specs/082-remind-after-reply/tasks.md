# Задачи 082: напомнить можно и после ответа подопечного

- [x] T001 `src/chat.js`: `remindTarget`, `remindWard`; удалить `chat.remindAnswered` из 11 словарей
- [x] T002 Тесты: `chat-receipts`, `chat-receipts.ui`, `api-refusals` (1 ответ по списку)
- [x] T003 Контракт 081, `docs/api.md`, `README.md`, `CLAUDE.md`
- [x] T004 `npm test`; слияние, push, выкат в оба бота (полный прогон e2e и Chrome остановлен по слову владельца)

## Выкат

2026-12-17 — оба бота, без миграций (схема 28): второй — `4c51a1a5` (откат — `bdfd15d8`, 081), первый — `74bfc3be` (откат —
`243b4bae`, 081).
