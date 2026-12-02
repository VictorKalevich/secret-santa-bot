# Задачи 070: печать «Прочитано» на письме

Вход: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md),
[contracts/letter-stamp.md](contracts/letter-stamp.md), [quickstart.md](quickstart.md). Тесты — по плану (R9).
Основа (фаза 1) нужна всем историям; US1 и US2 — один сервер и одна печать, US3 — бледная печать поверх них.

## Фаза 1: Основа — данные и признак прочтения

**Цель**: сервер знает, какую публикацию письма видел Санта, и отдаёт автору `member.letter_read`.

- [X] T001 `migrations/0026_letter_seen.sql`: комментарий (070, что хранит, до выката кода, прежний код работает);
  `ALTER TABLE pairs ADD COLUMN seen_letter_at INTEGER NOT NULL DEFAULT 0`; `UPDATE pairs SET seen_letter_at = (время
  письма подопечного) WHERE seen_text IS NOT NULL AND seen_text = (письмо подопечного)`; версия схемы `'26'`
- [X] T002 `src/db.js`: `REQUIRED_SCHEMA = 26`
- [X] T003 `src/participant.js` `wardView`: писать, если `seen_text ≠ wishlist` или `seen_letter_at ≠ wishlist_updated_at`,
  одним `UPDATE pairs SET seen_text = ?, seen_letter_at = ? WHERE event_id = ? AND santa = ? AND ward = ? AND
  seen_letter_at <= ?` (пара та же, не назад — research R3); ответ прежний
- [X] T004 `src/participant.js` `eventView`: `member.letter_read` — пара `wardPair` есть, `wishlist.trim()`, `seen_text =
  wishlist`, `seen_letter_at = wishlist_updated_at`; `saveWishlist`: время изменённого письма `max(Date.now(),
  member.wishlist_updated_at + 1)`, ответ — записанное время
- [X] T005 `tests/migrations.test.mjs`: `0026` — операторы (колонка, перенос, версия 26); база «до 0026» с данными —
  перенос только у пар с нынешним текстом, прочие строки прежние, повтор падает на колонке; «от противного» — без
  переноса у прочитанной пары печати нет

## Фаза 2: История 1 — участник видит печать (P1)

**Цель**: яркая печать на открытке или над письмом без открытки, читается на любом фоне, ничего не закрывает.
**Проверка**: `letter-stamp.test.mjs` — правило «прочитано»; Chrome — 16 фонов × 2 темы × 320 px, 11 языков.

- [X] T006 [P] [US1] `design-system/tokens.css`: `--ds-stamp-paper: #fffaf0`, `--ds-stamp-ink: #8e1b16`,
  `--ds-stamp-tilt: -6deg`, `--ds-size-stamp: 28px`, `--ds-stamp-overlap: calc(var(--ds-postcard-frame-w) / 2)`,
  `--ds-opacity-stamp-faded: 0.4` с комментарием (цвета одинаковы в обеих темах, контраст — тест)
- [X] T007 [US1] `design-system/components.css`: `ds-stamped` (`position: relative`; `--on` — полоса сверху: на открытке
  `высота − overlap`, без открытки — высота + запас на наклон), `ds-stamp` (абсолютно, сверху, `right: --ds-space-10`,
  своя бумага и чернила, двойная рамка, заглавные, одна строка, наклон, `pointer-events: none`), `ds-stamp__word`,
  `ds-stamp--faded`
- [X] T008 [P] [US1] `design-system/preview.html`: печать на трёх открытках (светлая, тёмная, золотая), без открытки, бледная
- [X] T009 [P] [US1] `design-system/README.md`: 1.14.0, токены печати, строка «Печать письма» в таблице компонентов
- [X] T010 [P] [US1] Словари 11 языков `src/i18n/<язык>/app-event.js`: `app.event.letter.stamp` (слово печати
  заглавными), `app.event.letter.stampRead` («Санта прочитал это письмо»), `app.event.letter.readPrevious` («Санте видна
  предыдущая версия — он её прочитал.»)
- [X] T011 [US1] `src/app/05-event.js.txt`: `stampState(m, shown)` → `''` | `'read'` | `'faded'`; `letterStamp()` →
  `{ node, set(state) }` (обёртка `ds-stamped` с печатью, `role="img"`, `aria-label`); `renderMy` только для чтения —
  открытка в обёртке, `set(stampState(m, m.wishlist))`
