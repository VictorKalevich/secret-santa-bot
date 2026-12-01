# План 069: черновик раз в 5 секунд и видимая строка при наборе письма

**Branch**: `069-letter-typing` | **Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)

## Summary

Только мини-приложение. (1) `letterDraftEditor` (`05-event`): сохранение черновика — через постоянные `DRAFT_GAP` = 5 с
после правки (`DRAFT_PAUSE`, `draftDelay`, `last` убраны), сразу — как в 058. (2) `autosize` (`02-core`) возвращает
прокрутку предков поля, которую прижало сжатие на время замера. (3) Пока на экране черновик, прокрутка страницы к
курсору оставляет место под липкие плашку статуса и кнопку публикации: правило `:root:has(.ds-card--draft)` со
`scroll-padding` по токенам `--ds-letter-sticky-top|bottom`, значения — настоящие высоты, их пишет редактор
(`ResizeObserver`). Подробности — [research.md](research.md), контракт — [contracts/letter-typing.md](contracts/letter-typing.md).

## Technical Context

**Language/Version**: JavaScript ES2022 (части приложения `src/app/*.js.txt`), CSS дизайн-системы.
**Primary Dependencies**: Telegram Mini Apps (WebView: Chromium на ПК/Android, WebKit на iOS); без новых зависимостей.
**Storage**: не меняется (схема 25, миграций нет).
**Testing**: `node:test` по склейке (`tests/letter-typing.test.mjs` — новый, `tests/poll-drafts.test.mjs`); Chrome —
`tests/letter-typing.ui.mjs` (новый), `tests/poll-drafts.ui.mjs`.
**Target Platform**: Telegram на ПК, iOS, Android.
**Performance Goals**: запросов `wishlist.draft` — не больше одного в 5 с на редактор; подстройка высоты — без лишних
перекомпоновок (тот же замер, плюс чтение `scrollTop` предков).
**Constraints**: дизайн-система (только токены, без `style=` и сырых px в частях), CSP `/app` не меняется
(`setProperty` — CSSOM, не встроенный стиль).
**Scale/Scope**: 3 места кода (`02-core`, `05-event`, CSS), 2 токена.

## Constitution Check

| Принцип | Итог |
|---|---|
| I. Тайна | Не касается: письмо и черновик видит только автор, сервер не меняется ✅ |
| II. Проще некуда | Набор длинного письма на ПК — видно, что печатаешь; черновик не «мигает» сохранением ✅ |
| III. Спецификация до кода | spec, plan, research, contract, tasks; 058 — пометка о новом расписании ✅ |
| IV. Дизайн-система | Новые токены `--ds-letter-sticky-top|bottom` → правило в `components.css` → строка «Черновик письма» в README (1.13.0); новых классов нет; в частях — только `setProperty` переменных дизайн-системы, без `style=` и сырых px ✅ |
| V. Бесплатный тариф | Запросов черновика меньше ✅ |
| VI. Проверено до выката | `npm test`, e2e, Chrome (`letter-typing.ui.mjs`, `poll-drafts.ui.mjs`); iPhone — по `quickstart.md` ✅ |
| VII. Владелец — максимум | Права не меняются ✅ |

Нарушений нет; после дизайна — то же.

## Project Structure

```text
specs/069-letter-typing/        spec, plan, research, contracts/letter-typing.md, quickstart, tasks
src/app/02-core.js.txt          autosize: возврат прокрутки предков
src/app/05-event.js.txt         DRAFT_GAP вместо DRAFT_PAUSE/draftDelay; высоты липких плашки и кнопки → токены
design-system/tokens.css        --ds-letter-sticky-top, --ds-letter-sticky-bottom
design-system/components.css    :root:has(.ds-card--draft) { scroll-padding-* }
design-system/README.md         1.13.0, строка «Черновик письма», токены
tests/letter-typing.test.mjs    новый (в скрипт test)
tests/letter-typing.ui.mjs      новый (Chrome)
tests/poll-drafts.test.mjs      DRAFT_GAP вместо draftDelay
tests/poll-drafts.ui.mjs        набор 20 с — 3–4 сохранения
specs/058-poll-drafts/contracts/app-requests.md   пометка «с 069 — DRAFT_GAP»
README.md, CLAUDE.md            расписание черновика, строка 069
```

## Complexity Tracking

Нет.
