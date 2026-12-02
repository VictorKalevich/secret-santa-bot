# Задачи 073: «Управление» — черновики писем всегда, списки на отдельных экранах

**Вход**: [spec.md](spec.md), [plan.md](plan.md), [contracts/admin-pages.md](contracts/admin-pages.md),
[quickstart.md](quickstart.md). Тесты — по правилу проекта: каждое изменение поведения с проверкой («мир», склейка,
Chrome).

## Фаза 1: Подготовка

- [X] T001 Новые ключи `app.admin.support.open`, `app.admin.showList`, `app.admin.exclusions.open`, `app.admin.admins.open`
  в `src/i18n/<язык>/app-admin.js` всех 11 языков (по глоссариям `specs/061-i18n-languages/contracts/glossary/`)

## Фаза 2: Основа

- [X] T002 [P] Дизайн-система: `.ds-section-title__dot` в `design-system/components.css`, показ в
  `design-system/preview.html`, строка «Секция и карточка» и версия 1.17.0 в `design-system/README.md`

## Фаза 3: История 1 — черновики писем всегда (P1)

**Цель**: у каждого события редактор черновика, галочки нет. **Проверка**: «мир» — `event.get.member.draft` есть у
нового события, `admin.game { letter_drafts: false }` ничего не меняет; склейка — нет обычного редактора.

- [X] T003 [US1] `src/event-params.js`: `letter_drafts` из `EVENT_PARAMS` в `EVENT_RETIRED` (с комментарием 073)
- [X] T004 [US1] `src/status.js`: `publicEvent.letter_drafts` — всегда `true` (страница прежней версии в кэше)
- [X] T005 [US1] `src/participant.js`: `eventView` всегда отдаёт `draft`; `saveWishlist` и `writeLetterDraft` без
  проверки режима и без `letter_drafts = …` в условии записи; ключи `participant.draftsOn`/`draftsOff` удалить из 11
  словарей `src/i18n/<язык>/participant.js`
- [X] T006 [US1] `src/app/05-event.js.txt`: `renderMy` — только `letterDraftEditor`, обычный редактор и просмотр удалить;
  ключи `app.event.letter.leftEmpty/lastChange/placeholder/counter/unsaved/savedAt/saved/savedSanta` удалить из 11
  словарей `src/i18n/<язык>/app-event.js`
- [X] T007 [US1] `src/app/03-home.js.txt`: `mayLeave` без вопроса о несохранённом (`app.home.unsaved` — из 11 словарей),
  комментарий `state.dirty`
- [X] T008 [US1] `src/app/06-admin.js.txt`: в `adminParams` нет галочки `letter_drafts`; ключ
  `app.admin.params.letterDrafts` — из 11 словарей
- [X] T009 [US1] Тесты: `tests/letter-drafts.test.mjs` — черновики у нового и прежнего события без переключения,
  `admin.game { letter_drafts }` не выключает, `wishlist.save` публикует и помечает черновик устаревшим;
  `tests/poll-drafts.test.mjs` (правило 4) — вопроса нет, `mayLeave` сначала `saveLetterNow`; убрать переключение режима
  в `tests/letter-stamp.test.mjs`, `tests/plain-ward-letter.test.mjs`, `tests/cron-marks.test.mjs`, `*.ui.mjs`

## Фаза 4: Истории 2–5 — отдельные экраны панели (P1)

**Цель**: на «Управлении» кнопки, списки — на экранах. **Проверка**: склейка (`tests/app-panel.test.mjs`) и Chrome
(`checkAdminPages`).

- [X] T010 [US2] `src/app/03-home.js.txt`: `state.panel`, `state.panelY`; `render()` — ветка `'panel'`; `goBack()` —
  `closePanel()`; `openEvent` сбрасывает `panel`/`panelY`, ссылка `support=<id>` — экран обращений и шторка
- [X] T011 [US2] `src/app/06-admin.js.txt`: `PANEL_PAGES`, `openPanel`, `closePanel`, `panelHero`; `renderAdmin` —
  секции экрана или «Управления», `refresh` на экране — `panelHero`, возврат к `state.panelY`
- [X] T012 [US2] `src/app/06-admin.js.txt`: `adminSupport` — заголовок (+ `ds-section-title__dot` при открытых) и
  «Открыть обращения»; `adminSupportPage` — прежний список
- [X] T013 [US3] `src/app/06-admin.js.txt`: `adminMembers` — заголовок, «Письма написали…», «Показать список»,
  «Напомнить…»; `adminMembersPage` — прежний список
- [X] T014 [US4] `src/app/06-admin.js.txt`: `adminExclusions` — «Настроить исключения»; `adminExclusionsPage` — форма и
  «Показать список»; шторка `openSheet` + `ruleList` с `del.inPlace` (строка уходит на месте, пусто — `empty`, тихая
  перестройка экрана)
- [X] T015 [US5] `src/app/06-admin.js.txt`: `adminOrganizers` — «Открыть подробности»; `adminOrganizersPage` — прежнее
  содержимое без заголовка
- [X] T016 [US2] Тест склейки `tests/app-panel.test.mjs`: блоки «Управления» — только кнопки-переходы, экраны в
  `PANEL_PAGES`, точка — только при открытых обращениях, `ruleList` в шторке — с `inPlace`; «от противного»
- [X] T017 [US2] Chrome `tests/screenshots.mjs`: `checkAdminPages` — точка, четыре экрана и возврат к месту прокрутки,
  шторка исключений (высота по содержимому, удаление на месте, «Исключений нет»); прежние проверки панели
  (`checkOrganizers`, `checkContest`, `checkSwap`, `checkRegistration`, `checkUiFixes`…) — через кнопки экранов

## Фаза 5: Завершение

- [X] T018 [P] `docs/api.md` (`letter_drafts`, `wishlist.save`, `wishlist.draft`, `admin.game`), `README.md` (черновики
  всегда, «Управление» — экраны), `CLAUDE.md` (строка 073, 041 — «черновики всегда с 073», структура 06-admin)
- [X] T019 `npm test`, `npm run screenshots`, `npm run test:e2e` — зелёные; коммит, push, слияние в `main`
- [X] T020 Выкат: второй бот, `/app` — 200; первый бот, `/app` — 200; версии и точки отката — в память

## Зависимости

T001, T002 → T011–T015. Фаза 3 и фаза 4 независимы (разные места `06-admin` — `adminParams` и остальные секции).
T016, T017 — после T010–T015. T018–T020 — в конце.

## Стратегия

Сначала фаза 3 (сервер и письмо — маленькая, проверяется «миром»), затем экраны панели целиком (истории 2–5 делят
`renderAdmin` и навигацию — одной серией), затем проверки в Chrome и выкат.