- [X] T012 [US1] `tests/letter-stamp.test.mjs` (новый, в скрипт `test` `package.json`): на «мире» — нет Санты, пустое
  письмо, до открытия, после `ward.get`, завершённое событие, организатор (`admin.state`, `admin.wishlist`) без признака,
  служебный просмотр не ставит печать, перенос участия — печать прежняя; запросов `event.get`/`ward.get` не больше
  прежнего; по склейке — печать только через `letterStamp`, `stampState` вычисляется из склейки на таблице состояний;
  контраст слова ≥ 4.5 и края ≥ 3 к каждому цвету рамок и фонам тем; токены, компонент, витрина, README; «от противного»
- [X] T013 [US1] `tests/letter-stamp.ui.mjs` (новый, Chrome): 15 открыток и без открытки × светлая и тёмная × 320 px —
  печать видна, не пересекает бумагу (на открытке), поле и текст (без открытки), наклейку; слово каждого из 11 языков —
  одна строка, в ширине письма; нажатие по месту печати попадает в поле

## Фаза 3: История 2 — новое письмо ждёт прочтения (P1)

**Цель**: печать пропадает при новой публикации и возвращается только после нового открытия «Подопечного».
**Проверка**: «А → Б → А» без печати; открытка и публикация без изменений печать не трогают.

- [X] T014 [US2] `src/app/05-event.js.txt`: редактор без черновиков — открытка в обёртке печати, после `wishlist.save`
  с новым `updated_at` — `m.letter_read = false`; черновики — после `wishlist.publish` с новым `updated_at` —
  `m.letter_read = false`; смена открытки переставляет открытку внутри обёртки
- [X] T015 [US2] `tests/letter-stamp.test.mjs`: сохранение и публикация изменённого текста снимают признак, «А → Б → А»,
  публикация без изменений, черновик и `card.set` — нет; новый Санта (вписывание, обмен) — нет до своего открытия;
  запоздавшая запись открытия не отменяет более позднюю, смена пары между чтением и записью — чужое прочтение не
  ставится (`together`/`beforeWrite`); время двух сохранений строго растёт

## Фаза 4: История 3 — бледная печать при неотправленных правках (P2)

**Цель**: правка на экране — печать бледная с подписью; вернули текст — яркая.

- [X] T016 [US3] `src/app/05-event.js.txt`: без черновиков — в `update()` состояние печати по полю, подпись
  `app.event.letter.readPrevious` под открыткой при `'faded'`; черновики — в `paint()` состояние по полю, в плашке
  `readPrevious` вместо `seesPrevious` при прочитанном опубликованном
- [X] T017 [US3] `tests/letter-stamp.ui.mjs`: правка — бледная и подпись, вернули — яркая; «Сохранить» — печати нет;
  черновик изменений после повторного входа — бледная и подпись в плашке; «Опубликовать изменения» — нет; только для
  чтения — яркая

## Фаза 5: Документация и проверка

- [X] T018 [P] `docs/api.md`: `event.get` → `member.letter_read`; `ward.get` — `seen_letter_at`, условия записи;
  `wishlist.save` — строго новое время
- [X] T019 [P] `docs/todo.md`: «Сделать позже» — «Галочки прочтения в переписке» (выводы обсуждения 2026-12-02, research R8)
- [X] T020 [P] `.specify/memory/constitution.md`: 5.3.0 — Sync Impact Report, принцип I (печать «Прочитано» — только
  автору, без времени, организаторам нет), «Безопасность и данные» (какую публикацию письма видел Санта)
- [X] T021 [P] `README.md` (вкладка «Письмо» — печать; выкат — миграция 0026), `CLAUDE.md` (строка 070, миграция `0026`,
  схема 26, `letterStamp`/`stampState`, тест `letter-stamp`)
- [X] T022 `npm test`, `node --test tests/letter-stamp.ui.mjs`, `npm run test:e2e`, `npm run screenshots`; отметить задачи

## Зависимости

- T001 → T002 → T003, T004 → T005, T012, T015. T006 → T007 → T008, T009. T010 ∥ T006.
- T011 (нужны T004, T007, T010) → T013, T014 → T016 → T017.
- T018–T021 — в любой момент после T004.
- Параллельно: T006 ∥ T010 ∥ T001; T008 ∥ T009; T018 ∥ T019 ∥ T020 ∥ T021.

## Стратегия

Все истории в одной ветке: US1 даёт печать, US2 — правило новой публикации (без него печать врала бы после правки),
US3 — бледная печать. Выкат — миграция `0026` в обе базы, затем код (`quickstart.md`).
