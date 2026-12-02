# Задачи 074: «Управление» — экран «Информация о событии», закреплённые пары на экране «Исключения»

**Вход**: [spec.md](spec.md), [plan.md](plan.md), [contracts/admin-info.md](contracts/admin-info.md),
[quickstart.md](quickstart.md). Тесты — по правилу проекта: каждое изменение поведения с проверкой (склейка, словари,
Chrome).

## Фаза 1: Подготовка

- [ ] T001 Ключи `app.admin.info.title` («Информация о событии») и `app.admin.info.open` («Настроить информацию») в
  `src/i18n/<язык>/app-admin.js` всех 11 языков (термин «событие» — по глоссариям
  `specs/061-i18n-languages/contracts/glossary/`); ключ `app.admin.params.title` удалить из 11 словарей

## Фаза 2: История 1 — экран «Информация о событии» (P1)

**Цель**: форма параметров — на своём экране, на «Управлении» — блок с кнопкой. **Проверка**: склейка — `info` в
`PANEL_PAGES`, блок `adminInfo` — только `panelLink`; Chrome — экран открывается, «Сохранить» сохраняет, «‹» — к месту.

- [ ] T002 [US1] `src/app/06-admin.js.txt`: строка `info: { title: () => t('app.admin.info.title'), section:
  adminInfoPage }` в `PANEL_PAGES`; блок `adminInfo(p)` (в завершённом — пусто, иначе заголовок секции и
  `panelLink(t('app.admin.info.open'), 'info')`); `adminParams` → `adminInfoPage` без заголовка секции «Параметры»
  (остальное без изменений)

## Фаза 3: История 2 — закреплённые пары на экране «Исключения» (P1)

**Цель**: блок «Закреплённые пары» — под «Показать список» на экране «Исключения». **Проверка**: склейка — `adminFixed`
вызывается только из `adminExclusionsPage`; Chrome — у владельца на экране «Исключения» есть блок, на «Управлении» нет.

- [ ] T003 [US2] `src/app/06-admin.js.txt`: `adminExclusionsPage` возвращает прежние узлы и `...adminFixed(p)`;
  `adminFixed` строит форму по `s.ring` один раз (без `p.watch('ring', …)`), комментарии — по новому месту;
  комментарий у `p.set('ring', on)` в `adminDraw`

## Фаза 4: История 3 — порядок блоков «Управления» (P1)

**Цель**: «Приглашение» (с заявками, удалёнными, приглашением из прошлого) → «Информация о событии» → «Объявление» →
«Участники» → «Обращения участников» → остальные как есть. **Проверка**: склейка — список секций `renderAdmin`; Chrome
— порядок заголовков.

- [ ] T004 [US3] `src/app/06-admin.js.txt`: списки секций `renderAdmin` — идущее `adminInvite, adminRequests,
  adminRemoved, adminInviteFrom, adminInfo, adminAnnounce`, завершённое `adminRequests`, затем `adminMembers,
  adminSupport, adminExclusions, adminDraw, adminContest, adminLog, adminSwap, adminVault, adminOrganizers,
  adminDanger`; комментарий о порядке

## Фаза 5: История 4 — подсказка бота (P2)

- [ ] T005 [P] [US4] `src/i18n/<язык>/stale.js` всех 11 языков: в `stale.keep.empty`/`stale.keep.age` путь
  «Управление» → «Информация о событии» (перевод — как `app.admin.info.title` языка); ожидаемые тексты в
  `tests/auto-finish.test.mjs`

## Фаза 6: Тесты и документация

- [ ] T006 `tests/app-panel.test.mjs`: в `LINKS` — `['adminInfo', 'info', 'adminInfoPage']`; правило 5 — порядок
  секций `renderAdmin` и `adminFixed` только из `adminExclusionsPage`; «от противного» для правил 4 и 5
- [ ] T007 `tests/screenshots.mjs`: `PANEL.info`; через экран `info` — `checkDateFields`, `checkTweaks`, `checkUiFixes`
  (шапка экрана и «Управления» после «Сохранить»), `checkInfoPeople`; `checkAdminPages` — порядок заголовков,
  блок «Информация о событии», экран `info` в обходе экранов (форма, нет «Черновиков писем»), закреплённые пары на
  экране «Исключения» у владельца и их отсутствие на «Управлении»
- [ ] T008 [P] `README.md`: «Параметры» → «Управление» → «Информация о событии» → «Настроить информацию»; закреплённые
  пары — на экране «Исключения»
- [ ] T009 [P] `CLAUDE.md`: строка 074 в таблице фич, структура `06-admin` (экран `info`, закреплённые пары на
  «Исключениях»), список тестов `app-panel`
- [ ] T010 `npm test`, `npm run screenshots` (просмотр `73-admin`, `73-info`, `73-exclusions`), `npm run test:e2e`

## Зависимости

T001 → T002–T005 (ключи словаря); T002 → T004 (секция `adminInfo`); T006–T007 — после T002–T004; T010 — последней.
T005, T008, T009 — параллельно с остальными.

## Стратегия

Одна ветка, один выкат: истории 1–3 меняют одну часть приложения (`06-admin`) и проверяются вместе; история 4 —
только словари.
