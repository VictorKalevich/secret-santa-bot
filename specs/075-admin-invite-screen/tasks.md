# Задачи 075: «Управление» — объявление наверху, экран «Приглашение», журнал над «Опасной зоной»

**Вход**: [spec.md](spec.md), [plan.md](plan.md), [contracts/admin-invite.md](contracts/admin-invite.md),
[quickstart.md](quickstart.md). Тесты — по правилу проекта: каждое изменение поведения с проверкой (склейка, словари,
Chrome).

## Фаза 1: Подготовка

- [X] T001 Ключ `app.admin.invite.open` («Настроить приглашения») в `src/i18n/<язык>/app-admin.js` всех 11 языков,
  рядом с `app.admin.invite.title` (переводы — plan.md, R4)

## Фаза 2: История 1 — экран «Приглашение» (P1)

**Цель**: карточка приглашения, заявки, удалённые и приглашение из прошлого события — на своём экране, на «Управлении» —
блок с кнопкой. **Проверка**: склейка — `invite` в `PANEL_PAGES`, блок `adminInvite` — только `panelLink`; Chrome —
экран открывается, переключатель регистрации меняет зависимые части на месте, «‹» — к месту.

- [X] T002 [US1] `src/app/06-admin.js.txt`: строка `invite: { title: () => t('app.admin.invite.title'), section:
  adminInvitePage }` в `PANEL_PAGES`; блок `adminInvite(p)` (в завершённом — пусто, иначе заголовок секции и
  `panelLink(t('app.admin.invite.open'), 'invite')`); прежняя `adminInvite` → `adminInvitePage` без заголовка секции, в
  завершённом — пусто, возвращает карточку и `...adminRequests(p), ...adminRemoved(p), ...adminInviteFrom(p)`;
  комментарии секций — по новому месту

## Фаза 3: История 2 — порядок блоков «Управления» (P1)

**Цель**: «Объявление» → «Приглашение» → «Информация о событии» → … → «Исключения» → «Обмен подопечными» → … →
«Журнал» → «Опасная зона». **Проверка**: склейка — список секций `renderAdmin`; Chrome — порядок заголовков.

- [X] T003 [US2] `src/app/06-admin.js.txt`: списки секций `renderAdmin` — идущее `adminAnnounce, adminInvite,
  adminInfo`, завершённое `adminRequests`, затем `adminMembers, adminSupport, adminExclusions, adminSwap, adminDraw,
  adminContest, adminVault, adminOrganizers, adminLog, adminDanger`; комментарий о порядке

## Фаза 4: История 3 — блок «Конкурс» без строки о раздаче (P2)

- [X] T004 [US3] `src/app/06-admin.js.txt`: в `adminContest` — подсказка только «Роли ещё не разданы.» до раздачи
  (`app.admin.contest.status` не используется; на экране конкурса — без изменений)

## Фаза 5: Тесты и документация

- [X] T005 `tests/app-panel.test.mjs`: в `LINKS` — `['adminInvite', 'invite', 'adminInvitePage']`, в блоке со ссылкой
  нет `bindToggle(`; правило 5 — новый `PANEL_ORDER`, `adminRemoved`/`adminInviteFrom` только из `adminInvitePage`,
  `adminRequests` — из `adminInvitePage` и списка завершённого; правило 6 — блок «Конкурс» без
  `app.admin.contest.status`, экран конкурса — с ним; «от противного» для правил 4–6
- [X] T006 [P] `tests/texts-cleanup.test.mjs` (поле ссылки — в `adminInvitePage`), `tests/swap.test.mjs` (секция —
  сразу под исключениями)
- [X] T007 `tests/screenshots.mjs`: `PANEL.invite`; `checkRegistration` — на экране «Приглашение»; `checkAdminPages` —
  порядок заголовков, блок «Приглашение», экран `invite` в обходе экранов (от «Регистрация открыта» до «📨 Пригласить
  участников»), на «Управлении» нет переключателей приглашения, кнопка блока — к верху окна перед уходом; `checkSwap` —
  «Обмен подопечными» под «Исключениями», у администратора последний блок — «Журнал»; `checkContest` — в блоке
  «Конкурс» нет строки о раздаче, на экране конкурса есть; снимок `22-removed-list` — экран `invite`
- [X] T008 [P] `README.md`: «Приглашение» → «Настроить приглашения» (регистрация, одобрение, возврат удалённых,
  «Удалённые», приглашение из прошлого события), порядок «Управления», журнал
- [X] T009 [P] `CLAUDE.md`: строка 075 в таблице фич, структура `06-admin` (экран `invite`), список тестов `app-panel`
- [X] T010 `npm test`, `npm run screenshots` (просмотр `73-admin`, `73-invite`, `22-removed-list`), `npm run test:e2e`

## Зависимости

T001 → T002 (ключ словаря); T002 → T003 (секция `adminInvite`); T005–T007 — после T002–T004; T010 — последней.
T008, T009 — параллельно с остальными.

## Стратегия

Одна ветка, один выкат: истории 1–3 меняют одну часть приложения (`06-admin`) и проверяются вместе.
