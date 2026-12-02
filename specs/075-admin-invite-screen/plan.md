# План 075: «Управление» — объявление наверху, экран «Приглашение», журнал над «Опасной зоной»

**Ветка**: `075-admin-invite-screen` | **Дата**: 2026-12-02 | **Спецификация**: [spec.md](spec.md)

## Кратко

Только приложение и словари. Блок «Приглашение» становится шестым отдельным экраном «Управления» (073, 074): на
«Управлении» — заголовок и кнопка «Настроить приглашения», экран `invite` в `PANEL_PAGES` строит прежнюю карточку
приглашения и под ней — заявки, удалённых и приглашение из прошлого события (те же функции секций). Порядок секций
«Управления» — по запросу владельца: объявление первым, обмен подопечными под исключениями, журнал над опасной зоной. В
блоке «Конкурс» нет строки о раздаче ролей. Сервер, API, база, схема (26) и дизайн-система не меняются.

## Технический контекст

JavaScript ES2022, мини-приложение без сборщика (`src/app/06-admin.js.txt`), словари `src/i18n/<язык>/app-admin.js`
(11 языков). Тесты — `node:test` по склейке (`app-panel`, `texts-cleanup`, `swap`, `i18n`), Chrome
(`tests/screenshots.mjs`), e2e (`wrangler dev`).

## Проверка Конституции (5.3.0)

| Принцип | Итог |
|---|---|
| I. Тайна | не затронута: экран показывает те же данные `admin.state`, права на действия — прежние функции |
| II. Проще некуда | «Управление» короче: карточка приглашения, заявки и удалённые — по кнопке; объявление — первым |
| III. Спецификация до кода | spec, plan, tasks в `specs/075-…`; README и `CLAUDE.md` — в той же ветке; `docs/api.md` (API не меняется) — без правок |
| IV. Только дизайн-система | новых элементов нет: заголовок секции, карточка с кнопкой (`panelLink`), экран (`panelHero`) — существующие |
| V. Бесплатно | запросов не больше: экран — один `admin.state`, как у остальных экранов; действия — прежние |
| VI. Проверено до выката | `npm test` (правила экранов, порядка, конкурса), e2e, Chrome — переключатель регистрации на экране, порядок блоков, экран `invite`, место обмена и журнала |
| VII. Владелец — максимальные права | не затронуто |

Нарушений нет.

## Решения

- **R1. Экран `invite`.** Строка `PANEL_PAGES`: `invite: { title: () => t('app.admin.invite.title'), section:
  adminInvitePage }`. Блок `adminInvite(p)` — в завершённом ничего, иначе `[ui.section(t('app.admin.invite.title')),
  panelLink(t('app.admin.invite.open'), 'invite')]`. Экран `adminInvitePage(p)` — прежняя `adminInvite` без
  `ui.section(t('app.admin.invite.title'))`: карточка приглашения, затем `...adminRequests(p)`, `...adminRemoved(p)`,
  `...adminInviteFrom(p)`; в завершённом (событие завершили, пока экран открыт) — пусто, остаётся плашка завершённого
  события. Связь `p.set('registration_open', …)` → `p.watch` работает как раньше: все зависимые секции — на том же
  экране. Перестройки (`again` — «Новая ссылка», возврат удалённых, «Разрешить вернуться»; `refresh` — «Я участвую»,
  решение по заявке) на экране перестраивают экран (как у 073, 074).
  *Отвергнуто*: оставить заявки на «Управлении» — владелец назвал границы экрана («от "Регистрация открыта" до
  "Пригласить участников"»), заявки между ними; о новых заявках бот пишет организаторам с кнопками.
- **R2. Порядок секций.** Идущее событие: `adminAnnounce, adminInvite, adminInfo`; завершённое — `adminRequests`
  (заявки только «Отклонить», 025: приглашения в завершённом нет); затем у обоих `adminMembers, adminSupport,
  adminExclusions, adminSwap, adminDraw, adminContest, adminVault, adminOrganizers, adminLog, adminDanger`. Правило 5
  `app-panel` — этот список; `adminRemoved`, `adminInviteFrom` — только из `adminInvitePage`, `adminRequests` — из
  `adminInvitePage` и списка завершённого события.
- **R3. Конкурс.** В `adminContest` подсказка состояния — только «Роли ещё не разданы.» до раздачи; после раздачи
  строки нет. Ключ `app.admin.contest.status` остаётся (экран конкурса). Поля `roles`, `unseen` в `admin.state` →
  `contest` сервер отдаёт по-прежнему (API не меняется).
- **R4. Тексты.** Новый ключ `app.admin.invite.open` «Настроить приглашения» на 11 языках (по образцу
  `app.admin.info.open`: en «Set up invitations», es «Configurar invitaciones», pt «Configurar convites», fr «Configurer
  les invitations», de «Einladungen einrichten», zh «设置邀请», it «Configura inviti», tr «Davetleri ayarla», id «Atur
  undangan», pl «Ustaw zaproszenia»). Удалённых ключей нет.
- **R5. Тесты.** `app-panel`: в `LINKS` — `['adminInvite', 'invite', 'adminInvitePage']`, в блоке со ссылкой нет и
  переключателей (`bindToggle(`); правило 5 — новый порядок и место секций приглашения; правило 6 — в `adminContest`
  нет `app.admin.contest.status`, на экране конкурса есть; «от противного». `texts-cleanup`: поле ссылки — в
  `adminInvitePage`. `swap`: секция — сразу под исключениями. Chrome (`tests/screenshots.mjs`): `PANEL.invite`;
  `checkRegistration` — на экране «Приглашение»; `checkAdminPages` — порядок заголовков, блок «Приглашение», экран
  `invite` в обходе экранов (от «Регистрация открыта» до «📨 Пригласить участников»), нет переключателей на
  «Управлении»; `checkSwap` — «Обмен подопечными» под «Исключениями», у администратора последний блок — «Журнал»;
  `checkContest` — в блоке «Конкурс» нет строки о раздаче, на экране конкурса есть; снимок `22-removed-list` — экран
  `invite`.

## Структура

```text
specs/075-admin-invite-screen/
├── spec.md, plan.md, tasks.md, quickstart.md
├── checklists/requirements.md
└── contracts/admin-invite.md      # экран «Приглашение», порядок блоков, блок «Конкурс»
src/app/06-admin.js.txt            # PANEL_PAGES.invite, adminInvite/adminInvitePage, порядок, adminContest
src/i18n/<11 языков>/app-admin.js  # app.admin.invite.open
tests/app-panel.test.mjs, tests/texts-cleanup.test.mjs, tests/swap.test.mjs, tests/screenshots.mjs
README.md, CLAUDE.md
```

## Риски

- Chrome-проверки, которые трогают переключатели приглашения, заявки или удалённых на «Управлении», — найти все (поиск
  по «Регистрация открыта», «Из какого события», «Удалённые», «Заявки») и вести через экран; полный прогон
  `npm run screenshots` ловит пропуски.
- Проверка возврата к месту в `checkAdminPages` ждёт прокрутки «Управления» > 50 px перед уходом на экран: блоки
  «Приглашение» и «Информация о событии» теперь у верха — кнопку ставить к верху окна (`block: 'start'`), а не в центр.
