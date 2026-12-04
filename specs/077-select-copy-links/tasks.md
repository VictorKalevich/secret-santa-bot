# Задачи 077: выделение и копирование текста, ссылки в переписке и письмах

**Вход**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md) | Тесты — по плану (R4)

## Фаза 1 — дизайн-система

- [x] T001 [US1] `design-system/components.css`: блок «Выделение текста (077)» в основе — правило текста `:root .ds-root,
  :root .ds-root :not(input, textarea)` и правило «не выделять» для элементов управления и скрытого (plan R1)
- [x] T002 [US2] `design-system/components.css`: компонент `ds-link` (цвет ссылки, подчёркивание, перенос), в своём пузыре и
  на открытке — цвет текста (plan R3)
- [x] T003 [US2] `design-system/preview.html`: ссылка в письме, в пузырях обеих сторон и на открытке; `design-system/README.md`
  — строка `ds-link`, правило выделения, версия 1.19.0 (и в шапке `components.css`, если там версия)

## Фаза 2 — приложение

- [x] T004 [US2] `src/app/02-core.js.txt`: `LINK_RE`, `linkParts(text)`, `openLink(url)`, `linkText(text)` (plan R2,
  research R4)
- [x] T005 [US2] `src/app/08-sheet-chat.js.txt`: сообщения переписки Санты и подопечного — `linkText(m.text)`
- [x] T006 [US2] `src/app/05-event.js.txt`: письмо подопечного, «Посмотреть опубликованное», прежняя версия — `linkText`
- [x] T007 [US2] `src/app/06-admin.js.txt`: письмо участника у организатора — `linkText`
- [x] T008 [US2] `src/app/07-vault-audit.js.txt`: служебный просмотр — письмо и обе переписки — `linkText`

## Фаза 3 — тесты

- [x] T009 `tests/select-links.test.mjs`: разбор ссылок из склейки, места вызова, `<a` только в `linkText`, правило
  выделения сильнее правила Telegram, «от противного»; файл — в скрипт `test` (`package.json`)
- [x] T010 `tests/select-links.ui.mjs`: Chrome — выделение при стиле Telegram для iOS, элементы управления не выделяются,
  ссылки и нажатие у Санты, подопечного, организатора и в служебном просмотре, 320 px (что в обращениях ссылок нет — T009)
- [x] T011 `npm test`, `tests/select-links.ui.mjs`, `npm run test:e2e` — зелёные

## Фаза 4 — документы и выкат

- [x] T012 `CLAUDE.md`: строка 077 в таблице фич; в «Структуре» — `linkText`/`linkParts` (`02-core`) и правило выделения
- [ ] T013 Коммит, влить в `main`, push; выкат второго бота, проверка `/app`, выкат первого бота, проверка `/app`
  (quickstart — iPhone за владельцем)
