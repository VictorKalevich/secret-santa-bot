# Задачи 071: «Письмо» — подсказки, кнопка открытки, плашка, печать

Вход: [spec.md](spec.md), [plan.md](plan.md), [quickstart.md](quickstart.md). Только приложение, словари и дизайн-система.

## Фаза 1: История 1 — без непрошеных подсказок (P1)

- [X] T001 [US1] `src/app/05-event.js.txt` `renderMy`: убрать `ui.hint(t('app.event.letter.hint'))`; `letterDraftEditor`
  `paint()`: у неизменённого опубликованного — пояснение пустое, `detail.hidden`, пока текста нет (plan R2)
- [X] T002 [P] [US1] `src/i18n/<11>/app-event.js`: удалить `app.event.letter.hint`, `app.event.draft.seesLetter`

## Фаза 2: История 2 — кнопка открытки внизу (P1)

- [X] T003 [US2] `src/app/05-event.js.txt` `renderMy`: порядок карточки — письмо, счётчик и статус, подпись бледной
  печати, «🎨 Раскрасить письмо», «Сохранить» (plan R3)

## Фаза 3: История 3 — плашка не липнет (P1)

- [X] T004 [US3] `design-system/components.css`: `.ds-notice--letter` без `position: sticky; top; z-index`; правило
  `:root:has(.ds-card--draft)` — только `scroll-padding-bottom`; `tokens.css` — без `--ds-letter-sticky-top`;
  `05-event` — наблюдатель размеров пишет только `--ds-letter-sticky-bottom` по кнопке (plan R4)
- [X] T005 [US3] `tests/letter-typing.test.mjs`, `tests/letter-typing.ui.mjs`: сверху липкого нет — правило без верхнего
  отступа, токена верха нет, высоту пишет только редактор по кнопке; строка курсора — между верхом окна и кнопкой

## Фаза 4: История 4 — печать на уровне «Опубликовано» (P1)

- [X] T006 [US4] `src/app/05-event.js.txt`: `letterStamp()` без содержимого — печать `ds-stamp--inline`; в
  `letterDraftEditor` — строка `ds-row ds-row--between` (заголовок, печать) в плашке, письмо без `ds-stamped` (plan R5)
- [X] T007 [P] [US4] Дизайн-система 1.15.0: `ds-stamp--inline` (в потоке, не сжимается) в `components.css`, витрина
  (плашка «✅ Опубликовано» с печатью) в `preview.html`, README (строки «Печать письма», «Черновик письма», токены)
- [X] T008 [US4] `tests/letter-stamp.test.mjs` (по склейке: удалённых ключей нет, кнопка открытки над главной кнопкой в
  обоих редакторах, печать редактора черновика — в строке плашки, «от противного»), `tests/letter-stamp.ui.mjs`
  (черновик: печать на высоте заголовка, в плашке, без наезда, 11 языков × 320 точек; плашка уходит при прокрутке;
  пояснения «доступно» нет)

## Фаза 5: Документация и проверка

- [X] T009 [P] `README.md` (печать в режиме черновиков — рядом с «Опубликовано»), `CLAUDE.md` (строка 071, описания
  069/070), `specs/070-letter-read-stamp/contracts/letter-stamp.md` (указатель на 071)
- [X] T010 `npm test`, Chrome (`letter-stamp.ui.mjs`, `letter-typing.ui.mjs`, `poll-drafts.ui.mjs`), `npm run test:e2e`,
  `npm run screenshots`; коммит, пуш, слияние в `main`, выкат второго, проверка, выкат первого

## Зависимости

T001 → T002; T004 → T005; T006 → T007 → T008; T009 — после T001–T008; T010 — последним.
