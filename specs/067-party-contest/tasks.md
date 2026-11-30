# Задачи 067: конкурс на празднике — раздача ролей

## Фаза 1: Данные

- [x] T001 Миграция `migrations/0025_party_contest.sql` (таблицы `contests`, `contest_skips`, `contest_roles`, схема 25); `REQUIRED_SCHEMA = 25` и описание в `REGISTRY` (`src/db.js`)
- [x] T002 Тест `tests/migrations.test.mjs`: `0025` — три таблицы и версия 25, прежние строки не меняются

## Фаза 2: Сервер (истории 1–6)

- [x] T003 `src/contest.js`: чтения, проверка обращения и ролей, вид, `createContest`, `saveContest`, `skipContest`, `drawContest`, `deleteContest`, `contestRole`, `markContestSeen`
- [x] T004 `src/api.js`: восемь строк `ACTIONS` (`admin.contest.get|create|save|skip|draw|delete|role`, `contest.seen`)
- [x] T005 `src/participant.js` (`eventView` → `contest`), `src/panel.js` (`adminState` → `contest`, `users[].contest_seen`) — тем же пакетом чтений
- [x] T006 Словари: новая область `src/i18n/<язык>/contest.js` + `index.js` (11 языков); подписи журнала `app.vault.audit.contest.*`

## Фаза 3: Приложение

- [x] T007 [US1–3] `src/app/06-admin.js.txt`: раздел `adminContest` (после «Жеребьёвки»), экран `renderContest` (обращение, поля ролей, «Не учитывать», «Сохранить», «Раздать роли», «Удалить конкурс»), черновик в `state.drafts`
- [x] T008 [US5] `06-admin`: метка «не знает свою роль» в «Участниках», «Показать роль» в меню «⋯»
- [x] T009 [US1] `src/app/03-home.js.txt`: вид `contest` (`render`, `goBack` → «Управление», `syncBack`); `09-start.html` — `tab=info`
- [x] T010 [US4] `src/app/05-event.js.txt`: `contestCard` наверху «Инфо» (размытая роль, касание открывает, `contest.seen`)
- [x] T011 Словари приложения: `app.admin.contest.*`, `app.event.contest.*` — 11 языков

## Фаза 4: Тесты

- [x] T012 `tests/contest.test.mjs` (в `package.json`): создание, сохранение (повтор без записи), «Не учитывать», раздача (каждому одна роль, поле — одному, одинаковые тексты, мало ролей, некому), повторная раздача, сообщения без роли на языке получателя, `event.get` — только своя роль, «знает роль» и старый `token`, «Показать роль», удаление, завершённое событие, уход/удаление/перенос/сброс, запросы ≤ 50 на 200 человек; по склейке — экран и блок
- [x] T013 Одновременные вызовы (в `tests/contest.test.mjs`, раздел «одновременные вызовы»; раздача ↔ выход участника — тоже): раздача ×2, раздача ↔ «Не учитывать», сохранение ×2, создание ×2, удаление ×2 — один результат
- [x] T014 `tests/support/refusals-scenario.mjs` (`NEW_ACTIONS_067` и особые случаи) + ответы «067 …» в `tests/fixtures/api-refusals.json` (прежние не меняются)
- [x] T015 `tests/data-registry.test.mjs` (если нужно) и e2e (`owner ⊇ admin`) — проходят с новыми действиями
- [x] T016 Chrome: `checkContest` в `tests/screenshots.mjs` (экран, поля, шторки, блок на «Инфо», обе темы)

## Фаза 5: Документация и выкат

- [x] T017 [P] `docs/api.md` (8 действий, коды журнала, `contest` в `event.get`/`admin.state`, `tab`), `README.md` (конкурс, миграция 0025), `CLAUDE.md` (строка 067, структура), Конституция 5.2.0
- [x] T018 `npm test`, `npm run test:e2e`, `npm run screenshots`; отметить задачи
- [ ] T019 Выкат первого (закрытого) бота: точка отката, копия базы, миграция `0025`, `npm run deploy`, `/app` → 200
