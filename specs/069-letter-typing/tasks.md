# Задачи 069: черновик раз в 5 секунд и видимая строка при наборе письма

Вход: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md), [contracts/letter-typing.md](contracts/letter-typing.md),
[quickstart.md](quickstart.md). Тесты — по контракту (раздел «Проверки»). Истории независимы: US1 — `05-event`
(расписание), US2 — `02-core`, `05-event` (высоты), дизайн-система.

## Фаза 1: История 1 — черновик раз в 5 секунд (P1)

**Цель**: сохранение черновика через 5 с после правки, не чаще раза в 5 с; при скрытии и уходе — сразу.
**Проверка**: по склейке — `DRAFT_GAP` = 5000 и единственный таймер черновика по нему; Chrome — одна правка сохраняется
не раньше 5 с, набор 20 с — 3–4 сохранения.

- [X] T001 [US1] `src/app/05-event.js.txt`: убрать `DRAFT_PAUSE`, `draftDelay` и переменную `last` из `letterDraftEditor`;
  `const DRAFT_GAP = 5000`; в `schedule()` — `setTimeout(…, urgent ? 0 : DRAFT_GAP)`; комментарий над константами — по
  новому правилу (058 → 069)
- [X] T002 [US1] `tests/poll-drafts.test.mjs`: правило `draftRules` — таймер в `letterDraftEditor` только по `DRAFT_GAP`;
  тест «`DRAFT_GAP` из склейки = 5000, нет `DRAFT_PAUSE`/`draftDelay`», моделирование минуты набора — ≤ 12 сохранений,
  первое не раньше 5 с; «от противного» — таймер на 450 мс и на `draftDelay(…)` находятся
- [X] T003 [US1] `tests/poll-drafts.ui.mjs`: набор 20 с — 3–4 сохранения (было 3–5)

## Фаза 2: История 2 — набираемая строка видна (P1)

**Цель**: подстройка высоты поля не двигает прокрутку; прокрутка к курсору оставляет место под липкие плашку и кнопку.
**Проверка**: Chrome 360 × 640, письмо в 40 абзацев — строка курсора видна в конце, в середине, ниже и выше видимой
части; `input` без набора — прокрутка прежняя.

- [X] T004 [US2] `src/app/02-core.js.txt`: `autosize` → `fit` запоминает `scrollTop` предков (до `<html>`) с ненулевой
  прокруткой, после установки высоты возвращает их; комментарий — почему (сжатие на замер прижимает прокрутку)
- [X] T005 [P] [US2] `design-system/tokens.css`: `--ds-letter-sticky-top: 0px; --ds-letter-sticky-bottom: 0px;` с
  комментарием (пишет редактор черновика); `design-system/components.css`: правило `:root:has(.ds-card--draft)` со
  `scroll-padding-top`/`-bottom` по контракту — рядом с `.ds-btn--letter-publish`
- [X] T006 [US2] `src/app/05-event.js.txt`: в `letterDraftEditor` — `ResizeObserver` на `status` и `publish`, пишет
  `--ds-letter-sticky-top|bottom` в `document.documentElement.style`; отцепленная плашка — `disconnect()` без записи
- [X] T007 [P] [US2] `design-system/README.md`: версия 1.13.0, строка «Черновик письма» в таблице компонентов
  (`ds-card--draft`, `ds-notice--letter`, `ds-btn--letter-publish`, место под ними при прокрутке), токены в разделе «Токены»
- [X] T008 [US2] `tests/letter-typing.test.mjs` (новый, в скрипт `test` `package.json`): `autosize` из склейки на
  поддельных узлах (сжатие прижимает прокрутку предков → после `fit` прежняя; высота `scrollHeight + 2px`); правило CSS
  и токены; переменные пишет только `letterDraftEditor` по `status`/`publish`; «от противного» (прежний `autosize`,
  правило без отступа снизу, запись переменной вне редактора)
- [X] T009 [US2] `tests/letter-typing.ui.mjs` (новый, Chrome): окно 360 × 640, событие с черновиками, письмо в 40
  абзацев — набор в конце (символы, Enter), в середине, ниже и выше видимой части → строка курсора между низом плашки и
  верхом кнопки; «Восстановить»/программный `input` при прокрутке к середине — прокрутка прежняя; прежний редактор без
  черновиков — прокрутка прежняя; одна правка — `wishlist.draft` не раньше 5 с; без ошибок страницы

## Фаза 3: Документация и проверка

- [X] T010 [P] `specs/058-poll-drafts/contracts/app-requests.md` — пометка «с 069: `DRAFT_GAP`, см. 069»; `README.md`
  (черновики — «через 5 секунд после правки, дальше не чаще раза в 5 секунд»); `CLAUDE.md` — строка 069, у 058 —
  пометка о `DRAFT_GAP`
- [X] T011 `npm test`, `node --test tests/letter-typing.ui.mjs tests/poll-drafts.ui.mjs`, `npm run test:e2e`,
  `npm run screenshots`; отметить задачи

## Зависимости

- T001 → T002, T003. T004 и T005 → T006 → T008, T009. T007, T010 — в любой момент.
- Параллельно: T005 ∥ T004 (разные файлы), T007 ∥ T010.

## Стратегия

Обе истории — P1 и маленькие: делаются подряд одной веткой, выкат — только страница `/app` (миграций нет).
