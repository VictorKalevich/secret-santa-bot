# План 070: печать «Прочитано» на письме

**Branch**: `070-letter-read-stamp` | **Date**: 2026-12-02 | **Spec**: [spec.md](spec.md)

## Summary

Сервер: у пары новая колонка `pairs.seen_letter_at` — время письма, показанного Санте (миграция `0026`, схема 26,
перенос прежних прочтений по тексту); `ward.get` пишет её вместе с `seen_text` только для той же пары и не назад;
`saveWishlist` даёт изменённому письму строго новое время; `event.get` → `member.letter_read`. Приложение: печать
«ПРОЧИТАНО» (`letterStamp`, `stampState`, `05-event`) над открыткой или письмом без открытки — яркая, бледная с
подписью при неотправленных правках, нет после новой публикации. Дизайн-система 1.14.0: `ds-stamp`, `ds-stamped`, свои
цвета печати с проверкой контраста по всем рамкам и обеим темам. Галочки переписки — в `docs/todo.md`. Подробности —
[research.md](research.md), данные — [data-model.md](data-model.md), контракт — [contracts/letter-stamp.md](contracts/letter-stamp.md).

## Technical Context

**Language/Version**: JavaScript ES2022 (Worker `src/*.js`, части приложения `src/app/*.js.txt`), SQL D1, CSS
дизайн-системы.
**Primary Dependencies**: Cloudflare Workers + D1, Telegram Mini Apps; без новых зависимостей.
**Storage**: D1 — колонка `pairs.seen_letter_at` (миграция `0026_letter_seen.sql`, `REQUIRED_SCHEMA` 25 → 26).
**Testing**: `node:test` на «мире» (`tests/letter-stamp.test.mjs` — новый, `tests/migrations.test.mjs`), по склейке;
Chrome — `tests/letter-stamp.ui.mjs` (новый); e2e.
**Target Platform**: Telegram на iOS (WebKit), Android и ПК (Chromium).
**Performance Goals**: запросов `event.get` и `ward.get` — не больше прежнего (тот же пакет чтений, одна запись при
изменении).
**Constraints**: тайна (признак — только автору письма), дизайн-система (токены, без `style=` и сырых px в частях),
словарь на 11 языках, CSP `/app` не меняется.
**Scale/Scope**: 2 модуля сервера, 1 часть приложения, 3 ключа × 11 словарей, 6 токенов, 1 компонент.

## Constitution Check

| Принцип | Итог |
|---|---|
| I. Тайна | Подопечный узнаёт только, что его Санта открыл письмо, — не кто он; время не хранится отдельно и не отдаётся. Организаторам признак не отдаётся (иначе по времени можно сопоставить пары); служебный просмотр и `admin.wishlist` прочтением не считаются и статусов не меняют. Новая пара не получает чужое прочтение (`ward = ?`). Поправка Конституции 5.3.0 — пункт о печати в принципе I и хранимое «какую публикацию письма видел Санта» в «Безопасность и данные» ✅ |
| II. Проще некуда | Один знакомый знак на письме, без настроек; бледная печать с подписью объясняет черновик ✅ |
| III. Спецификация до кода | spec, plan, research, data-model, contract, quickstart, tasks; `docs/api.md` в той же ветке ✅ |
| IV. Дизайн-система | Токены → `ds-stamp`/`ds-stamped` в `components.css` → витрина → README (1.14.0); фиксированные цвета печати, как у открыток, — с проверкой контраста тестом ✅ |
| V. Бесплатный тариф | Новых запросов нет; запись прочтения — та же одна при изменении ✅ |
| VI. Проверено до выката | `npm test`, e2e, Chrome; iPhone — по `quickstart.md`; миграция — тест `migrations` ✅ |
| VII. Владелец — максимум | Права не меняются ✅ |

Нарушений нет; после дизайна — то же.

## Project Structure

```text
specs/070-letter-read-stamp/     spec, plan, research, data-model, contracts/letter-stamp.md, quickstart, tasks
migrations/0026_letter_seen.sql  pairs.seen_letter_at, перенос по тексту, схема 26
src/db.js                        REQUIRED_SCHEMA = 26
src/participant.js               wardView (запись прочтения), eventView (letter_read), saveWishlist (строго новое время)
src/app/05-event.js.txt          letterStamp, stampState; renderMy (три режима), letterDraftEditor (paint)
src/i18n/<11 языков>/app-event.js  app.event.letter.stamp, .stampRead, .readPrevious
design-system/tokens.css         --ds-stamp-paper|ink|tilt|overlap, --ds-size-stamp, --ds-opacity-stamp-faded
design-system/components.css     ds-stamp (+--faded, __word), ds-stamped (+--on)
design-system/preview.html       печать на открытках, без открытки, бледная
design-system/README.md          1.14.0, токены, строка «Печать письма»
tests/letter-stamp.test.mjs      новый (в скрипт test)
tests/letter-stamp.ui.mjs        новый (Chrome)
tests/migrations.test.mjs        0026
docs/api.md                      event.get → member.letter_read; ward.get, wishlist.save — время и прочтение
docs/todo.md                     «Галочки прочтения в переписке» — «Сделать позже»
.specify/memory/constitution.md  5.3.0
README.md, CLAUDE.md             печать на «Письме»; строка 070, миграция 0026, схема 26
```

## Complexity Tracking

Нет.
