# План 085: «Опубликовать» — на месте, внизу письма

**Branch**: `085-static-publish-button` | **Date**: 2026-12-17 | **Spec**: [spec.md](spec.md) | **Контракт**: [069, contracts/letter-typing.md](../069-letter-typing/contracts/letter-typing.md) (дополнен)

## Summary

Убрать `position: sticky` у кнопки публикации и всё, что было только ради него: класс `ds-btn--letter-publish`, правило
`:root:has(.ds-card--draft)` со `scroll-padding-bottom`, токен `--ds-letter-sticky-bottom` и `ResizeObserver` в
`letterDraftEditor`. Кнопка и так последняя в карточке — её место не меняется. Дизайн-система 1.26.0.

## Constitution Check

| Принцип | Итог |
|---|---|
| I. Тайна | не меняется ✅ |
| II. Проще некуда | кода меньше ✅ |
| III. Спецификация до кода | spec, plan, tasks ✅ |
| IV. Дизайн-система | компонент и токен удалены, README ✅ |
| V. Бесплатный тариф | сервер не меняется ✅ |
| VI. Проверено до выката | `letter-typing`, `design-system`, Chrome — `letter-typing.ui.mjs`, `letter-stamp.ui.mjs`; e2e ✅ |
| VII. Владелец — максимум | не касается ✅ |

## Решения

- **Вкладки в редакторе черновика не липнут, как и раньше** (041): владелец просил только о кнопке.
- **`autosize` с возвратом прокрутки (069) остаётся**: он держит набираемую строку на месте и без липкой кнопки.

## Выкат

Без миграций (схема 28): второй бот, проверка, первый. Откат кода безопасен.
