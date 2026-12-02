# Задачи 072: Санта всегда видит обычное письмо подопечного

Вход: [spec.md](spec.md), [plan.md](plan.md), [quickstart.md](quickstart.md). Сервер (`ward.get`), приложение, словари,
дизайн-система; база и миграции не меняются.

## Фаза 1: История 1 — изменённое письмо сразу обычное (P1)

- [X] T001 [US1] `src/app/05-event.js.txt` `renderWard`: убрать ветку `d.previous` (плашка `app.event.ward.changed` и
  `renderDiff`) — непустое письмо всегда `postcard(d.ward.card, h('div', { class: 'ds-letter' }, text))` (plan R1)
- [X] T002 [US1] `src/participant.js` `wardView`: ответ без `previous`; чтение `prev` — только для решения о записи
  увиденного, запись прежняя (plan R2); `docs/api.md` — раздел `ward.get` без `previous`
- [X] T003 [P] [US1] `src/app/02-core.js.txt`: удалить раздел «сравнение версий письма» (`diffTokens`, `renderDiff`) (plan R3)
- [X] T004 [P] [US1] `src/i18n/<11>/app-event.js`: удалить `app.event.ward.changed`, `app.event.ward.added`,
  `app.event.ward.removed` и пояснение о подстановках в комментарии раздела «Подопечный» (plan R4)
- [X] T005 [P] [US1] Дизайн-система 1.16.0: без `ds-diff-add`, `ds-diff-del` (`components.css`), токенов
  `--ds-color-diff-add`, `--ds-color-diff-del`, `--ds-border-strike` (`tokens.css`); витрина — письмо без плашки и
  разметки (`preview.html`); README — строка «Письмо», статусные цвета, версия (plan R5)
- [X] T006 [P] [US1] `src/app/03-home.js.txt`, `src/app/08-sheet-chat.js.txt`: комментарии о `wardCache` — причина «без
  запроса и загрузчика» вместо «подсветка пропала бы» (plan R6)

## Фаза 2: Тесты

- [X] T007 [US1] `tests/plain-ward-letter.test.mjs` (новый, в `package.json` → `test`): мир — Санта видел письмо,
  подопечный изменил (и несколько раз, и стёр): в ответе `ward.get` нет `previous` и нет прежнего текста, `ward.wishlist` —
  новый; повторное открытие — тот же ответ; печать «Прочитано» у подопечного и `seen_text` пары — как в 070; склейка —
  письмо Санты строится только как `postcard(d.ward.card, h('div', { class: 'ds-letter' }, text))`, нет `renderDiff`,
  `diffTokens`, `.previous`, `ds-diff-`, ключей `app.event.ward.changed|added|removed`; в словарях 11 языков и
  дизайн-системе подсветки нет; «от противного» — прежний код находится
- [X] T008 [P] [US1] `tests/looks.test.mjs`, `tests/e2e.test.mjs`: вместо `previous` — новый текст в `ward.wishlist` и
  отсутствие `previous`
- [X] T009 [US1] `tests/screenshots.mjs`: `checkPlainWard` — первый вход Санты на «Подопечного» после правки письма и
  повторный: текст письма = новому, нет `mark`, `del`, `.ds-diff-*`, плашки «✨»; комментарий у правки письма

## Фаза 3: Документация и проверка

- [X] T010 [P] `README.md` (без «изменения подсвечены»), `CLAUDE.md` (строка 072, `participant.js` — `wardView` без
  `previous`)
- [X] T011 `npm test`, `npm run test:e2e`, `npm run screenshots`; коммит, пуш, слияние в `main`, выкат второго, проверка,
  выкат первого

## Зависимости

T001 → T003 (до удаления `renderDiff` его не вызывает никто); T001, T002 → T007, T008; T003–T006 независимы;
T009 — после T001; T010 — после T001–T009; T011 — последним.

## Стратегия

Одна история: T001–T002 дают весь результат для пользователя (и для старой страницы в кэше — T002), T003–T006 убирают
мёртвое, тесты закрепляют.
