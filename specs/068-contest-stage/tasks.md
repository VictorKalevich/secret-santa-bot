# Задачи 068: кнопки экрана конкурса и карточка роли «сцена»

## Фаза 1: История 1 — кнопки в одной карточке (P1)

- [x] T001 [US1] `contestScreen` и `contestDelete` в `src/app/06-admin.js.txt`: «Сохранить», подсказка, «Раздать», «Удалить» — одной `ui.card`

## Фаза 2: История 2 — карточка «сцена» (P1)

- [x] T002 [US2] Дизайн-система 1.12.0: токены сцены в `design-system/tokens.css`, `.ds-ward-card--stage` в `components.css`, витрина `preview.html`, строка и токены в `README.md`
- [x] T003 [US2] `contestCard` (`src/app/05-event.js.txt`) и шторка «Показать роль» (`src/app/06-admin.js.txt`) — `ds-ward-card--stage`

## Фаза 3: Проверка и документация

- [x] T004 `tests/contest.test.mjs`: по склейке — `--stage` у блока и шторки, кнопки в одной карточке; Chrome — `checkContest` (одна карточка с отступами, фон не красный, 🎤, обе темы)
- [x] T005 [P] `CLAUDE.md`: строка 068
- [x] T006 `npm test`, `npm run test:e2e`, `npm run screenshots`; отметить задачи
