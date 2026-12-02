# План 076: «Управление» — список строк вместо блоков

**Ветка**: `076-admin-menu-list` | **Дата**: 2026-12-02 | **Спецификация**: [spec.md](spec.md)

## Кратко

Только приложение, словари и дизайн-система. «Управление» строит одно меню — карточку со строками-кнопками нового
компонента `ds-menu` (подпись, «›», линия между строками). Секции `adminXxx(p)` «Управления» возвращают не блок, а строку
(или ничего); экраны 073–075 (`PANEL_PAGES`) — прежние. Объявление, жеребьёвка до неё и опасная зона — в шторках
(`openSheet`) с прежним содержимым карточек. «Письма написали X из Y.» и «⏰ Напомнить…» — первыми на экране участников,
«Игра на празднике…» — первой на экране конкурса. Сервер, API, база и схема (26) не меняются.

## Технический контекст

JavaScript ES2022, мини-приложение без сборщика (`src/app/06-admin.js.txt`), словари `src/i18n/<язык>/app-admin.js` и
`stale.js` (11 языков), дизайн-система `design-system/` (1.17.0 → 1.18.0). Тесты — `node:test` по склейке (`app-panel`,
`swap`, `design-system`, `i18n`), Chrome (`tests/screenshots.mjs`, `tests/announce-field.ui.mjs`,
`tests/i18n-pseudo.ui.mjs`), e2e (`wrangler dev`).

## Проверка Конституции (5.3.0)

| Принцип | Итог |
|---|---|
| I. Тайна | не затронута: те же данные `admin.state`, те же функции действий и права (обмен, служебный просмотр, опасная зона — только владельцу) |
| II. Проще некуда | «Управление» — 12 строк без заголовков и подсказок вместо 13 блоков |
| III. Спецификация до кода | spec, plan, tasks в `specs/076-…`; README и `CLAUDE.md` — в той же ветке; `docs/api.md` (API не меняется) — без правок |
| IV. Только дизайн-система | новая строка меню — компонент `ds-menu` по порядку «компонент → витрина → README»; токены — существующие; точка у заголовка секции (`ds-section-title__dot`, 073) убрана — больше не используется |
| V. Бесплатно | запросов не больше: шторки строятся из уже полученного `admin.state` |
| VI. Проверено до выката | `npm test` (правила меню, шторок, порядка, дизайн-системы, словарей), e2e, Chrome — меню владельца и администратора до и после жеребьёвки, шторки, экраны |
| VII. Владелец — максимальные права | не затронуто: у владельца всё, что у администратора; мягкая отмена жеребьёвки уходит из приложения у всех, у владельца остаётся отмена в «Опасной зоне» |

Нарушений нет.

## Решения

- **R1. Компонент `ds-menu`** (дизайн-система 1.18.0). Карточка `ds-card ds-card--flush ds-menu`, строки —
  `<button class="ds-menu__item">` (+`--danger`), внутри `ds-menu__label` (с `ds-menu__dot` после текста) и
  `ds-menu__chevron` «›». Строка: во всю ширину, не ниже `--ds-size-control` (44), отступы как у `ds-list-item`, подпись
  обычным весом и переносится, линия `--ds-border-thin` / `--ds-color-separator` между соседними строками, нажатие — фон
  `--ds-color-fill`, `:disabled` — `--ds-opacity-disabled`, `--danger` — цвет `--ds-color-danger`. Точка — вид точки
  вкладок (`--ds-size-dot`, `--ds-color-warning`). `ds-section-title__dot` удаляется (единственное место — блок обращений).
  *Отвергнуто*: `ds-list-item--link` на `div` — это не кнопка (нет фокуса и `disabled` на время запроса), подпись
  `ds-list-item__title` жирная и обрезается многоточием — длинные переводы пропадали бы.
- **R2. Строки.** Помощник `panelRow(label, open, { danger, dot })` → кнопка `ds-menu__item` с `onclick: open`;
  `panelLink` уходит. Секции «Управления» возвращают `[]` или `[panelRow(…)]`. `renderAdmin` без отдельного экрана:
  плашки гостя и завершения, в завершённом событии — `...adminRequests(p)` (прежний блок заявок), затем
  `panelMenu(p, [adminAnnounce, adminInvite, adminInfo, adminMembers, adminSupport, adminExclusions, adminSwap,
  adminContest, adminVault, adminOrganizers, adminLog, adminDraw, adminDanger])`. Условия показа строк — условия прежних
  блоков; `adminDraw` — только `!s.draw_done`. Подписи: `app.admin.announce.open`, `invite.open`, `info.open`,
  `members.open`, `support.title` / `support.titleCount` + точка, `exclusions.open`, `swap.title`, `contest.setup`,
  `vault.open`, `admins.title`, `log.open`, `draw.open`, `danger.title` (`danger: true`).
