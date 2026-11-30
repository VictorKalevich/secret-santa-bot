# План 068: кнопки экрана конкурса и карточка роли «сцена»

**Branch**: `068-contest-stage` | **Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)

## Summary

`contestScreen` (`src/app/06-admin.js.txt`): кнопки «Сохранить», «Раздать», «Удалить» и подсказка о несохранённом —
одной карточкой `ui.card(save, unsaved, draw, del)` (`contestDelete` возвращает кнопку, а не карточку). Подсказка —
после «Сохранить»: скрытый первый элемент `ds-stack` дал бы лишний отступ сверху карточки.

Дизайн-система 1.12.0: токены `--ds-color-stage-light` (#6a3fc8), `--ds-color-stage-deep` (#231a4a),
`--ds-color-stage-spot` (тёплый луч), `--ds-gradient-stage` (луч прожектора `radial-gradient` поверх фиолетового
`linear-gradient`), `--ds-stage-tilt` (наклон микрофона), `--ds-opacity-decor-emoji` (цветной значок бледнее не
читается); модификатор `.ds-ward-card--stage` — фон `--ds-gradient-stage`, `::after` — «🎤». Витрина и строка таблицы
компонентов. Приложение: `contestCard` (`05-event`) и шторка «Показать роль» (`06-admin`) — `ds-ward-card ds-ward-card--stage`.

## Technical Context

Части приложения `src/app/`, дизайн-система `design-system/`; тесты `node:test` по склейке (`tests/contest.test.mjs`),
`tests/design-system.test.mjs`; Chrome — `checkContest` (`tests/screenshots.mjs`). Сервер, API, база — без изменений.

## Constitution Check

| Принцип | Итог |
|---|---|
| I. Тайна | Не меняется: роль по-прежнему размыта до касания ✅ |
| II. Проще некуда | Кнопки одной группой, конкурс отличим от Санты ✅ |
| III. Спецификация до кода | spec/plan/tasks ✅ |
| IV. Дизайн-система | Токены → компонент → витрина → README, версия 1.12.0 ✅ |
| V. Бесплатный тариф | Не меняется ✅ |
| VI. Проверено до выката | `npm test`, e2e, Chrome ✅ |
| VII. Владелец — максимум | Не меняется ✅ |

## Project Structure

`src/app/05-event.js.txt`, `src/app/06-admin.js.txt`, `design-system/tokens.css`, `design-system/components.css`,
`design-system/preview.html`, `design-system/README.md`, `tests/contest.test.mjs`, `tests/screenshots.mjs`, `CLAUDE.md`.
