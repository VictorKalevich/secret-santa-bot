# Задачи 076: «Управление» — список строк вместо блоков

**Вход**: [spec.md](spec.md), [plan.md](plan.md), [contracts/admin-menu.md](contracts/admin-menu.md),
[quickstart.md](quickstart.md). Тесты — по правилам проекта (склейка, Chrome) в тех же историях.

## Фаза 1: Основа

- [ ] T001 Компонент `ds-menu` (`ds-menu`, `__item` (+`--danger`), `__label`, `__dot`, `__chevron`) в `design-system/components.css`; убрать `.ds-section-title__dot`
- [ ] T002 [P] Витрина: меню из трёх строк (точка, `--danger`, `disabled`) вместо примера точки у заголовка в `design-system/preview.html`
- [ ] T003 [P] Строка компонента, точка у заголовка убрана, версия 1.18.0 в `design-system/README.md`
- [ ] T004 Новые ключи `app.admin.announce.open`, `members.open`, `contest.setup`, `log.open`, `draw.open`, `vault.open` без 🔐 в `src/i18n/{ru,en,es,pt,fr,de,zh,it,tr,id,pl}/app-admin.js`

## Фаза 2: История 1 — «Управление» одним списком (P1)

**Цель**: меню из строк, экраны и прежние шторки по строкам. **Проверка**: `app-panel` (правила 4, 5, 7), Chrome
`checkAdminPages`.

- [ ] T005 [US1] `panelRow`, `panelMenu`, `renderAdmin` (плашки, заявки завершённого, меню в порядке контракта) вместо `panelLink` в `src/app/06-admin.js.txt`
- [ ] T006 [US1] Секции-строки: `adminInvite`, `adminInfo`, `adminMembers`, `adminSupport` (N и точка `ds-menu__dot`), `adminExclusions`, `adminSwap`, `adminContest` (создать → открыть, `busy`), `adminVault`, `adminOrganizers`, `adminLog` в `src/app/06-admin.js.txt`
- [ ] T007 [US1] Правила `app-panel` 4, 5 и новое 7 (только строки на «Управлении», порядок, точка у обращений) с «от противного» в `tests/app-panel.test.mjs`; порядок строки обмена в `tests/swap.test.mjs`

## Фаза 3: История 2 — шторки объявления, жеребьёвки и опасной зоны (P1)

**Цель**: «Отправить объявление», «Меню жеребьёвки» (до жеребьёвки), «Опасная зона» — шторки с прежним содержимым.
**Проверка**: `app-panel` (правило 7), `announce-field.ui.mjs`, Chrome.

- [ ] T008 [US2] `adminAnnounce` → строка и `openAnnounceSheet` (черновик, закрытие своей шторки после отправки) в `src/app/06-admin.js.txt`
- [ ] T009 [US2] `adminDraw` → строка только до жеребьёвки и `openDrawSheet` (`p.set('ring')`, `p.set('avoid_previous')`, закрытие после жеребьёвки и `refresh`); карточка «проведена» и мягкая отмена удалены в `src/app/06-admin.js.txt`
- [ ] T010 [US2] `adminDanger` → строка `--danger` и `openDangerSheet` в `src/app/06-admin.js.txt`
- [ ] T011 [US2] Поле объявления через шторку в `tests/announce-field.ui.mjs`

## Фаза 4: История 3 — сведения на своих экранах (P2)

**Цель**: «Письма написали…» и «Напомнить…» — первыми на экране участников, «Игра на празднике…» — на экране конкурса.
**Проверка**: `app-panel` (правила 6, 7), Chrome.

- [ ] T012 [US3] `adminMembersPage`: первая строка и «Напомнить…»; `contestScreen`: подсказка первой в `src/app/06-admin.js.txt`
- [ ] T013 [US3] Удалить неиспользуемые ключи из 11 словарей `src/i18n/*/app-admin.js` (по тесту `i18n`); путь «Управление» → «Настроить информацию» в `src/i18n/*/stale.js`
- [ ] T014 [US3] Правило 6 `app-panel` (строка конкурса, подсказка первой на экране) в `tests/app-panel.test.mjs`

## Фаза 5: Проверки в Chrome и документы

- [ ] T015 `toPanel`/`fromPanel`, `checkAdminPages` (меню владельца и администратора до и после жеребьёвки, точка, шторки, первая строка участников, 320 px) и остальные проверки панели — через строки в `tests/screenshots.mjs`; строка журнала в `tests/i18n-pseudo.ui.mjs`
- [ ] T016 `npm test`, `npm run screenshots`, `node --test tests/announce-field.ui.mjs tests/i18n-pseudo.ui.mjs`, `npm run test:e2e`
- [ ] T017 [P] README: «Управление» — список строк, пути к действиям, роль администратора без отмены жеребьёвки в `README.md`
- [ ] T018 [P] Строка 076, дизайн-система и тесты в `CLAUDE.md`

## Зависимости

T001 → T002, T003, T005; T004 → T005–T012; T005 → T006–T012; T006–T012 → T007, T013, T014; всё → T015 → T016.
T017, T018 — после T016. Истории 1 и 2 — один файл (`06-admin`), делаются подряд; история 3 — после них.

## Стратегия

Одна фича, один выкат: MVP — истории 1 и 2 вместе (без шторок из меню не отправить объявление и не провести
жеребьёвку). После `npm run test:all` и Chrome — коммит, push, слияние в `main`, выкат второго бота, проверка `/app`,
выкат первого.