- **R3. Шторки.** `openAnnounceSheet(p)` — `openSheet(t('app.admin.announce.title'), ui.card(подсказка, поле, кнопка))`
  (черновик — `drafts.announce`, как раньше); после отправки, если поле не меняли, черновик снимается и своя шторка
  закрывается (`own.isConnected` — иначе открыта уже другая), сообщение — как раньше. `openDrawSheet(p)` —
  `openSheet(t('app.admin.draw.title'), карточка жеребьёвки)`; «Не повторять пары…» теперь сообщает
  `p.set('avoid_previous', on)` (шторку открывают снова по `s`), кольцевая — `p.set('ring', on)`; после жеребьёвки своя
  шторка закрывается и панель перестраивается (`refresh`). `openDangerSheet(p)` — `openSheet(t('app.admin.danger.title'),
  ui.card(отмена, удаление))`; дальше — прежние `typedSheet`.
- **R4. Экраны.** `adminMembersPage`: первым — `ui.hint('app.admin.members.letters', 'ds-hint--inset')`, затем
  «⏰ Напомнить…» (идущее событие, не все написали), затем список. `contestScreen`: первым — `ui.hint(t('app.admin.contest.hint'),
  'ds-hint--inset')`. Строка «Настроить конкурс»: конкурс есть — `openContest()`, нет — `busy(строка, создать → открыть)`.
- **R5. Тексты.** Новые ключи на 11 языках: `app.admin.announce.open` «Отправить объявление», `app.admin.members.open`
  «Список участников», `app.admin.contest.setup` «Настроить конкурс», `app.admin.log.open` «Журнал действий» (как
  `app.core.auditLog` без 📜), `app.admin.draw.open` «Меню жеребьёвки»; `app.admin.vault.open` — без «🔐 ». Удаляются из
  11 словарей неиспользуемые: `support.open`, `swap.hint`, `swap.open`, `vault.title`, `vault.hint`, `log.title`,
  `log.hint`, `admins.open`, `contest.title`, `contest.create`, `contest.open`, `contest.notDrawn`, `draw.doneTitle`,
  `draw.cancelHint`, `draw.cancelConfirm`, `draw.canceled` (окончательный список — по тесту `i18n`). Подсказка бота об
  автозавершении (`stale.keep.empty`, `stale.keep.age`): путь «Управление» → «Информация о событии» → «Управление» →
  «Настроить информацию» (подпись строки на языке словаря).
- **R6. Тесты.** `app-panel`: правило 4 — экраны 073–075 открываются строками (`panelRow(t(…), () => openPanel('…'))`),
  в секции «Управления» нет списков, форм, переключателей и подсказок; правило 5 — порядок строк меню и место секций
  экранов; правило 6 — блок «Конкурс» → строка без строки о раздаче, подсказка «Игра на празднике…» первой на экране
  конкурса; правило 7 (новое) — «Управление»: только `panelRow`, без `ui.section`/`ui.card`/`ui.hint` в секциях меню,
  объявление, жеребьёвка и опасная зона — шторки, жеребьёвка — только до неё, «Письма написали…» — первой на экране
  участников, точка — только `ds-menu__dot` у обращений; «от противного» у каждого. `swap`: строка после исключений.
  `design-system`: витрина показывает `ds-menu`. Chrome: `toPanel`/`fromPanel` — по строкам меню, `checkAdminPages` —
  строки и порядок у владельца и администратора до и после жеребьёвки, точка, шторки объявления, жеребьёвки и опасной
  зоны, первая строка экрана участников, 320 px без горизонтальной прокрутки; остальные проверки — кнопки блоков →
  строки и шторки; `announce-field.ui.mjs` — через шторку; `i18n-pseudo.ui.mjs` — строка журнала.

## Структура

```text
specs/076-admin-menu-list/
├── spec.md, plan.md, tasks.md, quickstart.md
├── checklists/requirements.md
└── contracts/admin-menu.md        # строки меню, шторки, экраны, компонент ds-menu
src/app/06-admin.js.txt            # panelRow, panelMenu, секции-строки, шторки, экраны участников и конкурса
src/i18n/<11 языков>/app-admin.js  # новые и удалённые ключи
src/i18n/<11 языков>/stale.js      # путь «Управление» → «Настроить информацию»
design-system/components.css, preview.html, README.md   # ds-menu, без ds-section-title__dot, 1.18.0
tests/app-panel.test.mjs, tests/swap.test.mjs, tests/screenshots.mjs, tests/announce-field.ui.mjs, tests/i18n-pseudo.ui.mjs
README.md, CLAUDE.md
```

## Риски

- Chrome-проверки нажимают кнопки блоков по тексту («Журнал действий», «Удалить событие», «🔀 Открыть меню обмена»,
  «🎭 Создать конкурс», «Открыть служебный просмотр», «Провести жеребьёвку») и ждут заголовок «Журнал» как признак
  «Управления» — найти все и вести через строки и шторки; полный прогон `npm run screenshots` ловит пропуски.
- Функция `adminDraw` и шторки не должны превысить предел 100 строк (`app-panel`, правило 1).
