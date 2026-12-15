# Задачи 080: «Все блюда / Только мои» и меню блюда «⋯»

- [x] T001 `src/menu.js`, `src/api.js`: `renameDish` / `menu.rename`, удаление без проверки автора, без `can_delete`
- [x] T002 Словари 11 языков: новые ключи `app.event.menu.*`, «Удалить», удалён `menu.notYours`
- [x] T003 Дизайн-система 1.22.0: `ds-segmented--page` — `components.css`, `preview.html`, `README.md`
- [x] T004 `src/app/05-event.js.txt`: переключатель, «⋯», шторки
- [x] T005 Тесты: `menu`, `api-refusals` (1 ответ изменён, новые ключи «080 …»), `api-table`, `api-doc`, `rights`, `texts-cleanup`; Chrome — `checkMenu`
- [x] T006 `docs/api.md`, `README.md`, `CLAUDE.md`
- [x] T007 `npm run test:all`, Chrome; слияние, push, выкат в оба бота

## Выкат

2026-12-15 — оба бота, без миграций: второй — `e87584a4` (откат — `228a21fc`, 079), первый — `7f90674d` (откат — `79afcf6d`, 079).
