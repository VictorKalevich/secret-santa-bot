# План 067: конкурс на празднике — раздача ролей

**Branch**: `067-party-contest` | **Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)

## Summary

Новый модуль `src/contest.js`: чтения (`contestQuery`, `contestRolesQuery`, `myContestQuery`), вид конкурса, создание,
сохранение, «Не учитывать», раздача (`shuffle` + захват версии, роли и сообщения одним пакетом `atomic`), удаление,
роль участника для организатора, отметка «знает роль». Восемь строк `ACTIONS` (`admin.contest.*`, `contest.seen`).
`event.get` и `admin.state` получают конкурс тем же пакетом чтений. Миграция `0025` — три таблицы, схема 25, `REGISTRY`.
Приложение: раздел «Конкурс» и экран конкурса (`06-admin`: `adminContest`, `renderContest`, шторки «Не учитывать» и
«Показать роль»), вид `contest` в навигации (`03-home`), блок роли наверху «Инфо» (`05-event`, `contestCard` на
`ds-ward-card`), параметр ссылки `tab=info` (`09-start`). Тексты — словари 11 языков (новая область `contest`).

## Technical Context

JavaScript ES2022, Cloudflare Worker + D1, мини-приложение без сборщика; тесты `node:test` на `node:sqlite`. Новых
зависимостей нет. Раздача на 200 человек — один пакет D1 (≈ 2N + 3 операторов, как жеребьёвка `runDraw`), чтения —
одним пакетом `ctx.read`: вызов в пределах 50 запросов; перемешивание — O(N) на сервере.

## Constitution Check

| Принцип | Итог |
|---|---|
| I. Тайна | Пар конкурс не касается. Участник получает только свою роль; организатор — статусы «знает роль», текст роли — отдельным действием «Показать роль». Сообщение — без текста роли ✅ |
| II. Проще некуда | Один экран, поля добавляются сами, роль — касанием, как подопечный ✅ |
| III. Спецификация до кода | spec, plan, data-model, contracts, tasks; `docs/api.md` ✅ |
| IV. Дизайн-система | Только `ds-*`: `ds-ward-card` (блок роли), `ds-input`, `ds-check`, `ds-card`, `ds-chip`, `ds-btn`; новых элементов нет ✅ |
| V. Бесплатный тариф | Сообщения — через `outbox`; раздача — один пакет; чтения — по первичным ключам ✅ |
| VI. Проверено до выката | Тест `contest` (раздача, отказы, атомарность, тайна ролей, каскады), `atomic`, `rights`, `api-refusals`, `data-registry`, `migrations`, e2e, Chrome — `checkContest` ✅ |
| VII. Владелец — максимум | Все `admin.contest.*` — роль `ADMIN`: владелец события и владелец бота могут то же (тест `rights`) ✅ |

Конституция: «Безопасность и данные» — хранятся ещё конкурс события (обращение, роли, отметки «Не учитывать», розданные
роли и «знает роль»); принцип I — администратор видит и статус «знает ли участник свою роль в конкурсе». Версия 5.2.0
(MINOR: новые хранимые данные).

## Project Structure

- `migrations/0025_party_contest.sql`; `src/db.js` (`REQUIRED_SCHEMA = 25`, `REGISTRY`).
- `src/contest.js` (новый), `src/api.js`, `src/participant.js` (`eventView`), `src/panel.js` (`adminState`).
- `src/app/03-home.js.txt` (вид `contest`: `render`, `goBack`, `syncBack`), `src/app/05-event.js.txt` (`contestCard`),
  `src/app/06-admin.js.txt` (`adminContest`, меню участника, метка, экран), `src/app/09-start.html` (`tab`).
- `src/i18n/<язык>/contest.js` (новая область) и `index.js`, `app-admin.js`, `app-event.js`, `app-vault.js` — 11 языков.
- Тесты: `tests/contest.test.mjs` (новый, в `package.json`), `atomic`, `refusals-scenario` (+`NEW_ACTIONS_067`),
  `fixtures/api-refusals.json` (+ ответы «067 …»), `data-registry`, `migrations`, `e2e`, `screenshots.mjs`
  (`checkContest`).
- Документация: `docs/api.md`, `README.md`, `CLAUDE.md`, `.specify/memory/constitution.md`.

## Решения

- **Версия конкурса** — случайная строка (`randomCode`), а не счётчик: признак «захват мой» по правилу `atomic`
  (у двух одновременных вызовов чтение одинаково, новая версия — у каждого своя).
- **Роли — JSON в `contests.items`**: список нужен только целиком и только организаторам; люди — в отдельных таблицах
  (`REGISTRY` ведёт каскады и перенос).
- **Экран, а не шторка**: «Не учитывать» и «Показать роль» — шторки, а шторка одна за раз (`openSheet`).
- **Черновик экрана** — `state.drafts[evId].contest` (обращение и роли): переживает уход с экрана и проигранную раздачу.
